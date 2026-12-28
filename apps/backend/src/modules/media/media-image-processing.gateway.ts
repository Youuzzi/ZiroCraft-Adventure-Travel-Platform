import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { MediaStorageGateway } from './media-storage.gateway.js';

export interface SafeImageVariant {
  profile: 'PUBLIC_THUMBNAIL' | 'PUBLIC_DISPLAY';
  storageKey: string;
  objectVersion: string;
  mimeType: 'image/png';
  sizeBytes: number;
  checksumSha256: string;
  width: number;
  height: number;
}
export interface InspectedSafeImage {
  sourceObjectVersion: string;
  sourceChecksumSha256: string;
  detectedMimeType: 'image/jpeg' | 'image/png';
  width: number;
  height: number;
  totalPixels: number;
  exifStripped: true;
  orientationNormalized: true;
  variants: SafeImageVariant[];
}
interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const MAX_DIMENSION = 12_000;

function invalid(code = 'MEDIA_IMAGE_PROCESSING_INVALID_IMAGE'): never {
  throw new ServiceUnavailableException({ code });
}
function dimensions(buffer: Buffer, mime: string): { width: number; height: number } {
  if (mime === 'image/png') {
    if (buffer.length < 24 || buffer.toString('ascii', 12, 16) !== 'IHDR') return invalid();
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  let offset = 2;
  while (offset + 4 < buffer.length) {
    if (buffer[offset] !== 0xff) return invalid();
    const marker = buffer[offset + 1]!;
    offset += 2;
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) return invalid();
    if (
      [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(
        marker,
      )
    ) {
      if (length < 7) return invalid();
      return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) };
    }
    offset += length;
  }
  return invalid();
}
function jpegOrientation(buffer: Buffer): number {
  let offset = 2;
  while (offset + 4 < buffer.length && buffer[offset] === 0xff) {
    const marker = buffer[offset + 1]!;
    offset += 2;
    if (marker === 0xda || marker === 0xd9) break;
    if (offset + 2 > buffer.length) break;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) break;
    if (
      marker === 0xe1 &&
      length >= 14 &&
      buffer.toString('ascii', offset + 2, offset + 8) === 'Exif\0\0'
    ) {
      const tiff = offset + 8;
      const little = buffer.toString('ascii', tiff, tiff + 2) === 'II';
      const u16 = (p: number) => (little ? buffer.readUInt16LE(p) : buffer.readUInt16BE(p));
      const u32 = (p: number) => (little ? buffer.readUInt32LE(p) : buffer.readUInt32BE(p));
      if ((!little && buffer.toString('ascii', tiff, tiff + 2) !== 'MM') || u16(tiff + 2) !== 42)
        return 1;
      const ifd = tiff + u32(tiff + 4);
      if (ifd + 2 > offset + length) return 1;
      const count = u16(ifd);
      for (let i = 0; i < count; i++) {
        const entry = ifd + 2 + i * 12;
        if (entry + 12 > offset + length) return 1;
        if (u16(entry) === 0x0112 && u16(entry + 2) === 3 && u32(entry + 4) >= 1) {
          const value = u16(entry + 8);
          return value >= 1 && value <= 8 ? value : 1;
        }
      }
    }
    offset += length;
  }
  return 1;
}
function orientedSize(width: number, height: number, orientation: number) {
  return orientation >= 5 && orientation <= 8
    ? { width: height, height: width }
    : { width, height };
}
function sourcePoint(x: number, y: number, width: number, height: number, orientation: number) {
  switch (orientation) {
    case 2:
      return { x: width - 1 - x, y };
    case 3:
      return { x: width - 1 - x, y: height - 1 - y };
    case 4:
      return { x, y: height - 1 - y };
    case 5:
      return { x: y, y: x };
    case 6:
      return { x: y, y: height - 1 - x };
    case 7:
      return { x: width - 1 - y, y: height - 1 - x };
    case 8:
      return { x: width - 1 - y, y: x };
    default:
      return { x, y };
  }
}
function resize(source: Pixels, orientation: number, maxSide: number): Pixels {
  const size = orientedSize(source.width, source.height, orientation);
  const scale = Math.min(1, maxSide / Math.max(size.width, size.height));
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ox = Math.min(size.width - 1, Math.floor(((x + 0.5) * size.width) / width));
      const oy = Math.min(size.height - 1, Math.floor(((y + 0.5) * size.height) / height));
      const point = sourcePoint(ox, oy, source.width, source.height, orientation);
      const from = (point.y * source.width + point.x) * 4;
      const to = (y * width + x) * 4;
      data[to] = source.data[from]!;
      data[to + 1] = source.data[from + 1]!;
      data[to + 2] = source.data[from + 2]!;
      data[to + 3] = source.data[from + 3]!;
    }
  }
  return { width, height, data };
}
function decode(buffer: Buffer, mime: string): { pixels: Pixels; orientation: number } {
  const size = dimensions(buffer, mime);
  if (
    !Number.isSafeInteger(size.width) ||
    !Number.isSafeInteger(size.height) ||
    size.width < 1 ||
    size.height < 1 ||
    size.width > MAX_DIMENSION ||
    size.height > MAX_DIMENSION ||
    size.width * size.height > MAX_PIXELS
  )
    invalid('MEDIA_IMAGE_PROCESSING_PIXEL_LIMIT_EXCEEDED');
  try {
    if (mime === 'image/jpeg') {
      const orientation = jpegOrientation(buffer);
      const decoded = jpeg.decode(buffer, {
        useTArray: true,
        maxResolutionInMP: 40,
        maxMemoryUsageInMB: 256,
      });
      if (decoded.width !== size.width || decoded.height !== size.height) return invalid();
      return {
        pixels: { width: decoded.width, height: decoded.height, data: decoded.data },
        orientation,
      };
    }
    const decoded = PNG.sync.read(buffer, { checkCRC: true });
    if (decoded.width !== size.width || decoded.height !== size.height) return invalid();
    return {
      pixels: { width: decoded.width, height: decoded.height, data: decoded.data },
      orientation: 1,
    };
  } catch {
    return invalid();
  }
}
function encode(pixels: Pixels): Buffer {
  try {
    return PNG.sync.write(
      { width: pixels.width, height: pixels.height, data: Buffer.from(pixels.data) },
      { colorType: 6, inputColorType: 6, deflateLevel: 6 },
    );
  } catch {
    return invalid();
  }
}

@Injectable()
export class MediaImageProcessingGateway {
  constructor(private readonly storage: MediaStorageGateway) {}

  async inspectAndCreateSafeVariants(input: {
    storageKey: string;
    objectVersion: string;
    expectedMimeType: string;
    expectedSizeBytes: number;
    expectedChecksumSha256: string;
  }): Promise<InspectedSafeImage> {
    if (
      !input.storageKey.startsWith('private/quarantine/') ||
      !input.objectVersion?.trim() ||
      input.objectVersion.length > 500 ||
      !['image/jpeg', 'image/png'].includes(input.expectedMimeType) ||
      !Number.isSafeInteger(input.expectedSizeBytes) ||
      input.expectedSizeBytes < 1 ||
      input.expectedSizeBytes > MAX_BYTES ||
      !/^[a-f0-9]{64}$/i.test(input.expectedChecksumSha256)
    )
      invalid('MEDIA_IMAGE_PROCESSING_INVALID_REQUEST');

    const source = await this.storage.streamQuarantinedObject({
      storageKey: input.storageKey,
      objectVersion: input.objectVersion,
      maxSizeBytes: MAX_BYTES,
    });
    if (
      source.mimeType !== input.expectedMimeType ||
      source.sizeBytes !== input.expectedSizeBytes ||
      source.checksumSha256 !== input.expectedChecksumSha256
    )
      invalid('MEDIA_IMAGE_PROCESSING_SOURCE_MISMATCH');
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of source.body) {
      const part = Buffer.from(chunk);
      total += part.length;
      if (total > MAX_BYTES) invalid('MEDIA_IMAGE_PROCESSING_INPUT_TOO_LARGE');
      chunks.push(part);
    }
    const bytes = Buffer.concat(chunks, total);
    const checksum = createHash('sha256').update(bytes).digest('hex');
    if (total !== input.expectedSizeBytes || checksum !== input.expectedChecksumSha256) {
      invalid('MEDIA_IMAGE_PROCESSING_SOURCE_MISMATCH');
    }

    const decoded = decode(bytes, input.expectedMimeType);
    const oriented = orientedSize(decoded.pixels.width, decoded.pixels.height, decoded.orientation);
    const variants: SafeImageVariant[] = [];
    const asset = input.storageKey.split('/').at(-1);
    if (!asset || !/^[a-zA-Z0-9._-]{1,160}$/.test(asset))
      invalid('MEDIA_IMAGE_PROCESSING_INVALID_REQUEST');
    for (const profile of [
      { name: 'PUBLIC_THUMBNAIL' as const, maxSide: 480 },
      { name: 'PUBLIC_DISPLAY' as const, maxSide: 1280 },
    ]) {
      const pixels = resize(decoded.pixels, decoded.orientation, profile.maxSide);
      const body = encode(pixels);
      const storageKey =
        'private/derived/' +
        asset +
        '/' +
        profile.name.toLowerCase() +
        '-' +
        checksum.slice(0, 16) +
        '.png';
      const stored = await this.storage.writeDerivedObject({ storageKey, body });
      variants.push({
        profile: profile.name,
        storageKey,
        objectVersion: stored.objectVersion,
        mimeType: 'image/png',
        sizeBytes: stored.sizeBytes,
        checksumSha256: stored.checksumSha256,
        width: pixels.width,
        height: pixels.height,
      });
    }
    return {
      sourceObjectVersion: input.objectVersion,
      sourceChecksumSha256: checksum,
      detectedMimeType: input.expectedMimeType as 'image/jpeg' | 'image/png',
      width: oriented.width,
      height: oriented.height,
      totalPixels: oriented.width * oriented.height,
      exifStripped: true,
      orientationNormalized: true,
      variants,
    };
  }
}
