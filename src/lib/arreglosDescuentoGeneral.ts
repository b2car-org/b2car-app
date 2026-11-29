export type DescuentoGeneralScope = "ALL" | "SERVICIOS" | "REPUESTOS";
export type DescuentoGeneralMode = "percent" | "amount";

export type DescuentoGeneralLine = {
  id: string;
  kind: "servicio" | "repuesto";
  subtotal: number;
  descuentoActual: number;
};

export type DescuentoGeneralUpdate = {
  id: string;
  kind: "servicio" | "repuesto";
  descuento: number;
};

export type DistribuirDescuentoResult = {
  updates: DescuentoGeneralUpdate[];
  descuentoById: Record<string, number>;
  targetSubtotal: number;
  targetDescuento: number;
  totalDescuentoResultante: number;
};

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function toCents(n: number): number {
  return Math.round((Number(n) || 0) * 100);
}

function fromCents(cents: number): number {
  return cents / 100;
}

export function matchesScope(
  kind: "servicio" | "repuesto",
  scope: DescuentoGeneralScope
): boolean {
  if (scope === "ALL") return true;
  if (scope === "SERVICIOS") return kind === "servicio";
  return kind === "repuesto";
}

/**
 * Distribuye un descuento general (% o monto fijo) proporcionalmente entre las líneas
 * alcanzadas, ajustando diferencias de redondeo en centavos para que la suma cierre exacto.
 */
export function distribuirDescuentoGeneral(params: {
  lines: DescuentoGeneralLine[];
  mode: DescuentoGeneralMode;
  value: number;
  scope: DescuentoGeneralScope;
  replaceExisting?: boolean;
}): DistribuirDescuentoResult {
  const { lines, mode, value, scope, replaceExisting = true } = params;

  const targetLines = lines.filter((line) => {
    if (toCents(line.subtotal) <= 0) return false;
    if (!matchesScope(line.kind, scope)) return false;
    if (!replaceExisting && toCents(line.descuentoActual) > 0) return false;
    return true;
  });

  const descuentoById: Record<string, number> = {};
  for (const line of lines) {
    descuentoById[line.id] = round2(Math.max(0, Math.min(line.subtotal, line.descuentoActual)));
  }

  const targetSubtotalCents = targetLines.reduce((sum, l) => sum + toCents(l.subtotal), 0);

  if (targetLines.length === 0 || targetSubtotalCents <= 0) {
    const currentTotal = Object.values(descuentoById).reduce((sum, d) => sum + d, 0);
    return {
      updates: [],
      descuentoById,
      targetSubtotal: 0,
      targetDescuento: 0,
      totalDescuentoResultante: round2(currentTotal),
    };
  }

  const numericValue = Number.isFinite(value) ? value : 0;
  const targetDiscountCents =
    mode === "percent"
      ? Math.round(targetSubtotalCents * (Math.max(0, Math.min(100, numericValue)) / 100))
      : Math.max(0, Math.min(targetSubtotalCents, toCents(numericValue)));

  const allocations = targetLines.map((line) => {
    const lineSubCents = toCents(line.subtotal);
    const raw =
      mode === "percent"
        ? Math.round(lineSubCents * (Math.max(0, Math.min(100, numericValue)) / 100))
        : Math.round((targetDiscountCents * lineSubCents) / targetSubtotalCents);
    return {
      line,
      lineSubCents,
      cents: Math.max(0, Math.min(lineSubCents, raw)),
    };
  });

  let diff = targetDiscountCents - allocations.reduce((sum, a) => sum + a.cents, 0);

  // Ajustar diferencia de redondeo en la línea con mayor margen disponible
  while (diff !== 0) {
    const step = diff > 0 ? 1 : -1;
    let bestIdx = -1;
    let bestCapacity = 0;

    for (let i = 0; i < allocations.length; i++) {
      const a = allocations[i];
      const capacity = step > 0 ? a.lineSubCents - a.cents : a.cents;
      if (capacity > bestCapacity) {
        bestCapacity = capacity;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) break;
    allocations[bestIdx].cents += step;
    diff -= step;
  }

  const updates: DescuentoGeneralUpdate[] = [];
  for (const a of allocations) {
    const nextDesc = fromCents(a.cents);
    const prevDesc = descuentoById[a.line.id] ?? 0;
    descuentoById[a.line.id] = nextDesc;
    if (toCents(nextDesc) !== toCents(prevDesc)) {
      updates.push({
        id: a.line.id,
        kind: a.line.kind,
        descuento: nextDesc,
      });
    }
  }

  const totalDescuentoResultante = round2(
    Object.values(descuentoById).reduce((sum, d) => sum + d, 0)
  );

  return {
    updates,
    descuentoById,
    targetSubtotal: fromCents(targetSubtotalCents),
    targetDescuento: fromCents(targetDiscountCents),
    totalDescuentoResultante,
  };
}

/**
 * Si todas las líneas con subtotal positivo comparten el mismo porcentaje efectivo
 * de descuento (dentro de una tolerancia de 2 centavos por redondeo), devuelve ese %.
 * Si los descuentos son heterogéneos o no hay descuento, devuelve null.
 */
export function detectarPorcentajeDescuentoUniforme(
  lines: DescuentoGeneralLine[]
): number | null {
  const active = lines.filter((l) => toCents(l.subtotal) > 0);
  if (active.length === 0) return null;

  const totalSub = active.reduce((sum, l) => sum + l.subtotal, 0);
  const totalDesc = active.reduce((sum, l) => sum + Math.max(0, l.descuentoActual), 0);
  if (toCents(totalDesc) <= 0 || totalSub <= 0) return null;

  const overallPct = round2((totalDesc / totalSub) * 100);
  const isUniform = active.every((l) => {
    const expected = round2(l.subtotal * (overallPct / 100));
    return Math.abs(l.descuentoActual - expected) <= 0.02;
  });

  return isUniform ? overallPct : null;
}
