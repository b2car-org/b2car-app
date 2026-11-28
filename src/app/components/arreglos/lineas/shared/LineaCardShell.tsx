"use client";

import React from "react";
import { css } from "@emotion/react";
import { Check, Loader2, Package, Wrench, X } from "lucide-react";
import { BREAKPOINTS, COLOR } from "@/theme/theme";
import Card from "@/app/components/ui/Card";
import Can from "@/app/components/auth/Can";
import { Permission } from "@/lib/permissions";
import { formatArs } from "@/lib/format";
import ReadOnlyLineaCard from "./ReadOnlyLineaCard";
import { itemIconCircleStyle, styles as lineaStyles } from "./lineaStyles";

export type LineaCardShellProps = {
  kind: "servicios" | "repuestos";
  isEditing: boolean;

  // --- Vista no editable (cuando isEditing === false) ---
  readOnlyView?: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  cantidad?: number;
  unitario?: number;
  horasFacturadas?: number | null;
  horasTrabajadas?: number | null;
  valorHoraEmpleado?: number | null;
  subtotal?: number;
  descuento?: number;
  onEdit?: () => void;
  onDelete?: () => void;
  canInteract?: boolean;
  readOnly?: boolean;

  // --- Vista editable (cuando isEditing === true) ---
  total?: number | string;
  icon?: React.ReactNode;
  submitting?: boolean;
  canConfirm?: boolean;
  canCancel?: boolean;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void;
  confirmTitle?: string;
  confirmAriaLabel?: string;
  cancelTitle?: string;
  cancelAriaLabel?: string;
  cardId?: string;

  // Slots de contenido editable específico
  children?: React.ReactNode; // Inputs principales (Descripción o Producto + Números)
  selectors?: React.ReactNode; // Selectores inferiores (Categoría, Empleado, Detalle Horas)
  extra?: React.ReactNode;     // Advertencias o hints de stock
};

export default function LineaCardShell({
  kind,
  isEditing,

  // Vista no editable
  readOnlyView,
  title,
  subtitle,
  cantidad = 1,
  unitario = 0,
  horasFacturadas,
  horasTrabajadas,
  valorHoraEmpleado,
  subtotal,
  descuento,
  onEdit,
  onDelete,
  canInteract = true,
  readOnly = false,

  // Vista editable
  total = 0,
  icon,
  submitting = false,
  canConfirm = true,
  canCancel = true,
  onConfirm,
  onCancel,
  confirmTitle,
  confirmAriaLabel = kind === "servicios" ? "guardar servicio" : "guardar repuesto",
  cancelTitle = "Cancelar",
  cancelAriaLabel = kind === "servicios" ? "cancelar servicio" : "cancelar repuesto",
  cardId,

  // Slots
  children,
  selectors,
  extra,
}: LineaCardShellProps) {
  // Si no está en edición, renderiza la vista no editable consolidada
  if (!isEditing) {
    if (readOnlyView) {
      return <>{readOnlyView}</>;
    }
    return (
      <ReadOnlyLineaCard
        kind={kind}
        title={title ?? ""}
        subtitle={subtitle}
        cantidad={cantidad}
        unitario={unitario}
        horasFacturadas={kind === "servicios" ? horasFacturadas : undefined}
        horasTrabajadas={kind === "servicios" ? horasTrabajadas : undefined}
        valorHoraEmpleado={kind === "servicios" ? valorHoraEmpleado : undefined}
        subtotal={subtotal}
        descuento={descuento}
        icon={icon}
        onEdit={onEdit ?? (() => {})}
        onDelete={onDelete ?? (() => {})}
        canInteract={canInteract}
        readOnly={readOnly}
      />
    );
  }

  const isConfirmEnabled = canConfirm && !submitting;
  const isCancelEnabled = canCancel && !submitting;

  const formattedTotal =
    typeof total === "number"
      ? formatArs(total, { maxDecimals: 2, minDecimals: 0 })
      : total;

  const parsedDiscount = descuento != null ? Number(descuento) || 0 : 0;
  const rawSubtotal = subtotal != null ? Number(subtotal) || 0 : 0;
  const numTotal = typeof total === "number" ? total : null;

  const discountAmount =
    parsedDiscount > 0
      ? parsedDiscount
      : rawSubtotal > 0 && numTotal != null && rawSubtotal > numTotal
      ? rawSubtotal - numTotal
      : 0;

  const finalSubtotal =
    rawSubtotal > 0
      ? rawSubtotal
      : numTotal != null
      ? numTotal + discountAmount
      : 0;

  const discountPct =
    finalSubtotal > 0 && discountAmount > 0
      ? Math.round((discountAmount / finalSubtotal) * 10000) / 100
      : 0;
  const formattedDiscountPct =
    discountPct % 1 === 0 ? discountPct.toFixed(0) : discountPct.toFixed(1);
  const formattedSubtotal = formatArs(finalSubtotal, { maxDecimals: 2, minDecimals: 0 });
  const formattedDiscount = formatArs(discountAmount, { maxDecimals: 2, minDecimals: 0 });

  return (
    <Card css={shellStyles.card} id={cardId}>
      <div css={shellStyles.row}>
        <div css={shellStyles.leadingIcon(kind)}>
          {icon ?? (kind === "servicios" ? (
            <Wrench size={18} color={COLOR.ACCENT.PRIMARY} />
          ) : (
            <Package size={18} color={COLOR.SEMANTIC.SUCCESS} />
          ))}
        </div>
        <div css={shellStyles.body}>
          <div css={shellStyles.bodyTop}>
            <div css={shellStyles.inputsWrap}>
              {children}
            </div>

            <Can permission={Permission.ArreglosPreciosView}>
              <div css={shellStyles.totalInline}>
                {discountAmount > 0 ? (
                  <div css={shellStyles.priceContainer}>
                    <div css={shellStyles.priceRow}>
                      <span css={shellStyles.strikethroughPrice}>{formattedSubtotal}</span>
                      <span css={shellStyles.totalText}>{formattedTotal}</span>
                    </div>
                    <div css={shellStyles.discountLabel}>
                      -{formattedDiscountPct}% (-{formattedDiscount})
                    </div>
                  </div>
                ) : (
                  <span css={shellStyles.totalText}>{formattedTotal}</span>
                )}
              </div>
            </Can>
          </div>

          <div css={shellStyles.bodyBottom}>
            <div css={shellStyles.selectorsWrap}>
              {selectors}
            </div>

            <div css={shellStyles.actionsWrap}>
              <button
                type="button"
                css={shellStyles.actionBtn("confirm")}
                disabled={!isConfirmEnabled}
                onClick={() => {
                  if (isConfirmEnabled && onConfirm) {
                    void onConfirm();
                  }
                }}
                aria-label={confirmAriaLabel}
                title={confirmTitle ?? (confirmAriaLabel.includes("agregar") ? "Agregar" : "Confirmar cambios")}
              >
                {submitting ? (
                  <Loader2 size={16} css={shellStyles.spin} />
                ) : (
                  <Check size={16} color={COLOR.SEMANTIC.SUCCESS} />
                )}
              </button>

              <button
                type="button"
                css={shellStyles.actionBtn("cancel")}
                disabled={!isCancelEnabled}
                onClick={() => {
                  if (isCancelEnabled && onCancel) {
                    onCancel();
                  }
                }}
                aria-label={cancelAriaLabel}
                title={cancelTitle}
              >
                <X size={16} color={COLOR.ICON.DANGER} />
              </button>
            </div>
          </div>

          {extra ? <div css={shellStyles.extraRow}>{extra}</div> : null}
        </div>
      </div>
    </Card>
  );
}

const shellStyles = {
  card: css({
    padding: 16,
    border: `2px solid ${COLOR.ACCENT.PRIMARY}`,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    position: "relative",
    zIndex: 20,
  }),
  row: css({
    display: "flex",
    gap: 14,
    alignItems: "flex-start",
    width: "100%",
  }),
  leadingIcon: (kind: "servicios" | "repuestos") =>
    css({
      ...itemIconCircleStyle(kind),
      ...lineaStyles.hideItemIconOnSm,
      flexShrink: 0,
      marginTop: 1,
    }),
  body: css({
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: 12,
    width: "100%",
  }),
  bodyTop: css({
    display: "flex",
    flexDirection: "column",
    gap: 10,
    minWidth: 0,
    width: "100%",
    [`@media (min-width: ${BREAKPOINTS.md}px)`]: {
      flexDirection: "row",
      alignItems: "center",
    },
  }),
  inputsWrap: css({
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: 10,
    [`@media (min-width: ${BREAKPOINTS.md}px)`]: {
      flexDirection: "row",
      alignItems: "center",
    },
  }),
  totalInline: css({
    minWidth: 105,
    textAlign: "right",
    paddingLeft: 4,
    flexShrink: 0,
    height: 38,
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    [`@media (max-width: ${BREAKPOINTS.md}px)`]: {
      textAlign: "right",
      width: "100%",
    },
  }),
  priceContainer: css({
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    justifyContent: "center",
    lineHeight: 1.15,
  }),
  priceRow: css({
    display: "flex",
    alignItems: "baseline",
    gap: 6,
    lineHeight: 1.15,
  }),
  strikethroughPrice: css({
    fontSize: 13,
    fontWeight: 500,
    color: "#6b7280",
    textDecoration: "line-through",
    lineHeight: 1.15,
  }),
  totalText: css({
    fontSize: 17,
    fontWeight: 700,
    color: COLOR.TEXT.PRIMARY,
    whiteSpace: "nowrap",
    lineHeight: 1.15,
  }),
  discountLabel: css({
    fontSize: 12,
    fontWeight: 700,
    color: COLOR.SEMANTIC.SUCCESS,
    marginTop: 1,
    whiteSpace: "nowrap",
    lineHeight: 1.15,
  }),
  bodyBottom: css({
    display: "flex",
    flexDirection: "column",
    gap: 10,
    [`@media (min-width: ${BREAKPOINTS.sm}px)`]: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
  }),
  selectorsWrap: css({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
    flex: 1,
  }),
  extraRow: css({
    width: "100%",
  }),
  actionsWrap: css({
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    flexShrink: 0,
  }),
  actionBtn: (type: "confirm" | "cancel") =>
    css({
      width: 34,
      height: 34,
      borderRadius: 8,
      border: `1px solid ${COLOR.BORDER.SUBTLE}`,
      backgroundColor:
        type === "confirm" ? COLOR.BACKGROUND.SUCCESS_TINT : COLOR.BACKGROUND.DANGER_TINT,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      cursor: "pointer",
      padding: 0,
      transition: "opacity 120ms ease, transform 120ms ease",
      "&:hover": {
        opacity: 0.85,
      },
      "&:disabled": {
        opacity: 0.4,
        cursor: "not-allowed",
      },
    }),
  spin: css({
    animation: "spin 1s linear infinite",
    "@keyframes spin": {
      from: { transform: "rotate(0deg)" },
      to: { transform: "rotate(360deg)" },
    },
  }),
} as const;
