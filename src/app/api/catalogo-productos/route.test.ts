// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_CATALOGO_REQUEST } from "@/lib/excel/catalogoImportacion";
import { Permission } from "@/lib/permissions";
import { GET, POST } from "./route";

const { rpc, permiso, from, productos } = vi.hoisted(() => ({ rpc: vi.fn(), permiso: vi.fn(), from: vi.fn(), productos: vi.fn() }));
vi.mock("@/supabase/server", () => ({ createClient: async () => ({ rpc, from }) }));
vi.mock("@/lib/requirePermission", () => ({ requirePermission: permiso }));

const url = "http://localhost/api/catalogo-productos";
const proveedorId = "a62fe43e-bcff-473d-93eb-0b6efe3aa101";
const clave = "a62fe43e-bcff-473d-93eb-0b6efe3aa102";
const lote = { proveedorId, hojas: ["Lista"], filas: [{ s: 0, r: 2, codigo: " 000A ", codigoProveedor: "00001", compra: 0 }], moneda: "ARS" };

describe("API de catálogo", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    permiso.mockResolvedValue(null);
    from.mockReturnValue({ select: () => ({ in: () => ({ returns: productos }) }) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("confirma el lote completo con una sola RPC y preserva el cero explícito", async () => {
    rpc.mockResolvedValue({ data: { altas: 1 }, error: null });
    const revisiones = { 0: "a".repeat(64) };
    const response = await POST(new Request(url, { method: "POST", body: JSON.stringify({ ...lote, accion: "confirmar", clave, revisiones }) }));
    expect(response.status).toBe(200);
    expect(permiso).toHaveBeenCalledWith(Permission.ProveedoresView, { rpc, from });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("rpc_importar_catalogo_productos", {
      p_proveedor: proveedorId, p_filas: [{ s: 0, r: 2, codigo: "000A", codigoProveedor: "00001", compra: 0 }],
      p_clave: clave, p_revisiones: revisiones, p_moneda: "ARS", p_cotizacion: null,
    });
  });

  it("tras confirmar crea el stock de los productos nuevos en cada sucursal indicada", async () => {
    const tallerId = "a62fe43e-bcff-473d-93eb-0b6efe3aa103";
    rpc.mockImplementation(async (nombre: string) => ({ data: nombre === "rpc_importar_catalogo_productos" ? { altas: 1 } : "stock-id", error: null }));
    productos.mockResolvedValue({ data: [{ id: "p1", codigo: "000A" }], error: null });
    const response = await POST(new Request(url, {
      method: "POST",
      body: JSON.stringify({ ...lote, accion: "confirmar", clave, revisiones: { 0: "a".repeat(64) }, altas: ["000A"], tallerIds: [tallerId] }),
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { altas: 1, stock: { configurados: 1, fallidos: 0 } } });
    expect(from).toHaveBeenCalledWith("productos");
    expect(rpc).toHaveBeenCalledWith("rpc_crear_stock", {
      p_taller_id: tallerId, p_producto_id: "p1", p_cantidad_inicial: 0, p_idempotency_key: null,
    });
  });

  it("tras confirmar envía p_taller_ubicacion y ubicacion en la misma RPC sin queries extras", async () => {
    const tallerId = "a62fe43e-bcff-473d-93eb-0b6efe3aa103";
    rpc.mockResolvedValue({ data: { cambios: 1, ubicacion: { actualizados: 1, fallidos: 0 } }, error: null });
    const loteConUbicacion = {
      ...lote,
      tallerUbicacionId: tallerId,
      filas: [{ s: 0, r: 2, codigo: " 000A ", ubicacion: "  Estante B-3  " }],
    };
    const response = await POST(new Request(url, {
      method: "POST",
      body: JSON.stringify({ ...loteConUbicacion, accion: "confirmar", clave, revisiones: { 0: "a".repeat(64) } }),
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { cambios: 1, ubicacion: { actualizados: 1, fallidos: 0 } } });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("rpc_importar_catalogo_productos", expect.objectContaining({
      p_taller_ubicacion: tallerId,
      p_filas: [{ s: 0, r: 2, codigo: "000A", ubicacion: "Estante B-3" }],
    }));
    expect(from).not.toHaveBeenCalled();
  });

  it("no crea stock al revisar aunque lleguen altas y sucursales", async () => {
    rpc.mockResolvedValue({ data: { filas: [], puedeCopiar: false }, error: null });
    const response = await POST(new Request(url, {
      method: "POST", body: JSON.stringify({ ...lote, accion: "revisar", altas: ["000A"], tallerIds: ["a62fe43e-bcff-473d-93eb-0b6efe3aa103"] }),
    }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("rpc_importar_catalogo_productos", expect.any(Object));
    expect(from).not.toHaveBeenCalled();
  });

  it("devuelve hoja y fila si cambió un dato revisado", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "40001", details: "0", message: "El lote requiere una nueva revisión." } });
    const response = await POST(new Request(url, { method: "POST", body: JSON.stringify({ ...lote, accion: "confirmar", clave, revisiones: { 0: "a".repeat(64) } }) }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "Hoja «Lista», fila 2. El lote requiere una nueva revisión." });
  });

  it("rechaza el límite de bytes aun sin Content-Length y nunca llama la RPC", async () => {
    const response = await POST(new Request(url, { method: "POST", body: "0".repeat(MAX_CATALOGO_REQUEST + 1) }));
    expect(response.status).toBe(413);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("usa venta de DolarApi y su fecha", async () => {
    const fechaActualizacion = "2026-12-07T14:32:00.000Z";
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ compra: 1640, venta: 1660, fechaActualizacion }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(new Request(`${url}?cotizacion=1`));
    expect(await response.json()).toEqual({ data: { venta: 1660, fecha: fechaActualizacion } });
    expect(fetchMock).toHaveBeenCalledWith("https://dolarapi.com/v1/dolares/blue", expect.objectContaining({ cache: "no-store" }));
    expect(rpc).not.toHaveBeenCalled();
  });
});
