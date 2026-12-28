declare module 'jpeg-js' {
  export interface DecodeOptions {
    useTArray?: boolean;
    maxResolutionInMP?: number;
    maxMemoryUsageInMB?: number;
  }
  export interface DecodedImage {
    width: number;
    height: number;
    data: Uint8Array;
  }
  export interface EncodeOptions {
    quality?: number;
  }
  const jpeg: {
    decode(data: Buffer | Uint8Array, options?: DecodeOptions): DecodedImage;
    encode(
      image: { width: number; height: number; data: Uint8Array },
      quality?: number,
    ): { data: Uint8Array; width: number; height: number };
  };
  export default jpeg;
}
