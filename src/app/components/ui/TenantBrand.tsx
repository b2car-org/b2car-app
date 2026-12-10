"use client";

import type { CSSProperties } from "react";
import { useContext, useMemo, useState } from "react";
import { TenantContext } from "@/app/providers/TenantProvider";
import { getTenantLogoUrl } from "@/lib/tenantLogo";
import TenantNameText from "./TenantNameText";

export type TenantBrandStyles = {
  container?: CSSProperties;
  logo?: CSSProperties;
  text?: CSSProperties;
};

export type TenantBrandProps = {
  styles?: TenantBrandStyles;
  minFontSize?: number;
};

export default function TenantBrand({
  styles,
  minFontSize = 6,
}: TenantBrandProps) {
  const tenant = useContext(TenantContext);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);

  const logoUrl = useMemo(
    () => tenant?.tenantLogoUrl ?? getTenantLogoUrl(tenant?.tenantLogoPath),
    [tenant?.tenantLogoUrl, tenant?.tenantLogoPath],
  );

  const tallerNombre = useMemo(() => {
    const selected = tenant?.talleres?.find((t) => t.id === tenant.tallerSeleccionadoId);
    return selected?.nombre || tenant?.talleres?.[0]?.nombre || "";
  }, [tenant?.talleres, tenant?.tallerSeleccionadoId]);

  const tenantName = tenant?.tenantName || "";
  const displayName = tenantName || tallerNombre;
  const showLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;

  if (showLogo && logoUrl) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-start",
          width: "100%",
          minWidth: 0,
          padding: "4px 6px",
          boxSizing: "border-box",
          ...styles?.container,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- El logo se sirve desde una ruta autenticada y su tamaño intrínseco depende del archivo. */}
        <img
          src={logoUrl}
          alt={displayName || "Logo del negocio"}
          onError={() => setFailedLogoUrl(logoUrl)}
          style={{
            display: "block",
            maxWidth: "100%",
            maxHeight: 42,
            width: "auto",
            height: "auto",
            objectFit: "contain",
            objectPosition: "left center",
            ...styles?.logo,
          }}
        />
      </div>
    );
  }

  const maxFontSize = typeof styles?.text?.fontSize === "number" ? styles.text.fontSize : 20;
  const fontWeight = typeof styles?.text?.fontWeight === "number" ? styles.text.fontWeight : 600;

  return (
    <TenantNameText
      name={displayName}
      maxFontSize={maxFontSize}
      minFontSize={minFontSize}
      fontWeight={fontWeight}
      style={styles?.text}
    />
  );
}
