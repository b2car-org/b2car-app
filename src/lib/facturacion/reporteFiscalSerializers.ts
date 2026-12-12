import type { Cell, Worksheet } from "exceljs";
import { buildMultiSheetWorkbook, writeWorkbookBuffer } from "@/lib/excel/excelExportBuilder";
import { formatNumberAr } from "@/lib/format";
import { FISCAL_COLUMNS, FISCAL_LINE_COLUMNS, FISCAL_MONEY_KEYS, type FiscalReport, type FiscalSubtotal } from "./reporteFiscal";
import { FACTURA_ESTADO_LABEL } from "./types";

const EXCEL_MAX_COLUMN_WIDTH = 255;
const MONEY_FORMAT = "#,##0.00";
const QUANTITY_FORMAT = "#,##0.####";

/** Exact decimal text, including safe integers near the limit (no toFixed rounding). */
export function fiscalDecimal(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new Error("Importe fiscal fuera del rango numérico seguro");
  const absolute = BigInt(cents < 0 ? -cents : cents);
  return `${cents < 0 ? "-" : ""}${absolute / BigInt(100)}.${String(absolute % BigInt(100)).padStart(2, "0")}`;
}
export function protectFiscalText(value: unknown): string {
  const text = String(value ?? "");
  return /^[\s\u0000-\u001f]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
}
function csvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function serializeFiscalCsv(report: FiscalReport): string {
  return "\uFEFF" + [
    FISCAL_COLUMNS.map(c => csvCell(c.header)).join(","),
    ...report.rows.map(row => FISCAL_COLUMNS.map(column => {
      const value = row[column.key];
      return csvCell(column.kind === "money" ? value === null ? "" : fiscalDecimal(value as number) : protectFiscalText(value));
    }).join(",")),
  ].join("\r\n") + "\r\n";
}

function subtotalWarning(summary: FiscalSubtotal) {
  const missing = FISCAL_MONEY_KEYS.filter(key => summary.missing[key]).map(key => `${FISCAL_COLUMNS.find(c => c.key === key)!.header}: ${summary.missing[key]} faltante(s)`);
  if (summary.parciales) missing.push(`Desglose parcial: ${summary.parciales} comprobante(s) incompleto(s) o fuera de alcance`);
  return missing.join("; ");
}
function excelMoney(cents: number | null): number | null {
  if (cents === null) return null;
  // Excel stores 15 significant digits. Keep numeric cells without silently dropping cents.
  if (!Number.isSafeInteger(cents) || BigInt(Math.abs(cents)).toString().replace(/0+$/, "").length > 15) {
    throw new Error("Importe fiscal fuera de la precisión numérica de Excel");
  }
  return cents / 100;
}
function subtotalRow(label: string, summary: FiscalSubtotal): Record<string, unknown> {
  return { concepto: label, cuit: summary.cuit, clase: summary.clase, cantidad: summary.cantidad, observaciones: subtotalWarning(summary),
    ...Object.fromEntries(FISCAL_MONEY_KEYS.map(key => [key, excelMoney(summary.amounts[key])])),
  };
}

function cellDisplayText(cell: Cell): string {
  if (cell.value instanceof Date) return "00/00/0000";
  if (typeof cell.value !== "number") return cell.text;
  if (cell.numFmt === MONEY_FORMAT) return formatNumberAr(cell.value, { minDecimals: 2 });
  if (cell.numFmt === QUANTITY_FORMAT) return formatNumberAr(cell.value, { maxDecimals: 4 });
  return cell.text;
}

function formatFiscalSummary(sheet: Worksheet) {
  sheet.getRow(1).height = 42;
  sheet.getRow(1).eachCell(cell => { cell.alignment = { vertical: "middle", wrapText: true }; });
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    let height = 18;
    row.eachCell((cell, column) => {
      if (typeof cell.value !== "string") return;
      cell.alignment = { vertical: "top", wrapText: true };
      const width = sheet.getColumn(column).width ?? 20;
      const lines = cell.value.split(/\r\n|\r|\n/).reduce((n, part) => n + Math.max(1, Math.ceil(part.length / (width - 2))), 0);
      height = Math.max(height, Math.min(300, lines * 15));
    });
    row.height = height;
  });
}

function fitFiscalSheet(sheet: Worksheet) {
  const widths = sheet.columns.map(() => 0);
  sheet.eachRow((row, index) => {
    if (index > 1) row.height = 18;
    const padding = index === 1 ? 5 : 3;
    row.eachCell((cell, column) => {
      const value = cell.value;
      if (value === "") return;
      if (typeof value === "string" && /[\r\n]/.test(value)) {
        cell.value = value.replace(/(?:\r\n?|\n)+/g, " ");
      }
      // Excel measures columns in digit widths. Allow extra room for wider glyphs.
      const length = cellDisplayText(cell).replace(/[MWmw@%&]|[^\p{ASCII}\p{Script=Latin}]/gu, "00").length;
      const width = Math.ceil(length * 1.15) + padding;
      widths[column - 1] = Math.max(widths[column - 1], width);
      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: false,
        shrinkToFit: width > EXCEL_MAX_COLUMN_WIDTH,
      };
    });
  });
  sheet.columns.forEach((column, index) => {
    column.width = Math.min(widths[index], EXCEL_MAX_COLUMN_WIDTH);
  });
}

export function buildFiscalWorkbook(report: FiscalReport) {
  const { summary, filters } = report;
  const filtros = [
    `Documento: ${filters.documentoTipo ?? "Todos"}`,
    `Origen: ${filters.origenTipo ?? "Todos"}`,
    `Estado fiscal: ${FACTURA_ESTADO_LABEL[filters.estado]}`,
    `CUIT receptor: ${filters.cuitReceptor ?? "Todos"}`,
  ];
  if (filters.cuitEmisor) filtros.push(`CUIT emisor: ${filters.cuitEmisor}`);
  const rows: Record<string, unknown>[] = [
    { concepto: "Período inclusivo", detalle: `${filters.desde} a ${filters.hasta}` },
    { concepto: "Filtros", detalle: filtros.join("; ") },
    { concepto: "Facturas", cantidad: summary.facturas }, { concepto: "Notas de crédito", cantidad: summary.nc }, { concepto: "Notas de débito", cantidad: summary.nd },
    { concepto: "Desgloses incompletos", cantidad: summary.incompletos },
    subtotalRow("Total del detalle", summary),
    ...summary.subtotals.map(s => subtotalRow("Subtotal CUIT / clase", s)),
    {
      concepto: "Nota sobre Detalle de conceptos",
      detalle: "La suma de Importe total de Detalle de conceptos puede diferir del total de Comprobantes cuando existan otros tributos de cabecera, comprobantes sin líneas guardadas o diferencias de redondeo en comprobantes incompletos.",
    },
  ];
  const workbook = buildMultiSheetWorkbook<Record<string, unknown>>({ sheets: [
    {
      name: "Resumen", autoFilter: false,
      columns: [
        { key: "concepto", header: "Concepto", width: 28 }, { key: "detalle", header: "Detalle", width: 65 },
        { key: "cuit", header: "CUIT emisor", numFmt: "@" }, { key: "clase", header: "Clase", width: 10 },
        { key: "cantidad", header: "Cantidad", width: 12 },
        ...FISCAL_COLUMNS.filter(c => c.kind === "money").map(c => ({ key: c.key, header: c.header, width: 23, numFmt: MONEY_FORMAT })),
        { key: "observaciones", header: "Calidad del subtotal", width: 70 },
      ], rows,
    },
    {
      name: "Comprobantes", columns: FISCAL_COLUMNS.map(column => ({
        key: column.key, header: column.header,
        numFmt: column.kind === "money" ? MONEY_FORMAT : column.kind === "date" ? "dd/mm/yyyy" : "@",
        value: row => {
          const value = row[column.key];
          if (column.kind === "money") return excelMoney(value as number | null);
          if (column.kind === "date") return value ? new Date(`${value}T00:00:00.000Z`) : null;
          // ExcelJS string values are literal cells, never formula objects.
          return String(value ?? "");
        },
      })), rows: report.rows,
    },
    {
      name: "Detalle de conceptos", columns: FISCAL_LINE_COLUMNS.map(column => ({
        key: column.key,
        header: column.header,
        numFmt: column.kind === "money" ? MONEY_FORMAT
          : column.kind === "date" ? "dd/mm/yyyy"
          : column.kind === "number" ? QUANTITY_FORMAT
          : column.kind === "percent" ? "0.##"
          : "@",
        value: row => {
          const value = row[column.key];
          if (column.kind === "money") return excelMoney(value as number | null);
          if (column.kind === "date") return value ? new Date(`${value}T00:00:00.000Z`) : null;
          if (column.kind === "number" || column.kind === "percent") return (value as number | null) ?? null;
          return String(value ?? "");
        },
      })), rows: report.lineRows,
    },
  ] });
  const [summarySheet, ...detailSheets] = workbook.worksheets;
  formatFiscalSummary(summarySheet);
  detailSheets.forEach(fitFiscalSheet);
  return workbook;
}
export async function serializeFiscalXlsx(report: FiscalReport): Promise<ArrayBuffer> {
  return writeWorkbookBuffer(buildFiscalWorkbook(report));
}

export type FiscalSerializer = (report: FiscalReport) => Promise<{ body: string | ArrayBuffer; mime: string }>;
export const serializeFiscalReport: FiscalSerializer = async report => report.filters.format === "csv"
  ? { body: serializeFiscalCsv(report), mime: "text/csv; charset=utf-8" }
  : { body: await serializeFiscalXlsx(report), mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };

