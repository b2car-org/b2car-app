"use client";

import React, { useEffect, useRef, useState } from "react";
import { css } from "@emotion/react";
import { ChevronDown, Clock, Package, Pencil, Trash2, Wrench } from "lucide-react";
import { BREAKPOINTS, COLOR } from "@/theme/theme";
import Card from "../../../ui/Card";
import Tooltip from "@/app/components/ui/Tooltip";
import { itemIconCircleStyle, styles } from "./lineaStyles";
import { formatMoney, renderQtyXUnit } from "./lineaUtils";
import Can from "@/app/components/auth/Can";
import { Permission } from "@/lib/permissions";
import { calcLineTotal, calcLineSubtotal } from "@/lib/calcLineTotal";

type Kind = "servicios" | "repuestos";

type Props = {
  kind: Kind;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  cantidad: number;
  unitario: number;
  horasFacturadas?: number | null;
  horasTrabajadas?: number | null;
  valorHoraEmpleado?: number | null;
  subtotal?: number;
  descuento?: number;
  total?: number;
  detailContent?: React.ReactNode;
  sideContent?: React.ReactNode;
  allowTitleWrap?: boolean;
  icon?: React.ReactNode;
  onEdit: () => void;
  onDelete: () => void;
  canInteract: boolean;
  readOnly?: boolean;
};

export default function ReadOnlyLineaCard({
  kind,
  title,
  subtitle,
  cantidad,
  unitario,
  horasFacturadas,
  horasTrabajadas,
  detailContent,
  sideContent,
  allowTitleWrap = false,
  icon,
  onEdit,
  onDelete,
  canInteract,
  readOnly = false,
  subtotal,
  descuento,
  total: totalProp,
}: Props) {
  const subtotalAmount = subtotal != null ? subtotal : (kind === "servicios"
    ? calcLineSubtotal({
        cantidad,
        horas_facturadas: horasFacturadas,
        precio_hora_facturada: unitario,
      })
    : cantidad * unitario);
  const discountAmount = descuento != null ? descuento : 0;
  const lineTotal = totalProp != null ? totalProp : (kind === "servicios"
    ? calcLineTotal({
        cantidad,
        horas_facturadas: horasFacturadas,
        precio_hora_facturada: unitario,
        descuento: discountAmount,
      })
    : Math.max(0, subtotalAmount - discountAmount));

  const total = lineTotal;

  const discountPct =
    subtotalAmount > 0 && discountAmount > 0
      ? Math.round((discountAmount / subtotalAmount) * 10000) / 100
      : 0;
  const formattedDiscountPct = String(discountPct);

  const qtyXUnit = kind === "servicios" && horasFacturadas != null
    ? `${horasFacturadas}h × ${cantidad} × ${formatMoney(unitario)}`
    : renderQtyXUnit(cantidad, unitario);

  const kindLabel = kind === "servicios" ? "servicio" : "repuesto";
  const titleText = typeof title === "string" ? title : null;
  const titleRef = useRef<HTMLDivElement>(null);
  const [isTitleTruncated, setIsTitleTruncated] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const isCollapsibleMobile = detailContent == null && sideContent == null;

  useEffect(() => {
    const titleElement = titleRef.current;
    if (!titleElement || allowTitleWrap || !titleText) {
      setIsTitleTruncated(false);
      return;
    }

    const updateTruncation = () => {
      const visibleRect = titleElement.getBoundingClientRect();
      if (visibleRect.width === 0 || visibleRect.height === 0) return;

      const measuringElement = titleElement.cloneNode(true) as HTMLDivElement;
      Object.assign(measuringElement.style, {
        position: "fixed",
        top: "0",
        left: "-100000px",
        width: `${visibleRect.width}px`,
        height: "auto",
        maxHeight: "none",
        display: "block",
        WebkitBoxOrient: "initial",
        WebkitLineClamp: "unset",
        overflow: "visible",
        textOverflow: "clip",
        visibility: "hidden",
        pointerEvents: "none",
      });
      document.body.appendChild(measuringElement);
      const naturalHeight = measuringElement.getBoundingClientRect().height;
      measuringElement.remove();

      const isTruncated = naturalHeight > visibleRect.height + 1;
      setIsTitleTruncated((current) => current === isTruncated ? current : isTruncated);
    };

    let isActive = true;
    updateTruncation();
    void document.fonts?.ready.then(() => {
      if (isActive) updateTruncation();
    });

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateTruncation);
      return () => {
        isActive = false;
        window.removeEventListener("resize", updateTruncation);
      };
    }

    const observer = new ResizeObserver(updateTruncation);
    observer.observe(titleElement);
    return () => {
      isActive = false;
      observer.disconnect();
    };
  }, [allowTitleWrap, titleText]);

  return (
    <Card css={readStyles.card}>
      <div css={readStyles.topRow(isCollapsibleMobile)}>
        <div css={readStyles.icon(kind)}>
          {icon ?? (kind === "servicios" ? (
            <Wrench size={18} color={COLOR.ACCENT.PRIMARY} />
          ) : (
            <Package size={18} color={COLOR.SEMANTIC.SUCCESS} />
          ))}
        </div>

        <div css={readStyles.main(isCollapsibleMobile)}>
          <div css={readStyles.titleWrap(isCollapsibleMobile)}>
            {titleText ? (
              <Tooltip
                content={isTitleTruncated ? titleText : undefined}
                placement="top"
                maxWidth={360}
                disabled={!isTitleTruncated}
                wrapperStyle={{ display: "block", width: "100%", minWidth: 0 }}
              >
                <div ref={titleRef} css={readStyles.title(allowTitleWrap || (isCollapsibleMobile && mobileExpanded))}>{title}</div>
              </Tooltip>
            ) : (
              <div ref={titleRef} css={readStyles.title(allowTitleWrap || (isCollapsibleMobile && mobileExpanded))}>{title}</div>
            )}
          </div>
          <div css={readStyles.subtitleRow(isCollapsibleMobile, mobileExpanded)}>
            {subtitle}
            <span css={readStyles.qtyXUnit(isCollapsibleMobile)}>
              {detailContent ?? (
                <Can
                  permission={Permission.ArreglosPreciosView}
                  fallback={kind === "servicios" && horasFacturadas != null
                    ? <>Horas facturadas: {horasFacturadas}; cantidad: {cantidad}</>
                    : <>Cantidad: {cantidad}</>}
                >
                  {qtyXUnit}
                </Can>
              )}
            </span>

            {/* Tag de Horas Facturadas vs Horas Trabajadas */}
            {kind === "servicios" && (
              <span
                css={readStyles.hoursTag(isCollapsibleMobile)}
                title="Horas facturadas y trabajadas"
              >
                <Clock size={12} color={COLOR.TEXT.SECONDARY} />
                <span>
                  Fact: <strong css={readStyles.hoursBold}>{horasFacturadas == null ? "sin dato" : `${horasFacturadas}h`}</strong> · Trab:{" "}
                  <strong css={readStyles.hoursBold}>{horasTrabajadas == null ? "sin dato" : `${horasTrabajadas}h`}</strong>
                </span>
              </span>
            )}
          </div>
        </div>

        <div css={readStyles.side(isCollapsibleMobile)}>
          {sideContent ?? (
            <>
              <div css={readStyles.priceHeader}>
                <Can permission={Permission.ArreglosPreciosView}>
                  <div style={{ textAlign: "right" }}>
                    {discountAmount > 0 ? (
                      <div>
                        <div css={readStyles.priceRow(isCollapsibleMobile)}>
                          <span css={readStyles.strikethroughPrice(isCollapsibleMobile)}>
                            {formatMoney(subtotalAmount)}
                          </span>
                          <div css={readStyles.total}>{formatMoney(total)}</div>
                        </div>
                        <div css={readStyles.discountSubtext(isCollapsibleMobile)}>
                          -{formattedDiscountPct}% (-{formatMoney(discountAmount)})
                        </div>
                      </div>
                    ) : (
                      <div css={readStyles.total}>{formatMoney(total)}</div>
                    )}
                  </div>
                </Can>

                {isCollapsibleMobile ? (
                  <button
                    type="button"
                    css={readStyles.mobileToggleBtn(mobileExpanded)}
                    aria-label={mobileExpanded ? `contraer ${kindLabel}` : `desplegar ${kindLabel}`}
                    aria-expanded={mobileExpanded}
                    onClick={() => setMobileExpanded((prev) => !prev)}
                  >
                    <ChevronDown size={18} color={COLOR.ICON.MUTED} />
                  </button>
                ) : null}
              </div>

              {!readOnly ? (
                <>
                  <Can permission={Permission.ArreglosPreciosView}>
                    <div css={readStyles.divider} />
                  </Can>
                  <div css={readStyles.actions(isCollapsibleMobile)}>
                    <button
                      type="button"
                      css={readStyles.actionBtn}
                      aria-label={`editar ${kindLabel}`}
                      onClick={onEdit}
                      disabled={!canInteract}
                    >
                      <Pencil size={18} color={COLOR.ICON.MUTED} />
                    </button>

                    <button
                      type="button"
                      css={readStyles.actionBtn}
                      aria-label={`eliminar ${kindLabel}`}
                      onClick={onDelete}
                      disabled={!canInteract}
                    >
                      <Trash2 size={18} color={COLOR.ICON.DANGER} />
                    </button>
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>

      {isCollapsibleMobile ? (
        <div css={readStyles.mobileDrawer(mobileExpanded)} aria-hidden={!mobileExpanded}>
          <div css={readStyles.mobileDrawerInner}>
            <div css={readStyles.mobileDrawerDetails}>
              {subtitle}
              {kind === "servicios" && (
                <span
                  css={readStyles.hoursTag(false)}
                  title="Horas facturadas y trabajadas"
                >
                  <Clock size={12} color={COLOR.TEXT.SECONDARY} />
                  <span>
                    Fact: <strong css={readStyles.hoursBold}>{horasFacturadas == null ? "sin dato" : `${horasFacturadas}h`}</strong> · Trab:{" "}
                    <strong css={readStyles.hoursBold}>{horasTrabajadas == null ? "sin dato" : `${horasTrabajadas}h`}</strong>
                  </span>
                </span>
              )}
              {discountAmount > 0 ? (
                <Can permission={Permission.ArreglosPreciosView}>
                  <span css={readStyles.mobileDrawerDiscount}>
                    -{formattedDiscountPct}% (-{formatMoney(discountAmount)})
                  </span>
                </Can>
              ) : null}
            </div>

            {!readOnly ? (
              <div css={readStyles.mobileDrawerActions}>
                <button
                  type="button"
                  css={readStyles.actionBtn}
                  aria-label={`editar ${kindLabel}`}
                  onClick={onEdit}
                  disabled={!canInteract}
                >
                  <Pencil size={18} color={COLOR.ICON.MUTED} />
                </button>

                <button
                  type="button"
                  css={readStyles.actionBtn}
                  aria-label={`eliminar ${kindLabel}`}
                  onClick={onDelete}
                  disabled={!canInteract}
                >
                  <Trash2 size={18} color={COLOR.ICON.DANGER} />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

const readStyles = {
  card: css({
    display: "flex",
    flexDirection: "column",
    gap: 0,
    overflow: "hidden",
  }),
  topRow: (isCollapsibleMobile: boolean) =>
    css({
      display: "flex",
      alignItems: "center",
      gap: 14,
      width: "100%",
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: {
        gap: isCollapsibleMobile ? 10 : 12,
      },
    }),
  icon: (kind: Kind) =>
    css({
      ...itemIconCircleStyle(kind),
      ...styles.hideItemIconOnSm,
      flexShrink: 0,
    }),
  main: (isCollapsibleMobile: boolean) =>
    css({
      ...styles.itemMain,
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      gap: 4,
      height: "100%",
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: isCollapsibleMobile
        ? {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-start",
            gap: 8,
          }
        : undefined,
    }),
  titleWrap: (isCollapsibleMobile: boolean) =>
    css({
      width: "100%",
      minWidth: 0,
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: isCollapsibleMobile
        ? {
            width: "auto",
            flex: "0 1 auto",
          }
        : undefined,
    }),
  title: (allowWrap: boolean) => css({
    ...styles.itemTitle,
    ...(allowWrap && {
      display: "block",
      WebkitBoxOrient: "initial",
      WebkitLineClamp: "unset",
      whiteSpace: "normal",
      overflow: "visible",
      textOverflow: "clip",
    }),
  }),
  subtitleRow: (isCollapsibleMobile: boolean, mobileExpanded: boolean) =>
    css({
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: isCollapsibleMobile
        ? {
            flexShrink: 0,
            gap: 0,
            opacity: mobileExpanded ? 0 : 1,
            transition: "opacity 180ms ease",
            "& [data-categoria-chip]": {
              display: "none !important",
            },
            "& [data-empleado-label]": {
              display: "none !important",
            },
            "& [data-empleado-chip]": {
              padding: "0 !important",
              border: "none !important",
              backgroundColor: "transparent !important",
            },
            "& [data-empleado-avatar]": {
              width: "22px !important",
              height: "22px !important",
              fontSize: "10px !important",
            },
          }
        : undefined,
    }),
  qtyXUnit: (isCollapsibleMobile: boolean) =>
    css({
      color: COLOR.TEXT.SECONDARY,
      fontSize: 13,
      fontWeight: 500,
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: isCollapsibleMobile
        ? {
            display: "none",
          }
        : undefined,
    }),
  hoursTag: (isCollapsibleMobile: boolean) =>
    css({
      display: "inline-flex",
      alignItems: "center",
      gap: 4,
      padding: "3px 8px",
      borderRadius: 999,
      fontSize: 11,
      fontWeight: 500,
      backgroundColor: COLOR.BACKGROUND.SUBTLE,
      border: `1px solid ${COLOR.BORDER.SUBTLE}`,
      color: COLOR.TEXT.SECONDARY,
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: isCollapsibleMobile
        ? {
            display: "none",
          }
        : undefined,
    }),
  hoursBold: css({
    color: COLOR.TEXT.PRIMARY,
    fontWeight: 600,
  }),
  side: (isCollapsibleMobile: boolean) =>
    css({
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      flexShrink: 0,
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: {
        alignSelf: "center",
        gap: isCollapsibleMobile ? 6 : 12,
      },
    }),
  priceHeader: css({
    display: "flex",
    alignItems: "center",
    gap: 6,
  }),
  priceRow: (isCollapsibleMobile: boolean) =>
    css({
      display: "flex",
      alignItems: "baseline",
      justifyContent: "flex-end",
      gap: 6,
      lineHeight: 1.15,
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: isCollapsibleMobile
        ? {
            flexDirection: "column-reverse",
            alignItems: "flex-end",
            gap: 1,
          }
        : undefined,
    }),
  strikethroughPrice: (isCollapsibleMobile: boolean) =>
    css({
      textDecoration: "line-through",
      color: "#6b7280",
      fontSize: 13,
      fontWeight: 500,
      lineHeight: 1.15,
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: isCollapsibleMobile
        ? {
            fontSize: 11,
          }
        : undefined,
    }),
  discountSubtext: (isCollapsibleMobile: boolean) =>
    css({
      fontSize: 12,
      color: COLOR.SEMANTIC.SUCCESS,
      fontWeight: 700,
      marginTop: 1,
      lineHeight: 1.15,
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: isCollapsibleMobile
        ? {
            display: "none",
          }
        : undefined,
    }),
  mobileToggleBtn: (mobileExpanded: boolean) =>
    css({
      display: "none",
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: {
        width: 28,
        height: 28,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 8,
        padding: 0,
        backgroundColor: "transparent",
        border: "none",
        cursor: "pointer",
        flexShrink: 0,
        "& svg": {
          transition: "transform 220ms ease",
          transform: mobileExpanded ? "rotate(180deg)" : "rotate(0deg)",
        },
      },
    }),
  divider: css({
    width: 1,
    height: 28,
    backgroundColor: COLOR.BORDER.SUBTLE,
    [`@media (max-width: ${BREAKPOINTS.md}px)`]: {
      display: "none",
    },
  }),
  total: css({
    ...styles.itemTotal,
    minWidth: "auto",
    textAlign: "right",
    lineHeight: 1.15,
  }),
  actions: (isCollapsibleMobile: boolean) =>
    css({
      display: "flex",
      alignItems: "center",
      gap: 8,
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: isCollapsibleMobile
        ? {
            display: "none",
          }
        : undefined,
    }),
  mobileDrawer: (mobileExpanded: boolean) =>
    css({
      display: "none",
      [`@media (max-width: ${BREAKPOINTS.md}px)`]: {
        display: "grid",
        gridTemplateRows: mobileExpanded ? "1fr" : "0fr",
        opacity: mobileExpanded ? 1 : 0,
        pointerEvents: mobileExpanded ? "auto" : "none",
        overflow: mobileExpanded ? "visible" : "hidden",
      },
      [`@media (max-width: ${BREAKPOINTS.md}px) and (prefers-reduced-motion: no-preference)`]: {
        transition: "grid-template-rows 240ms ease, opacity 220ms ease",
      },
    }),
  mobileDrawerInner: css({
    overflow: "hidden",
    minHeight: 0,
  }),
  mobileDrawerDetails: css({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingTop: 10,
    "& [data-empleado-label]": {
      display: "none !important",
    },
    "& [data-empleado-chip]": {
      padding: "0 !important",
      border: "none !important",
      backgroundColor: "transparent !important",
    },
    "& [data-empleado-avatar]": {
      width: "22px !important",
      height: "22px !important",
      fontSize: "10px !important",
    },
  }),
  mobileDrawerDiscount: css({
    fontSize: 12,
    color: COLOR.SEMANTIC.SUCCESS,
    fontWeight: 700,
    marginLeft: "auto",
  }),
  mobileDrawerActions: css({
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    paddingTop: 8,
    marginTop: 10,
    borderTop: `1px solid ${COLOR.BORDER.SUBTLE}`,
  }),
  actionBtn: css({
    ...styles.actionBtn,
    width: 32,
    height: 32,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    padding: 0,
    backgroundColor: "transparent",
    border: "none",
    cursor: "pointer",
    transition: "opacity 120ms ease",
    "&:hover": {
      opacity: 0.75,
    },
    "&:disabled": {
      cursor: "not-allowed",
      opacity: 0.45,
    },
  }),
} as const;

