"use client";

import { useMemo, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, CircleCheck, TriangleAlert } from "lucide-react";
import Badge from "@/app/components/ui/Badge";
import Checkbox from "@/app/components/ui/Checkbox";
import Dropdown from "@/app/components/ui/Dropdown";
import IconButton from "@/app/components/ui/IconButton";
import SearchBar from "@/app/components/ui/SearchBar";
import Table from "@/app/components/ui/Table";
import { formatArs, formatNumberAr } from "@/lib/format";
import {
  CAMPOS_CATALOGO, parsearMontoCatalogo, type CostoCopiable, type LoteCatalogo, type RevisionCatalogo, type RevisionFila,
  type ResultadoCatalogo,
} from "@/lib/excel/catalogoImportacion";

const POR_PAGINA_REVISION = 10;
const POR_PAGINA_COSTOS = 30;
const FILTROS = [
  { value: "todas", label: "Todas las filas" },
  { value: "actualizaciones", label: "Actualizaciones" },
  { value: "altas", label: "Productos nuevos" },
  { value: "vinculos", label: "Se asignan al proveedor" },
  { value: "sinCambios", label: "Sin cambios" },
  { value: "errores", label: "Con errores" },
];
// Mismos criterios que el resumen: cada filtro devuelve las filas que suman a su contador.
// Las filas con error solo traen índices, código y mensaje, así que nunca cumplen alta, vínculo ni cambios.
const COINCIDE: Record<string, (fila: RevisionFila) => boolean> = {
  todas: () => true,
  actualizaciones: (fila) => !fila.alta && !fila.vinculo && Boolean(fila.campos?.length),
  altas: (fila) => Boolean(fila.alta),
  vinculos: (fila) => Boolean(fila.vinculo),
  sinCambios: (fila) => !fila.error && !fila.alta && !fila.vinculo && !fila.campos?.length,
  errores: (fila) => Boolean(fila.error),
};
const PADDING_COSTOS = { padding: "10px" };
const PADDING_REVISION = { padding: "6px 10px" };

const normalizarBusqueda = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function Paginador({ pagina, cantidad, porPagina, cambiar, disabled }: {
  pagina: number; cantidad: number; porPagina: number; cambiar: (pagina: number) => void; disabled: boolean;
}) {
  const paginas = Math.ceil(cantidad / porPagina);
  if (paginas < 2) return null;

  return (
    <nav aria-label="Páginas de la tabla" className="ml-auto flex items-center gap-1 text-sm">
      <IconButton icon={<ChevronLeft />} title="Página anterior" disabled={disabled || pagina === 0} onClick={() => cambiar(pagina - 1)} />
      <span aria-live="polite">{pagina + 1} de {paginas}</span>
      <IconButton icon={<ChevronRight />} title="Página siguiente" disabled={disabled || pagina + 1 >= paginas} onClick={() => cambiar(pagina + 1)} />
    </nav>
  );
}

function ResumenCatalogo({ altas, cambios, vinculos, sinCambios, errores }: {
  altas: number; cambios: number; vinculos?: number; sinCambios: number; errores?: number;
}) {
  const items = [
    { label: "Productos nuevos", valor: altas },
    { label: "Actualizaciones", valor: cambios },
    ...(vinculos === undefined ? [] : [{ label: "Se asignan al proveedor", valor: vinculos }]),
    { label: "Sin cambios", valor: sinCambios },
    ...(errores === undefined ? [] : [{ label: "Con errores", valor: errores, alerta: errores > 0 }]),
  ];

  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-border-subtle)] sm:flex">
      {items.map(({ label, valor, alerta }) => (
        <div key={label} className="flex min-w-0 flex-1 items-center justify-between gap-2 bg-[var(--color-background-secondary)] px-2.5 py-1.5 last:odd:col-span-2 sm:block sm:px-3 sm:py-2">
          <dt className="text-xs text-[var(--color-text-secondary)]">{label}</dt>
          <dd className={`text-base font-semibold tabular-nums sm:text-xl ${alerta ? "text-[var(--color-icon-danger)]" : ""}`}>
            {formatNumberAr(valor)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function CatalogoRevision({ revision, lote, disabled }: {
  revision: RevisionCatalogo; lote: LoteCatalogo; disabled: boolean;
}) {
  const filasRevision = useMemo(() => revision.filas.flatMap((fila) => (
    fila.error && !fila.codigo && fila.indices.length > 1
      ? fila.indices.map((indice) => ({ ...fila, indices: [indice] }))
      : [fila]
  )), [revision.filas]);
  const [filtro, setFiltro] = useState(() => filasRevision.some((fila) => fila.error) ? "errores" : "todas");
  const [busqueda, setBusqueda] = useState("");
  const [pagina, setPagina] = useState(0);
  const conteos = useMemo(() => Object.fromEntries(
    Object.entries(COINCIDE).map(([clave, coincide]) => [clave, filasRevision.filter(coincide).length]),
  ), [filasRevision]);
  // Texto buscable de cada fila: lo que se ve en la tabla más el nombre y el código del proveedor de origen.
  const textos = useMemo(() => filasRevision.map((fila) => normalizarBusqueda([
    fila.codigo, fila.error,
    ...fila.indices.flatMap((indice) => {
      const item = lote.filas[indice];
      return [item.codigo, item.nombre, item.codigoProveedor, `${lote.hojas[item.s]}, fila ${item.r}`];
    }),
  ].join(" "))), [filasRevision, lote]);
  const filas = useMemo(() => {
    const terminos = normalizarBusqueda(busqueda).split(/\s+/).filter(Boolean);
    return filasRevision.filter((fila, indice) => COINCIDE[filtro](fila) && terminos.every((termino) => textos[indice].includes(termino)));
  }, [filasRevision, textos, filtro, busqueda]);
  const errores = conteos.errores;
  const todasConError = errores === filasRevision.length;
  const buscando = busqueda.trim() !== "";

  return (
    <section className="grid gap-4" aria-label="Vista previa de la carga">
      <ResumenCatalogo altas={conteos.altas} cambios={conteos.actualizaciones} vinculos={lote.proveedorId ? conteos.vinculos : undefined}
        sinCambios={conteos.sinCambios} errores={errores} />
      {errores > 0 && (
        <p className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${todasConError
          ? "bg-[var(--color-status-danger-bg-subtle)] text-[var(--color-icon-danger)]"
          : "bg-[var(--color-status-warning-bg-subtle)]"}`}>
          {todasConError
            ? <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            : <TriangleAlert size={16} className="mt-0.5 shrink-0 text-[var(--color-status-warning-text)]" aria-hidden="true" />}
          <span>
            {todasConError
              ? "Todas las filas tienen errores, así que no hay nada para importar."
              : <><strong>{errores === 1 ? "La fila con error no se subirá." : `Las ${formatNumberAr(errores)} filas con errores no se subirán.`}</strong> Los demás productos serán cargados.</>}
            {" "}Podés volver a seleccionar las columnas o actualizar el Excel para corregir los errores.
          </span>
        </p>
      )}
      {lote.moneda === "USD" && lote.cotizacion !== undefined && (
        <p className="text-sm">Cotización de compra aplicada <strong>{formatArs(lote.cotizacion)} por USD</strong></p>
      )}
      {lote.cotizacionVenta !== undefined && (
        <p className="text-sm">Cotización de venta aplicada <strong>{formatArs(lote.cotizacionVenta)} por USD</strong></p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <SearchBar value={busqueda} ariaLabel="Buscar en la revisión" placeholder="Buscar código, nombre u hoja..."
          className="min-w-52 flex-1 sm:max-w-sm" style={{ height: 36 }}
          onChange={(valor) => { setBusqueda(valor); setPagina(0); }} />
        <Dropdown ariaLabel="Filtrar filas" options={lote.proveedorId ? FILTROS : FILTROS.filter(({ value }) => value !== "vinculos")}
          value={filtro} disabled={disabled} style={{ width: 210, minHeight: 36 }}
          onChange={(valor) => { setFiltro(valor); setPagina(0); }} />
        <Paginador pagina={pagina} cantidad={filas.length} porPagina={POR_PAGINA_REVISION} cambiar={setPagina} disabled={disabled} />
      </div>
      <Table>
        <Table.Header>
          <Table.Head scope="col">Producto y origen</Table.Head>
          <Table.Head scope="col">Cambios previstos</Table.Head>
        </Table.Header>
        <Table.Body>
          {filas.length === 0 && (
            <Table.Row>
              <Table.Cell colSpan={2}>{buscando ? "No hay filas que coincidan con la búsqueda." : "No hay filas para este filtro."}</Table.Cell>
            </Table.Row>
          )}
          {filas.slice(pagina * POR_PAGINA_REVISION, (pagina + 1) * POR_PAGINA_REVISION).map((fila) => {
            const origen = fila.indices.map((indice) => lote.filas[indice]);
            const nombres = [...new Set(origen.map((item) => (item.nombre === undefined ? "" : String(item.nombre).trim())).filter(Boolean))];
            const compraOrigen = origen.find((item) => item.compra !== undefined)?.compra;
            const ventaOrigen = origen.find((item) => item.venta !== undefined)?.venta;
            const otrosCampos = fila.campos?.filter((campo) => campo !== "compra" && campo !== "venta");
            return (
              <Table.Row key={fila.indices[0]}>
                <Table.Cell nowrap={false} style={{ ...PADDING_REVISION, width: "40%", overflowWrap: "anywhere", verticalAlign: "top" }}>
                  <p className="leading-tight">
                    <strong>{fila.codigo ?? "Sin código"}</strong>
                    {nombres[0] && <span> · {nombres[0]}</span>}
                  </p>
                  <p className="mt-1 text-xs leading-tight text-[var(--color-text-secondary)]">
                    {origen.map((item) => `${lote.hojas[item.s]}, fila ${item.r}`).join(" · ")}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-x-2 text-xs font-semibold">
                    {fila.error ? (
                      <span className="text-[var(--color-status-danger-text)]">Error</span>
                    ) : (
                      <>
                        {fila.alta && <span className="text-[var(--color-status-success-text)]">Producto nuevo</span>}
                        {fila.vinculo && <span className="text-[var(--color-status-primary-text)]">Se asigna al proveedor</span>}
                        {COINCIDE.actualizaciones(fila) && <span className="text-[var(--color-status-info-text)]">Actualización</span>}
                        {COINCIDE.sinCambios(fila) && <span className="text-[var(--color-text-secondary)]">Sin cambios</span>}
                      </>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell nowrap={false} style={{ ...PADDING_REVISION, verticalAlign: "top" }}>
                  {fila.error ? (
                    <p className="wrap-anywhere">{fila.error}</p>
                  ) : (
                    <div className="grid gap-[6px]">
                      {fila.compra && <p>
                        {lote.proveedorId ? "Costo del proveedor" : "Costo general"} {formatArs(fila.compra[0])} → <strong>{formatArs(fila.compra[1])}</strong>
                        {lote.moneda === "USD" && compraOrigen !== undefined && ` (USD ${formatNumberAr(parsearMontoCatalogo(compraOrigen), { maxDecimals: 2 })})`}
                      </p>}
                      {fila.venta && <p>
                        Precio de venta general {formatArs(fila.venta[0])} → <strong>{formatArs(fila.venta[1])}</strong>
                        {lote.cotizacionVenta !== undefined && ventaOrigen !== undefined && ` (USD ${formatNumberAr(parsearMontoCatalogo(ventaOrigen), { maxDecimals: 2 })})`}
                      </p>}
                      {otrosCampos?.length ? <p className="text-xs text-[var(--color-text-secondary)]">
                        {otrosCampos.map((campo) => CAMPOS_CATALOGO[campo]).join(", ")}
                      </p> : null}
                    </div>
                  )}
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      </Table>
    </section>
  );
}

export function CatalogoResultado({ resultado, copiados }: {
  resultado: ResultadoCatalogo; copiados: number | null;
}) {
  return (
    <div className="grid gap-4">
      {resultado.stock && resultado.stock.configurados > 0 && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-[var(--color-status-success-bg-subtle)] px-3 py-2 text-sm">
          <CircleCheck size={16} className="shrink-0 text-[var(--color-status-success-text)]" aria-hidden="true" />
          {resultado.stock.configurados === 1 ? "Se configuró 1 stock." : `Se configuraron ${formatNumberAr(resultado.stock.configurados)} stocks.`}
        </p>
      )}
      {resultado.stock && resultado.stock.fallidos > 0 && (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-[var(--color-status-warning-bg-subtle)] px-3 py-2 text-sm">
          <TriangleAlert size={16} className="shrink-0 text-[var(--color-status-warning-text)]" aria-hidden="true" />
          {formatNumberAr(resultado.stock.fallidos)} stocks no pudieron configurarse. Podés hacerlo desde cada producto.
        </p>
      )}
      {resultado.ubicacion && resultado.ubicacion.actualizados > 0 && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-[var(--color-status-success-bg-subtle)] px-3 py-2 text-sm">
          <CircleCheck size={16} className="shrink-0 text-[var(--color-status-success-text)]" aria-hidden="true" />
          {resultado.ubicacion.actualizados === 1 ? "Se actualizó 1 ubicación." : `Se actualizaron ${formatNumberAr(resultado.ubicacion.actualizados)} ubicaciones.`}
        </p>
      )}
      {resultado.ubicacion && resultado.ubicacion.fallidos > 0 && (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-[var(--color-status-warning-bg-subtle)] px-3 py-2 text-sm">
          <TriangleAlert size={16} className="shrink-0 text-[var(--color-status-warning-text)]" aria-hidden="true" />
          {formatNumberAr(resultado.ubicacion.fallidos)} ubicaciones no pudieron actualizarse. Podés hacerlo desde cada producto.
        </p>
      )}
      {copiados !== null && copiados > 0 && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-[var(--color-status-success-bg-subtle)] px-3 py-2 text-sm">
          <CircleCheck size={16} className="shrink-0 text-[var(--color-status-success-text)]" aria-hidden="true" />
          {copiados === 1 ? "Se actualizó 1 costo general." : `Se actualizaron ${formatNumberAr(copiados)} costos generales.`}
        </p>
      )}
    </div>
  );
}

export function CatalogoCostos({ costos, seleccion, cambiar, disabled }: {
  costos: CostoCopiable[]; seleccion: Set<string>; cambiar: (id: string, checked: boolean) => void; disabled: boolean;
}) {
  const [pagina, setPagina] = useState(0);
  return (
    <section className="grid gap-3" aria-label="Costos generales">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-live="polite"><Badge color="primary">{formatNumberAr(seleccion.size)} de {formatNumberAr(costos.length)} seleccionados</Badge></p>
        <Paginador pagina={pagina} cantidad={costos.length} porPagina={POR_PAGINA_COSTOS} cambiar={setPagina} disabled={disabled} />
      </div>
      <Table>
        <Table.Header>
          <Table.Head scope="col" style={PADDING_COSTOS}>Código</Table.Head>
          <Table.Head scope="col" align="right" style={{ ...PADDING_COSTOS, whiteSpace: "normal" }}>Costo general actual</Table.Head>
          <Table.Head scope="col" align="right" style={{ ...PADDING_COSTOS, whiteSpace: "normal" }}>Costo nuevo (ARS)</Table.Head>
        </Table.Header>
        <Table.Body>
          {costos.length === 0 && (
            <Table.Row><Table.Cell colSpan={3}>No hay costos para copiar.</Table.Cell></Table.Row>
          )}
          {costos.slice(pagina * POR_PAGINA_COSTOS, (pagina + 1) * POR_PAGINA_COSTOS).map((costo) => (
            <Table.Row key={costo.id}>
              <Table.Cell nowrap={false} style={{ ...PADDING_COSTOS, minWidth: 80, overflowWrap: "anywhere" }}>
                <Checkbox label={costo.codigo} checked={seleccion.has(costo.id)} disabled={disabled}
                  onChange={(checked) => cambiar(costo.id, checked)} />
              </Table.Cell>
              <Table.Cell align="right" className="tabular-nums" style={PADDING_COSTOS}>{formatArs(costo.actual)}</Table.Cell>
              <Table.Cell align="right" className="tabular-nums" style={PADDING_COSTOS} weight={600}>{formatArs(costo.nuevo)}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    </section>
  );
}
