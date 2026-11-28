import { describe, expect, it } from "vitest";
import { MEDIA_MAX_DATA_URL_CHARS, MEDIA_MAX_SOURCE_PIXELS } from "../../extensions/xai/media/constants";
import { decodeStrictBase64, parseBoundedImageDataUrl } from "../../extensions/xai/media/data-url";
import { inspectSupportedImageBytes, inspectTranscodableImageBytes } from "../../extensions/xai/media/image-info";
import {
  gifHeaderBytes,
  jpegHeaderBytes,
  pngHeaderBytes,
  tinyPngBytes,
  webpAnmfChunk,
  webpHeaderBytes,
  webpRawChunk,
  webpVp8Chunk,
  webpVp8lChunk,
  webpVp8xChunk,
} from "../fixtures/images";

describe("bounded media byte primitives", () => {
  it("inspects PNG and JPEG dimensions from bytes", () => {
    expect(inspectSupportedImageBytes(pngHeaderBytes(640, 480), { maxPixels: 1_000_000 })).toEqual({
      mimeType: "image/png",
      width: 640,
      height: 480,
    });
    expect(inspectSupportedImageBytes(jpegHeaderBytes(320, 240), { maxPixels: 1_000_000 })).toEqual({
      mimeType: "image/jpeg",
      width: 320,
      height: 240,
    });
  });

  it("rejects unsupported, malformed, zero-sized, pixel-bomb, and side-bomb headers", () => {
    expect(() => inspectSupportedImageBytes(Buffer.from("GIF89a"), { maxPixels: 100 })).toThrow(/PNG and JPEG/);
    expect(() => inspectSupportedImageBytes(pngHeaderBytes(0, 1), { maxPixels: 100 })).toThrow(/dimensions/);
    expect(() => inspectSupportedImageBytes(pngHeaderBytes(4000, 4000), { maxPixels: MEDIA_MAX_SOURCE_PIXELS })).toThrow(/pixel/);
    expect(() => inspectSupportedImageBytes(pngHeaderBytes(100, 2), { maxPixels: 1_000, maxSidePx: 99 })).toThrow(/dimension/);
    expect(() => inspectSupportedImageBytes(Buffer.from([0xff, 0xd8, 0xff, 0xda]), { maxPixels: 100 })).toThrow(/frame/);
  });

  it("accepts only canonical standard base64", () => {
    expect(decodeStrictBase64("YWJj", 8, 3).toString()).toBe("abc");
    for (const value of ["YWJj\n", "YWJj_", "YQ=", "YQ===", ""]) {
      expect(() => decodeStrictBase64(value, 20, 20)).toThrow();
    }
    expect(() => decodeStrictBase64("YWJj", 3, 3)).toThrow(/encoded/);
    expect(() => decodeStrictBase64("YWJj", 8, 2)).toThrow(/decoded/);
  });

  it("parses strict byte-matched PNG data URLs", () => {
    const bytes = tinyPngBytes();
    const result = parseBoundedImageDataUrl(`data:image/png;base64,${bytes.toString("base64")}`);
    expect(result).toMatchObject({ mimeType: "image/png", width: 1, height: 1, source: "data-url" });
    expect(result.bytes).toEqual(bytes);
  });

  it("rejects MIME mismatch, parameters, whitespace, aliases, malformed data, and encoded overflow", () => {
    const base64 = tinyPngBytes().toString("base64");
    for (const value of [
      `data:image/jpeg;base64,${base64}`,
      `data:image/png;charset=utf-8;base64,${base64}`,
      `data:image/png;base64,${base64}\n`,
      `data:image/jpg;base64,${base64}`,
      "data:image/png;base64,%%%%",
      `data:image/png;base64,${"A".repeat(MEDIA_MAX_DATA_URL_CHARS + 1)}`,
    ]) {
      expect(() => parseBoundedImageDataUrl(value)).toThrow();
    }
  });
});

describe("WebP and GIF header inspection before transcoding", () => {
  const limits = { maxPixels: MEDIA_MAX_SOURCE_PIXELS };
  const webp = (base64: string) => Buffer.from(base64, "base64");
  // Real 8x8 encoder output: cwebp lossy (VP8), cwebp -lossless (VP8L), cwebp with alpha (VP8X + ALPH + VP8), sips GIF.
  const realLossy = webp("UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoIAAgAAgA0JaACdLoB+AADsAD+8MQL/yC5YXXI1/8gP+QH/ID/+PIAAAA=");
  const realLossless = webp("UklGRhwAAABXRUJQVlA4TA8AAAAvB8ABAAcQ5Y/+ByKi/wEA");
  const realExtended = webp(
    "UklGRmIAAABXRUJQVlA4WAoAAAAQAAAABwAABwAAQUxQSAwAAAABD/Ct/4iI0IeI/gdWUDggMAAAANABAJ0BKggACAABQCYloAJ0ugH4AAOwAP7y63/82BXNc+/3/9Lg/S4P0uD/0pAAAA==",
  );
  const realGif = webp("R0lGODdhCAAIAJEAAAAAAP8AAP///wAAACwAAAAACAAIAAACB4yPqcvtXQAAOw==");

  it("reads dimensions from real lossy, lossless, extended, and GIF files", () => {
    for (const bytes of [realLossy, realLossless, realExtended]) {
      expect(inspectTranscodableImageBytes(bytes, "image/webp", limits)).toEqual({ mimeType: "image/webp", width: 8, height: 8 });
    }
    expect(inspectTranscodableImageBytes(realGif, "image/gif", limits)).toEqual({ mimeType: "image/gif", width: 8, height: 8 });
  });

  it("reads each WebP chunk layout and skips metadata chunks", () => {
    expect(inspectTranscodableImageBytes(webpHeaderBytes(webpVp8Chunk(317, 211)), "image/webp", limits)).toMatchObject({ width: 317, height: 211 });
    expect(inspectTranscodableImageBytes(webpHeaderBytes(webpVp8lChunk(16383, 3)), "image/webp", limits)).toMatchObject({ width: 16383, height: 3 });
    expect(
      inspectTranscodableImageBytes(
        webpHeaderBytes(webpVp8xChunk(640, 480), webpRawChunk("ICCP", Buffer.alloc(3)), webpRawChunk("ALPH", Buffer.alloc(2)), webpVp8Chunk(640, 480)),
        "image/webp",
        limits,
      ),
    ).toMatchObject({ width: 640, height: 480 });
    expect(
      inspectTranscodableImageBytes(webpHeaderBytes(webpVp8xChunk(400, 300), webpRawChunk("ANIM", Buffer.alloc(6)), webpAnmfChunk(200, 100)), "image/webp", limits),
    ).toMatchObject({ width: 200, height: 100 });
  });

  it("rejects WebP canvases or first frames above the decoded-pixel limit", () => {
    expect(() => inspectTranscodableImageBytes(webpHeaderBytes(webpVp8Chunk(16383, 16383)), "image/webp", limits)).toThrow(/decoded-pixel/);
    // A small VP8X canvas cannot hide a huge bitstream, and vice versa.
    expect(() =>
      inspectTranscodableImageBytes(webpHeaderBytes(webpVp8xChunk(16, 16), webpVp8lChunk(16383, 16383)), "image/webp", limits),
    ).toThrow(/decoded-pixel/);
    expect(() =>
      inspectTranscodableImageBytes(webpHeaderBytes(webpVp8xChunk(16_000_000, 16), webpVp8Chunk(16, 16)), "image/webp", limits),
    ).toThrow(/decoded-pixel/);
    expect(() =>
      inspectTranscodableImageBytes(webpHeaderBytes(webpVp8xChunk(16, 16), webpRawChunk("ANIM", Buffer.alloc(6)), webpAnmfChunk(9000, 9000)), "image/webp", limits),
    ).toThrow(/decoded-pixel/);
  });

  it("checks the GIF logical screen together with its first frame", () => {
    expect(inspectTranscodableImageBytes(gifHeaderBytes({ width: 320, height: 200 }, undefined, { globalColorTable: true }), "image/gif", limits)).toMatchObject({
      width: 320,
      height: 200,
    });
    expect(() => inspectTranscodableImageBytes(gifHeaderBytes({ width: 65535, height: 65535 }), "image/gif", limits)).toThrow(/decoded-pixel/);
    // A frame offset past a tiny logical screen still counts toward decoded size.
    expect(() =>
      inspectTranscodableImageBytes(gifHeaderBytes({ width: 1, height: 1 }, { left: 60000, top: 60000, width: 10, height: 10 }), "image/gif", limits),
    ).toThrow(/decoded-pixel/);
  });

  it("walks large GIF extensions instead of capping their sub-block count", () => {
    // A 5000-sub-block comment (like an Adobe XMP packet) before the first frame still decodes in Photon.
    const gif89 = Buffer.from(realGif);
    gif89.write("GIF89a", 0, "ascii");
    const comment = Buffer.concat([Buffer.from([0x21, 0xfe]), ...Array.from({ length: 5000 }, () => Buffer.from([0x01, 0x41])), Buffer.from([0x00])]);
    const spliced = Buffer.concat([gif89.subarray(0, 25), comment, gif89.subarray(25)]);
    expect(inspectTranscodableImageBytes(spliced, "image/gif", limits)).toEqual({ mimeType: "image/gif", width: 8, height: 8 });
  });

  it("rejects mislabelled, truncated, and malformed containers before decoding", () => {
    const cases: Array<[Buffer, "image/webp" | "image/gif", RegExp]> = [
      [Buffer.alloc(0), "image/webp", /no data/],
      [tinyPngBytes(), "image/webp", /declared WebP or GIF/],
      [realLossy, "image/gif", /declared WebP or GIF/],
      [realGif, "image/webp", /declared WebP or GIF/],
      [webpHeaderBytes(webpRawChunk("EXIF", Buffer.alloc(4))), "image/webp", /first chunk/],
      [webpHeaderBytes(webpRawChunk("VP8 ", Buffer.alloc(10))), "image/webp", /VP8 frame/],
      [webpHeaderBytes(webpRawChunk("VP8L", Buffer.alloc(5))), "image/webp", /VP8L/],
      [webpHeaderBytes(webpVp8xChunk(8, 8), webpVp8xChunk(8, 8)), "image/webp", /VP8X/],
      [webpHeaderBytes(webpVp8xChunk(8, 8), webpRawChunk("XMP ", Buffer.alloc(2))), "image/webp", /no supported image frame/],
      [webpHeaderBytes(webpAnmfChunk(8, 8)), "image/webp", /animation frame/],
      [webpHeaderBytes(webpVp8Chunk(8, 8)).subarray(0, 24), "image/webp", /truncated chunk/],
      [gifHeaderBytes({ width: 8, height: 8 }, null), "image/gif", /no supported image frame/],
      [gifHeaderBytes({ width: 8, height: 8 }, { width: 0, height: 8 }), "image/gif", /empty first frame/],
      [gifHeaderBytes({ width: 8, height: 8 }).subarray(0, 26), "image/gif", /truncated image descriptor/],
    ];
    for (const [bytes, mimeType, error] of cases) {
      expect(() => inspectTranscodableImageBytes(bytes, mimeType, limits), error.source).toThrow(error);
    }
  });
});
