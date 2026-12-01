export const TENANT_LOGOS_BUCKET = "tenant-logos";
export const MAX_TENANT_LOGO_BYTES = 2 * 1024 * 1024;
export const MAX_TENANT_LOGO_DIMENSION = 8000;
export const TENANT_LOGO_INPUT_ACCEPT = "image/png,image/jpeg,image/webp";

export type TenantLogoMimeType = "image/png" | "image/jpeg";

export type TenantLogoImageInfo = {
  mimeType: TenantLogoMimeType;
  extension: "png" | "jpg";
  width: number;
  height: number;
};

export function getTenantLogoUrl(logoPath?: string | null): string | null {
  const path = typeof logoPath === "string" ? logoPath.trim() : "";
  if (!path) return null;
  return `/api/tenant/logo?v=${encodeURIComponent(path)}`;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_IHDR = [0x49, 0x48, 0x44, 0x52];

const matchesAt = (bytes: Uint8Array, offset: number, expected: number[]): boolean =>
  expected.every((byte, i) => bytes[offset + i] === byte);

const hasValidDimensions = (width: number, height: number): boolean =>
  width > 0
  && height > 0
  && width <= MAX_TENANT_LOGO_DIMENSION
  && height <= MAX_TENANT_LOGO_DIMENSION;

const isJpegSofMarker = (marker: number): boolean =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

function parsePngDimensions(bytes: Uint8Array, view: DataView): { width: number; height: number } | null {
  // El primer chunk de un PNG válido es IHDR en bytes 12..15.
  if (bytes.length < 24 || !matchesAt(bytes, 0, PNG_SIGNATURE) || !matchesAt(bytes, 12, PNG_IHDR)) {
    return null;
  }
  return {
    width: view.getUint32(16, false),
    height: view.getUint32(20, false),
  };
}

function parseJpegDimensions(bytes: Uint8Array, view: DataView): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) break;

    const marker = bytes[offset++];
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9) break;
      continue;
    }
    if (offset + 1 >= bytes.length) break;

    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) break;

    if (isJpegSofMarker(marker)) {
      if (offset + 6 >= bytes.length) return null;
      return {
        height: view.getUint16(offset + 3, false),
        width: view.getUint16(offset + 5, false),
      };
    }
    offset += segmentLength;
  }
  return null;
}

/** Valida firma binaria y dimensiones reales de una imagen PNG o JPEG. */
export function inspectTenantLogoImage(bytes: Uint8Array): TenantLogoImageInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const png = parsePngDimensions(bytes, view);
  if (png) {
    return hasValidDimensions(png.width, png.height)
      ? { mimeType: "image/png", extension: "png", ...png }
      : null;
  }
  const jpeg = parseJpegDimensions(bytes, view);
  if (jpeg && hasValidDimensions(jpeg.width, jpeg.height)) {
    return { mimeType: "image/jpeg", extension: "jpg", ...jpeg };
  }
  return null;
}

/** Calcula la caja proporcional (`contain`) dentro de un rectángulo manteniendo relación de aspecto. */
export function fitLogoInBox(
  imageWidth: number,
  imageHeight: number,
  box: { x: number; y: number; width: number; height: number },
  align: "center" | "left" = "center",
): { x: number; y: number; width: number; height: number } {
  if (imageWidth <= 0 || imageHeight <= 0 || box.width <= 0 || box.height <= 0) {
    return { x: box.x, y: box.y, width: 0, height: 0 };
  }
  const scale = Math.min(box.width / imageWidth, box.height / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  const x = align === "left" ? box.x : box.x + (box.width - width) / 2;
  const y = box.y + (box.height - height) / 2;
  return { x, y, width, height };
}
