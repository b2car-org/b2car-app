"use client";

import { useEffect, useRef, useState } from "react";
import { css } from "@emotion/react";
import { PackagePlus } from "lucide-react";
import DropdownMultiSelect from "@/app/components/ui/DropdownMultiSelect";
import NumberInput from "@/app/components/ui/NumberInput";
import { INVENTARIO_CATEGORIAS_DISPONIBLES } from "@/app/providers/ProductosProvider";
import { productoCompraClient } from "@/clients/productoCompraClient";
import type { ProductoCatalogoCompra } from "@/app/api/operaciones/producto-compra/contracts";
import { generateUuidV4 } from "@/lib/uuid";
import { isValidStockLevels } from "@/lib/stock";
import { BREAKPOINTS, COLOR } from "@/theme/theme";
import { useOperacionForm } from "./OperacionFormContext";
import { operacionFormButtonStyles } from "./operacionFormButtonStyles";

type Props = {
  lineaId: string;
  busqueda: string;
  proveedor: string | null;
  canCrear: boolean;
  getRenglonDuplicado: (productoId: string) => number | null;
  onCancel: () => void;
  onGuardado: (nombre: string) => void;
};

const opcionesCategorias = INVENTARIO_CATEGORIAS_DISPONIBLES.map((categoria) => ({
  value: categoria,
  label: categoria,
}));

export default function ProductoCompraPanel({
  lineaId, busqueda, proveedor, canCrear, getRenglonDuplicado, onCancel, onGuardado,
}: Props) {
  const {
    hayCambioPendiente, guardarProductoCompra, talleres, tallerId, stockById,
  } = useOperacionForm();
  const busquedaEsCodigo = /^[^\s]*[\d/_-][^\s]*$/.test(busqueda);
  const [nombre, setNombre] = useState(busquedaEsCodigo ? "" : busqueda);
  const [codigo, setCodigo] = useState(busquedaEsCodigo ? busqueda : "");
  const [codigoProveedor, setCodigoProveedor] = useState("");
  const [costoUnitario, setCostoUnitario] = useState(0);
  const [precioUnitario, setPrecioUnitario] = useState(0);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [stockMinimo, setStockMinimo] = useState(0);
  const [stockMaximo, setStockMaximo] = useState(0);
  const [busquedaCatalogo, setBusquedaCatalogo] = useState(busqueda);
  const [seleccion, setSeleccion] = useState<ProductoCatalogoCompra | null>(null);
  const [result, setResult] = useState<{
    term: string;
    productos: ProductoCatalogoCompra[];
    error: string | null;
  } | null>(null);
  const [intentoBusqueda, setIntentoBusqueda] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [validar, setValidar] = useState(false);
  const [error, setError] = useState("");
  const [codigoDuplicado, setCodigoDuplicado] = useState(false);
  const intentoAlta = useRef<{ clave: string; productoId: string } | null>(null);
  const nombreRef = useRef<HTMLInputElement>(null);
  const codigoRef = useRef<HTMLInputElement>(null);
  const busquedaRef = useRef<HTMLInputElement>(null);
  const cambioRef = useRef<HTMLDivElement>(null);
  const limitesRef = useRef<HTMLFieldSetElement>(null);
  const panelId = `alta-producto-${lineaId}`;
  const faltaNombre = validar && !nombre.trim();
  const faltaCodigo = validar && !codigo.trim();
  const term = (canCrear ? codigo.trim() || nombre.trim() : busquedaCatalogo.trim()).slice(0, 120);
  const productos = result?.term === term ? result.productos : [];
  const errorBusqueda = result?.term === term ? result.error : null;
  const titulo = seleccion ? "Producto del catálogo" : canCrear ? "Nuevo producto" : "Buscar en el catálogo";
  const accionPrincipal = seleccion ? (proveedor ? "Vincular y agregar" : "Agregar producto") : "Crear";
  const taller = talleres.find((item) => item.id === tallerId);
  const tieneFicha = seleccion && [...stockById.values()].some((stock) => stock.productoId === seleccion.id);
  const configuraStock = canCrear && !tieneFicha;
  const limitesValidos = isValidStockLevels({ stockActual: 0, stockMinimo, stockMaximo });
  const campoCodigoProveedor = proveedor && (
    <label css={[styles.field, styles.providerCode, !seleccion && styles.providerCodeInFields]}>
      <span>Código de proveedor <span css={styles.caption}>(opcional)</span></span>
      <input
        value={codigoProveedor} autoComplete="off" disabled={guardando}
        onChange={(event) => setCodigoProveedor(event.target.value)}
      />
    </label>
  );

  useEffect(() => {
    const input = canCrear
      ? busquedaEsCodigo || !busqueda ? nombreRef.current : codigoRef.current
      : busquedaRef.current;
    input?.focus();
  }, [busqueda, busquedaEsCodigo, canCrear]);

  useEffect(() => {
    if (hayCambioPendiente) cambioRef.current?.focus();
  }, [hayCambioPendiente]);

  useEffect(() => {
    if (!term || seleccion) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await productoCompraClient.buscar(term, controller.signal);
        if (!controller.signal.aborted) setResult({ term, productos: response.data ?? [], error: response.error });
      } catch {
        if (!controller.signal.aborted) setResult({ term, productos: [], error: "No se pudo buscar en el catálogo." });
      }
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [term, seleccion, intentoBusqueda]);

  const reintentarBusqueda = () => {
    setResult(null);
    setIntentoBusqueda((i) => i + 1);
  };

  const guardar = async () => {
    if (guardando || (!canCrear && !seleccion)) return;
    setError("");
    setCodigoDuplicado(false);

    if (!seleccion && (!nombre.trim() || !codigo.trim())) {
      setValidar(true);
      (nombre.trim() ? codigoRef.current : nombreRef.current)?.focus();
      return;
    }

    if (seleccion && getRenglonDuplicado(seleccion.id) !== null) {
      setError("Este producto ya está en otro renglón de la compra.");
      return;
    }

    if (configuraStock && !limitesValidos) {
      limitesRef.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
      return;
    }

    setGuardando(true);
    const niveles = configuraStock ? { stockMinimo, stockMaximo } : {};
    const datosProveedor = proveedor ? { codigoProveedor } : {};
    const clave = JSON.stringify([
      nombre.trim(), codigo.trim().toUpperCase(), codigoProveedor.trim(),
      costoUnitario, precioUnitario, categorias, niveles,
    ]);
    if (intentoAlta.current?.clave !== clave) intentoAlta.current = { clave, productoId: generateUuidV4() };
    const response = await guardarProductoCompra(seleccion ? {
      modo: "vincular",
      productoId: seleccion.id,
      ...datosProveedor,
      ...niveles,
    } : {
      modo: "crear",
      productoId: intentoAlta.current.productoId,
      nombre,
      codigo,
      ...datosProveedor,
      costoUnitario,
      precioUnitario,
      categorias,
      ...niveles,
    });
    if (response.data) {
      onGuardado(response.data.nombre);
      return;
    }

    setGuardando(false);
    if (response.error) setError(response.error);
    if (response.code === "CODIGO_DUPLICADO") {
      setCodigoDuplicado(true);
      reintentarBusqueda();
    }
  };

  return (
    <section id={panelId} tabIndex={-1} aria-labelledby={`${panelId}-titulo`} css={styles.panel}>
      <div css={styles.header}>
        <PackagePlus size={18} color={COLOR.ACCENT.PRIMARY} aria-hidden="true" />
        <span css={styles.heading}>
          <strong id={`${panelId}-titulo`}>{titulo}</strong>
          {proveedor && <span>{proveedor}</span>}
        </span>
      </div>
      <div
        aria-busy={guardando}
        css={styles.body}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.defaultPrevented && event.target instanceof HTMLInputElement &&
            !event.target.readOnly && !event.nativeEvent.isComposing) {
            event.preventDefault();
            void guardar();
          }
        }}
      >
        {hayCambioPendiente && (
          <div ref={cambioRef} tabIndex={-1} css={styles.notice}>
            Terminá el alta con los datos actuales o usá «Cancelar» en este panel para aplicar el cambio.
          </div>
        )}

        {seleccion ? (
          <div css={styles.selection}>
            <span><strong>{seleccion.nombre}</strong> · {seleccion.codigo}</span>
            <button type="button" css={styles.textButton} disabled={guardando} onClick={() => {
              setSeleccion(null);
              setError("");
            }}>Cambiar producto</button>
          </div>
        ) : canCrear ? (
          <div css={[styles.fields, proveedor && styles.fieldsWithProvider]}>
            <label css={styles.field}>
              Nombre
              <input
                ref={nombreRef} value={nombre} autoComplete="off" disabled={guardando}
                aria-required="true" aria-invalid={faltaNombre}
                aria-describedby={faltaNombre ? `${panelId}-error-nombre` : undefined}
                onChange={(event) => {
                  setNombre(event.target.value);
                  if (!codigoDuplicado) setError("");
                }}
              />
              {faltaNombre && <span id={`${panelId}-error-nombre`} css={styles.error}>Ingresá el nombre.</span>}
            </label>
            <label css={styles.field}>
              Código interno
              <input
                ref={codigoRef} value={codigo} autoComplete="off" disabled={guardando}
                aria-required="true" aria-invalid={faltaCodigo || codigoDuplicado}
                aria-describedby={faltaCodigo ? `${panelId}-error-codigo` : codigoDuplicado ? `${panelId}-error` : undefined}
                onChange={(event) => {
                  setCodigo(event.target.value);
                  setError("");
                  setCodigoDuplicado(false);
                }}
              />
              {faltaCodigo && <span id={`${panelId}-error-codigo`} css={styles.error}>Ingresá el código interno.</span>}
              {codigoDuplicado && <span role="alert" id={`${panelId}-error`} css={styles.error}>{error}</span>}
            </label>
            {campoCodigoProveedor}
          </div>
        ) : (
          <label css={styles.field}>
            Nombre o código
            <input
              ref={busquedaRef} value={busquedaCatalogo} autoComplete="off" disabled={guardando}
              onChange={(event) => setBusquedaCatalogo(event.target.value)}
            />
          </label>
        )}

        {!seleccion && term && (
          <div css={styles.matches}>
            {errorBusqueda ? (
              <div css={styles.selection} role="status">
                <span>{errorBusqueda}</span>
                <button type="button" css={styles.textButton} onClick={reintentarBusqueda}>Reintentar búsqueda</button>
              </div>
            ) : productos.length ? (
              <>
                <span css={styles.caption}>Coincidencias en el catálogo</span>
                <ul css={styles.results}>
                  {productos.map((producto) => {
                    const renglon = getRenglonDuplicado(producto.id);
                    return (
                      <li key={producto.id}>
                        <button
                          type="button" css={styles.match} disabled={guardando || renglon !== null}
                          onClick={() => {
                            setSeleccion(producto);
                            setError("");
                            setCodigoDuplicado(false);
                          }}
                        >
                          <span><strong>{producto.nombre}</strong><small>{producto.codigo}</small></span>
                          <span>{renglon === null ? "Usar producto" : `Cargado en fila ${renglon}`}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : !canCrear || codigoDuplicado ? (
              <span role="status" css={styles.caption}>{result?.term === term ? "Sin coincidencias en el catálogo." : "Buscando en el catálogo…"}</span>
            ) : null}
          </div>
        )}

        {seleccion && campoCodigoProveedor}

        {canCrear && !seleccion && (
          <div css={styles.catalogo}>
            <label css={styles.field}>
              Precio de compra
              <NumberInput minValue={0} value={costoUnitario} onValueChange={setCostoUnitario} disabled={guardando} />
            </label>
            <label css={styles.field}>
              Precio de venta
              <NumberInput minValue={0} value={precioUnitario} onValueChange={setPrecioUnitario} disabled={guardando} />
            </label>
            <div css={[styles.field, styles.categorias]}>
              <span>Categorías</span>
              <DropdownMultiSelect
                aria-label="Categorías"
                options={opcionesCategorias}
                value={categorias}
                onChange={setCategorias}
                placeholder="Seleccionar categorías"
                disabled={guardando}
                inputStyle={styles.dropdownInput}
              />
            </div>
          </div>
        )}

        {configuraStock && (
          <fieldset ref={limitesRef} css={styles.stock} disabled={guardando}>
            <legend css={styles.stockTitle}>{taller ? `Stock en ${taller.nombre}` : "Stock en el taller seleccionado"}</legend>
            <div css={styles.limites}>
              <label css={styles.field}>
                Stock mínimo
                <NumberInput
                  minValue={0} allowDecimals={false}
                  value={stockMinimo} onValueChange={setStockMinimo}
                />
              </label>
              <label css={styles.field}>
                Stock máximo
                <NumberInput
                  minValue={0} allowDecimals={false}
                  value={stockMaximo} onValueChange={setStockMaximo}
                  aria-invalid={!limitesValidos}
                  aria-describedby={`${panelId}-stock-${limitesValidos ? "ayuda" : "error"}`}
                />
              </label>
            </div>
            {!limitesValidos && (
              <span id={`${panelId}-stock-error`} css={styles.error} role="alert">
                El máximo debe ser igual o mayor que el mínimo, o 0 si no tiene límite.
              </span>
            )}
            <span id={`${panelId}-stock-ayuda`} css={styles.caption}>
              Máximo 0 significa sin límite. Las unidades se ingresan con la recepción de la compra.
            </span>
          </fieldset>
        )}
        {error && !codigoDuplicado && <div role="alert" css={styles.error}>{error}</div>}

        <div css={styles.actions}>
          <button type="button" css={operacionFormButtonStyles.cancel} disabled={guardando} onClick={onCancel}>
            Cancelar
          </button>
          {(canCrear || seleccion) && (
            <button
              type="button"
              css={operacionFormButtonStyles.primary}
              disabled={guardando}
              onClick={() => void guardar()}
            >
              {guardando ? "Guardando…" : accionPrincipal}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

const styles = {
  panel: css({
    minWidth: 0,
    background: COLOR.BACKGROUND.SUBTLE,
    border: `1px solid ${COLOR.BORDER.DEFAULT}`,
    borderRadius: 10,
    [`@media (max-width: ${BREAKPOINTS.md - 1}px)`]: { margin: "8px 0" },
  }),
  header: css({
    display: "flex", alignItems: "center", gap: 10, boxSizing: "border-box", minHeight: 44, padding: "10px 12px",
    color: COLOR.TEXT.PRIMARY,
  }),
  heading: css({
    flex: 1, minWidth: 0, display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "2px 10px",
    "& > span": { color: COLOR.TEXT.SECONDARY, fontSize: 13 },
  }),
  body: css({
    display: "grid", gap: 12, padding: "4px 12px 12px",
  }),
  fields: css({
    display: "grid", alignItems: "start", gap: 12, gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)",
    [`@media (max-width: ${BREAKPOINTS.md - 1}px)`]: { gridTemplateColumns: "minmax(0, 1fr)" },
  }),
  fieldsWithProvider: css({
    [`@media (min-width: ${BREAKPOINTS.lg}px)`]: {
      gridTemplateColumns: "minmax(0, 3fr) repeat(2, minmax(0, 2fr))",
    },
  }),
  field: css({
    display: "grid", gap: 5, minWidth: 0, color: COLOR.TEXT.PRIMARY, fontSize: 13, fontWeight: 600,
    "& > input": {
      width: "100%", minWidth: 0, boxSizing: "border-box", minHeight: 42, padding: "8px 10px",
      border: `1px solid ${COLOR.BORDER.DEFAULT}`, borderRadius: 8,
      background: COLOR.INPUT.PRIMARY.BACKGROUND, color: COLOR.TEXT.PRIMARY, font: "inherit", fontWeight: 400,
      "&:focus": { outline: `2px solid ${COLOR.ACCENT.PRIMARY}`, outlineOffset: -1 },
      "&[aria-invalid=true]": { borderColor: COLOR.STATUS.DANGER.TEXT },
    },
  }),
  providerCode: css({
    width: "40%",
    [`@media (max-width: ${BREAKPOINTS.md - 1}px)`]: { width: "100%" },
  }),
  providerCodeInFields: css({
    gridColumn: "1 / -1",
    [`@media (min-width: ${BREAKPOINTS.lg}px)`]: { gridColumn: "auto", width: "100%" },
  }),
  catalogo: css({
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.5fr)",
    gap: 12,
    [`@media (max-width: ${BREAKPOINTS.md - 1}px)`]: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
  }),
  categorias: css({
    [`@media (max-width: ${BREAKPOINTS.md - 1}px)`]: { gridColumn: "1 / -1" },
  }),
  dropdownInput: { minHeight: 42, fontSize: 13, fontWeight: 400 },
  stock: css({
    display: "grid",
    gap: 8,
    minWidth: 0,
    margin: 0,
    padding: "8px 12px 10px",
    border: `1px solid ${COLOR.BORDER.SUBTLE}`,
    borderRadius: 8,
    background: COLOR.BACKGROUND.PRIMARY,
  }),
  stockTitle: css({
    padding: "0 4px",
    color: COLOR.TEXT.PRIMARY,
    fontSize: 13,
    fontWeight: 700,
    overflowWrap: "anywhere",
  }),
  limites: css({
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: 10,
    maxWidth: 420,
  }),
  selection: css({ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "4px 12px", fontSize: 13 }),
  matches: css({ "&:empty": { display: "none" } }),
  caption: css({ color: COLOR.TEXT.SECONDARY, fontSize: 12, fontWeight: 400 }),
  results: css({
    margin: "5px 0 0", padding: 0, listStyle: "none", maxHeight: 160, overflowY: "auto",
    border: `1px solid ${COLOR.BORDER.SUBTLE}`, borderRadius: 8, background: COLOR.BACKGROUND.PRIMARY,
    "& li + li": { borderTop: `1px solid ${COLOR.BORDER.SUBTLE}` },
  }),
  match: css({
    display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, width: "100%",
    minHeight: 44, padding: "6px 10px", border: 0, background: "transparent",
    color: COLOR.TEXT.PRIMARY, textAlign: "left", font: "inherit", fontSize: 13, cursor: "pointer",
    "& small": { display: "block", color: COLOR.TEXT.SECONDARY, overflowWrap: "anywhere" },
    "& > span:last-child": { flexShrink: 0, color: COLOR.ACCENT.PRIMARY, fontWeight: 600 },
    "&:hover:not(:disabled)": { background: COLOR.BACKGROUND.SUBTLE },
    "&:disabled": { cursor: "default", "& > span:last-child": { color: COLOR.TEXT.SECONDARY } },
  }),
  textButton: css({
    border: 0, background: "transparent", color: COLOR.ACCENT.PRIMARY, font: "inherit",
    textDecoration: "underline", cursor: "pointer", minHeight: 32,
  }),
  notice: css({ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, fontSize: 13, color: COLOR.TEXT.SECONDARY }),
  error: css({ color: COLOR.STATUS.DANGER.TEXT, fontSize: 13, fontWeight: 500 }),
  actions: css({
    display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end",
  }),
};
