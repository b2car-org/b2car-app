import { describe, expect, it } from "vitest";
import {
  detectarPorcentajeDescuentoUniforme,
  distribuirDescuentoGeneral,
  type DescuentoGeneralLine,
} from "./arreglosDescuentoGeneral";

const sampleLines: DescuentoGeneralLine[] = [
  { id: "svc-1", kind: "servicio", subtotal: 10000, descuentoActual: 0 },
  { id: "svc-2", kind: "servicio", subtotal: 5000, descuentoActual: 0 },
  { id: "rep-1", kind: "repuesto", subtotal: 25000, descuentoActual: 0 },
];

describe("distribuirDescuentoGeneral", () => {
  it("aplica un porcentaje uniforme a todas las líneas", () => {
    const res = distribuirDescuentoGeneral({
      lines: sampleLines,
      mode: "percent",
      value: 10,
      scope: "ALL",
    });

    expect(res.targetSubtotal).toBe(40000);
    expect(res.targetDescuento).toBe(4000);
    expect(res.totalDescuentoResultante).toBe(4000);
    expect(res.descuentoById).toEqual({
      "svc-1": 1000,
      "svc-2": 500,
      "rep-1": 2500,
    });
    expect(res.updates).toHaveLength(3);
  });

  it("prorratea un monto fijo y ajusta centavos de redondeo para cerrar exacto", () => {
    const oddLines: DescuentoGeneralLine[] = [
      { id: "a", kind: "servicio", subtotal: 100, descuentoActual: 0 },
      { id: "b", kind: "servicio", subtotal: 100, descuentoActual: 0 },
      { id: "c", kind: "repuesto", subtotal: 100, descuentoActual: 0 },
    ];

    const res = distribuirDescuentoGeneral({
      lines: oddLines,
      mode: "amount",
      value: 100,
      scope: "ALL",
    });

    expect(res.targetDescuento).toBe(100);
    expect(res.totalDescuentoResultante).toBe(100);
    const sum = Object.values(res.descuentoById).reduce((acc, v) => acc + v, 0);
    expect(Math.round(sum * 100)).toBe(10000);
  });

  it("permite aplicar solo a servicios sin tocar repuestos", () => {
    const lines: DescuentoGeneralLine[] = [
      { id: "svc-1", kind: "servicio", subtotal: 10000, descuentoActual: 0 },
      { id: "rep-1", kind: "repuesto", subtotal: 20000, descuentoActual: 1000 },
    ];

    const res = distribuirDescuentoGeneral({
      lines,
      mode: "percent",
      value: 20,
      scope: "SERVICIOS",
    });

    expect(res.descuentoById["svc-1"]).toBe(2000);
    expect(res.descuentoById["rep-1"]).toBe(1000);
    expect(res.totalDescuentoResultante).toBe(3000);
    expect(res.updates).toEqual([{ id: "svc-1", kind: "servicio", descuento: 2000 }]);
  });

  it("respeta replaceExisting = false dejando intactas líneas con descuento previo", () => {
    const lines: DescuentoGeneralLine[] = [
      { id: "svc-1", kind: "servicio", subtotal: 10000, descuentoActual: 2500 },
      { id: "rep-1", kind: "repuesto", subtotal: 20000, descuentoActual: 0 },
    ];

    const res = distribuirDescuentoGeneral({
      lines,
      mode: "percent",
      value: 10,
      scope: "ALL",
      replaceExisting: false,
    });

    expect(res.descuentoById["svc-1"]).toBe(2500);
    expect(res.descuentoById["rep-1"]).toBe(2000);
    expect(res.totalDescuentoResultante).toBe(4500);
  });

  it("quita descuentos al aplicar 0%", () => {
    const lines: DescuentoGeneralLine[] = [
      { id: "svc-1", kind: "servicio", subtotal: 10000, descuentoActual: 1000 },
      { id: "rep-1", kind: "repuesto", subtotal: 20000, descuentoActual: 2000 },
    ];

    const res = distribuirDescuentoGeneral({
      lines,
      mode: "percent",
      value: 0,
      scope: "ALL",
    });

    expect(res.totalDescuentoResultante).toBe(0);
    expect(res.updates).toHaveLength(2);
  });
});

describe("detectarPorcentajeDescuentoUniforme", () => {
  it("detecta un porcentaje uniforme cuando todas las líneas tienen el mismo %", () => {
    const pct = detectarPorcentajeDescuentoUniforme([
      { id: "1", kind: "servicio", subtotal: 10000, descuentoActual: 1500 },
      { id: "2", kind: "repuesto", subtotal: 20000, descuentoActual: 3000 },
    ]);
    expect(pct).toBe(15);
  });

  it("devuelve null cuando los descuentos son heterogéneos", () => {
    const pct = detectarPorcentajeDescuentoUniforme([
      { id: "1", kind: "servicio", subtotal: 10000, descuentoActual: 2000 },
      { id: "2", kind: "repuesto", subtotal: 20000, descuentoActual: 0 },
    ]);
    expect(pct).toBeNull();
  });
});
