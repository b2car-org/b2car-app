"use client";

import React, { useState } from "react";
import { CheckCircle2, ImagePlus, Loader2 } from "lucide-react";
import Button from "@/app/components/ui/Button";
import TenantLogoField from "@/app/components/tenant/TenantLogoField";
import { useTenant } from "@/app/providers/TenantProvider";
import { useToast } from "@/app/providers/ToastProvider";
import { COLOR } from "@/theme/theme";

type TenantLogoDraft = {
  pendingFile: File | null;
  removeLogo: boolean;
};

const EMPTY_LOGO_DRAFT: TenantLogoDraft = { pendingFile: null, removeLogo: false };

export default function TenantLogoSection() {
  const { tenantName, tenantLogoPath, uploadTenantLogo, deleteTenantLogo } = useTenant();
  const toast = useToast();

  const [logoDraft, setLogoDraft] = useState<TenantLogoDraft>(EMPTY_LOGO_DRAFT);
  const [savingLogo, setSavingLogo] = useState(false);

  const handleSelectLogo = (file: File) => {
    setLogoDraft({ pendingFile: file, removeLogo: false });
  };

  const handleRemoveLogo = () => {
    setLogoDraft((prev) => {
      if (prev.pendingFile) {
        return EMPTY_LOGO_DRAFT;
      }
      if (tenantLogoPath) {
        return { pendingFile: null, removeLogo: true };
      }
      return prev;
    });
  };

  const handleUndoRemoveLogo = () => {
    setLogoDraft((prev) => ({ ...prev, removeLogo: false }));
  };

  const hasPendingLogoChanges =
    Boolean(logoDraft.pendingFile) || (logoDraft.removeLogo && Boolean(tenantLogoPath));

  const handleSaveLogo = async () => {
    if (!hasPendingLogoChanges) return;
    setSavingLogo(true);
    try {
      if (logoDraft.pendingFile) {
        const logoResult = await uploadTenantLogo(logoDraft.pendingFile);
        if (logoResult.error) {
          toast.error("No se pudo guardar el logo", logoResult.error);
          return;
        }
        setLogoDraft(EMPTY_LOGO_DRAFT);
        toast.success("Logo guardado", "El logo del negocio se actualizó correctamente.");
      } else if (logoDraft.removeLogo && tenantLogoPath) {
        const logoResult = await deleteTenantLogo();
        if (logoResult.error) {
          toast.error("No se pudo quitar el logo", logoResult.error);
          return;
        }
        setLogoDraft(EMPTY_LOGO_DRAFT);
        toast.success("Logo eliminado", "Se quitó el logo del negocio.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error inesperado al guardar el logo";
      toast.error("Error", msg);
    } finally {
      setSavingLogo(false);
    }
  };

  return (
    <section style={styles.card} aria-labelledby="tenant-logo-title">
      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <div style={styles.iconContainer}>
            <ImagePlus size={18} color={COLOR.ACCENT.PRIMARY} />
          </div>
          <div>
            <h2 id="tenant-logo-title" style={styles.title}>
              {tenantName ? `Logo de ${tenantName}` : "Logo del negocio"}
            </h2>
            <p style={styles.subtitle}>
              Opcional. Se comparte en todos los talleres del negocio.
            </p>
          </div>
        </div>

        <Button
          text={savingLogo ? "Guardando..." : "Guardar logo"}
          disabled={savingLogo || !hasPendingLogoChanges}
          onClick={() => {
            void handleSaveLogo();
          }}
          icon={
            savingLogo ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <CheckCircle2 size={15} />
            )
          }
          hideTextOnMobile={false}
          type="button"
          dataTestId="tenant-logo-save"
        />
      </header>

      <div style={styles.body}>
        <TenantLogoField
          tenantNombre={tenantName || "el negocio"}
          savedLogoPath={tenantLogoPath}
          pendingFile={logoDraft.pendingFile}
          removeLogo={logoDraft.removeLogo}
          disabled={savingLogo}
          onSelectFile={handleSelectLogo}
          onRemoveLogo={handleRemoveLogo}
          onUndoRemove={handleUndoRemoveLogo}
          onValidationError={(msg) => toast.error("Error de validación", msg)}
        />
      </div>
    </section>
  );
}

const styles = {
  card: {
    background: COLOR.BACKGROUND.SECONDARY,
    border: `1px solid ${COLOR.BORDER.SUBTLE}`,
    borderRadius: 12,
    overflow: "hidden" as const,
    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
  },
  header: {
    padding: "12px 16px",
    background: COLOR.BACKGROUND.SUBTLE,
    borderBottom: `1px solid ${COLOR.BORDER.SUBTLE}`,
    display: "flex",
    flexWrap: "wrap" as const,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  iconContainer: {
    width: 32,
    height: 32,
    borderRadius: 8,
    background: COLOR.BACKGROUND.INFO_TINT,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  title: {
    fontSize: 15,
    fontWeight: 600,
    color: COLOR.TEXT.PRIMARY,
    margin: 0,
  },
  subtitle: {
    fontSize: 13,
    color: COLOR.TEXT.SECONDARY,
    margin: 0,
    marginTop: 2,
  },
  body: {
    padding: "12px 16px",
  },
};
