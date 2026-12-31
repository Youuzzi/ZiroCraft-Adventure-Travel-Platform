import { readFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

interface MaintenanceState {
  version: 1;
  jobId: string;
  mode: 'BACKUP' | 'RESTORE';
  phase: string;
}

export async function isRuntimeMaintenanceActive(): Promise<boolean> {
  const root = process.env.BACKUP_STORAGE_ROOT?.trim();
  if (!root) return false;
  if (!isAbsolute(root)) throw new Error('BACKUP_STORAGE_ROOT_MUST_BE_ABSOLUTE');

  try {
    const raw = await readFile(join(resolve(root), '.runtime-maintenance.json'), 'utf8');
    const marker = JSON.parse(raw) as MaintenanceState;

    if (
      marker.version !== 1 ||
      !marker.jobId ||
      (marker.mode !== 'BACKUP' && marker.mode !== 'RESTORE') ||
      typeof marker.phase !== 'string'
    ) {
      throw new Error('RUNTIME_MAINTENANCE_MARKER_INVALID');
    }

    return marker.phase !== 'RESUMING';
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}

export async function isRuntimeRestoreInProgress(): Promise<boolean> {
  const root = process.env.BACKUP_STORAGE_ROOT?.trim();
  if (!root) return false;
  if (!isAbsolute(root)) throw new Error('BACKUP_STORAGE_ROOT_MUST_BE_ABSOLUTE');

  try {
    const raw = await readFile(join(resolve(root), '.runtime-maintenance.json'), 'utf8');
    const marker = JSON.parse(raw) as MaintenanceState;

    if (
      marker.version !== 1 ||
      !marker.jobId ||
      (marker.mode !== 'BACKUP' && marker.mode !== 'RESTORE') ||
      typeof marker.phase !== 'string'
    ) {
      throw new Error('RUNTIME_MAINTENANCE_MARKER_INVALID');
    }

    return marker.mode === 'RESTORE' && marker.phase !== 'RESUMING';
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}
