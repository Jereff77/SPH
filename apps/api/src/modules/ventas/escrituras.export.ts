import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import {
  CONTENT_TYPE_PDF,
  CONTENT_TYPE_XLSX,
  textoPdf,
  type LogoPdf,
} from '../../common/utils/exportacion.js';
import {
  etiquetaEstatus,
  fmtFecha,
  type EscrituraFiltrable,
  type TotalesEscrituras,
} from './escrituras.filtros.js';

/**
 * Generadores de archivo de Ventas › Escrituras (Excel y PDF), ARMADOS EN EL SERVIDOR con las filas que el
 * servicio acaba de consultar y filtrar (nunca con filas que mande el cliente). Sin dependencias de
 * Nest/Supabase: recibe datos y devuelve el archivo.
 *
 * Apariencia corporativa calcada del reporte «Traspasos de depósito» (`reporte-traspasos.export.ts`): A4
 * horizontal, encabezado de tabla azul `#1f2a4d` con letra blanca, filas alternas `#f8fafc`, helvetica 7 pt,
 * título en azul y «Generado …» en gris, logo opcional arriba a la izquierda.
 */

export { CONTENT_TYPE_PDF, CONTENT_TYPE_XLSX, textoPdf };
export type { LogoPdf };

export interface DatosExportacionEscrituras {
  filas: EscrituraFiltrable[];
  totales: TotalesEscrituras;
  /** «Parque: Acupark II · Estatus: Pendiente» o «Sin filtros (todas las naves)». */
  filtrosTexto: string;
  /** «dd/mm/aaaa HH:mm», hora de México. */
  generado: string;
  logo?: LogoPdf | null;
}

export const TITULO_REPORTE = 'Escrituras — Fechas de escrituración · Ventas';

/** Azul corporativo del encabezado de las tablas (`#1f2a4d`). */
const AZUL: [number, number, number] = [31, 42, 77];
const GRIS_TEXTO: [number, number, number] = [120, 120, 120];
const COLOR_AZUL_ARGB = 'FF1F2A4D';

/** «12 naves · 5 escrituradas · 7 pendientes · 3 sin plan de pagos». */
export function resumenTotales(t: TotalesEscrituras): string {
  return `${t.total} naves · ${t.escrituradas} escrituradas · ${t.pendientes} pendientes · ${t.sinPlan} sin plan de pagos`;
}

const planTexto = (f: EscrituraFiltrable): string => (f.tienePlan ? 'Con plan' : 'Sin plan');

// ----------------------------- Excel -----------------------------

const COLUMNAS_XLSX: Array<{ titulo: string; ancho: number; centro?: boolean }> = [
  { titulo: 'Parque', ancho: 22 },
  { titulo: 'Nave', ancho: 12 },
  { titulo: 'Inversionista', ancho: 40 },
  { titulo: 'Plan de pagos', ancho: 14, centro: true },
  { titulo: 'Estatus', ancho: 14, centro: true },
  { titulo: 'Fecha de escrituración', ancho: 22, centro: true },
];

/** `aaaa-mm-dd` → Date en «hora de pared» (UTC) para que Excel muestre el mismo día. */
function aFechaExcel(s: string | null): Date | null {
  const m = s ? /^(\d{4})-(\d{2})-(\d{2})/.exec(s) : null;
  return m ? new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)) : null;
}

/** Excel de Escrituras: título, generado, filtros, resumen, tabla (con autofiltro) y total de naves. */
export async function generarXlsx(d: DatosExportacionEscrituras): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ERP SPH Bienes Raíces';
  wb.created = new Date();
  const ncol = COLUMNAS_XLSX.length;
  const FILA_ENCABEZADO = 6;

  const ws = wb.addWorksheet('Escrituras', {
    views: [{ state: 'frozen', ySplit: FILA_ENCABEZADO }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws.columns = COLUMNAS_XLSX.map((c) => ({ width: c.ancho }));

  const texto = (fila: number, valor: string, opts: Partial<ExcelJS.Font> = {}): void => {
    ws.mergeCells(fila, 1, fila, ncol);
    const c = ws.getCell(fila, 1);
    c.value = valor;
    c.font = { name: 'Calibri', size: 10, ...opts };
    c.alignment = { vertical: 'middle', wrapText: true };
  };
  texto(1, TITULO_REPORTE, { size: 14, bold: true, color: { argb: COLOR_AZUL_ARGB } });
  texto(2, `Generado ${d.generado} (hora de México)`, { size: 9, color: { argb: 'FF787878' } });
  texto(3, `Filtros: ${d.filtrosTexto}`, { size: 9 });
  texto(4, resumenTotales(d.totales), { size: 9, bold: true });

  const enc = ws.getRow(FILA_ENCABEZADO);
  COLUMNAS_XLSX.forEach((c, i) => {
    const cell = enc.getCell(i + 1);
    cell.value = c.titulo;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_AZUL_ARGB } };
    cell.alignment = { vertical: 'middle', horizontal: c.centro ? 'center' : 'left', wrapText: true };
  });
  enc.height = 24;

  d.filas.forEach((f, idx) => {
    const r = ws.getRow(FILA_ENCABEZADO + 1 + idx);
    const valores: Array<string | Date | null> = [
      f.parque ?? '',
      f.numNave ?? '',
      f.inversionista ?? '',
      planTexto(f),
      etiquetaEstatus(f.escriturada),
      aFechaExcel(f.fechaEscrituracion),
    ];
    valores.forEach((v, i) => {
      r.getCell(i + 1).value = v;
    });
    r.getCell(6).numFmt = 'dd/mm/yyyy';
    r.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.font = { name: 'Calibri', size: 10 };
      cell.alignment = { vertical: 'top', horizontal: COLUMNAS_XLSX[col - 1]?.centro ? 'center' : 'left', wrapText: true };
      if (idx % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    });
  });

  ws.autoFilter = {
    from: { row: FILA_ENCABEZADO, column: 1 },
    to: { row: FILA_ENCABEZADO + Math.max(d.filas.length, 1), column: ncol },
  };

  // Total de naves, debajo de la tabla (cuentan todas las naves, tengan plan o no).
  const filaTotal = FILA_ENCABEZADO + d.filas.length + 2;
  ws.mergeCells(filaTotal, 1, filaTotal, ncol);
  const tot = ws.getCell(filaTotal, 1);
  tot.value = `Total: ${resumenTotales(d.totales)}`;
  tot.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  tot.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_AZUL_ARGB } };
  tot.alignment = { vertical: 'middle' };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ----------------------------- PDF -----------------------------

const COLUMNAS_PDF = [
  { titulo: 'Parque', ancho: 110 },
  { titulo: 'Nave', ancho: 60 },
  { titulo: 'Inversionista', ancho: 230 },
  { titulo: 'Plan de pagos', ancho: 80, centro: true },
  { titulo: 'Estatus', ancho: 80, centro: true },
  { titulo: 'Fecha de escrituración', ancho: 110, centro: true },
];

function filaPdf(f: EscrituraFiltrable): string[] {
  return [
    f.parque ?? '',
    f.numNave ?? '',
    f.inversionista ?? '',
    planTexto(f),
    etiquetaEstatus(f.escriturada),
    fmtFecha(f.fechaEscrituracion),
  ].map(textoPdf);
}

/** PDF de Escrituras (A4 horizontal): encabezado, filtros activos, resumen, tabla y total de naves. */
export function generarPdf(d: DatosExportacionEscrituras): Buffer {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margenX = 40;
  const anchoUtil = pageW - margenX * 2;

  // --- Encabezado: logo (opcional) + título + «Generado …» ---
  let textoX = margenX;
  let abajoLogo = 18;
  if (d.logo) {
    try {
      const w = 84;
      const props = doc.getImageProperties(d.logo.datos);
      const h = props.height && props.width ? (props.height / props.width) * w : 32;
      doc.addImage(d.logo.datos, d.logo.formato, margenX, 18, w, h);
      textoX = margenX + w + 16;
      abajoLogo = 18 + h;
    } catch {
      /* imagen no soportada: se omite el logo */
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...AZUL);
  doc.text(textoPdf(TITULO_REPORTE), textoX, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...GRIS_TEXTO);
  doc.text(`Generado ${d.generado} (hora de México)`, textoX, 48);

  // --- Filtros activos y resumen ---
  let y = Math.max(64, abajoLogo + 12);
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  const lineasFiltros = doc.splitTextToSize(textoPdf(`Filtros: ${d.filtrosTexto}`), anchoUtil) as string[];
  doc.text(lineasFiltros, margenX, y);
  y += lineasFiltros.length * 10 + 2;
  doc.setFont('helvetica', 'bold');
  const lineasResumen = doc.splitTextToSize(textoPdf(resumenTotales(d.totales)), anchoUtil) as string[];
  doc.text(lineasResumen, margenX, y);
  y += lineasResumen.length * 10 + 6;
  doc.setTextColor(0, 0, 0);

  // --- Tabla ---
  const sinFilas = d.filas.length === 0;
  const sumaAnchos = COLUMNAS_PDF.reduce((a, c) => a + c.ancho, 0);
  autoTable(doc, {
    head: [COLUMNAS_PDF.map((c) => textoPdf(c.titulo))],
    body: sinFilas
      ? [[{ content: 'No hay naves con los filtros indicados.', colSpan: COLUMNAS_PDF.length, styles: { halign: 'center' as const } }]]
      : d.filas.map(filaPdf),
    foot: [
      [
        {
          content: textoPdf(`TOTAL: ${resumenTotales(d.totales)}`),
          colSpan: COLUMNAS_PDF.length,
          styles: { halign: 'left' as const },
        },
      ],
    ],
    showFoot: 'lastPage',
    startY: y,
    margin: { left: margenX, right: margenX, bottom: 34 },
    tableWidth: anchoUtil,
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 3, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold', valign: 'middle' },
    footStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    // Los anchos se escalan para que sumen EXACTAMENTE el ancho útil.
    columnStyles: Object.fromEntries(
      COLUMNAS_PDF.map((c, i) => [
        i,
        { cellWidth: (c.ancho * anchoUtil) / sumaAnchos, ...(c.centro ? { halign: 'center' as const } : {}) },
      ]),
    ),
    // Pie: número de página.
    didDrawPage: (h) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...GRIS_TEXTO);
      doc.text(`Página ${h.pageNumber} de {total_pages_count_string}`, pageW - margenX, pageH - 18, { align: 'right' });
      doc.text(textoPdf(`${TITULO_REPORTE} · ${d.generado}`), margenX, pageH - 18);
    },
  });
  doc.putTotalPages('{total_pages_count_string}');

  return Buffer.from(doc.output('arraybuffer'));
}
