import type { SupabaseClient } from "@supabase/supabase-js";

export type TenantLogoRecord = {
  id: string;
  logo_path: string | null;
};

export const tenantService = {
  async getTenantLogo(
    supabase: SupabaseClient,
    tenantId?: string,
  ): Promise<{ data: TenantLogoRecord | null; error: string | null }> {
    let query = supabase
      .from("tenants")
      .select("id, logo_path");
    if (tenantId) {
      query = query.eq("id", tenantId);
    }
    const { data, error } = await query.maybeSingle();

    if (error) {
      return { data: null, error: error.message };
    }
    return { data: (data as TenantLogoRecord | null) ?? null, error: null };
  },

  async updateTenantLogoPath(
    supabase: SupabaseClient,
    logoPath: string | null,
  ): Promise<{ data: { logo_path: string | null } | null; error: string | null }> {
    const { data, error } = await supabase.rpc("actualizar_tenant_logo_path", {
      p_logo_path: logoPath,
    });

    if (error) {
      return { data: null, error: error.message };
    }
    return {
      data: { logo_path: typeof data === "string" && data.trim() ? data : null },
      error: null,
    };
  },
};
