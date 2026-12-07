"use client";

import { Download, LoaderCircle, Upload } from "lucide-react";
import IconButton from "@/app/components/ui/IconButton";
import { COLOR } from "@/theme/theme";

type Props = {
  tituloDescarga: string;
  tituloImportacion: string;
  onDescargar: () => void;
  onImportar?: () => void;
  descargando?: boolean;
  descargaTestId?: string;
};

export default function CatalogoExcelAcciones({
  tituloDescarga, tituloImportacion, onDescargar, onImportar, descargando = false, descargaTestId,
}: Props) {
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <IconButton
        icon={descargando ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
        title={tituloDescarga}
        onClick={onDescargar}
        disabled={descargando}
        style={estiloBoton}
        hoverColor={COLOR.TEXT.PRIMARY}
        data-testid={descargaTestId}
      />
      {onImportar && (
        <IconButton
          icon={<Upload aria-hidden="true" />}
          title={tituloImportacion}
          aria-haspopup="dialog"
          onClick={onImportar}
          style={estiloBoton}
          hoverColor={COLOR.TEXT.PRIMARY}
        />
      )}
    </div>
  );
}

const estiloBoton = {
  height: 40,
  width: 40,
  minWidth: 40,
  borderRadius: 8,
  border: `1px solid ${COLOR.BORDER.SUBTLE}`,
  background: COLOR.BACKGROUND.SUBTLE,
  flexShrink: 0,
} as const;
