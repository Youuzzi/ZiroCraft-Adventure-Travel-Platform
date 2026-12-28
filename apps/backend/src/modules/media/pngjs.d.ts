declare module 'pngjs' {
  interface PngReadOptions {
    checkCRC?: boolean;
  }

  interface PngWriteOptions {
    colorType?: number;
    inputColorType?: number;
    deflateLevel?: number;
  }

  interface DecodedPng {
    width: number;
    height: number;
    data: Buffer;
  }

  interface EncodedPng {
    width: number;
    height: number;
    data: Buffer;
  }

  export class PNG {
    static sync: {
      read(data: Buffer | Uint8Array, options?: PngReadOptions): DecodedPng;
      write(
        image: { width: number; height: number; data: Buffer },
        options?: PngWriteOptions,
      ): Buffer;
    };
  }
}
