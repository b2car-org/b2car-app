"use client";

import React, { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { COLOR } from "@/theme/theme";
import { formatArs } from "@/lib/format";
import NumberInput from "@/app/components/ui/NumberInput";
import {
  distribuirDescuentoGeneral,
  type DescuentoGeneralLine,
  type DescuentoGeneralMode,
  type DistribuirDescuentoResult,
} from "@/lib/arreglosDescuentoGeneral";

type Props = {
  lines: DescuentoGeneralLine[];
  onApply: (result: DistribuirDescuentoResult) => void | Promise<void>;
  disabled?: boolean;
  preciosIncluyenIva?: boolean;
  tasaIva?: number;
  totalCobrado?: number;
  align?: "left" | "right";
};

export default function ArregloDescuentoGeneralControl({
  lines,
  onApply,
  disabled = false,
  preciosIncluyenIva = true,
  tasaIva = 0.21,
  totalCobrado = 0,
  align = "right",
}: Props) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<DescuentoGeneralMode>("percent");
  const [value, setValue] = useState<number>(0);
  const [applying, setApplying] = useState(false);

  const activeLines = useMemo(
    () => lines.filter((l) => l.subtotal > 0),
    [lines]
  );

  const currentTotalSubtotal = useMemo(
    () => activeLines.reduce((sum, l) => sum + l.subtotal, 0),
    [activeLines]
  );
  const currentTotalDiscount = useMemo(
    () => activeLines.reduce((sum, l) => sum + Math.max(0, l.descuentoActual), 0),
    [activeLines]
  );

  const preview = useMemo(
    () =>
      distribuirDescuentoGeneral({
        lines: activeLines,
        mode,
        value,
        scope: "ALL",
        replaceExisting: true,
      }),
    [activeLines, mode, value]
  );

  const netoResultante = Math.max(
    0,
    currentTotalSubtotal - preview.totalDescuentoResultante
  );
  const totalResultante = preciosIncluyenIva
    ? netoResultante
    : Math.round(netoResultante * (1 + tasaIva) * 100) / 100;

  const belowCobrado = totalCobrado > 0 && totalResultante + 0.01 < totalCobrado;

  if (activeLines.length === 0) {
    return null;
  }

  const handleOpen = () => {
    if (disabled) return;
    setMode("percent");
    setValue(
      currentTotalDiscount > 0 && currentTotalSubtotal > 0
        ? Math.round((currentTotalDiscount / currentTotalSubtotal) * 10000) / 100
        : 0
    );
    setOpen(true);
  };

  const handleClearAll = async () => {
    if (disabled || applying) return;
    setApplying(true);
    try {
      const clearResult = distribuirDescuentoGeneral({
        lines: activeLines,
        mode: "percent",
        value: 0,
        scope: "ALL",
        replaceExisting: true,
      });
      await onApply(clearResult);
      setOpen(false);
    } finally {
      setApplying(false);
    }
  };

  const handleApply = async () => {
    if (disabled || applying || belowCobrado) return;
    if (preview.updates.length === 0) {
      setOpen(false);
      return;
    }
    setApplying(true);
    try {
      await onApply(preview);
      setOpen(false);
    } finally {
      setApplying(false);
    }
  };

  const handleModeChange = (nextMode: DescuentoGeneralMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === "amount") {
      setValue(preview.targetDescuento);
    } else if (preview.targetSubtotal > 0) {
      setValue(
        Math.round((preview.targetDescuento / preview.targetSubtotal) * 10000) / 100
      );
    } else {
      setValue(0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void handleApply();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: align === "right" ? "flex-end" : "flex-start",
        gap: 6,
      }}
      data-testid="arreglo-descuento-general-wrapper"
    >
      {!open ? (
        currentTotalDiscount > 0 ? (
          <div style={styles.linksRow}>
            <button
              type="button"
              onClick={handleOpen}
              disabled={disabled || applying}
              data-testid="arreglo-descuento-general-trigger"
              style={styles.linkPrimary}
            >
              Cambiar descuento
            </button>
            <span style={{ color: COLOR.TEXT.TERTIARY }}>·</span>
            <button
              type="button"
              onClick={handleClearAll}
              disabled={disabled || applying}
              data-testid="arreglo-descuento-general-clear"
              style={styles.linkMuted}
            >
              Quitar
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleOpen}
            disabled={disabled || applying}
            data-testid="arreglo-descuento-general-trigger"
            style={styles.linkPrimary}
          >
            + Descuento
          </button>
        )
      ) : (
        <div
          style={styles.editorRow}
          onKeyDown={handleKeyDown}
          data-testid="arreglo-descuento-general-panel"
        >
          <div style={styles.inputShell}>
            <div style={styles.modeToggle}>
              <button
                type="button"
                onClick={() => handleModeChange("percent")}
                data-testid="arreglo-desc-mode-percent"
                style={{
                  ...styles.modeBtn,
                  ...(mode === "percent" ? styles.modeBtnActive : {}),
                }}
              >
                %
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("amount")}
                data-testid="arreglo-desc-mode-amount"
                style={{
                  ...styles.modeBtn,
                  ...(mode === "amount" ? styles.modeBtnActive : {}),
                }}
              >
                $
              </button>
            </div>

            <div style={styles.divider} />

            <NumberInput
              value={value}
              onValueChange={(v) => {
                const max = mode === "percent" ? 100 : preview.targetSubtotal;
                setValue(Math.max(0, Math.min(max, v)));
              }}
              minValue={0}
              allowDecimals
              disabled={applying}
              autoFocus
              aria-label="Valor de descuento general"
              data-testid="arreglo-descuento-general-input"
              style={{
                border: "none",
                backgroundColor: "transparent",
                boxShadow: "none",
                padding: "0 8px",
                height: "100%",
                width: 82,
                textAlign: "right",
                fontSize: 14,
                fontWeight: 600,
                color: COLOR.TEXT.PRIMARY,
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleApply}
            disabled={applying || belowCobrado}
            aria-label="Aplicar descuento"
            title="Aplicar descuento"
            data-testid="arreglo-descuento-general-apply"
            style={{
              ...styles.confirmBtn,
              opacity: applying || belowCobrado ? 0.55 : 1,
              cursor: applying || belowCobrado ? "not-allowed" : "pointer",
            }}
          >
            <Check size={16} strokeWidth={2.4} />
          </button>
        </div>
      )}

      {open && belowCobrado ? (
        <div style={styles.errorText}>
          El nuevo total no puede ser menor a lo ya cobrado ({formatArs(totalCobrado, { maxDecimals: 0 })}).
        </div>
      ) : null}
    </div>
  );
}

const styles = {
  linksRow: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    fontSize: 13,
  },
  linkPrimary: {
    border: "none",
    backgroundColor: "transparent",
    color: COLOR.ACCENT.PRIMARY,
    fontSize: 13,
    fontWeight: 600,
    padding: 0,
    cursor: "pointer",
  },
  linkMuted: {
    border: "none",
    backgroundColor: "transparent",
    color: COLOR.TEXT.SECONDARY,
    fontSize: 13,
    fontWeight: 500,
    padding: 0,
    cursor: "pointer",
  },
  editorRow: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
  },
  inputShell: {
    display: "inline-flex",
    alignItems: "center",
    height: 38,
    borderRadius: 10,
    border: `1px solid ${COLOR.BORDER.DEFAULT}`,
    backgroundColor: "#ffffff",
    padding: "3px 4px",
    boxSizing: "border-box" as const,
  },
  modeToggle: {
    display: "inline-flex",
    alignItems: "center",
    padding: 2,
    borderRadius: 7,
    backgroundColor: COLOR.BACKGROUND.PRIMARY,
    gap: 2,
  },
  modeBtn: {
    border: "none",
    backgroundColor: "transparent",
    color: COLOR.TEXT.SECONDARY,
    fontWeight: 700,
    fontSize: 12,
    padding: "4px 9px",
    borderRadius: 5,
    cursor: "pointer",
    lineHeight: 1.2,
  },
  modeBtnActive: {
    backgroundColor: "#ffffff",
    color: COLOR.ACCENT.PRIMARY,
    boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
  },
  divider: {
    width: 1,
    height: 22,
    backgroundColor: COLOR.BORDER.SUBTLE,
    marginLeft: 6,
    flexShrink: 0,
  },
  confirmBtn: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 38,
    height: 38,
    borderRadius: 10,
    border: "1px solid rgba(22, 163, 74, 0.25)",
    backgroundColor: COLOR.STATUS.SUCCESS.BG_SUBTLE,
    color: COLOR.STATUS.SUCCESS.TEXT,
    padding: 0,
    flexShrink: 0,
  },
  errorText: {
    fontSize: 12,
    color: COLOR.STATUS.DANGER.TEXT,
    fontWeight: 600,
  },
} as const;
