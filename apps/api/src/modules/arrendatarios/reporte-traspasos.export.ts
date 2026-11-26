import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { fmtFechaCorta, fmtMonto } from './deposito.util.js';
import {
  fmtFechaHora,
  fmtMontoDivisa,
  type TotalesTraspasos,
  type TraspasoReporteRow,
} from './reporte-traspasos.filtros.js';

/**
 * Generadores de archivo del reporte «Traspasos de depósito» (Excel y PDF), ARMADOS EN EL SERVIDOR
 * con las filas que el servicio acaba de consultar y filtrar (nunca con filas que mande el cliente).
 * Archivo sin dependencias de Nest/Supabase: recibe datos y devuelve el archivo.
 *
 * Apariencia corporativa calcada de los reportes de Arrendatarios de la web
 * (`apps/web/src/features/arrendatarios/reportes-arre-export.ts`): A4 horizontal, encabezado de
 * tabla azul `#1f2a4d` con letra blanca, filas alternas `#f8fafc`, tipografía helvetica 7 pt,
 * título en azul y «Generado …» en gris, logo opcional arriba a la izquierda.
 */

export interface LogoPdf {
  datos: Uint8Array;
  formato: 'PNG' | 'JPEG';
}

export interface DatosExportacion {
  filas: TraspasoReporteRow[];
  totales: TotalesTraspasos;
  /** «Estado: Aplicado · Divisa: MXN» o «Sin filtros (todos los traspasos)». */
  filtrosTexto: string;
  /** «dd/mm/aaaa HH:mm», hora de México. */
  generado: string;
  logo?: LogoPdf | null;
}

export const TITULO_REPORTE = 'Traspasos de depósito · Arrendatarios';
export const CONTENT_TYPE_XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const CONTENT_TYPE_PDF = 'application/pdf';

/** Azul corporativo del encabezado de las tablas (`#1f2a4d`). */
const AZUL: [number, number, number] = [31, 42, 77];
const GRIS_TEXTO: [number, number, number] = [120, 120, 120];
const GRIS_REVERTIDO: [number, number, number] = [150, 150, 150];

/** Texto del resumen de totales («Aplicados: 6 · Revertidos: 1 · Monto MXN: 604,450.50 · …»). */
export function resumenTotales(t: TotalesTraspasos): string {
  const montos = t.porDivisa.map((d) => `Monto ${d.moneda}: ${fmtMonto(d.monto)}`).join(' · ');
  return `Traspasos aplicados: ${t.aplicados} · Revertidos: ${t.revertidos} · ${montos} (el monto cuenta solo los aplicados)`;
}

// ----------------------------- Excel -----------------------------

const COLUMNAS_XLSX: Array<{ titulo: string; ancho: number }> = [
  { titulo: 'Fecha del traspaso', ancho: 14 },
  { titulo: 'Arrendatario', ancho: 30 },
  { titulo: 'Contrato de origen', ancho: 28 },
  { titulo: 'Vigencia del contrato de origen', ancho: 24 },
  { titulo: 'Contrato destino', ancho: 28 },
  { titulo: 'Vigencia del contrato destino', ancho: 24 },
  { titulo: 'Monto traspasado', ancho: 18 },
  { titulo: 'Divisa', ancho: 8 },
  { titulo: '¿Dejó el depósito nuevo en 0?', ancho: 14 },
  { titulo: 'Estado', ancho: 11 },
  { titulo: 'Nota', ancho: 36 },
  { titulo: 'Registrado por', ancho: 24 },
  { titulo: 'Fecha y hora de registro', ancho: 18 },
  { titulo: 'Revertido por', ancho: 24 },
  { titulo: 'Fecha y hora de reversión', ancho: 18 },
  { titulo: 'Motivo de la reversión', ancho: 36 },
];

/** `aaaa-mm-dd[Thh:mm]` → Date en «hora de pared» (UTC) para que Excel muestre el mismo reloj. */
function aFechaExcel(s: string | null): Date | null {
  const m = s ? /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(s) : null;
  if (!m) return null;
  return new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0)));
}

const COLOR_AZUL_ARGB = 'FF1F2A4D';

/** Excel del reporte: título, generado, filtros, resumen, tabla (con autofiltro) y totales por divisa. */
export async function generarXlsx(d: DatosExportacion): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ERP SPH Bienes Raíces';
  wb.created = new Date();
  const ncol = COLUMNAS_XLSX.length;
  const FILA_ENCABEZADO = 6;

  const ws = wb.addWorksheet('Traspasos de depósito', {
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
    cell.alignment = { vertical: 'middle', horizontal: i === 6 ? 'right' : 'left', wrapText: true };
  });
  enc.height = 32;

  d.filas.forEach((f, idx) => {
    const r = ws.getRow(FILA_ENCABEZADO + 1 + idx);
    const valores: Array<string | number | Date | null> = [
      aFechaExcel(f.fecTraspaso),
      f.arrendatario,
      f.contratoOrigen,
      f.vigenciaOrigen,
      f.contratoDestino,
      f.vigenciaDestino,
      f.monto,
      f.moneda,
      f.dejoEnCero ? 'Sí' : 'No',
      f.estado === 'revertido' ? 'Revertido' : 'Aplicado',
      f.nota,
      f.registradoPor,
      aFechaExcel(f.fechaRegistro),
      f.revertidoPor ?? '',
      aFechaExcel(f.fechaReversion),
      f.motivoReversion ?? '',
    ];
    valores.forEach((v, i) => {
      r.getCell(i + 1).value = v;
    });
    r.getCell(1).numFmt = 'dd/mm/yyyy';
    r.getCell(7).numFmt = '#,##0.00##';
    r.getCell(13).numFmt = 'dd/mm/yyyy hh:mm';
    r.getCell(15).numFmt = 'dd/mm/yyyy hh:mm';
    r.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = {
        name: 'Calibri',
        size: 10,
        ...(f.estado === 'revertido' ? { color: { argb: 'FF808080' } } : {}),
      };
      cell.alignment = { vertical: 'top', wrapText: true };
    });
    if (idx % 2 === 1)
      r.eachCell({ includeEmpty: true }, (cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      });
  });

  ws.autoFilter = {
    from: { row: FILA_ENCABEZADO, column: 1 },
    to: { row: FILA_ENCABEZADO + Math.max(d.filas.length, 1), column: ncol },
  };

  // Totales (solo aplicados) por divisa, debajo de la tabla: un renglón por divisa, nunca sumadas.
  let fila = FILA_ENCABEZADO + d.filas.length + 2;
  for (const t of d.totales.porDivisa) {
    ws.mergeCells(fila, 1, fila, 6);
    const etq = ws.getCell(fila, 1);
    etq.value = `Total traspasado (solo aplicados) · ${t.moneda}`;
    etq.font = { name: 'Calibri', size: 10, bold: true };
    etq.alignment = { horizontal: 'right' };
    const monto = ws.getCell(fila, 7);
    monto.value = t.monto;
    monto.numFmt = '#,##0.00##';
    monto.font = { name: 'Calibri', size: 10, bold: true };
    const div = ws.getCell(fila, 8);
    div.value = t.moneda;
    div.font = { name: 'Calibri', size: 10, bold: true };
    fila += 1;
  }
  for (const [etiqueta, n] of [
    ['Traspasos aplicados', d.totales.aplicados],
    ['Traspasos revertidos', d.totales.revertidos],
  ] as const) {
    ws.mergeCells(fila, 1, fila, 6);
    const etq = ws.getCell(fila, 1);
    etq.value = etiqueta;
    etq.font = { name: 'Calibri', size: 10, bold: true };
    etq.alignment = { horizontal: 'right' };
    const c = ws.getCell(fila, 7);
    c.value = n;
    c.font = { name: 'Calibri', size: 10, bold: true };
    fila += 1;
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ----------------------------- PDF -----------------------------

/** Signos de WinAnsi fuera de Latin-1: guion corto y largo, comillas, viñeta, puntos suspensivos, euro y ™. */
const EXTRA_WINANSI = new Set([0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x20ac, 0x2122]);

/**
 * jsPDF con la fuente estándar solo escribe bien WinAnsi (Latin-1 + algunos signos): una letra fuera de
 * ese juego (emoji, flechas…) desordena TODO el texto de la celda. Se quita lo que no cabe y se colapsan
 * los espacios; los saltos de línea se conservan.
 */
export function textoPdf(s: string | null | undefined): string {
  const cabe = (c: string): boolean => {
    const cp = c.codePointAt(0) ?? 0;
    return cp === 0x0a || (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || EXTRA_WINANSI.has(cp);
  };
  return Array.from((s ?? '').normalize('NFC'))
    .filter(cabe)
    .join('')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

const COLUMNAS_PDF = [
  { titulo: 'Fecha del traspaso', ancho: 52 },
  { titulo: 'Arrendatario', ancho: 86 },
  { titulo: 'Contrato de origen', ancho: 100 },
  { titulo: 'Contrato destino', ancho: 100 },
  { titulo: 'Monto traspasado', ancho: 70, derecha: true },
  { titulo: '¿Dejó el depósito nuevo en 0?', ancho: 44 },
  { titulo: 'Estado', ancho: 46 },
  { titulo: 'Nota', ancho: 90 },
  { titulo: 'Registrado por · fecha y hora', ancho: 86 },
  { titulo: 'Revertido por · fecha y hora · motivo', ancho: 86 },
];

function filaPdf(f: TraspasoReporteRow): string[] {
  const contrato = (c: string, v: string): string => (v ? `${c}\n${v}` : c);
  return [
    fmtFechaCorta(f.fecTraspaso),
    f.arrendatario,
    contrato(f.contratoOrigen, f.vigenciaOrigen),
    contrato(f.contratoDestino, f.vigenciaDestino),
    fmtMontoDivisa(f.monto, f.moneda),
    f.dejoEnCero ? 'Sí' : 'No',
    f.estado === 'revertido' ? 'Revertido' : 'Aplicado',
    f.nota || '—',
    `${f.registradoPor}\n${fmtFechaHora(f.fechaRegistro)}`,
    f.estado === 'revertido'
      ? [
          f.revertidoPor ?? '—',
          fmtFechaHora(f.fechaReversion),
          f.motivoReversion ? `«${f.motivoReversion}»` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : '—',
  ].map(textoPdf);
}

/** PDF del reporte (A4 horizontal): encabezado, filtros activos, resumen, tabla y totales por divisa. */
export function generarPdf(d: DatosExportacion): Buffer {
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

  // --- Filtros activos y resumen de totales ---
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
  const montoCol = 4;
  const sumaAnchos = COLUMNAS_PDF.reduce((a, c) => a + c.ancho, 0);
  autoTable(doc, {
    head: [COLUMNAS_PDF.map((c) => textoPdf(c.titulo))],
    body: sinFilas
      ? [[{ content: 'No hay traspasos de depósito con los filtros indicados.', colSpan: COLUMNAS_PDF.length, styles: { halign: 'center' as const } }]]
      : d.filas.map(filaPdf),
    foot: d.totales.porDivisa.map((t) => [
      { content: `TOTAL TRASPASADO (SOLO APLICADOS) · ${t.moneda}`, colSpan: montoCol, styles: { halign: 'right' as const } },
      { content: fmtMontoDivisa(t.monto, t.moneda), styles: { halign: 'right' as const } },
      { content: '', colSpan: COLUMNAS_PDF.length - montoCol - 1 },
    ]),
    showFoot: 'lastPage',
    startY: y,
    margin: { left: margenX, right: margenX, bottom: 34 },
    tableWidth: anchoUtil,
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 3, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold', valign: 'middle' },
    footStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    // Los anchos se escalan para que sumen EXACTAMENTE el ancho útil (autoTable avisa por consola si no cuadran).
    columnStyles: Object.fromEntries(
      COLUMNAS_PDF.map((c, i) => [
        i,
        { cellWidth: (c.ancho * anchoUtil) / sumaAnchos, ...(c.derecha ? { halign: 'right' as const } : {}) },
      ]),
    ),
    // Los traspasos revertidos van atenuados, como en la pantalla.
    didParseCell: (h) => {
      if (h.section === 'body' && !sinFilas && d.filas[h.row.index]?.estado === 'revertido')
        h.cell.styles.textColor = GRIS_REVERTIDO;
      // El encabezado de la columna de monto va a la derecha, como sus importes.
      if (h.section === 'head' && h.column.index === montoCol) h.cell.styles.halign = 'right';
    },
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
