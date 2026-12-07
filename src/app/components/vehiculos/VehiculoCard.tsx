"use client";

import React, { useState } from "react";
import Card from "@/app/components/ui/Card";
import IconButton from "@/app/components/ui/IconButton";
import ExpandButton from "@/app/components/ui/ExpandButton";
import { Vehiculo } from "@/model/types";
import { BREAKPOINTS, COLOR } from "@/theme/theme";
import { css } from "@emotion/react";
import { Cog, Hash, Pencil, Trash2, User } from "lucide-react";

interface VehiculoCardProps {
  vehiculo: Vehiculo;
  onClick: () => void;
  showCliente?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}

function DataCell({
  icon,
  text,
  isMissing = false,
  title,
}: {
  icon: React.ReactNode;
  text: string;
  isMissing?: boolean;
  title?: string;
}) {
  return (
    <div
      title={title ?? text}
      css={[styles.dataCell, isMissing && styles.dataCellMissing]}
    >
      <div css={[styles.dataCellIcon, isMissing && styles.dataCellIconMissing]}>
        {icon}
      </div>
      <span css={styles.dataCellText}>{text}</span>
    </div>
  );
}

export default function VehiculoCard({
  vehiculo,
  onClick,
  showCliente = true,
  onEdit,
  onDelete,
}: VehiculoCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const title = [vehiculo.marca, vehiculo.modelo].filter(Boolean).join(" ").trim();
  const nroInterno = (vehiculo.nro_interno ?? "").trim();
  const nombreCliente = (vehiculo.nombre_cliente ?? "").trim();
  const numeroChasis = (vehiculo.numero_chasis ?? "").trim();
  const numeroMotor = (vehiculo.numero_motor ?? "").trim();
  const hasActions = Boolean(onEdit || onDelete);

  const toggleExpand = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setIsExpanded((prev) => !prev);
  };

  const handleEdit = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onEdit?.();
  };

  const handleDelete = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onDelete?.();
  };

  return (
    <Card
      onClick={onClick}
      data-testid="vehiculo-card"
      css={styles.card}
    >
      {/* Top / Identity Row: En desktop se aplana con display: contents; en mobile es el header compacto */}
      <div css={styles.topRow}>
        {/* Izquierda: Patente + Datos principales del vehículo */}
        <div css={styles.identity}>
          <div css={styles.patenteSection}>
            <div css={styles.patenteLabel}>PATENTE</div>
            <h3 css={styles.patenteValue}>{vehiculo.patente}</h3>
          </div>

          <div css={styles.divider} />

          <div css={styles.infoSection}>
            {title !== "" && (
              <div css={styles.vehicleTitle}>
                <h2 css={styles.vehicleTitleText} title={title}>
                  {title}
                </h2>
                {vehiculo.fecha_patente && (
                  <span css={styles.yearBadge}>{vehiculo.fecha_patente}</span>
                )}
              </div>
            )}

            {(Boolean(showCliente && nombreCliente) || Boolean(nroInterno)) && (
              <div css={styles.metaRow}>
                {showCliente && Boolean(nombreCliente) && (
                  <span css={styles.clienteBadge} title={nombreCliente}>
                    <User size={14} color={COLOR.ACCENT.PRIMARY} />
                    <span css={styles.clienteText}>{nombreCliente}</span>
                  </span>
                )}
                {nroInterno && (
                  <span
                    css={styles.internalChip}
                    title={`N° interno: ${nroInterno}`}
                  >
                    INT {nroInterno}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Derecha: Accionables y botón expandir en mobile */}
        <div css={styles.actionsSection}>
          {hasActions && (
            <div css={styles.desktopActions}>
              {onEdit && (
                <IconButton
                  icon={<Pencil />}
                  onClick={handleEdit}
                  title="Editar vehículo"
                  ariaLabel="Editar vehículo"
                  data-testid="vehiculo-edit-btn"
                />
              )}
              {onDelete && (
                <IconButton
                  icon={<Trash2 />}
                  onClick={handleDelete}
                  title="Eliminar vehículo"
                  ariaLabel="Eliminar vehículo"
                  hoverColor={COLOR.ICON.DANGER}
                  data-testid="vehiculo-delete-btn"
                />
              )}
            </div>
          )}

          <ExpandButton
            isExpanded={isExpanded}
            onToggle={toggleExpand}
            title={isExpanded ? "Menos detalles" : "Más detalles"}
            ariaLabel={
              isExpanded
                ? "Colapsar detalles del vehículo"
                : "Expandir detalles del vehículo"
            }
            dataTestId="vehiculo-expand-btn"
          />
        </div>
      </div>

      {/* Centro / Colapsable en mobile: Número de chasis y número de motor */}
      <div
        css={[
          styles.dataGrid,
          isExpanded ? styles.dataGridOpenMobile : styles.dataGridClosedMobile,
        ]}
      >
        <DataCell
          icon={<Hash size={16} />}
          text={numeroChasis ? `Chasis: ${numeroChasis}` : "Sin chasis"}
          title={
            numeroChasis
              ? `N° de chasis: ${numeroChasis}`
              : "Sin número de chasis"
          }
          isMissing={!numeroChasis}
        />
        <DataCell
          icon={<Cog size={16} />}
          text={numeroMotor ? `Motor: ${numeroMotor}` : "Sin motor"}
          title={
            numeroMotor
              ? `N° de motor: ${numeroMotor}`
              : "Sin número de motor"
          }
          isMissing={!numeroMotor}
        />

        {hasActions && (
          <div css={styles.mobileActions}>
            {onEdit && (
              <IconButton
                icon={<Pencil />}
                onClick={handleEdit}
                title="Editar vehículo"
                ariaLabel="Editar vehículo"
                data-testid="vehiculo-mobile-edit-btn"
              />
            )}
            {onDelete && (
              <IconButton
                icon={<Trash2 />}
                onClick={handleDelete}
                title="Eliminar vehículo"
                ariaLabel="Eliminar vehículo"
                hoverColor={COLOR.ICON.DANGER}
                data-testid="vehiculo-mobile-delete-btn"
              />
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

const styles = {
  card: css({
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    backgroundColor: COLOR.BACKGROUND.PRIMARY,
    border: `1px solid ${COLOR.BORDER.SUBTLE}`,
    borderRadius: 12,
    padding: 16,
    boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
    cursor: "pointer",
    transition: "border-color 200ms ease, box-shadow 200ms ease",
    "&:hover": {
      borderColor: COLOR.ACCENT.PRIMARY,
      boxShadow: "0 2px 8px rgba(0, 128, 162, 0.12)",
    },
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      flexDirection: "column",
      alignItems: "stretch",
      gap: 0,
      padding: "12px 14px",
    },
  }),
  topRow: css({
    display: "contents",
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      width: "100%",
      order: 1,
    },
  }),
  identity: css({
    display: "flex",
    alignItems: "stretch",
    gap: 14,
    flexShrink: 0,
    width: 440,
    minWidth: 0,
    order: 1,
    [`@media (max-width: ${BREAKPOINTS.xl}px)`]: {
      width: 390,
    },
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      width: "auto",
      flex: 1,
      alignItems: "center",
      gap: 10,
    },
  }),
  patenteSection: css({
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    alignItems: "center",
    width: 112,
    flexShrink: 0,
    [`@media (max-width: ${BREAKPOINTS.sm}px)`]: {
      width: "auto",
      minWidth: 84,
    },
  }),
  patenteLabel: css({
    fontSize: 10,
    fontWeight: 600,
    color: COLOR.TEXT.SECONDARY,
    letterSpacing: "0.5px",
    marginBottom: 2,
    [`@media (max-width: ${BREAKPOINTS.sm}px)`]: {
      display: "none",
    },
  }),
  patenteValue: css({
    margin: 0,
    fontSize: 20,
    fontWeight: 700,
    color: COLOR.TEXT.PRIMARY,
    letterSpacing: "1px",
    lineHeight: 1.2,
    [`@media (max-width: ${BREAKPOINTS.sm}px)`]: {
      fontSize: 17,
    },
  }),
  divider: css({
    width: 1,
    backgroundColor: COLOR.BORDER.SUBTLE,
    alignSelf: "stretch",
  }),
  infoSection: css({
    flex: 1,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: 4,
    minWidth: 0,
  }),
  vehicleTitle: css({
    display: "flex",
    alignItems: "center",
    gap: 6,
    minWidth: 0,
  }),
  vehicleTitleText: css({
    fontSize: 16,
    fontWeight: 700,
    color: COLOR.TEXT.PRIMARY,
    margin: 0,
    lineHeight: 1.3,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      fontSize: 15,
    },
  }),
  yearBadge: css({
    fontSize: 14,
    fontWeight: 500,
    color: COLOR.TEXT.SECONDARY,
    flexShrink: 0,
    [`@media (max-width: ${BREAKPOINTS.sm}px)`]: {
      display: "none",
    },
  }),
  metaRow: css({
    fontSize: 12,
    fontWeight: 500,
    color: COLOR.TEXT.SECONDARY,
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  }),
  clienteBadge: css({
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    minWidth: 0,
    maxWidth: "100%",
  }),
  clienteText: css({
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    minWidth: 0,
  }),
  internalChip: css({
    flexShrink: 0,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.4px",
    color: COLOR.ACCENT.PRIMARY,
    background: COLOR.BACKGROUND.SECONDARY,
    border: `1px solid ${COLOR.ACCENT.PRIMARY}`,
    borderRadius: 999,
    padding: "2px 8px",
    lineHeight: 1.2,
    whiteSpace: "nowrap",
  }),
  dataGrid: css({
    flex: 1,
    display: "grid",
    gridTemplateColumns: "1fr",
    rowGap: 10,
    minWidth: 0,
    padding: "0 20px",
    borderLeft: `1px solid ${COLOR.BORDER.SUBTLE}`,
    order: 2,
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      borderLeft: "none",
      gap: 8,
      width: "100%",
      overflow: "hidden",
      transition:
        "max-height 240ms ease, opacity 200ms ease, transform 200ms ease, margin-top 240ms ease, padding-top 240ms ease",
      transformOrigin: "top",
    },
  }),
  dataGridOpenMobile: css({
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      maxHeight: 600,
      opacity: 1,
      transform: "translateY(0)",
      marginTop: 10,
      paddingTop: 10,
      borderTop: `1px solid ${COLOR.BORDER.SUBTLE}`,
    },
  }),
  dataGridClosedMobile: css({
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      maxHeight: 0,
      opacity: 0,
      transform: "translateY(-4px)",
      pointerEvents: "none",
      marginTop: 0,
      paddingTop: 0,
      borderTop: "1px solid transparent",
    },
  }),
  dataCell: css({
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 14,
    color: COLOR.TEXT.SECONDARY,
    minWidth: 0,
  }),
  dataCellMissing: css({
    color: COLOR.BORDER.WEAK,
  }),
  dataCellIcon: css({
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    color: COLOR.ICON.MUTED,
  }),
  dataCellIconMissing: css({
    color: COLOR.BORDER.SUBTLE,
  }),
  dataCellText: css({
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    minWidth: 0,
    flex: 1,
  }),
  actionsSection: css({
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    flexShrink: 0,
    order: 3,
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      width: "auto",
      order: 2,
      gap: 6,
    },
  }),
  desktopActions: css({
    display: "flex",
    alignItems: "center",
    gap: 4,
    borderLeft: `1px solid ${COLOR.BORDER.SUBTLE}`,
    paddingLeft: 16,
    marginLeft: 4,
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      display: "none",
    },
  }),
  mobileActions: css({
    display: "none",
    [`@media (max-width: ${BREAKPOINTS.lg}px)`]: {
      gridColumn: "1 / -1",
      display: "flex",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 8,
      paddingTop: 4,
    },
  }),
} as const;
