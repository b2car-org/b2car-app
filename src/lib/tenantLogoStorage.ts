import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MAX_TENANT_LOGO_BYTES,
  TENANT_LOGOS_BUCKET,
  inspectTenantLogoImage,
  type TenantLogoImageInfo,
} from "./tenantLogo";
import { logger } from "./logger";

export class TenantLogoValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenantLogoValidationError";
  }
}

export type ValidatedTenantLogo = TenantLogoImageInfo & {
  bytes: Uint8Array;
};

export async function validateTenantLogoFile(file: File): Promise<ValidatedTenantLogo> {
  if (file.size <= 0) {
    throw new TenantLogoValidationError("El archivo de logo está vacío.");
  }
  if (file.size > MAX_TENANT_LOGO_BYTES) {
    throw new TenantLogoValidationError("El logo no puede superar los 2 MB.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const info = inspectTenantLogoImage(bytes);
  if (!info) {
    throw new TenantLogoValidationError("Formato inválido. Subí una imagen PNG o JPG válida.");
  }
  return { bytes, ...info };
}

export async function uploadTenantLogoToStorage(
  supabase: SupabaseClient,
  tenantId: string,
  validated: ValidatedTenantLogo,
): Promise<string> {
  const path = `${tenantId}/tenant/${randomUUID()}.${validated.extension}`;
  const { error } = await supabase.storage
    .from(TENANT_LOGOS_BUCKET)
    .upload(path, validated.bytes, {
      contentType: validated.mimeType,
      upsert: false,
    });
  if (error) {
    logger.error("Error subiendo logo del negocio a Storage", error);
    throw new Error("No se pudo guardar el logo del negocio.");
  }
  return path;
}

export async function removeTenantLogoFromStorage(
  supabase: SupabaseClient,
  logoPath: string | null | undefined,
): Promise<void> {
  if (!logoPath) return;
  const { error } = await supabase.storage
    .from(TENANT_LOGOS_BUCKET)
    .remove([logoPath]);
  if (error) {
    logger.warn("No se pudo eliminar el logo anterior del negocio", error);
  }
}

export async function downloadTenantLogo(
  supabase: SupabaseClient,
  logoPath: string | null | undefined,
): Promise<ValidatedTenantLogo | null> {
  const normalized = typeof logoPath === "string" ? logoPath.trim() : "";
  if (!normalized) return null;

  const { data, error } = await supabase.storage
    .from(TENANT_LOGOS_BUCKET)
    .download(normalized);
  if (error || !data) {
    if (error) {
      logger.warn("No se pudo descargar el logo del negocio desde Storage", { logoPath: normalized, error });
    }
    return null;
  }

  const bytes = new Uint8Array(await data.arrayBuffer());
  const info = inspectTenantLogoImage(bytes);
  if (!info) return null;

  return { bytes, ...info };
}
