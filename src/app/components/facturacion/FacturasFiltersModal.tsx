"use client";

import { useEffect, useState, type ReactNode } from "react";
import { css } from "@emotion/react";
import Modal from "@/app/components/ui/Modal";
import { FACTURA_ESTADO_LABEL } from "@/lib/facturacion/types";
import { BREAKPOINTS, COLOR } from "@/theme/theme";
import Calendar from "@/app/components/ui/Calendar";
import Dropdown from "@/app/components/ui/Dropdown";

const ESTADO_OPTIONS = [
  { value: "", label: "Todos los estados" },
  ...Object.entries(FACTURA_ESTADO_LABEL).map(([value, label]) => ({ value, label })),
];
const AMBIENTE_OPTIONS = [
  { value: "", label: "Todos los ambientes" },
  { value: "HOMOLOGACION", label: "Homologación" },
  { value: "PRODUCCION", label: "Producción" },
];

export type FacturasFilters = {
  estado: string;
  ambiente: string;
  documentoTipo: string;
  desde: string;
  hasta: string;
};

type Props = {
  open: boolean;
  initial: FacturasFilters;
  onClose: () => void;
  onApply: (filters: FacturasFilters) => void;
  /** Oculta el estado fiscal cuando el listado muestra solo remitos. */
  hideEstado?: boolean;
  /** Los documentos recibidos no tienen ambiente de emisión. */
  hideAmbiente?: boolean;
};

export default function FacturasFiltersModal({ open, initial, onClose, onApply, hideEstado = false, hideAmbiente = false }: Props) {
  const [filters, setFilters] = useState<FacturasFilters>(initial);

  useEffect(() => {
    if (open) setFilters(initial);
  }, [initial, open]);

  if (!open) return null;

  const update = <Key extends keyof FacturasFilters>(key: Key, value: FacturasFilters[Key]) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  return (
    <Modal
      open={open}
      title="Filtrar documentos"
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        if (filters.desde && filters.hasta && filters.desde > filters.hasta) return;
        onApply(filters);
        onClose();
      }}
      submitText="Aplicar filtros"
    >
      <div style={styles.content}>
        <div css={styles.row}>
          {hideEstado ? null : (
            <Field label="Estado fiscal">
              <Dropdown
                ariaLabel="Estado fiscal"
                dataTestId="facturas-filter-estado"
                value={filters.estado}
                onChange={(value) => update("estado", value)}
                options={ESTADO_OPTIONS}
                style={styles.control}
              />
            </Field>
          )}
          {hideAmbiente ? null : (
            <Field label="Ambiente">
              <Dropdown
                ariaLabel="Ambiente"
                dataTestId="facturas-filter-ambiente"
                value={filters.ambiente}
                onChange={(value) => update("ambiente", value)}
                options={AMBIENTE_OPTIONS}
                style={styles.control}
              />
            </Field>
          )}
        </div>
        <div css={styles.row}>
          {(["desde", "hasta"] as const).map((key) => (
            <Field key={key} label={`Fecha ${key}`}>
              <Calendar
                value={filters[key]}
                onChange={(value) => update(key, value)}
                ariaLabel={`Fecha ${key}`}
                dataTestId={`facturas-filter-${key}`}
                clearable
              />
            </Field>
          ))}
        </div>
        {filters.desde && filters.hasta && filters.desde > filters.hasta ? (
          <div role="alert" style={styles.dateError}>La fecha desde debe ser anterior o igual a la fecha hasta.</div>
        ) : null}
      </div>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div style={styles.field}><span style={styles.label}>{label}</span>{children}</div>;
}

const styles = {
  content: { padding: "4px 0 12px" },
  row: css({
    display: "flex",
    gap: 16,
    marginTop: 10,
    width: "auto",
    [`@media (max-width: ${BREAKPOINTS.sm}px)`]: { flexDirection: "column", gap: 8 },
  }),
  field: { flex: 1, display: "flex", flexDirection: "column" as const, minWidth: 0 },
  label: { fontSize: 13, marginBottom: 6, color: COLOR.TEXT.SECONDARY },
  control: { width: "100%", height: 42, minWidth: 0 },
  dateError: { color: COLOR.ICON.DANGER, fontSize: 12, marginTop: 8 },
} as const;
