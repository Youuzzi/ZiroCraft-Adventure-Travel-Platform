import { createServer } from 'node:net';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClamAvDaemonClient } from '../../../../src/modules/media/clamav-daemon.client.js';

let server: ReturnType<typeof createServer> | undefined;
let port: number | undefined;

async function listen(handler: (socket: import('node:net').Socket) => void) {
  server = createServer(handler);
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  port = (server.address() as import('node:net').AddressInfo).port;
  vi.stubEnv('MEDIA_CLAMAV_HOST', '127.0.0.1');
  vi.stubEnv('MEDIA_CLAMAV_PORT', String(port));
}

afterEach(async () => {
  vi.unstubAllEnvs();
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  server = undefined;
  port = undefined;
});

describe('ClamAvDaemonClient', () => {
  it('uses INSTREAM framing and recognizes a clean response', async () => {
    let received = Buffer.alloc(0);
    await listen((socket) => {
      socket.on('data', (chunk) => {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        received = Buffer.concat([received, bytes]);
        if (received.includes(Buffer.alloc(4))) socket.write('stream: OK\0');
      });
    });
    const client = new ClamAvDaemonClient();
    const result = await client.scan(Readable.from([Buffer.from('abc')]), 10);
    expect(result).toBe('CLEAN');
    expect(received.subarray(0, 10).toString('ascii')).toBe('zINSTREAM\0');
    expect(received.readUInt32BE(10)).toBe(3);
    expect(received.subarray(14, 17).toString()).toBe('abc');
  });

  it('recognizes an infected stream without treating it as clean', async () => {
    await listen((socket) =>
      socket.on('data', (chunk) => {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        if (bytes.includes(Buffer.alloc(4))) socket.write('stream: Eicar-Test-Signature FOUND\0');
      }),
    );
    const client = new ClamAvDaemonClient();
    await expect(client.scan(Readable.from([Buffer.from('test')]), 10)).resolves.toBe('REJECTED');
  });

  it('fails closed when the daemon is unavailable', async () => {
    vi.stubEnv('MEDIA_CLAMAV_HOST', '127.0.0.1');
    vi.stubEnv('MEDIA_CLAMAV_PORT', '1');
    const client = new ClamAvDaemonClient();
    await expect(client.scan(Readable.from([Buffer.from('test')]), 10)).rejects.toMatchObject({
      response: { code: 'MEDIA_SCANNER_UNAVAILABLE' },
    });
  });
});
