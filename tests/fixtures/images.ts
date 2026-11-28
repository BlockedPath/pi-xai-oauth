import { deflateSync } from "node:zlib";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, "ascii");
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length, 0);
  typeBytes.copy(header, 4);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([header, data, checksum]);
}

/** Return a fully decodable 1x1 PNG fixture. */
export function tinyPngBytes(): Buffer {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
}

/** Return a header-only PNG fixture for byte/dimension parser tests. */
export function pngHeaderBytes(width: number, height: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([PNG_SIGNATURE, pngChunk("IHDR", header)]);
}

/** Return a header-only baseline JPEG fixture for byte/dimension parser tests. */
export function jpegHeaderBytes(width: number, height: number): Buffer {
  const frame = Buffer.alloc(17);
  frame.writeUInt16BE(17, 0);
  frame[2] = 8;
  frame.writeUInt16BE(height, 3);
  frame.writeUInt16BE(width, 5);
  frame[7] = 3;
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0]), frame, Buffer.from([0xff, 0xd9])]);
}

/** Return a deterministic high-entropy RGB PNG that exercises real compression. */
export function noisePngBytes(width: number, height: number): Buffer {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  let state = 0x12345678;
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 3 + 1);
    rows[rowStart] = 0;
    for (let x = 0; x < width * 3; x += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      rows[rowStart + 1 + x] = state >>> 24;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(rows, { level: 0 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function riffChunk(fourcc: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.write(fourcc, 0, "ascii");
  header.writeUInt32LE(payload.length, 4);
  return Buffer.concat([header, payload, Buffer.alloc(payload.length & 1)]);
}

function webpFile(chunks: Buffer[]): Buffer {
  const body = Buffer.concat([Buffer.from("WEBP", "ascii"), ...chunks]);
  const header = Buffer.alloc(8);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

function uint24LE(value: number): Buffer {
  return Buffer.from([value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff]);
}

/** Return a header-only lossy VP8 chunk declaring the given frame size. */
export function webpVp8Chunk(width: number, height: number): Buffer {
  const payload = Buffer.alloc(10);
  payload.set([0x9d, 0x01, 0x2a], 3);
  payload.writeUInt16LE(width & 0x3fff, 6);
  payload.writeUInt16LE(height & 0x3fff, 8);
  return riffChunk("VP8 ", payload);
}

/** Return a header-only lossless VP8L chunk declaring the given frame size. */
export function webpVp8lChunk(width: number, height: number): Buffer {
  const payload = Buffer.alloc(5);
  payload[0] = 0x2f;
  payload.writeUInt32LE(((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14), 1);
  return riffChunk("VP8L", payload);
}

/** Return a header-only extended VP8X chunk declaring the given canvas size. */
export function webpVp8xChunk(width: number, height: number): Buffer {
  return riffChunk("VP8X", Buffer.concat([Buffer.alloc(4), uint24LE(width - 1), uint24LE(height - 1)]));
}

/** Return a header-only ANMF animation frame chunk declaring the given frame size. */
export function webpAnmfChunk(width: number, height: number): Buffer {
  return riffChunk("ANMF", Buffer.concat([Buffer.alloc(6), uint24LE(width - 1), uint24LE(height - 1), Buffer.alloc(4)]));
}

/** Return an arbitrary RIFF chunk, for metadata and malformed-container tests. */
export function webpRawChunk(fourcc: string, payload: Buffer = Buffer.alloc(0)): Buffer {
  return riffChunk(fourcc, payload);
}

/** Return a header-only WebP container wrapping the given chunks. */
export function webpHeaderBytes(...chunks: Buffer[]): Buffer {
  return webpFile(chunks);
}

/**
 * Return a header-only GIF declaring a logical screen and, unless `frame` is
 * null, one image descriptor preceded by a graphic-control extension.
 */
export function gifHeaderBytes(
  screen: { width: number; height: number },
  frame: { left?: number; top?: number; width: number; height: number } | null = screen,
  options: { globalColorTable?: boolean } = {},
): Buffer {
  const logicalScreen = Buffer.alloc(7);
  logicalScreen.writeUInt16LE(screen.width, 0);
  logicalScreen.writeUInt16LE(screen.height, 2);
  logicalScreen[4] = options.globalColorTable ? 0x80 : 0;
  const parts = [Buffer.from("GIF89a", "ascii"), logicalScreen];
  if (options.globalColorTable) parts.push(Buffer.alloc(6));
  parts.push(Buffer.from([0x21, 0xf9, 0x04, 0, 0, 0, 0, 0x00]));
  if (frame) {
    const descriptor = Buffer.alloc(10);
    descriptor[0] = 0x2c;
    descriptor.writeUInt16LE(frame.left ?? 0, 1);
    descriptor.writeUInt16LE(frame.top ?? 0, 3);
    descriptor.writeUInt16LE(frame.width, 5);
    descriptor.writeUInt16LE(frame.height, 7);
    parts.push(descriptor);
  }
  parts.push(Buffer.from([0x3b]));
  return Buffer.concat(parts);
}
