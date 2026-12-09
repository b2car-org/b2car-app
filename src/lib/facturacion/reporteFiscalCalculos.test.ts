import { describe, expect, it } from "vitest";
import type { FiscalHeader, FiscalLine, FiscalSource } from "@/app/api/facturas/export/facturasReporteRepository";
import { addFiscalCents, buildFiscalReport, fiscalCents } from "./reporteFiscalCalculos";
import { FISCAL_MONEY_KEYS } from "./reporteFiscal";
import {
  fiscalTestCorte,
  fiscalTestFilters,
  fiscalTestHeader,
  fiscalTestId,
  fiscalTestLine,
} from "./reporteFiscalTestData";

type BuildReportOptions = {
  headers?: FiscalHeader[];
  lines?: FiscalLine[];
  associated?: FiscalHeader[];
  productCategories?: Map<string, string[]>;
  arregloCategories?: Map<string, string>;
};

function buildReport({
  headers = [fiscalTestHeader()],
  lines = [fiscalTestLine()],
  associated = [],
  productCategories,
  arregloCategories,
}: BuildReportOptions = {}) {
  const source: FiscalSource = {
    headers,
    lines,
    associated,
    ...(productCategories ? { productCategories } : {}),
    ...(arregloCategories ? { arregloCategories } : {}),
  };
  return buildFiscalReport(source, "tenant-a", fiscalTestFilters, fiscalTestCorte);
}

const cents = (amount: number) => Math.round(amount * 100);

describe("reporteFiscalCalculos", () => {
  describe("Desglose de IVA por tipo de comprobante", () => {
    it("acumula montos gravados al 21%, exentos y no gravados desde sus importes históricos", () => {
      const report = buildReport({
        headers: [
          fiscalTestHeader({
            importe_neto_gravado: 300,
            importe_iva: 63,
            importe_exento: 50,
            importe_no_gravado: 30,
            total: 443,
          }),
        ],
        lines: [
          fiscalTestLine({ importe_neto: 300, importe_iva: 63, importe_total: 363 }),
          fiscalTestLine({
            tratamiento_iva: "EXENTO",
            iva_alicuota_id: null,
            importe_neto: 50,
            importe_iva: 0,
            importe_total: 50,
          }),
          fiscalTestLine({
            tratamiento_iva: "NO_GRAVADO",
            iva_alicuota_id: null,
            importe_neto: 30,
            importe_iva: 0,
            importe_total: 30,
          }),
        ],
      });

      expect(report.rows[0]).toMatchObject({
        base21: cents(300),
        iva21: cents(63),
        baseTotal: cents(300),
        exento: cents(50),
        noGravado: cents(30),
        total: cents(443),
        estadoDesglose: "COMPLETO",
      });
    });

    it("en comprobantes clase C separa el neto sin IVA, exento y no gravado", () => {
      const report = buildReport({
        headers: [
          fiscalTestHeader({
            clase_comprobante: "C",
            tipo_comprobante: 11,
            importe_iva: 0,
            importe_exento: 50,
            importe_no_gravado: 20,
            total: 170,
          }),
        ],
        lines: [],
      });

      expect(report.rows[0]).toMatchObject({
        sinIvaC: cents(100),
        netoGravado: 0,
        baseTotal: 0,
        base21: 0,
        iva21: 0,
        ivaTotal: 0,
        exento: cents(50),
        noGravado: cents(20),
        total: cents(170),
        estadoDesglose: "NO_APLICA_C",
      });
    });

    it("en clase C histórica con IVA incompatible conserva el IVA y registra advertencia", () => {
      const report = buildReport({
        headers: [fiscalTestHeader({ clase_comprobante: "C" })],
        lines: [],
      });

      expect(report.rows[0].ivaTotal).toBe(cents(21));
      expect(report.rows[0].estadoDesglose).toBe("NO_APLICA_C");
      expect(report.rows[0].observaciones).toMatch(/Inconsistencia clase C/);
    });

    it("en clase C distingue un importe desconocido de la no aplicación de IVA", () => {
      const report = buildReport({
        headers: [fiscalTestHeader({ clase_comprobante: "C", importe_neto_gravado: null })],
        lines: [],
      });

      expect(report.rows[0].estadoDesglose).toBe("NO_APLICA_C");
      expect(report.rows[0].sinIvaC).toBeNull();
      expect(report.summary.incompletos).toBe(1);
      expect(report.summary.missing.sinIvaC).toBe(1);
    });

    it("conserva la cabecera histórica al 10,5% sin atribuir esa base al 21%", () => {
      const report = buildReport({
        headers: [fiscalTestHeader({ importe_iva: 10.5, total: 110.5 })],
        lines: [
          fiscalTestLine({
            iva_alicuota_id: 4,
            iva_alicuota: 10.5,
            importe_iva: 10.5,
            importe_total: 110.5,
          }),
        ],
      });

      expect(report.rows[0]).toMatchObject({
        netoGravado: cents(100),
        ivaTotal: cents(10.5),
        total: cents(110.5),
        base21: 0,
        iva21: 0,
        baseTotal: null,
        estadoDesglose: "INCOMPLETO",
      });
      expect(report.rows[0].observaciones).toContain("10.5% (ID 4)");
      expect(report.summary.parciales).toBe(1);
    });

    it("en comprobantes mixtos imputa al 21% solo las líneas verificables al 21%", () => {
      const report = buildReport({
        headers: [fiscalTestHeader({ importe_neto_gravado: 200, importe_iva: 31.5, total: 231.5 })],
        lines: [
          fiscalTestLine(),
          fiscalTestLine({
            iva_alicuota_id: 4,
            iva_alicuota: 10.5,
            importe_iva: 10.5,
            importe_total: 110.5,
          }),
        ],
      });

      expect(report.rows[0]).toMatchObject({
        base21: cents(100),
        iva21: cents(21),
        baseTotal: null,
      });
    });

    it("no imputa al 21% una línea con identificación de tasa inconsistente", () => {
      const report = buildReport({
        lines: [fiscalTestLine({ iva_alicuota: 10.5 })],
      });

      expect(report.rows[0].iva21).toBeNull();
    });
  });

  describe("Notas de Crédito y Débito", () => {
    it("aplica signo negativo a todos los importes de una Nota de Crédito, incluidos tributos", () => {
      const report = buildReport({
        headers: [
          fiscalTestHeader({
            documento_tipo: "NOTA_CREDITO",
            importe_tributos: 15,
            otros_impuestos_nacionales: 12,
            total: 136,
          }),
        ],
      });
      const row = report.rows[0];

      for (const key of FISCAL_MONEY_KEYS) {
        expect(row[key]).toBeLessThanOrEqual(0);
      }
      expect(row.otrosTributos).toBe(cents(-15));
      expect(row.impuestosNacionales).toBe(cents(-12));
    });

    it("referencia la factura asociada en una Nota de Crédito sin incorporarla como fila propia", () => {
      const original = fiscalTestHeader({
        id: fiscalTestId(2),
        fecha_comprobante: "2026-09-15",
        total: 242,
      });
      const report = buildReport({
        headers: [
          fiscalTestHeader({
            documento_tipo: "NOTA_CREDITO",
            tipo_comprobante: 3,
            documento_asociado_id: original.id,
          }),
        ],
        associated: [original],
      });

      expect(report.rows).toHaveLength(1);
      expect(report.rows[0]).toMatchObject({
        netoGravado: cents(-100),
        ivaTotal: cents(-21),
        base21: cents(-100),
        iva21: cents(-21),
        total: cents(-121),
        asociado: "Factura A 00005-00000103",
      });
    });

    it("concilia los totales de Factura, Nota de Crédito y Nota de Débito en el resumen", () => {
      const headers = [
        fiscalTestHeader(),
        fiscalTestHeader({ id: fiscalTestId(2), documento_tipo: "NOTA_CREDITO" }),
        fiscalTestHeader({
          id: fiscalTestId(3),
          documento_tipo: "NOTA_DEBITO",
          importe_neto_gravado: 50,
          importe_iva: 10.5,
          total: 60.5,
        }),
      ];
      const lines = headers.map((h) =>
        fiscalTestLine({
          factura_id: h.id,
          importe_neto: h.importe_neto_gravado,
          importe_iva: h.importe_iva,
          importe_total: h.total,
        }),
      );

      const report = buildReport({ headers, lines });

      expect(report.summary.amounts.total).toBe(cents(60.5));
      expect(report.summary).toMatchObject({ facturas: 1, nc: 1, nd: 1, cantidad: 3 });
    });
  });

  describe("Detalle simplificado", () => {
    it("expande las líneas originales del detalle simplificado sin sumar el contenedor", () => {
      const report = buildReport({
        headers: [
          fiscalTestHeader({
            clase_comprobante: "B",
            tipo_comprobante: 6,
            importe_neto_gravado: 100,
            importe_iva: 21,
            importe_exento: 50,
            total: 171,
          }),
        ],
        lines: [
          fiscalTestLine({
            importe_neto: 150,
            importe_iva: 21,
            importe_total: 171,
            snapshot: {
              detalleSimplificado: true,
              lineasOriginales: [
                {
                  ordinal: 1,
                  origen: "SERVICIO",
                  sourceId: "det-1",
                  descripcion: "Mano de obra",
                  cantidad: 1.5,
                  importeUnitario: 80.67,
                  tratamientoIva: "GRAVADO",
                  ivaAlicuotaId: 5,
                  ivaAlicuota: 21,
                  importeNeto: 100,
                  importeIva: 21,
                  importeTotal: 121,
                },
                {
                  ordinal: 2,
                  origen: "REPUESTO",
                  sourceId: "ol-1",
                  codigo: "EX-1",
                  descripcion: "Ítem exento sin categoría",
                  cantidad: 1,
                  importeUnitario: 50,
                  tratamientoIva: "EXENTO",
                  ivaAlicuota: 0,
                  importeNeto: 50,
                  importeIva: 0,
                  importeTotal: 50,
                  snapshot: { producto: { id: "prod-sin-cat" } },
                },
              ],
            },
          }),
        ],
        arregloCategories: new Map([["det-1", "Service"]]),
      });

      expect(report.rows[0]).toMatchObject({
        base21: cents(100),
        iva21: cents(21),
        exento: cents(50),
        total: cents(171),
        estadoDesglose: "COMPLETO",
      });
      expect(report.lineRows).toHaveLength(2);
      expect(report.lineRows[0]).toMatchObject({
        origen: "Arreglo",
        categoria: "Service",
        cantidad: 1.5,
        tratamientoIva: "Gravado",
        importeTotal: cents(121),
      });
      expect(report.lineRows[1]).toMatchObject({
        origen: "Arreglo",
        categoria: "",
        tratamientoIva: "Exento",
        alicuotaIva: null,
        importeIva: 0,
        importeTotal: cents(50),
      });
    });

    it.each([null, [], [{}], "inválido"])(
      "marca el desglose como incompleto cuando las líneas originales son inválidas: %j",
      (lineasOriginales) => {
        const report = buildReport({
          lines: [
            fiscalTestLine({
              snapshot: { detalleSimplificado: true, lineasOriginales },
            }),
          ],
        });

        expect(report.rows[0].base21).toBeNull();
        expect(report.rows[0].iva21).toBeNull();
        expect(report.rows[0].estadoDesglose).toBe("INCOMPLETO");
        expect(report.rows[0].ivaTotal).toBe(cents(21));
        expect(report.rows[0].observaciones).toMatch(/simplificados/);
      },
    );
  });

  describe("Facturas con descuento", () => {
    it.each([
      {
        label: "Factura A",
        header: { clase_comprobante: "A" as const, tipo_comprobante: 1, importe_neto_gravado: 160, importe_iva: 33.6, total: 193.6 },
        line: { cantidad: 2, importe_unitario: 100, subtotal: 200, importe_neto: 160, importe_iva: 33.6, importe_total: 193.6 },
        expectedRow: { estadoDesglose: "COMPLETO", base21: cents(160), iva21: cents(33.6), total: cents(193.6) },
        expectedLine: { precioUnitario: cents(96.8), netoBase: cents(160), importeIva: cents(33.6), importeTotal: cents(193.6) },
      },
      {
        label: "Factura B",
        header: { clase_comprobante: "B" as const, tipo_comprobante: 6, importe_neto_gravado: 160, importe_iva: 33.6, total: 193.6 },
        line: { cantidad: 1, importe_unitario: 242, subtotal: 242, importe_neto: 160, importe_iva: 33.6, importe_total: 193.6 },
        expectedRow: { estadoDesglose: "COMPLETO", base21: cents(160), iva21: cents(33.6), total: cents(193.6) },
        expectedLine: { precioUnitario: cents(193.6), netoBase: cents(160), importeIva: cents(33.6), importeTotal: cents(193.6) },
      },
      {
        label: "Factura C",
        header: { clase_comprobante: "C" as const, tipo_comprobante: 11, importe_neto_gravado: 150, importe_iva: 0, total: 150 },
        line: { cantidad: 1, importe_unitario: 200, subtotal: 200, iva_alicuota_id: null, iva_alicuota: 0, importe_neto: 150, importe_iva: 0, importe_total: 150 },
        expectedRow: { estadoDesglose: "NO_APLICA_C", sinIvaC: cents(150), ivaTotal: 0, total: cents(150) },
        expectedLine: { precioUnitario: cents(150), netoBase: cents(150), importeIva: 0, importeTotal: cents(150) },
      },
    ])("concilia $label con descuento por línea usando el importe efectivo post-descuento", ({ header, line, expectedRow, expectedLine }) => {
      const report = buildReport({
        headers: [fiscalTestHeader(header)],
        lines: [fiscalTestLine(line)],
      });

      expect(report.rows[0]).toMatchObject(expectedRow);
      expect(report.rows[0].observaciones).toBe("");
      expect(report.lineRows[0]).toMatchObject(expectedLine);
    });

    it("trata una línea bonificada al 100% con descuento total como importe 0 conocido y no como faltante", () => {
      const report = buildReport({
        headers: [fiscalTestHeader({ importe_neto_gravado: 100, importe_iva: 21, total: 121 })],
        lines: [
          fiscalTestLine(),
          fiscalTestLine({
            id: fiscalTestId(10001),
            ordinal: 2,
            descripcion: "Mano de obra bonificada",
            cantidad: 1,
            importe_unitario: 50,
            subtotal: 50,
            importe_neto: 0,
            importe_iva: 0,
            importe_total: 0,
          }),
        ],
      });

      expect(report.rows[0]).toMatchObject({
        estadoDesglose: "COMPLETO",
        total: cents(121),
      });
      expect(report.summary.incompletos).toBe(0);
      expect(report.lineRows[1]).toMatchObject({
        producto: "Mano de obra bonificada",
        precioUnitario: 0,
        netoBase: 0,
        importeIva: 0,
        importeTotal: 0,
      });
    });

    it("expande detalleSimplificado con líneas descontadas conciliando neto, IVA y exento con la cabecera", () => {
      const report = buildReport({
        headers: [
          fiscalTestHeader({
            clase_comprobante: "B",
            tipo_comprobante: 6,
            importe_neto_gravado: 80,
            importe_iva: 16.8,
            importe_exento: 30,
            total: 126.8,
          }),
        ],
        lines: [
          fiscalTestLine({
            importe_neto: 110,
            importe_iva: 16.8,
            importe_total: 126.8,
            snapshot: {
              detalleSimplificado: true,
              lineasOriginales: [
                {
                  ordinal: 1,
                  origen: "SERVICIO",
                  sourceId: "det-1",
                  descripcion: "Servicio con descuento",
                  cantidad: 1,
                  importeUnitario: 121,
                  descuento: 24.2,
                  tratamientoIva: "GRAVADO",
                  ivaAlicuotaId: 5,
                  ivaAlicuota: 21,
                  importeNeto: 80,
                  importeIva: 16.8,
                  importeTotal: 96.8,
                },
                {
                  ordinal: 2,
                  origen: "REPUESTO",
                  sourceId: "ol-1",
                  descripcion: "Repuesto exento con descuento",
                  cantidad: 1,
                  importeUnitario: 50,
                  descuento: 20,
                  tratamientoIva: "EXENTO",
                  ivaAlicuota: 0,
                  importeNeto: 30,
                  importeIva: 0,
                  importeTotal: 30,
                },
              ],
            },
          }),
        ],
      });

      expect(report.rows[0]).toMatchObject({
        estadoDesglose: "COMPLETO",
        base21: cents(80),
        iva21: cents(16.8),
        exento: cents(30),
        total: cents(126.8),
      });
      expect(report.lineRows).toHaveLength(2);
      expect(report.lineRows[0]).toMatchObject({
        precioUnitario: cents(96.8),
        netoBase: cents(80),
        importeIva: cents(16.8),
        importeTotal: cents(96.8),
      });
      expect(report.lineRows[1]).toMatchObject({
        precioUnitario: cents(30),
        netoBase: cents(30),
        importeIva: 0,
        importeTotal: cents(30),
      });
    });

    it("concilia en cero una factura con descuento anulada por su Nota de Crédito emitida por el neto", () => {
      const factura = fiscalTestHeader({
        id: fiscalTestId(1),
        importe_neto_gravado: 160,
        importe_iva: 33.6,
        total: 193.6,
      });
      const nc = fiscalTestHeader({
        id: fiscalTestId(2),
        documento_tipo: "NOTA_CREDITO",
        tipo_comprobante: 3,
        documento_asociado_id: factura.id,
        importe_neto_gravado: 160,
        importe_iva: 33.6,
        total: 193.6,
      });
      const lines = [factura, nc].map((h, index) =>
        fiscalTestLine({
          id: fiscalTestId(100 + index),
          factura_id: h.id,
          importe_unitario: 200,
          importe_neto: 160,
          importe_iva: 33.6,
          importe_total: 193.6,
        }),
      );

      const report = buildReport({ headers: [factura, nc], lines, associated: [factura] });

      expect(report.summary.amounts).toMatchObject({
        netoGravado: 0,
        base21: 0,
        iva21: 0,
        ivaTotal: 0,
        total: 0,
      });
      expect(report.lineRows.reduce((sum, row) => sum + (row.importeTotal ?? 0), 0)).toBe(0);
    });
  });

  describe("Identidad histórica y auditoría", () => {
    it("conserva los snapshots históricos de emisor y receptor sin usar datos actuales ni mutar las fuentes", () => {
      const source: FiscalSource = {
        headers: [
          fiscalTestHeader({
            tipo_comprobante: 201,
            origen_tipo: "VENTA",
            operacion_id: "venta-ficticia",
            receptor_snapshot: {
              nombre: "Receptor alternativo histórico",
              numeroDocumento: "0",
              tipoDocumento: 99,
              condicionIvaReceptorId: 5,
            },
          }),
        ],
        lines: [fiscalTestLine()],
        associated: [],
      };
      const snapshotBefore = JSON.stringify(source);

      const report = buildFiscalReport(source, "tenant-a", fiscalTestFilters, fiscalTestCorte);

      expect(report.rows[0]).toMatchObject({
        receptor: "Receptor alternativo histórico",
        documentoNumero: "0",
        documentoTipo: "99 - Consumidor final sin identificar",
        tipo: "Factura A FCE MiPyME",
        codigoArca: "201",
        origen: "VENTA",
        origenId: "venta-ficticia",
      });
      expect(report.summary.emisores).toEqual([{ cuit: "20111111112", razonSocial: "Emisor ficticio" }]);
      expect(JSON.stringify(source)).toBe(snapshotBefore);
    });

    it("preserva desconocidos y advierte campos o identificadores ausentes", () => {
      const report = buildReport({
        headers: [
          fiscalTestHeader({
            importe_iva: null,
            emisor_snapshot: {},
            receptor_snapshot: { tipoDocumento: 123, condicionIvaReceptorId: 123 },
            numero_comprobante: null,
          }),
        ],
        lines: [],
      });

      expect(report.rows[0]).toMatchObject({
        ivaTotal: null,
        base21: null,
        baseTotal: null,
        documentoTipo: "123 - Desconocido",
        condicionIva: "123 - Desconocida",
        numero: "",
      });
      expect(report.rows[0].observaciones).toContain("CUIT emisor");
    });

    it("deja indeterminado el 21% si falta el detalle de líneas aunque exista el IVA total", () => {
      const report = buildReport({ lines: [] });

      expect(report.rows[0]).toMatchObject({
        ivaTotal: cents(21),
        base21: null,
        iva21: null,
        baseTotal: null,
        estadoDesglose: "INCOMPLETO",
      });
      expect(report.summary.amounts.base21).toBeNull();
      expect(report.summary.missing.base21).toBe(1);
    });

    it("conserva diferencias de un centavo entre detalle y cabecera sin ajustar las fuentes", () => {
      const report = buildReport({
        lines: [fiscalTestLine({ importe_iva: 20.99, importe_total: 120.99 })],
      });

      expect(report.rows[0]).toMatchObject({
        iva21: cents(20.99),
        ivaTotal: cents(21),
        total: cents(121),
        estadoDesglose: "INCOMPLETO",
      });
      expect(report.rows[0].observaciones).toContain("IVA 21% (detalle - cabecera): -0.01");
    });

    it("conserva tributos agregados e impuestos nacionales informativos sin detalle y omite provincia", () => {
      const report = buildReport({
        headers: [
          fiscalTestHeader({
            importe_tributos: 15,
            otros_impuestos_nacionales: 12,
            total: 136,
          }),
        ],
      });

      expect(report.rows[0]).toMatchObject({
        otrosTributos: cents(15),
        impuestosNacionales: cents(12),
        total: cents(136),
        jurisdiccion: "",
      });
      expect(report.rows[0]).not.toHaveProperty("provincia");
      expect(report.rows[0].observaciones).toContain("sin detalle");
      expect(report.rows[0].observaciones).not.toMatch(/provincia/i);
      expect(report.rows[0].observaciones).not.toContain("Diferencia total");
    });

    it("no expone datos de un comprobante asociado de otro tenant y advierte fallback a created_at", () => {
      const report = buildReport({
        headers: [fiscalTestHeader({ documento_asociado_id: fiscalTestId(2), autorizada_at: null })],
        associated: [
          fiscalTestHeader({
            id: fiscalTestId(2),
            tenant_id: "tenant-b",
            numero_comprobante: 999,
          }),
        ],
      });

      expect(report.rows[0].asociado).toBe("");
      expect(report.rows[0].observaciones).toContain("no disponible en el tenant");
      expect(report.rows[0].observaciones).toContain("created_at");
      expect(report.rows[0].observaciones).not.toContain("999");
    });
  });

  describe("Resumen y subtotales por emisor", () => {
    it("agrupa subtotales por CUIT y clase conciliando exactamente con el detalle", () => {
      const report = buildReport({
        headers: [
          fiscalTestHeader(),
          fiscalTestHeader({ id: fiscalTestId(2), clase_comprobante: "C", importe_iva: 0, total: 100 }),
          fiscalTestHeader({
            id: fiscalTestId(3),
            emisor_snapshot: { cuit: "20222222223", razonSocial: "Segundo ficticio" },
          }),
        ],
      });

      expect(report.summary.subtotals).toHaveLength(3);
      expect(report.summary.emisores).toHaveLength(2);
      for (const key of FISCAL_MONEY_KEYS) {
        expect(report.summary.amounts[key]).toBe(
          report.rows.reduce((sum, row) => sum + (row[key] ?? 0), 0),
        );
      }
      expect(report.summary.missing.base21).toBe(1);
      expect(report.summary.incompletos).toBe(1);
    });

    it("en período vacío devuelve montos en cero, sin emisores ni líneas", () => {
      const report = buildReport({ headers: [], lines: [] });

      expect(report.summary).toMatchObject({
        cantidad: 0,
        facturas: 0,
        nc: 0,
        nd: 0,
        incompletos: 0,
        emisores: [],
        subtotals: [],
      });
      for (const key of FISCAL_MONEY_KEYS) {
        expect(report.summary.amounts[key]).toBe(0);
      }
      expect(report.lineRows).toEqual([]);
    });
  });

  describe("Detalle por concepto (lineRows)", () => {
    it("proyecta líneas de venta directa con múltiples categorías de producto", () => {
      const report = buildReport({
        headers: [fiscalTestHeader({ origen_tipo: "VENTA", arreglo_id: null, operacion_id: "op-1" })],
        lines: [
          fiscalTestLine({
            origen: "VENTA",
            codigo: "ACE-1",
            descripcion: "Aceite 5W30",
            cantidad: 2,
            importe_unitario: 60.5,
            importe_neto: 100,
            importe_iva: 21,
            importe_total: 121,
            snapshot: { producto: { id: "prod-1" } },
          }),
        ],
        productCategories: new Map([["prod-1", ["Lubricantes", "Filtros"]]]),
      });

      expect(report.lineRows).toHaveLength(1);
      expect(report.lineRows[0]).toMatchObject({
        origen: "Venta directa",
        categoria: "Lubricantes, Filtros",
        codigo: "ACE-1",
        cantidad: 2,
        precioUnitario: cents(60.5),
        tratamientoIva: "Gravado",
        alicuotaIva: 21,
        importeTotal: cents(121),
      });
    });

    it("proyecta líneas de comprobante clase C sin IVA ni alícuota y con categoría de servicio", () => {
      const report = buildReport({
        headers: [fiscalTestHeader({ clase_comprobante: "C", tipo_comprobante: 11, importe_iva: 0, total: 100 })],
        lines: [
          fiscalTestLine({
            origen: "SERVICIO",
            source_id: "det-2",
            descripcion: "Alineación",
            cantidad: 1,
            importe_unitario: 100,
            tratamiento_iva: "GRAVADO",
            iva_alicuota_id: null,
            iva_alicuota: 0,
            importe_neto: 100,
            importe_iva: 0,
            importe_total: 100,
          }),
        ],
        arregloCategories: new Map([["det-2", "Frenos"]]),
      });

      expect(report.lineRows[0]).toMatchObject({
        categoria: "Frenos",
        tratamientoIva: "Sin IVA (C)",
        alicuotaIva: null,
        importeIva: 0,
        netoBase: cents(100),
        importeTotal: cents(100),
      });
    });

    it("en Notas de Crédito aplica signo negativo y resuelve categoría desde la línea original o concepto propio", () => {
      const original = fiscalTestHeader({ id: fiscalTestId(1) });
      const report = buildReport({
        headers: [
          fiscalTestHeader({
            id: fiscalTestId(4),
            documento_tipo: "NOTA_CREDITO",
            tipo_comprobante: 3,
            documento_asociado_id: original.id,
            total: 131,
          }),
        ],
        lines: [
          fiscalTestLine({
            id: fiscalTestId(104),
            factura_id: fiscalTestId(4),
            ordinal: 1,
            origen: "AJUSTE",
            codigo: "ACE-1",
            descripcion: "Aceite 5W30",
            cantidad: 1,
            importe_unitario: 121,
            importe_neto: 100,
            importe_iva: 21,
            importe_total: 121,
            snapshot: { lineaOriginal: { producto: { id: "prod-1" } } },
          }),
          fiscalTestLine({
            id: fiscalTestId(105),
            factura_id: fiscalTestId(4),
            ordinal: 2,
            origen: "AJUSTE",
            codigo: null,
            descripcion: "Bonificación",
            cantidad: 1,
            importe_unitario: 10,
            importe_neto: 8.26,
            importe_iva: 1.74,
            importe_total: 10,
            snapshot: { conceptoPropio: true },
          }),
        ],
        associated: [original],
        productCategories: new Map([["prod-1", ["Lubricantes", "Filtros"]]]),
      });

      expect(report.lineRows).toHaveLength(2);
      expect(report.lineRows[0]).toMatchObject({
        categoria: "Lubricantes, Filtros",
        codigo: "ACE-1",
        cantidad: 1,
        precioUnitario: cents(121),
        netoBase: cents(-100),
        importeIva: cents(-21),
        importeTotal: cents(-121),
      });
      expect(report.lineRows[1]).toMatchObject({
        categoria: "",
        producto: "Bonificación",
        netoBase: cents(-8.26),
        importeIva: cents(-1.74),
        importeTotal: cents(-10),
      });
    });
  });

  describe("Precisión numérica de centavos", () => {
    it("convierte decimales exactamente y rechaza valores inválidos o fuera del rango seguro", () => {
      expect(fiscalCents(0.29)).toBe(29);
      expect(fiscalCents("999999999999.99")).toBe(99999999999999);
      expect(fiscalCents("0.01")).toBe(1);
      expect(fiscalCents("90071992547409.91")).toBe(Number.MAX_SAFE_INTEGER);

      for (const invalid of [null, undefined, "", "1.234", NaN, Infinity, "-1", "1e5"]) {
        expect(fiscalCents(invalid)).toBeNull();
      }
      expect(() => fiscalCents("90071992547409.92")).toThrow(/seguro/);
      expect(() => addFiscalCents(Number.MAX_SAFE_INTEGER, 1)).toThrow(/seguro/);
    });
  });
});
