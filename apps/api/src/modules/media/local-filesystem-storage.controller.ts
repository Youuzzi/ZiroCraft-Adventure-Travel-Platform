import {
  Controller, Get, Header, HttpCode, Param, Put, Req, StreamableFile,
} from '@nestjs/common';
import type { Request } from 'express';
import { LocalFilesystemStorageAdapter } from './local-filesystem-storage.adapter.js';

@Controller('internal/media-storage')
export class LocalFilesystemStorageController {
  constructor(private readonly storage: LocalFilesystemStorageAdapter) {}

  @Put('uploads/:token')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Referrer-Policy', 'no-referrer')
  async upload(@Param('token') token: string, @Req() request: Request): Promise<void> {
    await this.storage.upload(
      token, request, request.headers['content-type'], request.headers['content-length'],
    );
  }

  @Get('reads/:token')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Referrer-Policy', 'no-referrer')
  async read(@Param('token') token: string): Promise<StreamableFile> {
    const result = await this.storage.readWithToken(token);
    return new StreamableFile(result.body, {
      type: result.mimeType, length: result.sizeBytes,
      disposition: 'inline',
    });
  }
}
