"use client";

import React from "react";
import { COLOR } from "@/theme/theme";
import type { Operacion } from "@/model/types";
import type { StockItem } from "@/model/stock";
import { formatArs } from "@/lib/format";

type Props = {
  operacion: Operacion;
  stocksById: Record<string, StockItem>;
  isMovimientoFinanciero: boolean;
};

function shortId(value: string) {
  if (!value) return "-";
  return value.slice(0, 8).toUpperCase();
}

export default function OperacionExpandedDetail({
  operacion,
  stocksById,
  isMovimientoFinanciero,
}: Props) {
  const isAllowedTipo =
    operacion.tipo === "COMPRA" || operacion.tipo === "VENTA" || operacion.tipo === "GASTO";
  const hasObservaciones = isAllowedTipo && Boolean(operacion.observaciones?.trim());
  const isVenta = operacion.tipo === "VENTA";

  const subtotalLineas = (operacion.lineas ?? []).reduce(
    (acc, l) => acc + (l.subtotal ?? (l.cantidad || 0) * (l.monto_unitario || 0)),
    0
  );
  const descuentoLineas = (operacion.lineas ?? []).reduce(
    (acc, l) => acc + (l.descuento ?? 0),
    0
  );
  const totalDescuento =
    operacion.descuento != null && operacion.descuento > 0
      ? operacion.descuento
      : descuentoLineas;
  const subtotalOperacion = operacion.subtotal ?? subtotalLineas;
  const totalOperacion =
    operacion.monto_total ?? Math.max(0, subtotalOperacion - totalDescuento);
  const hasDiscount = totalDescuento > 0;

  if (isMovimientoFinanciero) {
    return (
      <div style={styles.expandedExpense}>
        <div style={styles.expandedExpenseDescription}>
          {operacion.descripcion || "Sin descripción"}
        </div>
        <div style={styles.expandedExpenseMeta}>
          {[operacion.categoria_gasto, operacion.cuenta_financiera_nombre]
            .filter(Boolean)
            .join(" · ")}
        </div>
        {hasObservaciones && (
          <div style={styles.observacionesSection} data-testid="operacion-expanded-observaciones">
            <div style={styles.observacionesTitle}>Observaciones</div>
            <div style={styles.observacionesContent}>{operacion.observaciones}</div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={styles.expandedList}>
      {/* Lista de productos / líneas */}
      {(operacion.lineas ?? []).map((linea) => {
        const stockInfo = stocksById[linea.stock_id];
        const productName =
          linea.nombre || stockInfo?.nombre || shortId(linea.stock_id);
        const productCode = linea.codigo || stockInfo?.codigo;
        const subtotal = linea.subtotal ?? ((linea.cantidad || 0) * (linea.monto_unitario || 0));
        const descuento = linea.descuento ?? 0;
        const total = linea.total ?? Math.max(0, subtotal - descuento);
        const discountPct =
          subtotal > 0 && descuento > 0
            ? Math.round((descuento / subtotal) * 10000) / 100
            : 0;
        const formattedDiscountPct =
          discountPct % 1 === 0 ? discountPct.toFixed(0) : discountPct.toFixed(1);

        const tieneEntregaParcial =
          operacion.estado_stock !== "ENTREGADO" &&
          linea.cantidad_cumplida !== undefined &&
          linea.cantidad_cumplida !== null &&
          linea.cantidad_cumplida < linea.cantidad;

        return (
          <div key={linea.id} style={styles.expandedRow}>
            <div style={styles.expandedLeft}>
              <div style={styles.expandedProductName}>
                <span>{productName}</span>
                {productCode ? (
                  <span style={styles.expandedProductMeta}>
                    {" · "}{productCode}
                  </span>
                ) : null}
              </div>
              <div style={styles.expandedProductSubtitle}>
                {linea.cantidad} x {formatArs(linea.monto_unitario)}
              </div>
              {tieneEntregaParcial && (
                <div style={styles.cumplimientoMeta}>
                  {linea.cantidad_cumplida} de {linea.cantidad} unidades {isVenta ? "entregadas" : "recibidas"}
                </div>
              )}
            </div>
            <div style={styles.expandedRight}>
              {descuento > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", lineHeight: 1.15 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 6, lineHeight: 1.15 }}>
                    <span style={{ textDecoration: "line-through", color: "#6b7280", fontSize: 13, fontWeight: 500 }}>
                      {formatArs(subtotal)}
                    </span>
                    <strong style={styles.expandedTotal}>{formatArs(total)}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: COLOR.SEMANTIC.SUCCESS, fontWeight: 700, marginTop: 2 }}>
                    -{formattedDiscountPct}% (-{formatArs(descuento)})
                  </div>
                </div>
              ) : (
                <strong style={styles.expandedTotal}>{formatArs(total)}</strong>
              )}
            </div>
          </div>
        );
      })}

      {hasDiscount && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, padding: "8px 0 4px", fontSize: 13 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 20, minWidth: 180 }}>
            <span style={{ color: COLOR.TEXT.SECONDARY }}>Subtotal:</span>
            <strong style={{ color: COLOR.TEXT.PRIMARY }}>{formatArs(subtotalOperacion)}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 20, minWidth: 180, color: COLOR.SEMANTIC.SUCCESS }}>
            <span>Descuento:</span>
            <strong style={{ color: COLOR.SEMANTIC.SUCCESS }}>-{formatArs(totalDescuento)}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 20, minWidth: 180, fontSize: 14 }}>
            <span style={{ fontWeight: 700, color: COLOR.TEXT.PRIMARY }}>Total:</span>
            <strong style={{ fontWeight: 700, color: COLOR.TEXT.PRIMARY }}>{formatArs(totalOperacion)}</strong>
          </div>
        </div>
      )}

      {hasObservaciones && (
        <div style={styles.observacionesSection} data-testid="operacion-expanded-observaciones">
          <div style={styles.observacionesTitle}>Observaciones</div>
          <div style={styles.observacionesContent}>{operacion.observaciones}</div>
        </div>
      )}
    </div>
  );
}

const styles = {
  expandedList: {
    display: "flex",
    flexDirection: "column" as const,
    gap: 10,
  },
  cumplimientoMeta: {
    fontSize: 11,
    color: COLOR.SEMANTIC.WARNING,
    fontWeight: 600,
    marginTop: 2,
  },
  expandedExpense: {
    display: "flex",
    flexDirection: "column" as const,
    gap: 4,
    padding: "8px 0",
  },
  expandedExpenseDescription: {
    fontWeight: 600,
    fontSize: 14,
    color: COLOR.TEXT.PRIMARY,
  },
  expandedExpenseMeta: {
    fontSize: 13,
    color: COLOR.TEXT.SECONDARY,
  },
  expandedRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    padding: "8px 0",
    borderBottom: `1px dashed ${COLOR.BORDER.SUBTLE}`,
  },
  expandedLeft: {
    display: "flex",
    flexDirection: "column" as const,
    minWidth: 0,
  },
  expandedProductName: {
    fontWeight: 600,
    fontSize: 14,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap" as const,
  },
  expandedProductMeta: {
    fontSize: 12,
    color: COLOR.TEXT.SECONDARY,
  },
  expandedProductSubtitle: {
    fontSize: 12,
    color: COLOR.TEXT.SECONDARY,
    marginTop: 2,
  },
  expandedRight: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    flexShrink: 0,
  },
  expandedQty: {
    fontSize: 12,
    color: COLOR.TEXT.SECONDARY,
    fontWeight: 600,
  },
  expandedUnit: {
    fontSize: 12,
    color: COLOR.TEXT.SECONDARY,
  },
  expandedTotal: {
    fontSize: 13,
    fontWeight: 700,
  },
  observacionesSection: {
    marginTop: 8,
    display: "flex",
    flexDirection: "column" as const,
  },
  observacionesTitle: {
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase" as const,
    letterSpacing: "0.04em",
    color: COLOR.TEXT.SECONDARY,
  },
  observacionesContent: {
    fontSize: 13,
    color: COLOR.TEXT.PRIMARY,
    whiteSpace: "pre-wrap" as const,
    lineHeight: 1.5,
  },
} as const;
