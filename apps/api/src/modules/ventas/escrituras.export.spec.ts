import ExcelJS from 'exceljs';
import { textoPdf as textoPdfComun } from '../../common/utils/exportacion.js';
import {
  CONTENT_TYPE_PDF,
  CONTENT_TYPE_XLSX,
  generarPdf,
  generarXlsx,
  resumenTotales,
  textoPdf,
  TITULO_REPORTE,
  type DatosExportacionEscrituras,
} from './escrituras.export.js';
import { totalesEscrituras, type EscrituraFiltrable } from './escrituras.filtros.js';

/** Excel y PDF de Escrituras: se prueban abriéndolos (exceljs) o leyendo su flujo de contenido (jsPDF). */

const f = (parque: string, nave: string, extra: Partial<EscrituraFiltrable> = {}): EscrituraFiltrable => ({
  parque,
  numNave: nave,
  inversionista: 'UNO SA',
  tienePlan: true,
  escriturada: false,
  fechaEscrituracion: null,
  ...extra,
});

const FILAS: EscrituraFiltrable[] = [
  f('Acupark II', '1'),
  f('Acupark II', '2', { escriturada: true, fechaEscrituracion: '2026-05-12', inversionista: 'DOS SA' }),
  f('Actitek', '3', { tienePlan: false, inversionista: null }),
];

const datos = (extra: Partial<DatosExportacionEscrituras> = {}): DatosExportacionEscrituras => ({
  filas: FILAS,
  totales: totalesEscrituras(FILAS),
  filtrosTexto: 'Sin filtros (todas las naves)',
  generado: '16/12/2026 09:30',
  ...extra,
});

async function leerXlsx(buf: Buffer): Promise<ExcelJS.Worksheet> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb.worksheets[0]!;
}

/** Texto de un PDF de jsPDF sin comprimir (WinAnsi) y nº de páginas. */
function leerPdf(buf: Buffer): { paginas: number; texto: string } {
  const bruto = new TextDecoder('windows-1252').decode(buf);
  // En el PDF, los paréntesis y la barra dentro de una cadena van escapados con «\».
  return { paginas: (bruto.match(/\/Type \/Page\b(?!s)/g) ?? []).length, texto: bruto.replace(/\\([()\\])/g, '$1') };
}

describe('resumenTotales', () => {
  it('«N naves · X escrituradas · Y pendientes · Z sin plan de pagos»', () => {
    expect(resumenTotales(totalesEscrituras(FILAS))).toBe('3 naves · 1 escrituradas · 2 pendientes · 1 sin plan de pagos');
  });
});

describe('generarXlsx', () => {
  it('título, generado en hora de México, filtros activos, resumen, columnas y filas', async () => {
    const ws = await leerXlsx(await generarXlsx(datos({ filtrosTexto: 'Parque: Acupark II · Estatus: Pendiente' })));
    expect(ws.getCell('A1').value).toBe('Escrituras — Fechas de escrituración · Ventas');
    expect(TITULO_REPORTE).toBe('Escrituras — Fechas de escrituración · Ventas');
    expect(ws.getCell('A2').value).toBe('Generado 16/12/2026 09:30 (hora de México)');
    expect(ws.getCell('A3').value).toBe('Filtros: Parque: Acupark II · Estatus: Pendiente');
    expect(ws.getCell('A4').value).toBe('3 naves · 1 escrituradas · 2 pendientes · 1 sin plan de pagos');
    const enc = [1, 2, 3, 4, 5, 6].map((c) => ws.getRow(6).getCell(c).value);
    expect(enc).toEqual(['Parque', 'Nave', 'Inversionista', 'Plan de pagos', 'Estatus', 'Fecha de escrituración']);
    const fila = (n: number) => [1, 2, 3, 4, 5].map((c) => ws.getRow(6 + n).getCell(c).value);
    expect(fila(1)).toEqual(['Acupark II', '1', 'UNO SA', 'Con plan', 'Pendiente']);
    expect(ws.getRow(7).getCell(6).value).toBeNull();
    expect(fila(2)).toEqual(['Acupark II', '2', 'DOS SA', 'Con plan', 'Escriturada']);
    expect((ws.getRow(8).getCell(6).value as Date).toISOString()).toBe('2026-05-12T00:00:00.000Z');
    expect(ws.getRow(8).getCell(6).numFmt).toBe('dd/mm/yyyy');
    expect(fila(3)).toEqual(['Actitek', '3', '', 'Sin plan', 'Pendiente']);
    expect(ws.getRow(10).getCell(1).value).toBeNull(); // sin filas de más
  });

  it('total de naves debajo de la tabla', async () => {
    const ws = await leerXlsx(await generarXlsx(datos()));
    const textos: string[] = [];
    ws.eachRow((r) => {
      const v = String(r.getCell(1).value ?? '');
      if (v.startsWith('Total:')) textos.push(v);
    });
    expect(textos).toEqual(['Total: 3 naves · 1 escrituradas · 2 pendientes · 1 sin plan de pagos']);
  });

  it('cero filas: archivo válido con el resumen en cero', async () => {
    const ws = await leerXlsx(await generarXlsx(datos({ filas: [], totales: totalesEscrituras([]) })));
    expect(ws.getCell('A4').value).toBe('0 naves · 0 escrituradas · 0 pendientes · 0 sin plan de pagos');
    expect(ws.getRow(7).getCell(1).value).toBeNull();
  });
});

describe('generarPdf', () => {
  it('empieza con %PDF y trae título, generado, filtros, resumen, columnas y filas con fechas dd/mm/aaaa', () => {
    const buf = generarPdf(datos({ filtrosTexto: 'Estatus: Pendiente' }));
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    const { paginas, texto } = leerPdf(buf);
    expect(paginas).toBeGreaterThan(0);
    expect(texto).toContain('Escrituras — Fechas de escrituración · Ventas');
    expect(texto).toContain('Generado 16/12/2026 09:30 (hora de México)');
    expect(texto).toContain('Filtros: Estatus: Pendiente');
    expect(texto).toContain('3 naves · 1 escrituradas · 2 pendientes · 1 sin plan de pagos');
    for (const col of ['Parque', 'Nave', 'Inversionista', 'Plan de pagos', 'Estatus', 'Fecha de escrituración'])
      expect(texto).toContain(col);
    expect(texto).toContain('DOS SA');
    expect(texto).toContain('Sin plan');
    expect(texto).toContain('12/05/2026');
    expect(texto).toContain('Página 1 de 1');
  });

  it('cero filas: el PDF lo dice', () => {
    const { texto } = leerPdf(generarPdf(datos({ filas: [], totales: totalesEscrituras([]) })));
    expect(texto).toContain('No hay naves con los filtros indicados.');
  });

  it('texto fuera de WinAnsi (emoji, flechas) no desordena el PDF', () => {
    const { texto } = leerPdf(generarPdf(datos({ filas: [f('Parque 📌', '1', { inversionista: 'KVAS → Ñandú ✔' })], totales: totalesEscrituras([f('x', '1')]) })));
    expect(texto).toContain('KVAS Ñandú');
    expect(texto).not.toMatch(/E s c r i t/);
  });

  it('con un logo ilegible sale igual, sin logo', () => {
    const buf = generarPdf(datos({ logo: { datos: new Uint8Array([1, 2, 3]), formato: 'PNG' } }));
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(buf.toString('latin1')).not.toContain('/Subtype /Image');
  });
});

describe('textoPdf', () => {
  it('quita lo que no cabe en WinAnsi y conserva acentos, ñ, guiones, comillas y saltos de línea', () => {
    expect(textoPdf('📌 KVAS → Nave 12 ✔ Sí')).toBe('KVAS Nave 12 Sí');
    expect(textoPdf('Año – «nota» “x”\nsegunda línea')).toBe('Año – «nota» “x”\nsegunda línea');
    expect(textoPdf(null)).toBe('');
  });

  it('es la misma función común que usa Arrendatarios (DRY)', () => {
    expect(textoPdf).toBe(textoPdfComun);
  });

  it('constantes de Content-Type', () => {
    expect(CONTENT_TYPE_XLSX).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(CONTENT_TYPE_PDF).toBe('application/pdf');
  });
});
