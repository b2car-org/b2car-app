import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TenantProvider, useTenant } from "./TenantProvider";
import { tenantClient } from "@/clients/tenantClient";

vi.mock("@/clients/tenantClient", () => ({
  tenantClient: {
    getAll: vi.fn(),
    updateTaller: vi.fn(),
    uploadTenantLogo: vi.fn(),
    deleteTenantLogo: vi.fn(),
  },
}));

function Consumer({ onReady }: { onReady: (ctx: ReturnType<typeof useTenant>) => void }) {
  const ctx = useTenant();
  onReady(ctx);
  return <span data-testid="logo-url">{ctx.tenantLogoUrl ?? ""}</span>;
}

describe("TenantProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tenantClient.getAll).mockResolvedValue({
      data: [{ id: "t1", nombre: "Taller 1", ubicacion: "Calle 1" }],
      error: null,
    });
  });

  it("centraliza tenantLogoUrl a partir de tenantLogoPath", async () => {
    render(
      <TenantProvider initialTenantLogoPath="ten-1/tenant/logo.png">
        <Consumer onReady={() => {}} />
      </TenantProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("logo-url")).toHaveTextContent("/api/tenant/logo?v=ten-1%2Ftenant%2Flogo.png");
    });
  });

  it("actualiza y limpia tenantLogoUrl cuando cambia o se elimina el logo del tenant", async () => {
    let latestCtx!: ReturnType<typeof useTenant>;
    vi.mocked(tenantClient.uploadTenantLogo).mockResolvedValue({
      data: { logo_path: "ten-1/tenant/nuevo.png" },
      error: null,
    });
    vi.mocked(tenantClient.deleteTenantLogo).mockResolvedValue({
      data: { logo_path: null },
      error: null,
    });

    render(
      <TenantProvider initialTenantLogoPath="ten-1/tenant/logo.png">
        <Consumer onReady={(ctx) => { latestCtx = ctx; }} />
      </TenantProvider>,
    );

    await waitFor(() => expect(tenantClient.getAll).toHaveBeenCalled());
    expect(screen.getByTestId("logo-url")).toHaveTextContent("/api/tenant/logo?v=ten-1%2Ftenant%2Flogo.png");

    await act(async () => {
      await latestCtx.uploadTenantLogo(new File(["x"], "nuevo.png", { type: "image/png" }));
    });
    expect(screen.getByTestId("logo-url")).toHaveTextContent("/api/tenant/logo?v=ten-1%2Ftenant%2Fnuevo.png");

    await act(async () => {
      await latestCtx.deleteTenantLogo();
    });
    expect(screen.getByTestId("logo-url")).toHaveTextContent("");
  });
});
