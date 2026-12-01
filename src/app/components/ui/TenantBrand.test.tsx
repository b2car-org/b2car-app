import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import TenantBrand from "./TenantBrand";
import { TenantTestProvider } from "@/tests/testUtils";

describe("TenantBrand", () => {
  it("muestra tenantName desde TenantContext cuando no hay logo configurado", () => {
    render(
      <TenantTestProvider tenantName="Neumáticos Arturo" tenantLogoPath={null}>
        <TenantBrand styles={{ text: { fontSize: 22, color: "rgb(10, 20, 30)" } }} />
      </TenantTestProvider>,
    );

    const text = screen.getByText("Neumáticos Arturo");
    expect(text).toBeInTheDocument();
    expect(text).toHaveStyle({ fontSize: "22px" });
  });

  it("usa el nombre del taller seleccionado como fallback si tenantName está vacío", () => {
    render(
      <TenantTestProvider
        tenantName=""
        tenantLogoPath={null}
        talleres={[
          { id: "t1", nombre: "Sucursal 1", ubicacion: "" },
          { id: "t2", nombre: "Sucursal Centro", ubicacion: "" },
        ]}
        tallerSeleccionadoId="t2"
      >
        <TenantBrand />
      </TenantTestProvider>,
    );

    expect(screen.getByText("Sucursal Centro")).toBeInTheDocument();
  });
});
