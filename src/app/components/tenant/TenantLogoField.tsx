"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ImagePlus, RotateCcw, Trash2, Upload } from "lucide-react";
import Button from "@/app/components/ui/Button";
import { TENANT_LOGO_INPUT_ACCEPT, getTenantLogoUrl } from "@/lib/tenantLogo";
import { prepareTenantLogoUpload } from "@/lib/tenantLogoClient";
import { COLOR } from "@/theme/theme";

export type TenantLogoFieldProps = {
  tenantNombre: string;
  savedLogoPath?: string | null;
  pendingFile: File | null;
  removeLogo: boolean;
  disabled?: boolean;
  onSelectFile: (file: File) => void;
  onRemoveLogo: () => void;
  onUndoRemove: () => void;
  onValidationError: (message: string) => void;
};

export default function TenantLogoField({
  tenantNombre,
  savedLogoPath,
  pendingFile,
  removeLogo,
  disabled = false,
  onSelectFile,
  onRemoveLogo,
  onUndoRemove,
  onValidationError,
}: TenantLogoFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);

  const pendingPreviewUrl = useMemo(() => {
    if (!pendingFile) return null;
    return URL.createObjectURL(pendingFile);
  }, [pendingFile]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  const savedPreviewUrl = useMemo(() => {
    if (removeLogo) return null;
    return getTenantLogoUrl(savedLogoPath);
  }, [removeLogo, savedLogoPath]);

  const activePreviewUrl = pendingPreviewUrl ?? savedPreviewUrl;
  const hasSavedLogo = Boolean(savedLogoPath);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setProcessing(true);
    try {
      const prepared = await prepareTenantLogoUpload(file);
      onSelectFile(prepared);
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo cargar la imagen.";
      onValidationError(message);
    } finally {
      setProcessing(false);
    }
  };

  const openFilePicker = () => {
    if (disabled || processing) return;
    inputRef.current?.click();
  };

  return (
    <div style={styles.container}>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={TENANT_LOGO_INPUT_ACCEPT}
        disabled={disabled || processing}
        onChange={(e) => {
          void handleFileChange(e);
        }}
        style={styles.hiddenInput}
        data-testid="tenant-logo-input"
        aria-label="Seleccionar logo del negocio"
      />

      {activePreviewUrl ? (
        <div style={styles.previewCard}>
          <div style={styles.previewBox}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activePreviewUrl}
              alt={`Logo de ${tenantNombre || "negocio"}`}
              style={styles.previewImage}
              data-testid="tenant-logo-preview"
            />
          </div>

          <div style={styles.previewMeta}>
            <span style={styles.metaTitle}>
              {pendingFile ? `Listo para guardar: ${pendingFile.name}` : "Logo actual"}
            </span>
            <span style={styles.metaSubtitle}>
              PNG, JPG o WebP · máx. 2 MB · formato horizontal
            </span>
          </div>

          <div style={styles.actions}>
            <Button
              type="button"
              outline
              disabled={disabled || processing}
              onClick={openFilePicker}
              icon={<Upload size={14} />}
              text="Cambiar"
              hideTextOnMobile={false}
              dataTestId="tenant-logo-change"
            />
            <Button
              type="button"
              outline
              disabled={disabled || processing}
              onClick={onRemoveLogo}
              icon={<Trash2 size={14} />}
              text="Quitar"
              hideTextOnMobile={false}
              style={styles.removeButton}
              dataTestId="tenant-logo-remove"
            />
          </div>
        </div>
      ) : removeLogo && hasSavedLogo ? (
        <div style={styles.removedBanner}>
          <span style={styles.removedText}>
            El logo actual se quitará al guardar los cambios.
          </span>
          <div style={styles.actions}>
            <Button
              type="button"
              outline
              disabled={disabled || processing}
              onClick={onUndoRemove}
              icon={<RotateCcw size={14} />}
              text="Deshacer"
              hideTextOnMobile={false}
              dataTestId="tenant-logo-undo"
            />
            <Button
              type="button"
              outline
              disabled={disabled || processing}
              onClick={openFilePicker}
              icon={<Upload size={14} />}
              text="Subir otro"
              hideTextOnMobile={false}
              dataTestId="tenant-logo-upload"
            />
          </div>
        </div>
      ) : (
        <div style={styles.emptyCard}>
          <div style={styles.emptyInfo}>
            <div style={styles.emptyIconWrap}>
              <ImagePlus size={18} color={COLOR.ACCENT.PRIMARY} aria-hidden="true" />
            </div>
            <div style={styles.metaText}>
              <span style={styles.metaTitle}>Sin logo cargado</span>
              <span style={styles.metaSubtitle}>
                PNG, JPG o WebP · máx. 2 MB · formato horizontal
              </span>
            </div>
          </div>
          <Button
            type="button"
            outline
            disabled={disabled || processing}
            onClick={openFilePicker}
            icon={<Upload size={14} />}
            text={processing ? "Procesando..." : "Subir logo"}
            hideTextOnMobile={false}
            dataTestId="tenant-logo-upload"
          />
        </div>
      )}
    </div>
  );
}

const styles = {
  container: {
    display: "flex",
    flexDirection: "column" as const,
    minWidth: 0,
  },
  hiddenInput: {
    display: "none",
  },
  previewCard: {
    display: "flex",
    flexWrap: "wrap" as const,
    alignItems: "center",
    gap: 12,
    padding: "10px 12px",
    borderRadius: 10,
    border: `1px solid ${COLOR.BORDER.SUBTLE}`,
    background: COLOR.BACKGROUND.SUBTLE,
  },
  previewBox: {
    width: 156,
    maxWidth: "100%",
    height: 52,
    padding: "6px 10px",
    borderRadius: 8,
    border: `1px solid ${COLOR.BORDER.SUBTLE}`,
    background: COLOR.INPUT.PRIMARY.BACKGROUND,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden" as const,
    flexShrink: 0,
  },
  previewImage: {
    maxWidth: "100%",
    maxHeight: "100%",
    width: "auto",
    height: "auto",
    objectFit: "contain" as const,
    display: "block",
  },
  previewMeta: {
    flex: "1 1 180px",
    display: "flex",
    flexDirection: "column" as const,
    gap: 2,
    minWidth: 0,
  },
  metaText: {
    display: "flex",
    flexDirection: "column" as const,
    gap: 2,
    minWidth: 0,
  },
  metaTitle: {
    fontSize: 13,
    fontWeight: 600,
    color: COLOR.TEXT.PRIMARY,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap" as const,
  },
  metaSubtitle: {
    fontSize: 12,
    color: COLOR.TEXT.SECONDARY,
    lineHeight: 1.35,
  },
  actions: {
    display: "flex",
    flexWrap: "wrap" as const,
    gap: 8,
    flexShrink: 0,
  },
  removeButton: {
    color: COLOR.SEMANTIC.DANGER,
    borderColor: COLOR.BORDER.SUBTLE,
  },
  removedBanner: {
    display: "flex",
    flexWrap: "wrap" as const,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "10px 12px",
    borderRadius: 10,
    border: `1px dashed ${COLOR.BORDER.DEFAULT}`,
    background: COLOR.BACKGROUND.SUBTLE,
  },
  removedText: {
    fontSize: 13,
    color: COLOR.TEXT.SECONDARY,
  },
  emptyCard: {
    display: "flex",
    flexWrap: "wrap" as const,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "10px 12px",
    borderRadius: 10,
    border: `1px dashed ${COLOR.BORDER.DEFAULT}`,
    background: COLOR.BACKGROUND.SUBTLE,
  },
  emptyInfo: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  emptyIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    background: COLOR.BACKGROUND.INFO_TINT,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
};
