import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getTenantLogo: vi.fn(),
}));

vi.mock("@/supabase/server", () => ({
  createClient: mocks.createClient,
}));

vi.mock("./tenantService", () => ({
  tenantService: {
    getTenantLogo: mocks.getTenantLogo,
  },
}));

import { GET } from "./route";

describe("API /api/tenant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("responde 401 si no hay sesión autenticada", async () => {
    mocks.createClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({ data: { claims: null }, error: new Error("No auth") }),
      },
    });

    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("devuelve los datos del tenant autenticado", async () => {
    mocks.createClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: { claims: { sub: "user-1", tenant_id: "ten-1" } },
          error: null,
        }),
      },
    });
    mocks.getTenantLogo.mockResolvedValue({
      data: { id: "ten-1", logo_path: "ten-1/tenant/logo.png" },
      error: null,
    });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: { id: "ten-1", logo_path: "ten-1/tenant/logo.png" },
      error: null,
    });
    expect(mocks.getTenantLogo).toHaveBeenCalledWith(expect.anything(), "ten-1");
  });
});
