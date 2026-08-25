import { normalizeAdapter } from "../adapters";

/** Raster formats accepted by Pi RPC and the providers Agent Fleet supports. */
export type NativeImageMimeType =
  | "image/png"
  | "image/jpeg"
  | "image/gif"
  | "image/webp";

/** Pi follows Anthropic's inline-image ceiling. Keep encoded JSON payloads
 * below 4.5 MiB to leave headroom under the provider's 5 MiB limit. */
export const MAX_NATIVE_IMAGE_BASE64_BYTES = 4.5 * 1024 * 1024;

/** Transient image payload carried with a chat turn. `data` is deliberately
 * excluded from persisted chat state and must never be logged. */
export interface NativeImageAttachment {
  displayName: string;
  /** Vault-relative path used for durable metadata and recovery. */
  vaultPath: string;
  mimeType: NativeImageMimeType;
  /** Raw base64, without a data-URL prefix. Transient only. */
  data: string;
}

/** Safe subset stored with the user message. */
export interface PersistedImageAttachment {
  kind: "image";
  name: string;
  vaultPath: string;
  mimeType: NativeImageMimeType;
}

export interface ChatBackendCapabilities {
  nativeImages: boolean;
  imageMimeTypes: readonly NativeImageMimeType[];
  maxImageBase64Bytes?: number;
}

const NATIVE_IMAGE_MIME_TYPES: readonly NativeImageMimeType[] = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
];

const NO_NATIVE_IMAGES: ChatBackendCapabilities = {
  nativeImages: false,
  imageMimeTypes: [],
};

const PI_CAPABILITIES: ChatBackendCapabilities = {
  nativeImages: true,
  imageMimeTypes: NATIVE_IMAGE_MIME_TYPES,
  maxImageBase64Bytes: MAX_NATIVE_IMAGE_BASE64_BYTES,
};

/** Single backend capability boundary for all chat producers. */
export function getChatBackendCapabilities(adapter: string | undefined): ChatBackendCapabilities {
  return normalizeAdapter(adapter) === "pi" ? PI_CAPABILITIES : NO_NATIVE_IMAGES;
}

/** Detect the actual raster format from file bytes rather than trusting a
 * browser/transport MIME declaration or filename extension. */
export function sniffNativeImageMime(bytes: Uint8Array): NativeImageMimeType | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 6) {
    const signature = String.fromCharCode(...bytes.subarray(0, 6));
    if (signature === "GIF87a" || signature === "GIF89a") return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

/** Validate and encode an image once at ingestion. Pi owns provider-specific
 * conversion; Agent Fleet only supplies the provider-neutral RPC shape. */
export function prepareNativeImage(
  buffer: ArrayBufferLike,
  displayName: string,
  vaultPath: string,
): NativeImageAttachment {
  const bytes = new Uint8Array(buffer);
  const mimeType = sniffNativeImageMime(bytes);
  if (!mimeType) {
    throw new Error("Unsupported image format. Use PNG, JPEG, GIF, or WebP.");
  }
  const encodedBytes = Math.ceil(bytes.byteLength / 3) * 4;
  if (encodedBytes >= MAX_NATIVE_IMAGE_BASE64_BYTES) {
    throw new Error(
      `Image is too large for native chat (${formatBytes(encodedBytes)} encoded; ` +
      `limit ${formatBytes(MAX_NATIVE_IMAGE_BASE64_BYTES)}). Resize or compress it and try again.`,
    );
  }
  return {
    displayName,
    vaultPath,
    mimeType,
    data: Buffer.from(bytes).toString("base64"),
  };
}

export function toPersistedImageAttachment(image: NativeImageAttachment): PersistedImageAttachment {
  return {
    kind: "image",
    name: image.displayName,
    vaultPath: image.vaultPath,
    mimeType: image.mimeType,
  };
}

function formatBytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}
