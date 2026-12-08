// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { extraerFilas, inspeccionarCatalogo, sugerirMapeo } from "@/lib/excel/catalogoWorkbook";
import { createCatalogoService } from "./catalogoService";

const supabase = {} as SupabaseClient;
const proveedorId = "a62fe43e-bcff-473d-93eb-0b6efe3aa101";

function fixture() {
  return {
    general: vi.fn().mockResolvedValue({ data: [{
      id: "p1", codigo: "0001", nombre: "Motor", marca: null, modelo: null, descripcion: null,
      categorias: ["Motor", "Accesorios"], costo_unitario: 120, precio_unitario: 250,
    }], error: null }),
    proveedor: vi.fn().mockResolvedValue({ data: [{
      id: "v1", codigo_proveedor: "0090", costo_referencia: 82, producto: { codigo: "0002", nombre: "Filtro" },
    }], error: null }),
    importar: vi.fn().mockResolvedValue({ data: { filas: [], puedeCopiar: false }, error: null }),
    copiar: vi.fn(),
    productosPorCodigo: vi.fn().mockResolvedValue([{ id: "p9", codigo: "NUEVO" }]),
    crearStock: vi.fn().mockResolvedValue(null),
  };
}

describe("servicio de catálogo editable", () => {
  it("configura stock de los productos nuevos con la cantidad del Excel en cada sucursal", async () => {
    const repo = fixture();
    const lote = { proveedorId: null, hojas: ["H"], moneda: "ARS" as const, filas: [{ s: 0, r: 2, codigo: "nuevo", stock: "7" }] };
    const resultado = await createCatalogoService(repo).configurarStock(
      supabase, lote, "a62fe43e-bcff-473d-93eb-0b6efe3aa101", { altas: ["NUEVO"], tallerIds: ["t1"] },
    );
    expect(resultado).toEqual({ configurados: 1, fallidos: 0 });
    expect(repo.crearStock).toHaveBeenCalledWith(supabase, expect.objectContaining({ tallerId: "t1", productoId: "p9", cantidad: 7 }));
  });

  it("envía p_taller_ubicacion y ubicacion normalizada en la llamada de importación", async () => {
    const repo = fixture();
    const tallerId = "a62fe43e-bcff-473d-93eb-0b6efe3aa103";
    await createCatalogoService(repo).importar(supabase, {
      proveedorId: null,
      hojas: ["H"],
      moneda: "ARS",
      tallerUbicacionId: tallerId,
      filas: [{ s: 0, r: 2, codigo: "0001", ubicacion: "  Estante A-1  " }],
    });
    expect(repo.importar).toHaveBeenCalledWith(supabase, expect.objectContaining({
      p_taller_ubicacion: tallerId,
      p_filas: [{ s: 0, r: 2, codigo: "0001", ubicacion: "Estante A-1" }],
    }));
  });

  it("incluye productos generales sin stock y reimporta el catálogo con ceros y categorías", async () => {
    const repo = fixture();
    const service = createCatalogoService(repo);
    const { data } = await service.exportar(supabase, null);
    const hoja = data!.worksheets[0];
    expect(hoja.getRow(1).values).toEqual([, "Código", "Nombre", "Marca", "Modelo", "Descripción", "Categorías", "Precio Compra", "Precio Venta"]);
    expect(hoja.getCell("A2").value).toBe("0001");
    expect(hoja.getCell("A2").numFmt).toBe("@");
    const hojas = inspeccionarCatalogo(data!);
    const filas = extraerFilas(hojas, sugerirMapeo(hojas[0], false), false);
    await service.importar(supabase, { proveedorId: null, moneda: "ARS", hojas: [hoja.name], filas });
    expect(repo.importar).toHaveBeenCalledWith(supabase, expect.objectContaining({ p_filas: [{
      s: 0, r: 2, codigo: "0001", nombre: "Motor", categorias: ["Motor", "Accesorios"], compra: 120, venta: 250,
    }], p_cotizacion: null }));
    expect(repo.proveedor).not.toHaveBeenCalled();
  });

  it("convierte la venta en USD sin aplicar su cotización al costo", async () => {
    const repo = fixture();
    await createCatalogoService(repo).importar(supabase, {
      proveedorId, hojas: ["Productos"], moneda: "USD", cotizacion: 1600, cotizacionVenta: 1650.25,
      filas: [
        { s: 0, r: 2, codigo: "0001", compra: 10, venta: "USD 2,50" },
        { s: 0, r: 3, codigo: "0002", venta: 0 },
      ],
    });
    expect(repo.importar).toHaveBeenCalledWith(supabase, expect.objectContaining({
      p_moneda: "USD", p_cotizacion: 1600,
      p_filas: [
        { s: 0, r: 2, codigo: "0001", compra: 10, venta: 4125.63 },
        { s: 0, r: 3, codigo: "0002", venta: 0 },
      ],
    }));
  });

  it("usa el listado del proveedor seleccionado y exporta ambos códigos como texto", async () => {
    const repo = fixture();
    const { data } = await createCatalogoService(repo).exportar(supabase, proveedorId);
    const hoja = data!.worksheets[0];
    expect(repo.proveedor).toHaveBeenCalledWith(supabase, proveedorId);
    expect(repo.general).not.toHaveBeenCalled();
    expect(hoja.getRow(1).values).toEqual([, "Código", "Nombre", "Código del Proveedor", "Precio Compra"]);
    expect(hoja.getRow(2).values).toEqual([, "0002", "Filtro", "0090", 82]);
  });
});
