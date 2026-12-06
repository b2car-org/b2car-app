"use client";

import React, { useMemo } from "react";
import Card from "@/app/components/ui/Card";
import { BREAKPOINTS, COLOR } from "@/theme/theme";
import type { Producto } from "@/app/providers/ProductosProvider";
import { formatArs } from "@/lib/format";
import { getProductoStockBreakdown } from "@/lib/stock";
import { getProductoStockSummary } from "@/app/hooks/productos/useProductosFilters";
import StockStatusIcon from "@/app/components/stock/StockStatusIcon";
import { AlertCircle, CheckCircle2, Clock, MapPin, Package } from "lucide-react";
import { css } from "@emotion/react";

type Props = {
  producto: Producto;
  tallerId?: string;
  showStockTitles?: boolean;
  onClick: () => void;
};

export default function ProductoItemCard({
  producto,
  tallerId = "",
  showStockTitles,
  onClick,
}: Props) {
  const stockCounts = useMemo(
    () => getProductoStockBreakdown(producto, tallerId),
    [producto, tallerId]
  );
  const stockSummary = useMemo(
    () => getProductoStockSummary(producto, tallerId),
    [producto, tallerId]
  );
  const tallerUbicacion = useMemo(() => {
    if (!tallerId) return null;
    const match = (producto.stocks ?? []).find((s) => s.tallerId === tallerId);
    const clean = match?.ubicacion?.trim();
    return clean ? clean : null;
  }, [producto.stocks, tallerId]);

  const categorias = producto.categorias ?? [];
  const categoriaText = categorias.join(", ");

  return (
    <Card
      onClick={onClick}
      style={styles.card}
      data-testid={`producto-item-${producto.id}`}
    >
      <div style={styles.topSection}>
        <div style={styles.mainInfo}>
          <StockStatusIcon
            status={stockSummary.worstStatus}
            size={18}
            boxSize={36}
            borderRadius={8}
            data-testid={`stock-status-icon-${producto.id}`}
          />
          <div style={styles.textContainer}>
            <div style={styles.title} title={producto.nombre}>
              {producto.nombre}
            </div>
            <div style={styles.subtitle}>
              <span style={styles.codigo}>{producto.codigo}</span>
              {categoriaText ? (
                <span css={styles.categoriaWrapper}>
                  <span style={styles.dot}> · </span>
                  <span style={styles.categoria} title={categoriaText}>
                    {categoriaText}
                  </span>
                </span>
              ) : null}
              {tallerUbicacion ? (
                <span
                  style={styles.ubicacionInline}
                  data-testid="producto-card-ubicacion"
                  title={tallerUbicacion}
                >
                  <MapPin size={12} style={styles.ubicacionIcon} />
                  <span style={styles.ubicacionText}>{tallerUbicacion}</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div style={styles.priceSection}>
          <div style={styles.precio}>
            {formatArs(producto.precioUnitario, { maxDecimals: 0, minDecimals: 0 })}
          </div>
          <div style={styles.costo}>
            Costo {formatArs(producto.costoUnitario, { maxDecimals: 0, minDecimals: 0 })}
          </div>
        </div>
      </div>

      <div style={styles.divider} />

      <div style={styles.bottomSection}>
        <div style={styles.metricsRow}>
          <div style={styles.metricItem} data-testid="stock-pill-fisico" title={`Físico: ${stockCounts.fisico}`}>
            <Package size={14} color={COLOR.STOCK.FISICO.TEXT} />
            {showStockTitles !== false && <span css={styles.metricLabel}>FÍSICO</span>}
            <span style={styles.pillValueFisico}>{stockCounts.fisico}</span>
          </div>

          <span style={styles.metricSeparator} aria-hidden="true" />

          <div style={styles.metricItem} data-testid="stock-pill-disponible" title={`Disponible: ${stockCounts.disponible}`}>
            <CheckCircle2 size={14} color={COLOR.STOCK.DISPONIBLE.TEXT} />
            {showStockTitles !== false && <span css={styles.metricLabel}>DISPONIBLE</span>}
            <span style={styles.pillValueDisponible}>{stockCounts.disponible}</span>
          </div>

          <span style={styles.metricSeparator} aria-hidden="true" />

          <div style={styles.metricItem} data-testid="stock-pill-reservado" title={`Reservado: ${stockCounts.reservado}`}>
            <AlertCircle size={14} color={COLOR.STOCK.RESERVADO.TEXT} />
            {showStockTitles !== false && <span css={styles.metricLabel}>RESERVADO</span>}
            <span style={styles.pillValueReservado}>{stockCounts.reservado}</span>
          </div>

          <span style={styles.metricSeparator} aria-hidden="true" />

          <div style={styles.metricItem} data-testid="stock-pill-pendiente" title={`Pendiente: ${stockCounts.pendiente}`}>
            <Clock size={14} color={COLOR.STOCK.PENDIENTE.TEXT} />
            {showStockTitles !== false && <span css={styles.metricLabel}>PENDIENTE</span>}
            <span style={styles.pillValuePendiente}>{stockCounts.pendiente}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

const styles = {
  card: {
    padding: 0,
    overflow: "hidden",
    backgroundColor: COLOR.BACKGROUND.SUBTLE,
  },
  topSection: {
    display: "flex",
    flexDirection: "row" as const,
    alignItems: "stretch",
    justifyContent: "space-between",
  },
  mainInfo: {
    padding: "12px 16px",
    display: "flex",
    flexDirection: "row" as const,
    alignItems: "center",
    gap: 12,
    minWidth: 0,
    flex: 1,
  },
  textContainer: {
    display: "flex",
    flexDirection: "column" as const,
    justifyContent: "center",
    minWidth: 0,
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: 700,
    color: COLOR.TEXT.PRIMARY,
    marginBottom: 3,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap" as const,
  },
  subtitle: {
    fontSize: 13,
    color: COLOR.TEXT.SECONDARY,
    display: "flex",
    flexWrap: "wrap" as const,
    alignItems: "center",
    columnGap: 6,
    rowGap: 2,
    minWidth: 0,
  },
  codigo: {
    fontWeight: 700,
    color: COLOR.TEXT.PRIMARY,
  },
  dot: {
    color: COLOR.TEXT.SECONDARY,
    margin: "0 2px",
  },
  categoria: {
    color: COLOR.TEXT.SECONDARY,
    fontWeight: 400,
  },
  categoriaWrapper: css({
    display: "inline",
    [`@media (max-width: ${BREAKPOINTS.md}px)`]: {
      display: "none",
    },
  }),
  priceSection: {
    padding: "12px 18px",
    borderLeft: `1px solid ${COLOR.BORDER.SUBTLE}`,
    backgroundColor: COLOR.BACKGROUND.PRIMARY,
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "flex-end",
    justifyContent: "center",
    flexShrink: 0,
    minWidth: 110,
  },
  precio: {
    fontSize: 18,
    fontWeight: 700,
    color: COLOR.ACCENT.PRIMARY,
    lineHeight: 1.2,
  },
  costo: {
    fontSize: 12,
    color: COLOR.TEXT.SECONDARY,
    marginTop: 2,
    lineHeight: 1.2,
  },
  divider: {
    height: 1,
    backgroundColor: COLOR.BORDER.SUBTLE,
    width: "100%",
  },
  bottomSection: {
    padding: "8px 16px",
    display: "flex",
    flexDirection: "row" as const,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    flexWrap: "wrap" as const,
    backgroundColor: COLOR.BACKGROUND.SECONDARY,
  },
  metricsRow: {
    display: "flex",
    flexWrap: "wrap" as const,
    alignItems: "center",
    gap: 10,
  },
  metricItem: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    fontSize: 12,
    lineHeight: 1.2,
  },
  metricLabel: css({
    fontSize: 10,
    fontWeight: 600,
    letterSpacing: "0.04em",
    color: COLOR.TEXT.SECONDARY,
    [`@media (max-width: ${BREAKPOINTS.md}px)`]: {
      display: "none",
    },
  }),
  metricSeparator: {
    width: 1,
    height: 14,
    backgroundColor: COLOR.BORDER.SUBTLE,
    display: "inline-block",
  },
  ubicacionInline: {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    fontSize: 12,
    color: COLOR.TEXT.SECONDARY,
    maxWidth: "100%",
    minWidth: 0,
  },
  ubicacionIcon: {
    color: COLOR.TEXT.SECONDARY,
    flexShrink: 0,
  },
  ubicacionText: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap" as const,
  },
  pillValueFisico: {
    fontWeight: 700,
    fontSize: 12,
    color: COLOR.STOCK.FISICO.TEXT,
  },
  pillValueDisponible: {
    fontWeight: 700,
    fontSize: 12,
    color: COLOR.STOCK.DISPONIBLE.TEXT,
  },
  pillValueReservado: {
    fontWeight: 700,
    fontSize: 12,
    color: COLOR.STOCK.RESERVADO.TEXT,
  },
  pillValuePendiente: {
    fontWeight: 700,
    fontSize: 12,
    color: COLOR.STOCK.PENDIENTE.TEXT,
  },
} as const;
