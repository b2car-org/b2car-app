import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Autocomplete from "./Autocomplete";

describe("Autocomplete", () => {
  it("cuando isLoading=true y el dropdown está abierto, muestra el spinner", async () => {
    render(
      <Autocomplete
        options={[]}
        value=""
        onChange={() => {}}
        isLoading
      />
    );

    await userEvent.click(screen.getByRole("textbox"));
    expect(screen.getByLabelText("Cargando opciones")).toBeInTheDocument();
  });

  it("cuando filtra y no hay resultados, muestra estado vacío (no spinner)", async () => {
    render(
      <Autocomplete
        options={[
          { value: "1", label: "Toyota" },
          { value: "2", label: "Ford" },
        ]}
        value=""
        onChange={() => {}}
      />
    );

    await userEvent.click(screen.getByRole("textbox"));
    await userEvent.type(screen.getByRole("textbox"), "zzz");

    expect(screen.getByLabelText("Sin resultados")).toBeInTheDocument();
    expect(screen.getByText("Sin resultados")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cargando opciones")).not.toBeInTheDocument();
  });

  it("cuando hay resultados filtrados, lista los elementos", async () => {
    render(
      <Autocomplete
        options={[
          { value: "1", label: "Toyota" },
          { value: "2", label: "Ford" },
        ]}
        value=""
        onChange={() => {}}
      />
    );

    await userEvent.click(screen.getByRole("textbox"));
    await userEvent.type(screen.getByRole("textbox"), "toy");

    expect(screen.getByText("Toyota")).toBeInTheDocument();
    expect(screen.queryByText("Ford")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Sin resultados")).not.toBeInTheDocument();
  });

  it("cuando hideClearButton=true y hay un valor seleccionado, no muestra el botón de limpiar", () => {
    render(
      <Autocomplete
        options={[{ value: "1", label: "Toyota" }]}
        value="1"
        onChange={() => {}}
        hideClearButton
      />
    );
  
    expect(
      screen.queryByTestId("autocomplete-clear-button")
    ).not.toBeInTheDocument();
  });

  it("cuando hideClearButton=false y hay un valor seleccionado, muestra el botón de limpiar", () => {
    render(
      <Autocomplete
        options={[{ value: "1", label: "Toyota" }]}
        value="1"
        onChange={() => {}}
        hideClearButton={false}
      />
    );

    expect(
      screen.getByTestId("autocomplete-clear-button")
    ).toBeInTheDocument();
  });

  it("filtra por label y searchText", async () => {
    render(
      <Autocomplete
        options={[
          { value: "1", label: "Filtro", searchText: "FA-001 aceite" },
          { value: "2", label: "Batería", searchText: "BAT-12V" },
        ]}
        value=""
        onChange={() => {}}
      />
    );

    await userEvent.click(screen.getByRole("textbox"));
    await userEvent.type(screen.getByRole("textbox"), "FA-001");

    expect(screen.getByText("Filtro")).toBeInTheDocument();
    expect(screen.queryByText("Batería")).not.toBeInTheDocument();
  });

  it("muestra el alta primera sin búsqueda y última al escribir, también para el teclado", async () => {
    const onSelect = vi.fn();
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Autocomplete
      options={[{ value: "1", label: "Filtro" }, { value: "2", label: "Aceite" }]}
      value=""
      onChange={onChange}
      action={{ label: "Nuevo producto", secondaryLabel: "Crear producto y stock del taller", onSelect }}
    />);
    const input = screen.getByRole("combobox");
    await user.click(input);
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Nuevo productoCrear producto y stock del taller", "Filtro", "Aceite",
    ]);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledWith("");

    await user.type(input, "Fil");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Filtro", "Nuevo productoCrear producto y stock del taller",
    ]);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith("1");

    await user.type(input, "Fil");
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenLastCalledWith("Fil");
  });

  it("permite iniciar el alta con teclado y recuperar la búsqueda al volver", async () => {
    const onSelect = vi.fn();
    const props = {
      options: [],
      value: "",
      onChange: vi.fn(),
      action: { label: "Crear nuevo producto", onSelect },
    };
    const user = userEvent.setup();
    const { rerender } = render(<Autocomplete {...props} />);

    await user.type(screen.getByRole("combobox"), "FO-340");
    expect(screen.getByText("Sin resultados")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledWith("FO-340");
    expect(props.onChange).not.toHaveBeenCalled();

    rerender(<Autocomplete key="restaurado" {...props} restoredSearch="FO-340" />);
    expect(screen.getByRole("combobox")).toHaveValue("FO-340");
    expect(screen.getByRole("combobox")).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-expanded", "false");
  });
});

