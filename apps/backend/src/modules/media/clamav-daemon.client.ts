import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createConnection, type Socket } from 'node:net';
import type { Readable } from 'node:stream';

function unavailable(): never {
  throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_UNAVAILABLE' });
}

@Injectable()
export class ClamAvDaemonClient {
  private configuration(): { host: string; port: number } {
    const host = process.env.MEDIA_CLAMAV_HOST?.trim() || '127.0.0.1';
    const rawPort = process.env.MEDIA_CLAMAV_PORT?.trim() || '3310';
    const port = Number(rawPort);
    if (
      !host ||
      /[\u0000-\u001f\u007f]/.test(host) ||
      !/^\d{1,5}$/.test(rawPort) ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    )
      unavailable();
    return { host, port };
  }

  private connect(): Promise<Socket> {
    const config = this.configuration();
    return new Promise((resolve, reject) => {
      const socket = createConnection(config);
      socket.setTimeout(30_000);
      const fail = () => {
        socket.destroy();
        reject(new ServiceUnavailableException({ code: 'MEDIA_SCANNER_UNAVAILABLE' }));
      };
      socket.once('error', fail);
      socket.once('timeout', fail);
      socket.once('connect', () => {
        socket.removeListener('error', fail);
        socket.removeListener('timeout', fail);
        resolve(socket);
      });
    });
  }

  private async write(socket: Socket, value: Buffer): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      socket.write(value, (error) => (error ? reject(error) : resolve()));
    });
  }

  private async response(socket: Socket, send: () => Promise<void>): Promise<string> {
    return new Promise((resolve, reject) => {
      let buffer = Buffer.alloc(0);
      let settled = false;
      const finish = (error?: Error, value?: string) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        if (error) reject(error);
        else resolve(value ?? '');
      };
      socket.on('data', (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        if (buffer.length > 1024) {
          finish(new Error('MEDIA_SCANNER_INVALID_RESPONSE'));
          return;
        }
        const end = buffer.indexOf(0);
        if (end >= 0) finish(undefined, buffer.subarray(0, end).toString('utf8'));
      });
      socket.once('error', () => finish(new Error('MEDIA_SCANNER_UNAVAILABLE')));
      socket.once('timeout', () => finish(new Error('MEDIA_SCANNER_UNAVAILABLE')));
      socket.once('close', () => {
        if (!settled) finish(new Error('MEDIA_SCANNER_UNAVAILABLE'));
      });
      void send().catch(() => finish(new Error('MEDIA_SCANNER_UNAVAILABLE')));
    });
  }

  async version(): Promise<string> {
    let socket: Socket;
    try {
      socket = await this.connect();
    } catch {
      unavailable();
    }
    let result: string;
    try {
      result = await this.response(socket!, () =>
        this.write(socket!, Buffer.from('zVERSION\0', 'ascii')),
      );
    } catch {
      unavailable();
    }
    const match = /^ClamAV ([^\u0000\r\n]{1,120})$/.exec(result!);
    if (!match) throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_INVALID_RESPONSE' });
    return match[1]!;
  }

  async scan(stream: Readable, maxSizeBytes: number): Promise<'CLEAN' | 'REJECTED'> {
    let socket: Socket;
    try {
      socket = await this.connect();
    } catch {
      unavailable();
    }
    let bytes = 0;
    let result: string;
    try {
      result = await this.response(socket!, async () => {
        await this.write(socket!, Buffer.from('zINSTREAM\0', 'ascii'));
        for await (const value of stream) {
          const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
          if (chunk.length === 0) continue;
          bytes += chunk.length;
          if (bytes > maxSizeBytes) throw new Error('MEDIA_SCANNER_READ_SIZE_EXCEEDED');
          const length = Buffer.allocUnsafe(4);
          length.writeUInt32BE(chunk.length, 0);
          await this.write(socket!, length);
          await this.write(socket!, chunk);
        }
        await this.write(socket!, Buffer.alloc(4));
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'MEDIA_SCANNER_READ_SIZE_EXCEEDED') {
        throw new ServiceUnavailableException({ code: error.message });
      }
      unavailable();
    }
    if (result === 'stream: OK') return 'CLEAN';
    if (/^stream: .{1,500} FOUND$/.test(result!)) return 'REJECTED';
    throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_INVALID_RESPONSE' });
  }
}
