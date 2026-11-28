"use client";

import React, { useEffect, useState } from "react";
import { COLOR } from "@/theme/theme";
import NumberInput from "./NumberInput";

export type DiscountMode = "amount" | "percent";

type Props = {
  subtotal: number;
  descuento: number;
  onDescuentoChange: (descuentoMonto: number) => void;
  disabled?: boolean;
  ariaLabel?: string;
  dataTestId?: string;
  style?: React.CSSProperties;
  inputStyle?: React.CSSProperties;
  compact?: boolean;
};

export default function DiscountInput({
  subtotal,
  descuento,
  onDescuentoChange,
  disabled = false,
  ariaLabel = "Descuento",
  dataTestId,
  style,
  inputStyle,
  compact = false,
}: Props) {
  const [mode, setMode] = useState<DiscountMode>("amount");
  const [percentVal, setPercentVal] = useState<number>(0);

  useEffect(() => {
    if (subtotal > 0 && descuento > 0) {
      const pct = Math.round((descuento / subtotal) * 10000) / 100;
      setPercentVal(pct);
    } else if (descuento === 0) {
      setPercentVal(0);
    }
  }, [descuento, subtotal]);

  const handleSelectMode = (newMode: DiscountMode) => {
    if (disabled) return;
    const targetMode = newMode === mode ? (mode === "amount" ? "percent" : "amount") : newMode;
    setMode(targetMode);
    if (targetMode === "percent") {
      if (subtotal > 0 && descuento > 0) {
        setPercentVal(Math.round((descuento / subtotal) * 10000) / 100);
      } else {
        setPercentVal(0);
      }
    }
  };

  const handleToggleMode = () => {
    handleSelectMode(mode === "amount" ? "percent" : "amount");
  };

  const handlePercentChange = (pct: number) => {
    const porcentajeAjustado = Math.max(0, Math.min(100, pct));
    setPercentVal(porcentajeAjustado);
    const calculatedAmount =
      subtotal > 0
        ? Math.round(subtotal * (porcentajeAjustado / 100) * 100) / 100
        : 0;
    onDescuentoChange(calculatedAmount);
  };

  const handleAmountChange = (amt: number) => {
    const maxVal = subtotal > 0 ? subtotal : Infinity;
    const montoAjustado = Math.max(0, Math.min(maxVal, amt));
    onDescuentoChange(montoAjustado);
  };

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        position: "relative",
        borderRadius: 8,
        border: `1px solid ${COLOR.BORDER.DEFAULT}`,
        backgroundColor: "#ffffff",
        padding: "2px 4px",
        gap: 3,
        height: 38,
        boxSizing: "border-box",
        minWidth: 105,
        width: "100%",
        ...style,
      }}
      data-testid={dataTestId}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          backgroundColor: COLOR.BACKGROUND.PRIMARY,
          borderRadius: 6,
          padding: 2,
          gap: 1,
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleSelectMode("percent")}
          aria-label="%"
          title="Descuento en porcentaje (%)"
          style={{
            border: "none",
            backgroundColor: mode === "percent" ? "#ffffff" : "transparent",
            color: mode === "percent" ? COLOR.ACCENT.PRIMARY : COLOR.TEXT.SECONDARY,
            boxShadow: mode === "percent" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
            fontWeight: 700,
            fontSize: 11,
            padding: "2px 5px",
            borderRadius: 4,
            cursor: disabled ? "not-allowed" : "pointer",
            userSelect: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: 26,
            transition: "all 150ms ease",
          }}
        >
          %
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleSelectMode("amount")}
          aria-label="$"
          title="Descuento en monto ($)"
          style={{
            border: "none",
            backgroundColor: mode === "amount" ? "#ffffff" : "transparent",
            color: mode === "amount" ? COLOR.ACCENT.PRIMARY : COLOR.TEXT.SECONDARY,
            boxShadow: mode === "amount" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
            fontWeight: 700,
            fontSize: 11,
            padding: "2px 5px",
            borderRadius: 4,
            cursor: disabled ? "not-allowed" : "pointer",
            userSelect: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: 26,
            transition: "all 150ms ease",
          }}
        >
          $
        </button>
      </div>

      <NumberInput
        value={mode === "amount" ? descuento : percentVal}
        onValueChange={mode === "amount" ? handleAmountChange : handlePercentChange}
        minValue={0}
        allowDecimals
        disabled={disabled}
        aria-label={mode === "amount" ? ariaLabel : `${ariaLabel} porcentaje`}
        style={{
          border: "none",
          backgroundColor: "transparent",
          boxShadow: "none",
          padding: "0 4px",
          height: "100%",
          fontSize: 13,
          fontWeight: 600,
          textAlign: "right",
          color: COLOR.TEXT.PRIMARY,
          minWidth: 45,
          width: "100%",
          ...inputStyle,
        }}
      />
    </div>
  );
}
