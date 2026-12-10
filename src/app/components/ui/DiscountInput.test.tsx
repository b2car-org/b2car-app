import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import DiscountInput from "./DiscountInput";

describe("DiscountInput", () => {
  it("renderiza en modo monto por defecto", () => {
    const onDescuentoChange = vi.fn();
    render(
      <DiscountInput
        subtotal={10000}
        descuento={2000}
        onDescuentoChange={onDescuentoChange}
        dataTestId="discount-input"
      />
    );

    const toggleBtn = screen.getByRole("button", { name: "$" });
    expect(toggleBtn).toBeDefined();

    const input = screen.getByLabelText("Descuento");
    expect((input as HTMLInputElement).value).toBe("2000");
  });

  it("calcula el porcentaje que representa el monto sobre el subtotal al pasar a porcentaje (ej: 1500 sobre 10000 => 15%", () => {
    const onDescuentoChange = vi.fn();
    render(
      <DiscountInput
        subtotal={10000}
        descuento={1500}
        onDescuentoChange={onDescuentoChange}
        dataTestId="discount-input"
      />
    );

    const percentBtn = screen.getByRole("button", { name: "%" });
    fireEvent.click(percentBtn);

    const percentInput = screen.getByLabelText("Descuento porcentaje");
    expect((percentInput as HTMLInputElement).value).toBe("15");
  });

  it("topea en 100% al cambiar a porcentaje si el descuento supera el subtotal", () => {
    const onDescuentoChange = vi.fn();
    render(
      <DiscountInput
        subtotal={1000}
        descuento={1500}
        onDescuentoChange={onDescuentoChange}
        dataTestId="discount-input"
      />
    );

    const percentBtn = screen.getByRole("button", { name: "%" });
    fireEvent.click(percentBtn);

    const percentInput = screen.getByLabelText("Descuento porcentaje");
    expect((percentInput as HTMLInputElement).value).toBe("100");
    expect(onDescuentoChange).toHaveBeenCalledWith(1000);
  });

  it("mantiene el mismo porcentaje y recalcula el monto cuando cambia el subtotal", () => {
    const onDescuentoChange = vi.fn();
    const { rerender } = render(
      <DiscountInput
        subtotal={1000}
        descuento={0}
        onDescuentoChange={onDescuentoChange}
      />
    );

    const percentBtn = screen.getByRole("button", { name: "%" });
    fireEvent.click(percentBtn);

    const percentInput = screen.getByLabelText("Descuento porcentaje");
    fireEvent.change(percentInput, { target: { value: "20" } });
    expect(onDescuentoChange).toHaveBeenCalledWith(200);

    const updatedOnDescuentoChange = vi.fn();
    rerender(
      <DiscountInput
        subtotal={1000}
        descuento={200}
        onDescuentoChange={updatedOnDescuentoChange}
      />
    );
    expect(updatedOnDescuentoChange).not.toHaveBeenCalled();

    rerender(
      <DiscountInput
        subtotal={2000}
        descuento={200}
        onDescuentoChange={updatedOnDescuentoChange}
      />
    );

    expect((percentInput as HTMLInputElement).value).toBe("20");
    expect(updatedOnDescuentoChange).toHaveBeenCalledExactlyOnceWith(400);
  });

  it("restringe el monto al subtotal", () => {
    const onDescuentoChange = vi.fn();
    render(
      <DiscountInput
        subtotal={10000}
        descuento={0}
        onDescuentoChange={onDescuentoChange}
      />
    );

    const input = screen.getByLabelText("Descuento");
    fireEvent.change(input, { target: { value: "15000" } });
    expect(onDescuentoChange).toHaveBeenCalledWith(10000);
  });
});
