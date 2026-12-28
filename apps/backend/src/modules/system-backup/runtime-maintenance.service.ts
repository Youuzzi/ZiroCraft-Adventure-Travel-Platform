import { Injectable } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { chmod, lstat, mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve, sep } from 'node:path';

export interface RuntimeMaintenanceMarker {
  version: 1;
  jobId: string;
  mode: 'BACKUP' | 'RESTORE';
  phase: string;
  startedAt: string;
  updatedAt: string;
}

@Injectable()
export class RuntimeMaintenanceService implements OnModuleInit {
  private active = false;
  private activeRequests = 0;
  private marker: RuntimeMaintenanceMarker | null = null;

  private root(): string {
    const value = process.env.BACKUP_STORAGE_ROOT?.trim();
    if (!value || !isAbsolute(value)) throw new Error('BACKUP_STORAGE_ROOT_REQUIRED');
    const root = resolve(value);
    const applicationRoot = resolve(process.cwd());
    if (root === applicationRoot || root.startsWith(applicationRoot + sep))
      throw new Error('BACKUP_STORAGE_ROOT_MUST_BE_OUTSIDE_APPLICATION_RELEASE');
    return root;
  }

  private markerPath(): string {
    return join(this.root(), '.runtime-maintenance.json');
  }

  private async ensureRoot(): Promise<void> {
    const root = this.root();
    await mkdir(root, { recursive: true, mode: 0o700 });
    const info = await lstat(root);
    if (info.isSymbolicLink() || !info.isDirectory())
      throw new Error('RUNTIME_MAINTENANCE_ROOT_INVALID');
    await chmod(root, 0o700);
  }

  async onModuleInit(): Promise<void> {
    if (!process.env.BACKUP_STORAGE_ROOT?.trim()) return;
    try {
      await this.ensureRoot();
      const markerInfo = await lstat(this.markerPath());
      if (markerInfo.isSymbolicLink() || !markerInfo.isFile())
        throw new Error('RUNTIME_MAINTENANCE_MARKER_INVALID');
      const raw = await readFile(this.markerPath(), 'utf8');
      const marker = JSON.parse(raw) as RuntimeMaintenanceMarker;
      if (marker.version !== 1 || !marker.jobId || !['BACKUP', 'RESTORE'].includes(marker.mode)) {
        throw new Error('RUNTIME_MAINTENANCE_MARKER_INVALID');
      }
      this.marker = marker;
      this.active = true;
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return;
      throw error;
    }
  }

  get isActive(): boolean {
    return this.active;
  }

  get currentMarker(): RuntimeMaintenanceMarker | null {
    return this.marker;
  }

  handleRequest(request: Request, response: Response, next: NextFunction): void {
    const path = request.path;
    const health = request.method === 'GET' && path === '/api/v1/health';
    const controlRead =
      request.method === 'GET' &&
      (path === '/api/v1/admin/system-backups' ||
        /^\/api\/v1\/admin\/system-backups\/[0-9a-f-]+$/.test(path) ||
        path === '/api/v1/admin/system-backup-restores' ||
        /^\/api\/v1\/admin\/system-backup-restores\/[0-9a-f-]+\/recovery-status$/.test(path));
    const backupRecovery =
      request.method === 'POST' &&
      /^\/api\/v1\/admin\/system-backups\/[0-9a-f-]+\/recover$/.test(path);
    const recoverySignoff =
      request.method === 'POST' &&
      (/^\/api\/v1\/admin\/system-backup-restores\/[0-9a-f-]+\/sign-off$/.test(path) ||
        /^\/api\/v1\/admin\/system-backup-restores\/[0-9a-f-]+\/recovery-rollback$/.test(path));
    const controlRoute =
      path.startsWith('/api/v1/admin/system-backups') ||
      path.startsWith('/api/v1/admin/system-backup-restores');

    const restoreMode = this.marker?.mode === 'RESTORE';
    const allowedDuringMaintenance =
      health ||
      (restoreMode
        ? /^\/api\/v1\/admin\/system-backup-restores\/[0-9a-f-]+\/recovery-status$/.test(path) ||
          recoverySignoff
        : controlRead || backupRecovery);
    if (this.active && !allowedDuringMaintenance) {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Retry-After', '30');
      response.status(503).json({
        code: 'SYSTEM_MAINTENANCE',
        message: 'System maintenance or recovery is in progress.',
      });
      return;
    }

    if (health || controlRoute) {
      next();
      return;
    }

    this.activeRequests += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      this.activeRequests = Math.max(0, this.activeRequests - 1);
    };
    response.once('finish', release);
    response.once('close', release);
    next();
  }

  async enter(jobId: string, mode: 'BACKUP' | 'RESTORE'): Promise<void> {
    if (this.active) throw new Error('SYSTEM_BACKUP_RESTORE_IN_PROGRESS');
    const now = new Date().toISOString();
    const marker: RuntimeMaintenanceMarker = {
      version: 1,
      jobId,
      mode,
      phase: 'MAINTENANCE_ENTERING',
      startedAt: now,
      updatedAt: now,
    };
    await this.ensureRoot();
    let markerCreated = false;
    let handle: Awaited<ReturnType<typeof open>> | undefined;
    try {
      // The marker itself is the cross-request/process mutex. A temp-file + rename
      // would allow two concurrent restores to overwrite each other's marker.
      handle = await open(this.markerPath(), 'wx', 0o600);
      markerCreated = true;
      await handle.writeFile(JSON.stringify(marker), 'utf8');
      await handle.sync();
      await handle.close();
      handle = undefined;
    } catch (error) {
      await handle?.close().catch(() => undefined);
      if (markerCreated) await rm(this.markerPath(), { force: true }).catch(() => undefined);
      if (error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST') {
        throw new Error('SYSTEM_BACKUP_RESTORE_IN_PROGRESS');
      }
      throw error;
    }
    this.marker = marker;
    this.active = true;
    const deadline = Date.now() + 120_000;
    while (this.activeRequests > 0 && Date.now() < deadline) {
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 25));
    }
    if (this.activeRequests > 0) {
      await this.leave();
      throw new Error('SYSTEM_MAINTENANCE_DRAIN_TIMEOUT');
    }
    await this.updatePhase('MAINTENANCE_ACTIVE');
  }

  async updatePhase(phase: string): Promise<void> {
    if (!this.active || !this.marker) throw new Error('SYSTEM_MAINTENANCE_NOT_ACTIVE');
    const marker = { ...this.marker, phase, updatedAt: new Date().toISOString() };
    const temporary = this.markerPath() + '.' + randomUUID() + '.tmp';
    await writeFile(temporary, JSON.stringify(marker), { flag: 'wx', mode: 0o600 });
    await chmod(temporary, 0o600);
    await rename(temporary, this.markerPath());
    this.marker = marker;
  }

  async leave(): Promise<void> {
    if (!this.active) return;
    await rm(this.markerPath(), { force: true });
    this.marker = null;
    this.active = false;
  }
}
