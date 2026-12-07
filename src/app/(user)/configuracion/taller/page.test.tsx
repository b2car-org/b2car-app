import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import TalleresPage from "./page";
import type { Taller } from "@/model/types";

const mockUpdateTaller = vi.fn();
const mockRefreshTalleres = vi.fn();
const mockUploadTenantLogo = vi.fn();
const mockDeleteTenantLogo = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockSetTallerSeleccionadoId = vi.fn();

let mockTalleres: Taller[] = [];
let mockTenantName = "Neumáticos Arturo";
let mockTenantLogoPath: string | null = null;
let mockLoading = false;
let mockSelectedTallerId = "";

vi.mock("@/app/providers/TenantProvider", () => ({
  useTenant: () => ({
    tenantName: mockTenantName,
    tenantLogoPath: mockTenantLogoPath,
    talleres: mockTalleres,
    loading: mockLoading,
    refreshTalleres: mockRefreshTalleres,
    updateTaller: mockUpdateTaller,
    uploadTenantLogo: mockUploadTenantLogo,
    deleteTenantLogo: mockDeleteTenantLogo,
    tallerSeleccionadoId: mockSelectedTallerId || mockTalleres[0]?.id || "",
    setTallerSeleccionadoId: mockSetTallerSeleccionadoId,
  }),
}));

vi.mock("@/app/providers/ToastProvider", () => ({
  useToast: () => ({
    success: mockToastSuccess,
    error: mockToastError,
  }),
}));

vi.mock("@/app/components/ui/ScreenHeader", () => ({
  default: ({ title, subtitle }: { title: string; subtitle?: string }) => (
    <div data-testid="screen-header">
      <h1>{title}</h1>
      {subtitle ? <p>{subtitle}</p> : null}
    </div>
  ),
}));

vi.mock("@/app/components/ui/TallerSelector", () => ({
  default: ({ value, onChange }: { value?: string; onChange?: (id: string) => void }) =>
    mockTalleres.length > 1 ? (
      <select
        data-testid="taller-selector"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
      >
        {mockTalleres.map((t) => (
          <option key={t.id} value={t.id}>
            {t.nombre}
          </option>
        ))}
      </select>
    ) : null,
}));

describe("TalleresPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTalleres = [];
    mockLoading = false;
    mockSelectedTallerId = "";
    mockRefreshTalleres.mockResolvedValue([]);
  });

  it("muestra spinner mientras carga y no hay talleres", () => {
    mockLoading = true;
    render(<TalleresPage />);
    expect(screen.queryByText("Guardar cambios")).not.toBeInTheDocument();
  });

  it("muestra estado vacío si no hay talleres", () => {
    mockLoading = false;
    mockTalleres = [];
    render(<TalleresPage />);
    expect(screen.getByText("No hay talleres configurados para este negocio.")).toBeInTheDocument();
  });

  it("renderiza el formulario con los datos del taller", () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
      },
    ];

    render(<TalleresPage />);

    expect(screen.getByLabelText(/Nombre del taller/i)).toHaveValue("Taller Principal");
    expect(screen.getByLabelText(/Ubicación/i)).toHaveValue("Av. Belgrano 100");
    expect(screen.getByLabelText(/Precio Hora/i)).toHaveValue(14000);
  });

  it("valida nombre obligatorio antes de guardar", async () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
      },
    ];

    render(<TalleresPage />);

    const nombreInput = screen.getByLabelText(/Nombre del taller/i);
    fireEvent.change(nombreInput, { target: { value: "   " } });

    const submitButton = screen.getByRole("button", { name: /Guardar cambios/i });
    fireEvent.click(submitButton);

    expect(mockToastError).toHaveBeenCalledWith("Error de validación", "El nombre del taller es obligatorio.");
    expect(mockUpdateTaller).not.toHaveBeenCalled();
  });

  it("guarda los cambios correctamente llamando a updateTaller y mostrando toast de éxito", async () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
      },
    ];
    mockUpdateTaller.mockResolvedValue({ data: null, error: null });

    render(<TalleresPage />);

    const valorHoraInput = screen.getByLabelText(/Precio Hora/i);
    fireEvent.change(valorHoraInput, { target: { value: "18500" } });

    const submitButton = screen.getByRole("button", { name: /Guardar cambios/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockUpdateTaller).toHaveBeenCalledWith("tal-1", {
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 18500,
        whatsapp: null,
        instagram: null,
        facebook: null,
      });
      expect(mockToastSuccess).toHaveBeenCalledWith("Taller guardado", "Los datos se actualizaron correctamente.");
    });
  });

  it("carga y guarda las redes sociales del taller", async () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
        whatsapp: "+54 9 11 5555-5555",
        instagram: null,
        facebook: "Taller Principal",
      },
    ];
    mockUpdateTaller.mockResolvedValue({ data: null, error: null });

    render(<TalleresPage />);

    expect(screen.getByLabelText("WhatsApp")).toHaveValue("+54 9 11 5555-5555");
    expect(screen.getByLabelText("Instagram")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Instagram"), { target: { value: "@tallerprincipal" } });
    fireEvent.change(screen.getByLabelText("Facebook"), { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(mockUpdateTaller).toHaveBeenCalledWith("tal-1", {
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
        whatsapp: "+54 9 11 5555-5555",
        instagram: "tallerprincipal",
        facebook: null,
      });
    });
  });

  it("valida el número de WhatsApp antes de guardar", async () => {
    mockTalleres = [{ id: "tal-1", nombre: "Taller Principal", ubicacion: "", valor_hora: 14000 }];

    render(<TalleresPage />);

    fireEvent.change(screen.getByLabelText("WhatsApp"), { target: { value: "llamame al 1234" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Error de validación", expect.stringMatching(/WhatsApp/));
    });
    expect(mockUpdateTaller).not.toHaveBeenCalled();
  });

  it("permite seleccionar entre múltiples talleres con TallerSelector y editar el taller seleccionado", async () => {
    mockTalleres = [
      { id: "tal-1", nombre: "Taller 1", ubicacion: "Calle 1", valor_hora: 10000 },
      { id: "tal-2", nombre: "Taller 2", ubicacion: "Calle 2", valor_hora: 20000 },
    ];
    mockUpdateTaller.mockResolvedValue({ data: null, error: null });

    const { rerender } = render(<TalleresPage />);

    const selector = screen.getByTestId("taller-selector");
    expect(selector).toBeInTheDocument();

    // Initially Taller 1 is selected
    expect(screen.getByLabelText(/Nombre del taller/i)).toHaveValue("Taller 1");
    expect(screen.getByLabelText(/Precio Hora/i)).toHaveValue(10000);

    // Switch to Taller 2
    fireEvent.change(selector, { target: { value: "tal-2" } });
    expect(mockSetTallerSeleccionadoId).toHaveBeenCalledWith("tal-2");
    mockSelectedTallerId = "tal-2";
    rerender(<TalleresPage />);

    expect(screen.getByLabelText(/Nombre del taller/i)).toHaveValue("Taller 2");
    expect(screen.getByLabelText(/Precio Hora/i)).toHaveValue(20000);

    // Edit and save Taller 2
    const valorHoraInput = screen.getByLabelText(/Precio Hora/i);
    fireEvent.change(valorHoraInput, { target: { value: "25000" } });

    fireEvent.click(screen.getByRole("button", { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(mockUpdateTaller).toHaveBeenCalledWith("tal-2", {
        nombre: "Taller 2",
        ubicacion: "Calle 2",
        valor_hora: 25000,
        whatsapp: null,
        instagram: null,
        facebook: null,
      });
    });
  });

  it("muestra la vista previa del logo del negocio guardado y permite quitarlo al guardar", async () => {
    mockTenantName = "Neumáticos Arturo";
    mockTenantLogoPath = "ten-1/tenant/logo.png";
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Sucursal Centro",
        ubicacion: "Av. Mitre 500",
        valor_hora: 14000,
      },
    ];
    mockDeleteTenantLogo.mockResolvedValue({ data: { logo_path: null }, error: null });

    render(<TalleresPage />);

    const preview = screen.getByTestId("tenant-logo-preview") as HTMLImageElement;
    expect(preview.getAttribute("src")).toBe("/api/tenant/logo?v=ten-1%2Ftenant%2Flogo.png");

    fireEvent.click(screen.getByTestId("tenant-logo-remove"));
    expect(screen.getByText(/El logo actual se quitará al guardar los cambios/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("tenant-logo-save"));

    await waitFor(() => {
      expect(mockDeleteTenantLogo).toHaveBeenCalledTimes(1);
      expect(mockToastSuccess).toHaveBeenCalledWith("Logo eliminado", "Se quitó el logo del negocio.");
    });
  });

  it("permite seleccionar un logo nuevo para el negocio y subirlo al guardar logo", async () => {
    mockTenantName = "Neumáticos Arturo";
    mockTenantLogoPath = null;
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Sucursal Centro",
        ubicacion: "Av. Mitre 500",
        valor_hora: 14000,
      },
    ];
    mockUploadTenantLogo.mockResolvedValue({
      data: { logo_path: "ten-1/tenant/new.png" },
      error: null,
    });
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:http://localhost/mock-logo");
    URL.revokeObjectURL = vi.fn();

    try {
      render(<TalleresPage />);

      const file = new File(["png-bytes"], "arturo.png", { type: "image/png" });
      const input = screen.getByTestId("tenant-logo-input");
      fireEvent.change(input, { target: { files: [file] } });

      await waitFor(() => {
        expect(screen.getByTestId("tenant-logo-preview")).toHaveAttribute(
          "src",
          "blob:http://localhost/mock-logo",
        );
      });

      fireEvent.click(screen.getByTestId("tenant-logo-save"));

      await waitFor(() => {
        expect(mockUploadTenantLogo).toHaveBeenCalledWith(file);
        expect(mockToastSuccess).toHaveBeenCalledWith("Logo guardado", "El logo del negocio se actualizó correctamente.");
      });
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });

  it("permite configurar el número de orden inicial de arreglos dentro del taller", async () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
        arreglos_numero_orden_inicial: 1,
      },
    ];
    mockUpdateTaller.mockResolvedValue({ data: null, error: null });

    render(<TalleresPage />);

    const numeroInput = screen.getByTestId("taller-numero-orden-inicial");
    expect(numeroInput).toHaveValue(1);

    fireEvent.change(numeroInput, { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(mockUpdateTaller).toHaveBeenCalledWith("tal-1", {
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
        arreglos_numero_orden_inicial: 500,
        whatsapp: null,
        instagram: null,
        facebook: null,
      });
    });
  });

  it("oculta el mensaje por defecto cuando el número de orden inicial no se modifica", () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
        arreglos_numero_orden_inicial: 1,
      },
    ];

    render(<TalleresPage />);

    expect(
      screen.queryByText(/Por defecto 1\. Si ya hay arreglos, debe ser mayor al último emitido\./i),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("taller-numero-orden-feedback")).not.toBeInTheDocument();
  });

  it("muestra advertencia con número actual, último arreglo y salto al número seleccionado al modificar a un valor mayor", () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
        arreglos_numero_orden_inicial: 10,
        arreglos_ultimo_numero_orden: 42,
      },
    ];

    render(<TalleresPage />);

    const numeroInput = screen.getByTestId("taller-numero-orden-inicial");
    fireEvent.change(numeroInput, { target: { value: "500" } });

    const feedback = screen.getByTestId("taller-numero-orden-feedback");
    expect(feedback).toHaveAttribute("data-status", "info");
    expect(feedback).toHaveStyle({ width: "100%" });
    expect(feedback).toHaveTextContent(/actual es #43/i);
    expect(feedback).toHaveTextContent(/#42/);
    expect(feedback).toHaveTextContent(/#500/);
    expect(feedback).toHaveTextContent(/salto/i);
    expect(feedback.querySelectorAll("strong").length).toBeGreaterThanOrEqual(4);
  });

  it("muestra error e impide guardar cuando el nuevo número es menor al último arreglo en la base de datos", () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
        arreglos_numero_orden_inicial: 10,
        arreglos_ultimo_numero_orden: 42,
      },
    ];

    render(<TalleresPage />);

    const numeroInput = screen.getByTestId("taller-numero-orden-inicial");
    fireEvent.change(numeroInput, { target: { value: "30" } });

    const feedback = screen.getByTestId("taller-numero-orden-feedback");
    expect(feedback).toHaveAttribute("data-status", "error");
    expect(feedback).toHaveTextContent(/no se puede/i);
    expect(feedback).toHaveTextContent(/#42/);
    expect(feedback).toHaveTextContent(/esto se prohíbe para evitar posibles duplicados en la numeración/i);
    expect(feedback).toHaveTextContent(/administrador/i);
    expect(feedback.querySelectorAll("strong").length).toBeGreaterThanOrEqual(2);

    const submitButton = screen.getByRole("button", { name: /Guardar cambios/i });
    expect(submitButton).toBeDisabled();
    fireEvent.click(submitButton);
    expect(mockUpdateTaller).not.toHaveBeenCalled();
  });

  it("muestra error e impide guardar cuando el nuevo número es igual al último arreglo en la base de datos", () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
        arreglos_numero_orden_inicial: 10,
        arreglos_ultimo_numero_orden: 42,
      },
    ];

    render(<TalleresPage />);

    fireEvent.change(screen.getByTestId("taller-numero-orden-inicial"), { target: { value: "42" } });

    const feedback = screen.getByTestId("taller-numero-orden-feedback");
    expect(feedback).toHaveAttribute("data-status", "error");
    expect(feedback).toHaveTextContent(/#42/);
    expect(feedback).toHaveTextContent(/esto se prohíbe para evitar posibles duplicados en la numeración/i);
    expect(feedback).toHaveTextContent(/administrador/i);

    const submitButton = screen.getByRole("button", { name: /Guardar cambios/i });
    expect(submitButton).toBeDisabled();
    fireEvent.click(submitButton);
    expect(mockUpdateTaller).not.toHaveBeenCalled();
  });

  it("muestra un tooltip junto al nombre del campo con el número del último arreglo emitido", async () => {
    mockTalleres = [
      {
        id: "tal-1",
        nombre: "Taller Principal",
        ubicacion: "Av. Belgrano 100",
        valor_hora: 14000,
        arreglos_numero_orden_inicial: 1,
        arreglos_ultimo_numero_orden: 42,
      },
    ];

    render(<TalleresPage />);

    const infoButton = screen.getByTestId("taller-numero-orden-info");
    fireEvent.click(infoButton);

    const tooltip = await screen.findByTestId("taller-numero-orden-tooltip");
    expect(tooltip).toHaveTextContent(/Último arreglo emitido:\s*#42/i);
    expect(tooltip.querySelector("strong")).toHaveTextContent("#42");
  });
});
