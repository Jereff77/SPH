import type { ConfiguracionService } from '../../modules/configuracion/configuracion.service.js';

/**
 * Piezas COMUNES de las exportaciones a Excel/PDF armadas en el servidor (Arrendatarios › Traspasos de
 * depósito, Ventas › Escrituras…): tipos del archivo y del logo, descarga del logo corporativo para el
 * PDF y limpieza de texto para jsPDF. Sin Nest ni Supabase: solo recibe lo que necesita.
 */

export interface LogoPdf {
  datos: Uint8Array;
  formato: 'PNG' | 'JPEG';
}

export interface ArchivoExportado {
  buffer: Buffer;
  /** Nombre sugerido del archivo (con extensión), p. ej. `escrituras_2026-12-16.xlsx`. */
  nombre: string;
  contentType: string;
}

export const CONTENT_TYPE_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const CONTENT_TYPE_PDF = 'application/pdf';

/** Logo del PDF: se descarta si tarda o pesa de más (el PDF sale igual, sin logo). */
const LOGO_TIMEOUT_MS = 5000;
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/** Logo claro de la plataforma para el PDF (solo PNG/JPEG por https); cualquier falla → sin logo. */
export async function descargarLogoPdf(configuracion: ConfiguracionService): Promise<LogoPdf | null> {
  try {
    const { claro } = await configuracion.obtenerLogos();
    if (!claro.url || !/^https:\/\//i.test(claro.url)) return null;
    const res = await fetch(claro.url, { signal: AbortSignal.timeout(LOGO_TIMEOUT_MS) });
    if (!res.ok) return null;
    const tipo = res.headers.get('content-type') ?? '';
    const formato = /png/i.test(tipo) ? 'PNG' : /jpe?g/i.test(tipo) ? 'JPEG' : null;
    if (!formato) return null;
    const datos = new Uint8Array(await res.arrayBuffer());
    if (datos.byteLength === 0 || datos.byteLength > LOGO_MAX_BYTES) return null;
    return { datos, formato };
  } catch {
    return null;
  }
}

/** Hoy en México, `aaaa-mm-dd`. */
export const hoyMexico = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

/** Ahora en hora de México como `dd/mm/aaaa HH:mm` (el «Generado …» de los archivos). */
export function generadoMexico(ahora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ahora);
  const p = (t: string): string => partes.find((x) => x.type === t)?.value ?? '00';
  return `${p('day')}/${p('month')}/${p('year')} ${p('hour')}:${p('minute')}`;
}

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
