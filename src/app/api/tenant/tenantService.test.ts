import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { tenantService } from "./tenantService";

describe("tenantService", () => {
  it("obtiene logo_path del tenant", async () => {
    const mockRow = {
      id: "ten-1",
      logo_path: "ten-1/tenant/logo.png",
    };
    const maybeSingleMock = vi.fn().mockResolvedValue({ data: mockRow, error: null });
    const eqMock = vi.fn().mockReturnValue({ maybeSingle: maybeSingleMock });
    const selectMock = vi.fn().mockReturnValue({ eq: eqMock });

    const supabase = {
      from: vi.fn().mockReturnValue({ select: selectMock }),
    } as unknown as SupabaseClient;

    const result = await tenantService.getTenantLogo(supabase, "ten-1");
    expect(supabase.from).toHaveBeenCalledWith("tenants");
    expect(selectMock).toHaveBeenCalledWith("id, logo_path");
    expect(eqMock).toHaveBeenCalledWith("id", "ten-1");
    expect(result.error).toBeNull();
    expect(result.data).toEqual(mockRow);
  });

  it("actualiza logo_path del tenant vía RPC", async () => {
    const rpcMock = vi.fn().mockResolvedValue({ data: "ten-1/tenant/new.png", error: null });

    const supabase = {
      rpc: rpcMock,
    } as unknown as SupabaseClient;

    const result = await tenantService.updateTenantLogoPath(supabase, "ten-1/tenant/new.png");
    expect(rpcMock).toHaveBeenCalledWith("actualizar_tenant_logo_path", {
      p_logo_path: "ten-1/tenant/new.png",
    });
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ logo_path: "ten-1/tenant/new.png" });
  });
});
