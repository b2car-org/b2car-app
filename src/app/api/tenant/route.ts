import { createClient } from "@/supabase/server";
import { tenantService } from "./tenantService";

export async function GET() {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims) {
    return Response.json({ data: null, error: "Unauthorized" }, { status: 401 });
  }

  const tenantId = typeof auth.claims.tenant_id === "string" ? auth.claims.tenant_id.trim() : undefined;
  const { data, error } = await tenantService.getTenantLogo(supabase, tenantId);
  if (error) {
    return Response.json({ data: null, error }, { status: 500 });
  }

  return Response.json({ data, error: null }, { status: 200 });
}
