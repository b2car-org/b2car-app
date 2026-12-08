"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { css } from "@emotion/react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CircleCheck, Download, FileSpreadsheet, Info, Upload } from "lucide-react";
import Button from "@/app/components/ui/Button";
import Card from "@/app/components/ui/Card";
import Dropdown from "@/app/components/ui/Dropdown";
import DropdownMultiSelect from "@/app/components/ui/DropdownMultiSelect";
import { useTenant } from "@/app/providers/TenantProvider";
import IconInput from "@/app/components/ui/IconInput";
import Modal from "@/app/components/ui/Modal";
import { tabNavStyles } from "@/app/components/ui/tabNavStyles";
import { BREAKPOINTS, REQUIRED_ICON_COLOR } from "@/theme/theme";
import { CatalogoCostos, CatalogoResultado, CatalogoRevision } from "./CatalogoRevision";
import { catalogoProductosClient, ErrorCatalogo, urlCatalogo } from "@/clients/catalogoProductosClient";
import {
  CAMPOS_CATALOGO, camposCatalogo, parsearMontoCatalogo, type CampoCatalogo, type CostoCopiable, type LoteCatalogo,
  type MapeoCatalogo, type RevisionCatalogo, type ResultadoCatalogo,
} from "@/lib/excel/catalogoImportacion";
import { abrirCatalogo, extraerFilas, sugerirMapeo, validarEncabezados, type HojaCatalogo } from "@/lib/excel/catalogoWorkbook";
import { generateUuidV4 } from "@/lib/uuid";

type Proveedor = { id: string; nombre: string };
type Vista = { lote: LoteCatalogo; revision: RevisionCatalogo; clave: string };

const PASOS = ["Archivo", "Columnas", "Revisión", "Resultado"] as const;
const MONEDAS = [
  { value: "ARS", label: "ARS · Pesos", selectedLabel: "ARS" },
  { value: "USD", label: "USD · Dólares", selectedLabel: "USD" },
];
// Columnas que hay que asignar sí o sí: sin código no se puede revisar y sin nombre no se pueden dar de alta productos.
const CAMPOS_OBLIGATORIOS: readonly CampoCatalogo[] = ["codigo", "nombre"];
const SELECT_ESTILO = { width: "100%", minWidth: 0, minHeight: 38 };
const TEXTO_SECUNDARIO = "text-sm text-[var(--color-text-secondary)]";
const TAMANO_MODAL = {
  width: "min(1000px, 100%)",
  maxHeight: "calc(100dvh - 32px)",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  backgroundColor: "var(--color-background-secondary)",
} as const;

function useMonedaPrecio(proveedorId: string | null, columnaActiva: boolean) {
  const [moneda, setMoneda] = useState<"ARS" | "USD">("ARS");
  const [cotizacion, setCotizacion] = useState("");
  const [aviso, setAviso] = useState("");
  const editada = useRef(false);
  const usandoUsd = columnaActiva && moneda === "USD";

  useEffect(() => {
    if (!usandoUsd || editada.current) return;
    const controller = new AbortController();
    catalogoProductosClient.cotizacion(proveedorId, controller.signal).then((data) => {
      if (controller.signal.aborted || editada.current) return;
      setCotizacion(String(data.venta).replace(".", ","));
      setAviso("");
    }).catch(() => {
      if (!controller.signal.aborted && !editada.current) setAviso("DolarApi no está disponible. Ingresá la cotización manualmente.");
    });
    return () => controller.abort();
  }, [proveedorId, usandoUsd]);

  return {
    moneda, setMoneda, cotizacion, aviso, usandoUsd,
    editarCotizacion(valor: string) {
      editada.current = true;
      setAviso("");
      setCotizacion(valor);
    },
    reiniciar() {
      editada.current = false;
      setMoneda("ARS");
      setCotizacion("");
      setAviso("");
    },
  };
}

function cotizacionImportada(precio: ReturnType<typeof useMonedaPrecio>, nombre: string) {
  if (!precio.usandoUsd) return undefined;
  const valor = parsearMontoCatalogo(precio.cotizacion);
  if (!Number.isFinite(valor) || valor <= 0) throw new Error(`Ingresá una cotización válida mayor que cero para ${nombre}.`);
  return valor;
}

export default function CatalogoImportacionModal({ proveedor, onClose }: {
  proveedor?: Proveedor; onClose: (guardado: boolean) => void;
}) {
  const proveedorId = proveedor?.id ?? null;
  const esProveedor = proveedorId !== null;
  const campos = camposCatalogo(esProveedor);
  const { talleres } = useTenant();
  const opcionesTalleres = useMemo(() => talleres.map((taller) => ({ value: taller.id, label: taller.nombre })), [talleres]);
  const [tallerStock, setTallerStock] = useState("");
  const [tallerUbicacion, setTallerUbicacion] = useState("");
  const [tallerIdsAltas, setTallerIdsAltas] = useState<string[]>([]);
  const id = useId();
  const archivoInput = useRef<HTMLInputElement>(null);
  const enfocarPaso = useCallback((titulo: HTMLHeadingElement | null) => titulo?.focus({ preventScroll: true }), []);
  const [archivo, setArchivo] = useState("");
  const [hojas, setHojas] = useState<HojaCatalogo[]>([]);
  const [hoja, setHoja] = useState(0);
  const [todas, setTodas] = useState(false);
  const [mapeo, setMapeo] = useState<MapeoCatalogo>({});
  const [vista, setVista] = useState<Vista | null>(null);
  const [resultado, setResultado] = useState<ResultadoCatalogo | null>(null);
  const [costos, setCostos] = useState<CostoCopiable[] | null>(null);
  const [seleccion, setSeleccion] = useState(() => new Set<string>());
  const [versionCostos, setVersionCostos] = useState(0);
  const [copiados, setCopiados] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [requiereRevision, setRequiereRevision] = useState(false);
  const compra = useMonedaPrecio(proveedorId, !vista && mapeo.compra !== undefined);
  const venta = useMonedaPrecio(proveedorId, !vista && mapeo.venta !== undefined);
  const mismaFila = useMemo(() => hojas.length > 1 && hojas.every((item) => item.firma === hojas[0].firma), [hojas]);
  const hojaActual = hojas[hoja];
  const variasSucursales = talleres.length > 1;
  const tallerStockActivo = opcionesTalleres.some((opcion) => opcion.value === tallerStock) ? tallerStock : opcionesTalleres[0]?.value ?? "";
  const tallerUbicacionActivo = opcionesTalleres.some((opcion) => opcion.value === tallerUbicacion) ? tallerUbicacion : opcionesTalleres[0]?.value ?? "";
  const stockMapeado = mapeo.stock !== undefined;
  const ubicacionMapeada = mapeo.ubicacion !== undefined;
  const altasRevisadas = useMemo(
    () => (vista?.revision.filas ?? []).filter((fila) => fila.alta && !fila.error && fila.codigo).map((fila) => fila.codigo as string),
    [vista],
  );
  // Sucursales donde se configura stock de los productos nuevos: una sola sucursal se asigna sola; con columna de stock se elige una; si no, varias.
  const tallerIdsParaAltas = !variasSucursales ? talleres.map((taller) => taller.id)
    : stockMapeado ? (tallerStockActivo ? [tallerStockActivo] : [])
    : tallerIdsAltas.filter((tallerId) => opcionesTalleres.some((opcion) => opcion.value === tallerId));
  // Con varias sucursales y sin columna de stock, hay que elegir al menos una para poder confirmar las altas.
  const eligeSucursalesAltas = altasRevisadas.length > 0 && variasSucursales && !stockMapeado;
  const faltanSucursalesAltas = eligeSucursalesAltas && tallerIdsParaAltas.length === 0;
  const puedeRevisar = mapeo.codigo !== undefined;
  const paso = resultado ? "Resultado" : vista ? "Revisión" : hojaActual ? "Columnas" : "Archivo";
  const indicePaso = PASOS.indexOf(paso);
  const opcionesColumnas = useMemo(() => [
    { value: "", label: "No importar" },
    ...(hojaActual?.columnas ?? []).map(({ indice, letra, encabezado, ejemplo }) => {
      const titulo = `${letra} · ${encabezado}`;
      return { value: String(indice), label: ejemplo ? `${titulo} · ${ejemplo}` : titulo, selectedLabel: titulo };
    }),
  ], [hojaActual]);

  async function abrir(file: File) {
    setError("");
    setArchivo(file.name);
    setHojas([]);
    setMapeo({});
    setTallerIdsAltas([]);
    compra.reiniciar();
    venta.reiniciar();
    setOcupado(true);
    try {
      const disponibles = await abrirCatalogo(file);
      setHojas(disponibles);
      setHoja(0);
      setTodas(disponibles.length > 1 && disponibles.every((item) => item.firma === disponibles[0].firma));
      seleccionarHoja(disponibles[0]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  function seleccionarHoja(item: HojaCatalogo) {
    try {
      validarEncabezados(item, esProveedor);
      setError("");
      setMapeo(sugerirMapeo(item, esProveedor));
    } catch (err) {
      setMapeo({});
      setError((err as Error).message);
    }
  }

  async function revisar() {
    setError("");
    setOcupado(true);
    try {
      const seleccionadas = todas ? hojas : [hojaActual];
      const lote: LoteCatalogo = {
        proveedorId, hojas: seleccionadas.map((item) => item.hoja.name), filas: extraerFilas(seleccionadas, mapeo, esProveedor),
        moneda: compra.usandoUsd ? "USD" : "ARS",
        cotizacion: cotizacionImportada(compra, CAMPOS_CATALOGO.compra),
        cotizacionVenta: cotizacionImportada(venta, CAMPOS_CATALOGO.venta),
        ...(ubicacionMapeada && tallerUbicacionActivo ? { tallerUbicacionId: tallerUbicacionActivo } : {}),
      };
      const revision = await catalogoProductosClient.enviar<RevisionCatalogo>({ ...lote, accion: "revisar" });
      setVista({ lote, revision, clave: generateUuidV4() });
      setRequiereRevision(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar() {
    if (!vista || faltanSucursalesAltas) return;
    setError("");
    setOcupado(true);
    try {
      // Las filas con error no llevan huella: el servidor las ignora al guardar y exige revisar de nuevo si cambian.
      const revisiones = Object.fromEntries(vista.revision.filas.filter((fila) => !fila.error).map((fila) => [fila.indices[0], fila.revision]));
      const data = await catalogoProductosClient.enviar<ResultadoCatalogo>({ ...vista.lote, accion: "confirmar", clave: vista.clave, revisiones,
        ...(altasRevisadas.length && tallerIdsParaAltas.length ? { altas: altasRevisadas, tallerIds: tallerIdsParaAltas } : {}),
      });
      setResultado(data);
    } catch (err) {
      if (err instanceof ErrorCatalogo && err.status === 409) setRequiereRevision(true);
      setError(err instanceof ErrorCatalogo && err.status < 500 ? err.message : "No se pudo recibir el resultado. Reintentá la confirmación para recuperar el resultado del mismo lote.");
    } finally {
      setOcupado(false);
    }
  }

  async function copiar() {
    if (!vista || !costos) return;
    setError("");
    setOcupado(true);
    const base = { proveedorId, clave: vista.clave };
    try {
      const items = costos.filter((costo) => seleccion.has(costo.id)).map(({ id, actual }) => ({ id, actual }));
      const data = await catalogoProductosClient.enviar<{ actualizados: number }>({ ...base, accion: "copiar", items });
      setCopiados(data.actualizados);
      setCostos(null);
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ErrorCatalogo && err.status === 409) {
        try {
          const actuales = await catalogoProductosClient.enviar<CostoCopiable[]>({ ...base, accion: "costos" });
          setCostos(actuales);
          setVersionCostos((version) => version + 1);
          setSeleccion((prev) => new Set(actuales.filter((costo) => prev.has(costo.id)).map((costo) => costo.id)));
        } catch (revisionError) {
          setError((revisionError as Error).message);
        }
      }
    } finally {
      setOcupado(false);
    }
  }

const cerrar = () => { if (!ocupado) onClose(resultado !== null); };
  const elegirArchivo = () => archivoInput.current?.click();
  const titulo = costos ? "Copiar costos al catálogo general"
    : proveedor ? `Importar listado de ${proveedor.nombre}` : "Importar catálogo general";
  const tituloPaso = costos ? "Elegí qué costos copiar"
    : resultado ? "Carga confirmada."
    : vista ? "Revisá los cambios"
    : hojaActual ? "Asigná las columnas"
    : "Cargá tu archivo Excel";
  const mostrarCopia = vista?.revision.puedeCopiar && Boolean(resultado?.costos.length) && copiados === null;
  const destino = proveedor ? `el listado de ${proveedor.nombre}` : "el catálogo general";
  const selectorSucursalesAltas = eligeSucursalesAltas && (
    <div className="grid gap-1 sm:max-w-md">
      <span className="text-sm font-medium">
        Sucursales que usarán los productos nuevos
        <span aria-hidden="true" className="ml-0.5 font-bold" style={{ color: REQUIRED_ICON_COLOR }}>*</span>
      </span>
      <DropdownMultiSelect aria-label="Sucursales donde configurar los productos nuevos" options={opcionesTalleres}
        value={tallerIdsAltas} onChange={setTallerIdsAltas} disabled={ocupado} placeholder="Seleccionar sucursales" />
      {faltanSucursalesAltas && <p className={TEXTO_SECUNDARIO}>Elegí al menos una sucursal para continuar.</p>}
    </div>
  );
  const advertenciaVenta = esProveedor && mapeo.venta !== undefined && (
    <p role="note" className="flex items-start gap-2 rounded-lg bg-[var(--color-status-primary-bg-subtle)] px-3 py-2 text-sm">
      <Info size={16} className="mt-0.5 shrink-0 text-[var(--color-accent-primary)]" aria-hidden="true" />
      <span><strong>Precio de venta general.</strong> Los valores de esta columna se aplicarán al catálogo general.</span>
    </p>
  );

  return (
    <Modal open onClose={cerrar} submitting={ocupado} showCloseButton={!resultado || Boolean(costos)} wrapInForm={false}
      title={titulo} modalStyle={TAMANO_MODAL}>
      <input ref={archivoInput} hidden aria-label="Archivo Excel (.xlsx)" type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={ocupado}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void abrir(file);
        }} />
      <ol role="list" aria-label="Pasos de la importación" css={[tabNavStyles.list, pasosStyles.lista]}>
        {PASOS.map((nombre, indice) => {
          const actual = indice === indicePaso;
          return (
            <li key={nombre} aria-current={actual ? "step" : undefined}
              css={[tabNavStyles.item, pasosStyles.item, actual && tabNavStyles.active]}>
              <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
                {indice < indicePaso ? <Check size={15} /> : indice + 1}
              </span>
              {nombre}
            </li>
          );
        })}
      </ol>
      <div key={costos ? "costos" : paso} className="min-h-0 flex-auto overflow-y-auto overscroll-contain py-4 pr-1 [scrollbar-width:thin]">
        <div className="grid gap-4">
          <div className="grid gap-1">
            <h3 ref={enfocarPaso} tabIndex={-1} className="flex items-center gap-2 text-lg font-semibold outline-none">
              {resultado && !costos && <CircleCheck size={23} className="shrink-0 text-[var(--color-status-success-text)]" aria-hidden="true" />}
              {tituloPaso}
            </h3>
            {costos ? <p className={TEXTO_SECUNDARIO}>Seleccioná qué costos de {proveedor?.nombre} querés usar como costo general.</p>
              : resultado ? <p className={TEXTO_SECUNDARIO}>{resultado.altas || resultado.cambios || resultado.vinculos
                ? `Se guardaron los cambios en ${destino}.` : "El archivo coincide con los datos actuales."}</p>
              : vista ? null
              : hojaActual ? <p className={TEXTO_SECUNDARIO}>Elegí qué columna corresponde a cada campo. Podés usar la misma columna en varios campos.</p>
              : <p className={TEXTO_SECUNDARIO}>{proveedor
                ? "Podés subir el listado descargado o un Excel del proveedor."
                : "El archivo se importará al catálogo general, sin asociarlo a un proveedor."}</p>}
          </div>
          {costos ? (
            <CatalogoCostos key={versionCostos} costos={costos} seleccion={seleccion} disabled={ocupado} cambiar={(costoId, checked) => {
              setSeleccion((prev) => {
                const actualizado = new Set(prev);
                if (checked) actualizado.add(costoId);
                else actualizado.delete(costoId);
                return actualizado;
              });
            }} />
          ) : resultado ? (
            <CatalogoResultado resultado={resultado} copiados={copiados} />
          ) : vista ? (
            <>
              {advertenciaVenta}
              {selectorSucursalesAltas}
              <CatalogoRevision revision={vista.revision} lote={vista.lote} disabled={ocupado} />
            </>
          ) : hojaActual ? (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                <p className="flex min-w-0 items-center gap-2 text-sm">
                  <FileSpreadsheet size={18} className="shrink-0 text-[var(--color-accent-primary)]" aria-hidden="true" />
                  <span className="wrap-anywhere"><span className="sr-only">Archivo seleccionado · </span><strong>{archivo}</strong></span>
                </p>
                {hojas.length === 1 && <span className={`wrap-anywhere ${TEXTO_SECUNDARIO}`}>{hojaActual.hoja.name}</span>}
              </div>
              {hojas.length > 1 && (
                <div className="grid gap-1 sm:max-w-xs">
                  <label htmlFor={`${id}-hojas`} className="text-sm font-medium">Hojas a importar</label>
                  <Dropdown id={`${id}-hojas`} value={todas ? "todas" : String(hoja)} disabled={ocupado} style={SELECT_ESTILO}
                    options={[
                      ...(mismaFila ? [{ value: "todas", label: `Todas las hojas (${hojas.length})` }] : []),
                      ...hojas.map((item, indice) => ({ value: String(indice), label: item.hoja.name })),
                    ]}
                    onChange={(valor) => {
                      const indice = valor === "todas" ? 0 : Number(valor);
                      setTodas(valor === "todas");
                      setHoja(indice);
                      if (!mismaFila) seleccionarHoja(hojas[indice]);
                    }}
                  />
                  {!mismaFila && <p className={TEXTO_SECUNDARIO}>Los encabezados difieren. Elegí una hoja para mapear.</p>}
                </div>
              )}
              <fieldset disabled={ocupado} className="min-w-0">
                <legend className="sr-only">Asignación de columnas</legend>
                <Card style={{ padding: 0, borderWidth: 1, backgroundColor: "var(--color-background-secondary)" }}>
                  <div aria-hidden="true" className="hidden gap-3 rounded-t-lg bg-[var(--color-background-subtle)] px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] sm:grid sm:grid-cols-[minmax(9rem,1fr)_2fr]">
                    <span>Campo a completar</span><span>Columna del Excel</span>
                  </div>
                  {campos.map((campo) => {
                    const precio = campo === "compra" ? compra : campo === "venta" ? venta : undefined;
                    const configuraPrecio = precio && mapeo[campo] !== undefined;
                    const selectorTaller = campo === "stock" && stockMapeado && variasSucursales
                      ? { id: `${id}-taller-stock`, ariaLabel: "Sucursal del stock", value: tallerStockActivo, onChange: setTallerStock }
                      : campo === "ubicacion" && ubicacionMapeada && variasSucursales
                        ? { id: `${id}-taller-ubicacion`, ariaLabel: "Sucursal de la ubicación", value: tallerUbicacionActivo, onChange: setTallerUbicacion }
                        : null;
                    const controlId = `${id}-${campo}`;
                    const avisoId = `${controlId}-cotizacion-ayuda`;

                    return (
                      <div key={campo} role={precio ? "group" : undefined} aria-label={precio ? `Asignación de ${CAMPOS_CATALOGO[campo]}` : undefined}
                        className="grid min-w-0 items-end gap-y-1 border-[var(--color-border-subtle)] px-3 py-2 not-first:border-t sm:grid-cols-[minmax(9rem,1fr)_2fr] sm:gap-x-3">
                        <label htmlFor={`${id}-${campo}`} className="text-sm font-medium sm:flex sm:min-h-[38px] sm:items-center">
                          {CAMPOS_CATALOGO[campo]}
                          {CAMPOS_OBLIGATORIOS.includes(campo) && (
                            <span aria-hidden="true" className="ml-0.5 font-bold" style={{ color: REQUIRED_ICON_COLOR }}>*</span>
                          )}
                        </label>
                        <div className="flex min-w-0 flex-wrap items-end gap-2">
                          <div className="min-w-22 flex-1">
                            <Dropdown id={`${id}-${campo}`} options={opcionesColumnas} value={String(mapeo[campo] ?? "")}
                              disabled={ocupado} style={SELECT_ESTILO} wrapOptions dropdownWidth={configuraPrecio ? 260 : undefined}
                              onChange={(valor) => {
                                setMapeo((prev) => ({ ...prev, [campo]: valor ? Number(valor) : undefined }));
                                setError("");
                              }} />
                          </div>
                          {selectorTaller && (
                            <div className="grid w-40 gap-1 md:w-52">
                              <label htmlFor={selectorTaller.id} className="text-xs font-medium">Sucursal</label>
                              <Dropdown id={selectorTaller.id} ariaLabel={selectorTaller.ariaLabel} options={opcionesTalleres}
                                value={selectorTaller.value} disabled={ocupado} style={SELECT_ESTILO} onChange={selectorTaller.onChange} />
                            </div>
                          )}
                          {configuraPrecio && (
                            <div className="flex items-end gap-2">
                              <div className="grid w-19 gap-1 md:w-28">
                                <label htmlFor={`${controlId}-moneda`} className="text-xs font-medium">Moneda</label>
                                <Dropdown id={`${controlId}-moneda`} ariaLabel={campo === "compra" ? "Moneda del costo" : "Moneda de venta"}
                                  options={MONEDAS} value={precio.moneda} disabled={ocupado}
                                  style={SELECT_ESTILO} dropdownWidth={130} onChange={(valor) => precio.setMoneda(valor === "USD" ? "USD" : "ARS")} />
                              </div>
                              {precio.usandoUsd && (
                                <div className="grid w-23 gap-1 md:w-40">
                                  <label htmlFor={`${controlId}-cotizacion`} className="text-xs font-medium">
                                    Cotización<span className="hidden md:inline"> (ARS por USD)</span>
                                  </label>
                                  <div className="rounded-lg focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-accent-primary)]">
                                    <IconInput id={`${controlId}-cotizacion`} aria-label={campo === "compra" ? "Cotización (ARS por USD)" : "Cotización de venta (ARS por USD)"}
                                      aria-describedby={precio.aviso ? avisoId : undefined} type="text" inputMode="decimal"
                                      value={precio.cotizacion} disabled={ocupado} wrapperStyle={{ height: 38 }}
                                      onChange={(e) => precio.editarCotizacion(e.target.value)} />
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        {configuraPrecio && precio.usandoUsd && precio.aviso && (
                          <p id={avisoId} role="status" className="text-xs text-[var(--color-text-secondary)] sm:col-start-2">
                            {precio.aviso}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </Card>
              </fieldset>
              {!puedeRevisar && <p className={TEXTO_SECUNDARIO}>
                Asigná la columna Código para continuar.
              </p>}
              {!esProveedor && mapeo.categorias !== undefined && <p className={TEXTO_SECUNDARIO}>Separá los nombres de categorías con punto y coma.</p>}
              {advertenciaVenta}
            </>
          ) : (
            <>
              <Card style={{ borderWidth: 1, backgroundColor: "var(--color-background-primary)" }}>
                <div className="grid justify-items-center gap-3 px-2 py-5 text-center">
                  <span className="grid size-12 place-items-center rounded-lg bg-[var(--color-status-primary-bg-subtle)] text-[var(--color-accent-primary)]">
                    <FileSpreadsheet size={25} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold">Archivo Excel (.xlsx)</p>
                    <p className={TEXTO_SECUNDARIO}>Poné los encabezados en la primera fila.</p>
                  </div>
                  <Button type="button" icon={<Upload size={16} aria-hidden="true" />} text="Seleccionar archivo"
                    hideTextOnMobile={false} disabled={ocupado} onClick={elegirArchivo} />
                  {ocupado && <p role="status" className={`wrap-anywhere ${TEXTO_SECUNDARIO}`}>Leyendo {archivo}…</p>}
                  <p className="text-xs text-[var(--color-text-secondary)]">Hasta 12.000 filas, 8 MiB por archivo y 4 MB por lote.</p>
                </div>
              </Card>
              {!esProveedor && (
                <a href={urlCatalogo(null)} download
                  className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-[var(--color-accent-secondary)] hover:underline">
                  <Download size={16} aria-hidden="true" />
                  Descargar catálogo general
                </a>
              )}
            </>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mb-3 flex max-h-28 shrink-0 items-start gap-2 overflow-y-auto rounded-lg bg-[var(--color-status-danger-bg-subtle)] px-3 py-2 text-sm text-[var(--color-icon-danger)]">
          <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="wrap-anywhere">{error}</span>
        </p>
      )}
      {(costos || resultado || vista || hojaActual) && (
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border-subtle)] pt-3 max-sm:[&>button]:grow">
          {costos ? (
            <>
              <Button type="button" outline text="Omitir copia" disabled={ocupado}
                hideTextOnMobile={false} onClick={() => { setCostos(null); setError(""); setCopiados(0); }} />
              <Button type="button" text={ocupado ? "Copiando…" : "Confirmar copia"}
                disabled={ocupado || !seleccion.size} hideTextOnMobile={false} onClick={copiar} />
            </>
          ) : resultado ? (
            <>
              {mostrarCopia && <Button type="button" outline text="Usar estos costos en el catálogo general" style={{ maxWidth: "100%" }}
                hideTextOnMobile={false} onClick={() => {
                  setCostos(resultado.costos);
                  setSeleccion(new Set(resultado.costos.filter((costo) => costo.nuevo > 0 && costo.nuevo !== costo.actual).map((costo) => costo.id)));
                }} />}
              <Button type="button" text="Cerrar" hideTextOnMobile={false} onClick={cerrar} />
            </>
          ) : vista ? (
            <>
              <Button type="button" outline icon={<ArrowLeft size={16} aria-hidden="true" />} text="Volver"
                disabled={ocupado} hideTextOnMobile={false} onClick={() => { setVista(null); setError(""); }} />
              <Button type="button" text={ocupado ? "Confirmando…" : "Confirmar carga"}
                hideTextOnMobile={false} disabled={ocupado || requiereRevision || faltanSucursalesAltas || vista.revision.filas.every((fila) => fila.error)} onClick={confirmar} />
            </>
          ) : (
            <>
              <Button type="button" outline text="Cambiar archivo" disabled={ocupado}
                hideTextOnMobile={false} onClick={elegirArchivo} />
              <Button type="button" icon={<ArrowRight size={16} aria-hidden="true" />} text={ocupado ? "Procesando…" : "Revisar carga"}
                hideTextOnMobile={false} disabled={ocupado || !puedeRevisar} onClick={revisar} />
            </>
          )}
        </footer>
      )}
    </Modal>
  );
}

const pasosStyles = {
  lista: css({
    flexShrink: 0,
    listStyle: "none",
    margin: 0,
    padding: 0,
    [`@media (max-width: ${BREAKPOINTS.sm}px)`]: {
      gap: 4,
      justifyContent: "space-between",
    },
  }),
  item: css({
    flexShrink: 0,
    [`@media (max-width: ${BREAKPOINTS.sm}px)`]: {
      fontSize: 12,
      gap: 3,
      paddingInline: 1,
    },
    "@media (max-width: 360px)": {
      flexDirection: "column",
      flexGrow: 1,
    },
  }),
};

