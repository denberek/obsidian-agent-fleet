import { describe, expect, it } from "vitest";
import {
  MAX_NATIVE_IMAGE_BASE64_BYTES,
  getChatBackendCapabilities,
  prepareNativeImage,
  sniffNativeImageMime,
  toPersistedImageAttachment,
} from "./chatImages";

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values);
}

describe("sniffNativeImageMime", () => {
  it("recognizes supported formats from magic bytes", () => {
    expect(sniffNativeImageMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(sniffNativeImageMime(bytes(0xff, 0xd8, 0xff))).toBe("image/jpeg");
    expect(sniffNativeImageMime(new TextEncoder().encode("GIF89a"))).toBe("image/gif");
    expect(sniffNativeImageMime(new TextEncoder().encode("RIFF1234WEBP"))).toBe("image/webp");
  });

  it("rejects declarations without supported image bytes", () => {
    expect(sniffNativeImageMime(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(sniffNativeImageMime(bytes())).toBeNull();
  });
});

describe("prepareNativeImage", () => {
  it("creates a transient Pi payload and a base64-free persisted projection", () => {
    const source = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3);
    const image = prepareNativeImage(source.buffer, "shot.png", "_fleet/chat-images/shot.png");
    expect(image.mimeType).toBe("image/png");
    expect(Buffer.from(image.data, "base64")).toEqual(Buffer.from(source));
    expect(toPersistedImageAttachment(image)).toEqual({
      kind: "image",
      name: "shot.png",
      vaultPath: "_fleet/chat-images/shot.png",
      mimeType: "image/png",
    });
    expect(JSON.stringify(toPersistedImageAttachment(image))).not.toContain(image.data);
  });

  it("fails clearly when the encoded payload reaches Pi's safe ceiling", () => {
    const rawSize = Math.ceil((MAX_NATIVE_IMAGE_BASE64_BYTES * 3) / 4);
    const source = new Uint8Array(rawSize);
    source.set([0xff, 0xd8, 0xff]);
    expect(() => prepareNativeImage(source.buffer, "huge.jpg", "_fleet/chat-images/huge.jpg"))
      .toThrow(/too large/i);
  });
});

describe("getChatBackendCapabilities", () => {
  it("enables native images only for Pi aliases", () => {
    expect(getChatBackendCapabilities("pi").nativeImages).toBe(true);
    expect(getChatBackendCapabilities("pi-coding-agent").nativeImages).toBe(true);
    expect(getChatBackendCapabilities("claude-code").nativeImages).toBe(false);
    expect(getChatBackendCapabilities("codex").nativeImages).toBe(false);
  });
});
