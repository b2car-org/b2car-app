import { createClient } from "@/supabase/server";
import { normalizeSubscriptionPlan } from "@/lib/subscription";
import { normalizeUserRole, type PermissionValue } from "@/lib/permissions";
import { fetchEffectivePermissions } from "@/lib/permissions.server";
import { telemetry, identityFromClaims, type TelemetryIdentity } from "@/lib/telemetry";
import { tenantService } from "@/app/api/tenant/tenantService";
import AppClientLayout from "./AppClientLayout";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let initialPermissions: PermissionValue[] = [];
  let tenantName: string | undefined;
  let tenantLogoPath: string | null = null;
  let identity: TelemetryIdentity | null = null;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();

    if (!error && data?.claims) {
      const claims = data.claims as Record<string, unknown>;
      identity = identityFromClaims(claims);
      if (identity) {
        telemetry.identify(identity);
      }

      tenantName = typeof claims.tenant_name === "string" ? claims.tenant_name : undefined;
      const tenantId = typeof claims.tenant_id === "string" ? claims.tenant_id.trim() : "";

      const userRole = normalizeUserRole(claims.user_role);
      const planSub = normalizeSubscriptionPlan(claims.plan_sub);

      const [permissions, tenantRes] = await Promise.all([
        userRole && planSub ? fetchEffectivePermissions(supabase, userRole, planSub) : Promise.resolve([]),
        tenantId
          ? tenantService.getTenantLogo(supabase, tenantId)
          : Promise.resolve({ data: null, error: null }),
      ]);

      initialPermissions = permissions;
      tenantLogoPath = tenantRes.data?.logo_path ?? null;
    }
  } catch {
  }

  return (
    <AppClientLayout
      initialPermissions={initialPermissions}
      tenantName={tenantName}
      tenantLogoPath={tenantLogoPath}
      identity={identity}
    >
      {children}
    </AppClientLayout>
  );
}
