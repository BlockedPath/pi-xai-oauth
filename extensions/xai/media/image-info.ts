import type { SupportedImageMimeType } from "./types";

export interface ImageInspectionLimits {
  maxPixels: number;
  maxSidePx?: number;
}

export interface InspectedImage {
  mimeType: SupportedImageMimeType;
  width: number;
  height: number;
}

/** Thrown when declared dimensions exceed the caller's decoded-pixel budget. */
export const IMAGE_DECODED_PIXEL_LIMIT_ERROR = "Image exceeds the decoded-pixel limit.";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_START_OF_FRAME_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function validateDimensions(width: number, height: number, limits: ImageInspectionLimits) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    throw new Error("Image dimensions are invalid.");
  }
  if (!Number.isSafeInteger(limits.maxPixels) || limits.maxPixels <= 0) {
    throw new Error("Image pixel budget is invalid.");
  }
  if (width > Math.floor(limits.maxPixels / height)) {
    throw new Error(IMAGE_DECODED_PIXEL_LIMIT_ERROR);
  }
  if (limits.maxSidePx !== undefined && Math.max(width, height) > limits.maxSidePx) {
    throw new Error("Image exceeds the dimension limit.");
  }
}

function inspectPng(bytes: Buffer): InspectedImage | undefined {
  if (bytes.length < 24 || !bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return undefined;
  }
  if (bytes.readUInt32BE(8) !== 13 || bytes.toString("ascii", 12, 16) !== "IHDR") {
    throw new Error("PNG image has an invalid IHDR header.");
  }
  return {
    mimeType: "image/png",
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

function inspectJpeg(bytes: Buffer): InspectedImage | undefined {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined;

  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error("JPEG image contains an invalid marker.");
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];

    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) throw new Error("JPEG image has a truncated segment.");

    const segmentLength = bytes.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      throw new Error("JPEG image has an invalid segment length.");
    }
    if (JPEG_START_OF_FRAME_MARKERS.has(marker)) {
      if (segmentLength < 7) throw new Error("JPEG image has a truncated frame header.");
      return {
        mimeType: "image/jpeg",
        height: bytes.readUInt16BE(offset + 3),
        width: bytes.readUInt16BE(offset + 5),
      };
    }
    offset += segmentLength;
  }
  throw new Error("JPEG image has no supported frame header.");
}

/** Inspect PNG/JPEG bytes and enforce explicit decoded dimension limits. */
export function inspectSupportedImageBytes(
  bytes: Buffer,
  limits: ImageInspectionLimits,
): InspectedImage {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new Error("Image contains no data.");
  const inspected = inspectPng(bytes) ?? inspectJpeg(bytes);
  if (!inspected) throw new Error("Only byte-validated PNG and JPEG images are supported.");
  validateDimensions(inspected.width, inspected.height, limits);
  return inspected;
}

/** Formats accepted only as transient inputs that are transcoded before upload. */
export type TranscodableImageMimeType = "image/webp" | "image/gif";

export interface InspectedTranscodableImage {
  mimeType: TranscodableImageMimeType;
  width: number;
  height: number;
}

/** Bound container walks so hostile chunk/block chains stay linear and small. */
const MAX_TRANSCODABLE_HEADER_STEPS = 256;

function readUInt24LE(bytes: Buffer, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

/** Read the dimensions a VP8 (lossy) or VP8L (lossless) bitstream declares. */
function webpBitstreamDimensions(
  bytes: Buffer,
  fourcc: string,
  payload: number,
  size: number,
): { width: number; height: number } | undefined {
  if (fourcc === "VP8 ") {
    if (size < 10 || bytes[payload + 3] !== 0x9d || bytes[payload + 4] !== 0x01 || bytes[payload + 5] !== 0x2a) {
      throw new Error("WebP image has an invalid VP8 frame header.");
    }
    return {
      width: bytes.readUInt16LE(payload + 6) & 0x3fff,
      height: bytes.readUInt16LE(payload + 8) & 0x3fff,
    };
  }
  if (fourcc === "VP8L") {
    if (size < 5 || bytes[payload] !== 0x2f) throw new Error("WebP image has an invalid VP8L header.");
    const bits = bytes.readUInt32LE(payload + 1);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return undefined;
}

/**
 * Inspect WebP chunks. Extended (VP8X) files declare a canvas separately from
 * their first frame, so both must fit; the decoder allocates from either.
 */
function inspectWebp(bytes: Buffer): Array<{ width: number; height: number }> | undefined {
  if (bytes.length < 12 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") {
    return undefined;
  }
  const dimensions: Array<{ width: number; height: number }> = [];
  let offset = 12;
  for (let step = 0; step < MAX_TRANSCODABLE_HEADER_STEPS && offset + 8 <= bytes.length; step++) {
    const fourcc = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const payload = offset + 8;
    if (payload + size > bytes.length) throw new Error("WebP image has a truncated chunk.");

    const frame = webpBitstreamDimensions(bytes, fourcc, payload, size);
    if (frame) return [...dimensions, frame];
    if (fourcc === "VP8X") {
      if (step !== 0 || size < 10) throw new Error("WebP image has an invalid VP8X header.");
      dimensions.push({ width: readUInt24LE(bytes, payload + 4) + 1, height: readUInt24LE(bytes, payload + 7) + 1 });
    } else if (fourcc === "ANMF") {
      if (dimensions.length === 0 || size < 16) throw new Error("WebP image has an invalid animation frame.");
      return [...dimensions, { width: readUInt24LE(bytes, payload + 6) + 1, height: readUInt24LE(bytes, payload + 9) + 1 }];
    } else if (step === 0) {
      throw new Error("WebP image has no supported first chunk.");
    }
    offset = payload + size + (size & 1);
  }
  throw new Error("WebP image has no supported image frame.");
}

/**
 * Inspect a GIF logical screen and its first image descriptor. A frame may
 * extend past the logical screen, so the union of both must fit.
 */
function inspectGif(bytes: Buffer): Array<{ width: number; height: number }> | undefined {
  const signature = bytes.toString("ascii", 0, 6);
  if (bytes.length < 13 || (signature !== "GIF87a" && signature !== "GIF89a")) return undefined;
  const screen = { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  const packed = bytes[10];
  let offset = 13 + (packed & 0x80 ? 3 * (1 << ((packed & 0x07) + 1)) : 0);
  for (let step = 0; step < MAX_TRANSCODABLE_HEADER_STEPS && offset < bytes.length; step++) {
    const introducer = bytes[offset];
    if (introducer === 0x2c) {
      if (offset + 10 > bytes.length) throw new Error("GIF image has a truncated image descriptor.");
      const left = bytes.readUInt16LE(offset + 1);
      const top = bytes.readUInt16LE(offset + 3);
      const width = bytes.readUInt16LE(offset + 5);
      const height = bytes.readUInt16LE(offset + 7);
      if (width === 0 || height === 0) throw new Error("GIF image has an empty first frame.");
      return [screen, { width: Math.max(screen.width, left + width), height: Math.max(screen.height, top + height) }];
    }
    if (introducer !== 0x21 || offset + 2 > bytes.length) break;
    // Extension: label byte, then data sub-blocks terminated by a zero length.
    // Each sub-block advances at least one byte, so the walk is bounded by the
    // already size-capped input; large comment/XMP/ICC extensions stay valid.
    offset += 2;
    while (offset < bytes.length && bytes[offset] !== 0) offset += bytes[offset] + 1;
    offset += 1;
  }
  throw new Error("GIF image has no supported image frame.");
}

/**
 * Inspect WebP/GIF bytes and enforce decoded dimension limits before any
 * decoder runs. Leading bytes must match the declared MIME type.
 */
export function inspectTranscodableImageBytes(
  bytes: Buffer,
  declaredMimeType: TranscodableImageMimeType,
  limits: ImageInspectionLimits,
): InspectedTranscodableImage {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new Error("Image contains no data.");
  const dimensions = declaredMimeType === "image/webp" ? inspectWebp(bytes) : inspectGif(bytes);
  if (!dimensions) throw new Error("Image bytes do not match the declared WebP or GIF type.");
  for (const { width, height } of dimensions) validateDimensions(width, height, limits);
  const first = dimensions[dimensions.length - 1];
  return { mimeType: declaredMimeType, width: first.width, height: first.height };
}
