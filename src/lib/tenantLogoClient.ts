import { MAX_TENANT_LOGO_BYTES } from "./tenantLogo";

const ACCEPTED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ACCEPTED_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"];

function hasSupportedExtension(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function isSupportedFile(file: File): boolean {
  if (file.type) {
    return ACCEPTED_TYPES.has(file.type.toLowerCase());
  }
  return hasSupportedExtension(file.name);
}

function isTransparent(data: Uint8ClampedArray, idx: number): boolean {
  return data[idx + 3] <= 12;
}

function isNearWhite(data: Uint8ClampedArray, idx: number): boolean {
  return data[idx + 3] > 12 && data[idx] >= 245 && data[idx + 1] >= 245 && data[idx + 2] >= 245;
}

export type TrimBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * Calcula la caja mínima que contiene contenido visible, recortando márgenes vacíos
 * (transparentes o fondo blanco uniforme en los 4 bordes).
 */
export function findLogoTrimBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): TrimBounds | null {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return null;

  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4,
  ];
  const trimWhite = corners.every((idx) => isNearWhite(data, idx) || isTransparent(data, idx));

  const isBg = (idx: number) => isTransparent(data, idx) || (trimWhite && isNearWhite(data, idx));

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      if (!isBg(idx)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const pad = 2;
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  const right = Math.min(width - 1, maxX + pad);
  const bottom = Math.min(height - 1, maxY + pad);

  return {
    x,
    y,
    width: right - x + 1,
    height: bottom - y + 1,
  };
}

async function decodeAndOptimizeLogo(file: File): Promise<File | null> {
  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") {
    return null;
  }
  const probeCanvas = document.createElement("canvas");
  if (!probeCanvas.getContext("2d")) {
    return null;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      const timer = window.setTimeout(() => reject(new Error("No se pudo leer la imagen seleccionada.")), 3000);
      image.onload = () => {
        window.clearTimeout(timer);
        resolve(image);
      };
      image.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("No se pudo leer la imagen seleccionada."));
      };
      image.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (width <= 0 || height <= 0) return null;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, width, height);
    const bounds = findLogoTrimBounds(imageData.data, width, height);

    const isWebp =
      file.type.toLowerCase() === "image/webp"
      || file.name.trim().toLowerCase().endsWith(".webp");
    const shouldCrop = Boolean(bounds && (bounds.width < width || bounds.height < height));

    if (!shouldCrop && !isWebp) {
      return file;
    }

    const targetCanvas = document.createElement("canvas");
    if (bounds && shouldCrop) {
      targetCanvas.width = bounds.width;
      targetCanvas.height = bounds.height;
      const targetCtx = targetCanvas.getContext("2d");
      if (!targetCtx) return file;
      targetCtx.drawImage(
        canvas,
        bounds.x,
        bounds.y,
        bounds.width,
        bounds.height,
        0,
        0,
        bounds.width,
        bounds.height,
      );
    } else {
      targetCanvas.width = width;
      targetCanvas.height = height;
      const targetCtx = targetCanvas.getContext("2d");
      if (!targetCtx) return file;
      targetCtx.drawImage(canvas, 0, 0);
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "logo";
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      targetCanvas.toBlob(resolve, "image/png"),
    );
    if (pngBlob && pngBlob.size <= MAX_TENANT_LOGO_BYTES) {
      return new File([pngBlob], `${baseName}.png`, { type: "image/png" });
    }

    const jpgBlob = await new Promise<Blob | null>((resolve) =>
      targetCanvas.toBlob(resolve, "image/jpeg", 0.92),
    );
    if (jpgBlob && jpgBlob.size <= MAX_TENANT_LOGO_BYTES) {
      return new File([jpgBlob], `${baseName}.jpg`, { type: "image/jpeg" });
    }

    return isWebp ? null : file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Valida la imagen en el navegador, recorta márgenes vacíos y convierte WebP a PNG/JPG para el PDF fiscal.
 */
export async function prepareTenantLogoUpload(file: File): Promise<File> {
  if (!isSupportedFile(file)) {
    throw new Error("Formato no compatible. Usá una imagen PNG, JPG o WebP.");
  }
  if (file.size <= 0) {
    throw new Error("El archivo seleccionado está vacío.");
  }
  if (file.size > MAX_TENANT_LOGO_BYTES) {
    throw new Error("El logo no puede superar los 2 MB.");
  }

  const isWebp =
    file.type.toLowerCase() === "image/webp"
    || file.name.trim().toLowerCase().endsWith(".webp");

  try {
    const optimized = await decodeAndOptimizeLogo(file);
    if (optimized) {
      return optimized;
    }
  } catch (err) {
    if (isWebp) {
      throw err;
    }
  }

  if (isWebp) {
    throw new Error("No se pudo convertir la imagen WebP. Probá con PNG o JPG.");
  }
  return file;
}

/**
 * Descarga una imagen (aprovechando la caché HTTP del navegador) y la convierte a data URL.
 */
export async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  if (typeof fetch !== "function" || typeof FileReader === "undefined") {
    return null;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) return null;

    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(typeof reader.result === "string" ? reader.result : null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
