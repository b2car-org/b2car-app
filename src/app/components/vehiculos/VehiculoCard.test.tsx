import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import VehiculoCard from "./VehiculoCard";
import { createVehiculo } from "@/tests/factories";

describe("VehiculoCard", () => {
  it("Cuando se hace click en el card, se debe ejecutar onClick", async () => {
    const onClick = vi.fn();
    const vehiculo = createVehiculo({ nro_interno: "123" });

    render(<VehiculoCard vehiculo={vehiculo} onClick={onClick} />);

    await userEvent.click(screen.getByTestId("vehiculo-card"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("muestra el nombre de cliente por defecto si está presente", () => {
    const vehiculo = createVehiculo({ nombre_cliente: "Juan Perez" });

    render(<VehiculoCard vehiculo={vehiculo} onClick={vi.fn()} />);

    expect(screen.getByText("Juan Perez")).toBeInTheDocument();
  });

  it("oculta el nombre de cliente cuando showCliente es false", () => {
    const vehiculo = createVehiculo({ nombre_cliente: "Juan Perez" });

    render(<VehiculoCard vehiculo={vehiculo} onClick={vi.fn()} showCliente={false} />);

    expect(screen.queryByText("Juan Perez")).not.toBeInTheDocument();
  });

  it("muestra número de chasis y número de motor en el centro cuando están presentes", () => {
    const vehiculo = createVehiculo({
      numero_chasis: "9BWZZZ377VT004251",
      numero_motor: "MTR123456",
    });

    render(<VehiculoCard vehiculo={vehiculo} onClick={vi.fn()} />);

    expect(screen.getByText("Chasis: 9BWZZZ377VT004251")).toBeInTheDocument();
    expect(screen.getByText("Motor: MTR123456")).toBeInTheDocument();
  });

  it("muestra textos de faltante cuando no tiene chasis ni motor", () => {
    const vehiculo = createVehiculo({
      numero_chasis: "",
      numero_motor: "",
    });

    render(<VehiculoCard vehiculo={vehiculo} onClick={vi.fn()} />);

    expect(screen.getByText("Sin chasis")).toBeInTheDocument();
    expect(screen.getByText("Sin motor")).toBeInTheDocument();
  });

  it("ejecuta onEdit y onDelete sin disparar onClick del card", async () => {
    const onClick = vi.fn();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const vehiculo = createVehiculo();

    render(
      <VehiculoCard
        vehiculo={vehiculo}
        onClick={onClick}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    );

    await userEvent.click(screen.getByTestId("vehiculo-edit-btn"));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId("vehiculo-delete-btn"));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("alterna aria-expanded al hacer click en el botón expandir", async () => {
    const onClick = vi.fn();
    const vehiculo = createVehiculo();

    render(<VehiculoCard vehiculo={vehiculo} onClick={onClick} />);

    const expandBtn = screen.getByTestId("vehiculo-expand-btn");
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(expandBtn);
    expect(expandBtn).toHaveAttribute("aria-expanded", "true");
    expect(onClick).not.toHaveBeenCalled();
  });
});
