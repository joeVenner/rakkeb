/**
 * JPEG snapshot checks. The phone sends one base64 JPEG per request; we decode it
 * once to read its real size, because SAM boxes come back in source pixels and the
 * 1024 px cap is part of the latency and cost budget.
 */

export const MAX_IMAGE_SIDE = 1024;
/** About 1.5 MB of JPEG; a 1024 px phone snapshot is usually 100–300 KB. */
export const MAX_IMAGE_BASE64_CHARS = 2_000_000;

export interface JpegInfo {
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
}

export type ImageCheck = { readonly ok: true; readonly info: JpegInfo } | { readonly ok: false; readonly reason: string };

const DATA_URL_PREFIX = /^data:image\/jpeg;base64,/;

/** Removes an optional `data:image/jpeg;base64,` prefix. */
export function stripDataUrl(value: string): string {
  return value.replace(DATA_URL_PREFIX, "");
}

/** Builds the data URL the Meta Responses API takes as `image_url`. */
export function toDataUrl(base64: string): string {
  return `data:image/jpeg;base64,${base64}`;
}

function decodeBase64(base64: string): Uint8Array | null {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    // atob throws InvalidCharacterError on malformed input; the caller reports it.
    return null;
  }
}

/** Start-of-frame markers carry the image size. C4 (DHT), C8 (JPG) and CC (DAC) are not frames. */
function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/** Reads width and height from the first SOF segment, or null when the stream is not a JPEG. */
export function readJpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xff) {
      offset += 1; // fill byte
      continue;
    }
    const length = ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    if (isStartOfFrame(marker)) {
      const height = ((bytes[offset + 5] ?? 0) << 8) | (bytes[offset + 6] ?? 0);
      const width = ((bytes[offset + 7] ?? 0) << 8) | (bytes[offset + 8] ?? 0);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (length < 2) return null;
    offset += 2 + length;
  }
  return null;
}

/** Validates a base64 JPEG: decodable, a real JPEG, longest side at most MAX_IMAGE_SIDE. */
export function checkJpeg(base64: string): ImageCheck {
  const bytes = decodeBase64(base64);
  if (bytes === null) return { ok: false, reason: "image is not valid base64" };
  const size = readJpegSize(bytes);
  if (size === null) return { ok: false, reason: "image is not a JPEG" };
  // The size header alone can be faked; a complete JPEG also ends with EOI (FF D9).
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return { ok: false, reason: "image is not a complete JPEG" };
  if (Math.max(size.width, size.height) > MAX_IMAGE_SIDE) {
    return { ok: false, reason: `image is ${size.width}x${size.height}; the longest side must be at most ${MAX_IMAGE_SIDE} px` };
  }
  return { ok: true, info: { ...size, bytes: bytes.length } };
}
