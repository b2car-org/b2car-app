import type { NextRequest } from "next/server";
import { createClient } from "@/supabase/server";
import { requirePermission } from "@/lib/requirePermission";
import { Permission } from "@/lib/permissions";
import { tenantService } from "../tenantService";
import type { UpdateTenantLogoResponse } from "@/clients/tenantClient";
import {
  TenantLogoValidationError,
  downloadTenantLogo,
  removeTenantLogoFromStorage,
  uploadTenantLogoToStorage,
  validateTenantLogoFile,
} from "@/lib/tenantLogoStorage";
import { isValidUuid } from "@/lib/uuid";

export const runtime = "nodejs";

function badRequest(error: string): Response {
  return Response.json({ data: null, error } satisfies UpdateTenantLogoResponse, { status: 400 });
}

function notFound(error: string): Response {
  return Response.json({ data: null, error } satisfies UpdateTenantLogoResponse, { status: 404 });
}

async function resolveAuthenticatedTenantId(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string | null> {
  const { data: auth, error } = await supabase.auth.getClaims();
  if (error || !auth?.claims) return null;
  const tenantId = typeof auth.claims.tenant_id === "string" ? auth.claims.tenant_id.trim() : "";
  return isValidUuid(tenantId) ? tenantId : null;
}

export async function GET(req: NextRequest): Promise<Response> {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims) {
    return Response.json({ data: null, error: "Unauthorized" } satisfies UpdateTenantLogoResponse, { status: 401 });
  }

  const tenantId = typeof auth.claims.tenant_id === "string" && isValidUuid(auth.claims.tenant_id)
    ? auth.claims.tenant_id.trim()
    : undefined;

  const { data: tenant, error: tenantError } = await tenantService.getTenantLogo(supabase, tenantId);
  if (tenantError) {
    return Response.json({ data: null, error: tenantError } satisfies UpdateTenantLogoResponse, { status: 500 });
  }
  if (!tenant || !tenant.logo_path) {
    return notFound("El negocio no tiene un logo configurado");
  }

  const logo = await downloadTenantLogo(supabase, tenant.logo_path);
  if (!logo) {
    return notFound("No se pudo obtener el logo del negocio");
  }

  const version = new URL(req.url).searchParams.get("v");
  const isImmutable = version !== null && version === tenant.logo_path;

  return new Response(Uint8Array.from(logo.bytes).buffer, {
    status: 200,
    headers: {
      "Content-Type": logo.mimeType,
      "Cache-Control": isImmutable ? "private, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(req: NextRequest): Promise<Response> {
  const authError = await requirePermission(Permission.TallerView);
  if (authError) return authError;

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return badRequest("Formulario inválido");
  }

  const file = formData.get("logo");
  if (!(file instanceof File)) {
    return badRequest("Falta el archivo de imagen del logo");
  }

  let validated;
  try {
    validated = await validateTenantLogoFile(file);
  } catch (err) {
    if (err instanceof TenantLogoValidationError) {
      return badRequest(err.message);
    }
    throw err;
  }

  const supabase = await createClient();
  const claimTenantId = await resolveAuthenticatedTenantId(supabase);
  const { data: existingTenant, error: findError } = await tenantService.getTenantLogo(
    supabase,
    claimTenantId ?? undefined,
  );
  if (findError) {
    return Response.json({ data: null, error: findError } satisfies UpdateTenantLogoResponse, { status: 500 });
  }

  const tenantId = claimTenantId ?? existingTenant?.id ?? "";
  if (!isValidUuid(tenantId)) {
    return notFound("Negocio no encontrado");
  }

  let newLogoPath: string;
  try {
    newLogoPath = await uploadTenantLogoToStorage(supabase, tenantId, validated);
  } catch (err) {
    const message = err instanceof Error ? err.message : "No se pudo subir el logo del negocio";
    return Response.json({ data: null, error: message } satisfies UpdateTenantLogoResponse, { status: 500 });
  }

  const { data: updated, error: updateError } = await tenantService.updateTenantLogoPath(supabase, newLogoPath);
  if (updateError) {
    await removeTenantLogoFromStorage(supabase, newLogoPath);
    return Response.json({ data: null, error: updateError } satisfies UpdateTenantLogoResponse, { status: 500 });
  }

  if (existingTenant?.logo_path && existingTenant.logo_path !== newLogoPath) {
    await removeTenantLogoFromStorage(supabase, existingTenant.logo_path);
  }

  return Response.json({ data: updated, error: null } satisfies UpdateTenantLogoResponse, { status: 200 });
}

export async function DELETE(): Promise<Response> {
  const authError = await requirePermission(Permission.TallerView);
  if (authError) return authError;

  const supabase = await createClient();
  const claimTenantId = await resolveAuthenticatedTenantId(supabase);
  const { data: existingTenant, error: findError } = await tenantService.getTenantLogo(
    supabase,
    claimTenantId ?? undefined,
  );
  if (findError) {
    return Response.json({ data: null, error: findError } satisfies UpdateTenantLogoResponse, { status: 500 });
  }
  if (!existingTenant && !claimTenantId) {
    return notFound("Negocio no encontrado");
  }

  const { data: updated, error: updateError } = await tenantService.updateTenantLogoPath(supabase, null);
  if (updateError) {
    return Response.json({ data: null, error: updateError } satisfies UpdateTenantLogoResponse, { status: 500 });
  }

  if (existingTenant?.logo_path) {
    await removeTenantLogoFromStorage(supabase, existingTenant.logo_path);
  }

  return Response.json({ data: updated, error: null } satisfies UpdateTenantLogoResponse, { status: 200 });
}
