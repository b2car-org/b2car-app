import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MenuSheet from "./MenuSheet";
import { SidebarMenuKey } from "@/app/hooks/useSidebarMenu";
import { TenantTestProvider } from "@/tests/testUtils";

const closeSheet = vi.fn();
const itemAction = vi.fn();

vi.mock("@/app/providers/SheetProvider", () => ({
  useSheet: () => ({ closeSheet }),
}));

vi.mock("@/app/hooks/useSidebarMenu", () => ({
  SidebarMenuKey: {
    Dashboard: "dashboard",
    Clientes: "clientes",
    Vehiculos: "vehiculos",
    Arreglos: "arreglos",
    Logout: "logout",
  },
  useSidebarMenu: () => ({
    items: [
      {
        key: SidebarMenuKey.Dashboard,
        href: "/dashboard",
        label: "Dashboard",
        onClick: itemAction,
      },
    ],
  }),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
}));

describe("MenuSheet", () => {
  it("Cierra el sheet después de la acción del item", async () => {
    render(
      <TenantTestProvider tenantName="B2Car" tenantLogoPath={null}>
        <MenuSheet />
      </TenantTestProvider>,
    );

    await userEvent.click(screen.getByLabelText("Dashboard"));

    expect(itemAction).toHaveBeenCalledTimes(1);
    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(screen.getByText("B2Car")).toBeInTheDocument();
  });

  it("Muestra el logo del negocio en vez del nombre cuando existe", () => {
    render(
      <TenantTestProvider tenantName="B2Car" tenantLogoPath="abc.png">
        <MenuSheet />
      </TenantTestProvider>,
    );

    const img = screen.getByRole("img", { name: "B2Car" });
    expect(img).toHaveAttribute("src", "/api/tenant/logo?v=abc.png");
    expect(screen.queryByText("B2Car")).not.toBeInTheDocument();
  });
});
