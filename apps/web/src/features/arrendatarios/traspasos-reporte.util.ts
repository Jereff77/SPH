import type {
  ColumnaTraspaso,
  ExportarTraspasosParams,
  TotalesTraspasos,
  TraspasoReporteRow,
} from './arrendatarios.api';

/**
 * Lógica pura de la tabla del reporte «Traspasos de depósito»: opciones de filtro, filtrado, búsqueda,
 * orden y totales. ⛔ Es LA MISMA semántica que aplica el servidor al exportar
 * (`apps/api/src/modules/arrendatarios/reporte-traspasos.filtros.ts`): cada fila trae del servidor el texto
 * de cada columna (`filtro`) y el texto de búsqueda ya normalizado (`busqueda`), así el menú de filtros y
 * lo que se manda al exportar coinciden letra por letra. Sin React ni alias de rutas: se puede ejecutar
 * suelta para comprobar la paridad con el servidor.
 */

export const COLUMNAS: readonly ColumnaTraspaso[] = [
  'fecha',
  'arrendatario',
  'contratoOrigen',
  'contratoDestino',
  'monto',
  'dejoEnCero',
  'estado',
  'nota',
  'registradoPor',
  'revertidoPor',
];

/** Selección de cada filtro por columna (vacía = sin filtro), como la usa `FiltroColumnaOpciones`. */
export type Seleccion = Record<ColumnaTraspaso, Set<string>>;

export const seleccionVacia = (): Seleccion =>
  Object.fromEntries(COLUMNAS.map((c) => [c, new Set<string>()])) as Seleccion;

/** Sin acentos, en minúsculas y recortado (igual que `norm` de `FiltroColumnaOpciones`). */
export const normalizar = (s: string): string =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

const alfabetico = (a: string, b: string): number => a.localeCompare(b, 'es');
/** `dd/mm/aaaa` más reciente primero. */
const fechaDesc = (a: string, b: string): number =>
  b.split('/').reverse().join('').localeCompare(a.split('/').reverse().join(''));

/** Valores distintos de cada columna, para llenar el menú de filtros. */
export function opcionesDe(filas: TraspasoReporteRow[]): Record<ColumnaTraspaso, string[]> {
  const out = Object.fromEntries(COLUMNAS.map((c) => [c, new Set<string>()])) as Record<ColumnaTraspaso, Set<string>>;
  for (const f of filas) for (const c of COLUMNAS) out[c].add(f.filtro[c]);
  const ordenado = (c: ColumnaTraspaso): string[] =>
    [...out[c]].sort(c === 'fecha' ? fechaDesc : alfabetico);
  return Object.fromEntries(COLUMNAS.map((c) => [c, ordenado(c)])) as Record<ColumnaTraspaso, string[]>;
}

/** Filtros por columna (Y entre columnas, O dentro de una) + búsqueda general. Mismo criterio que el servidor. */
export function filtrarFilas(filas: TraspasoReporteRow[], sel: Seleccion, q: string): TraspasoReporteRow[] {
  const activos = COLUMNAS.filter((c) => sel[c].size > 0);
  const buscado = normalizar(q);
  return filas.filter(
    (f) =>
      activos.every((c) => sel[c].has(f.filtro[c])) && (buscado === '' || f.busqueda.includes(buscado)),
  );
}

/**
 * Filtros que de verdad restringen: columnas con una selección parcial (algunos valores, no todos).
 * Es lo que se manda al exportar; «todos seleccionados» equivale a no filtrar y no se manda.
 */
export function filtrosActivos(
  sel: Seleccion,
  opciones: Record<ColumnaTraspaso, string[]>,
): ExportarTraspasosParams['filtros'] {
  const out: ExportarTraspasosParams['filtros'] = {};
  for (const c of COLUMNAS)
    if (sel[c].size > 0 && sel[c].size < opciones[c].length) out[c] = [...sel[c]];
  return out;
}

/** Valor por el que se ordena cada columna (los nulos van al final, como en el servidor). */
export const ACCESORES_ORDEN: Record<ColumnaTraspaso, (r: TraspasoReporteRow) => string | number | null> = {
  fecha: (r) => r.fecTraspaso,
  arrendatario: (r) => r.arrendatario,
  contratoOrigen: (r) => r.contratoOrigen,
  contratoDestino: (r) => r.contratoDestino,
  monto: (r) => r.monto,
  dejoEnCero: (r) => (r.dejoEnCero ? 'Sí' : 'No'),
  estado: (r) => r.estado,
  nota: (r) => r.nota || null,
  // «Registrado por · fecha y hora» ordena por la fecha y hora; «Revertido por · …», por la fecha de reversión.
  registradoPor: (r) => r.fechaRegistro,
  revertidoPor: (r) => r.fechaReversion,
};

/** Cuántos traspasos aplicados / revertidos y cuánto monto por divisa (solo aplicados) hay en las filas dadas. */
export function totalesDe(filas: TraspasoReporteRow[]): TotalesTraspasos {
  let aplicados = 0;
  let revertidos = 0;
  const micro = new Map<string, number>([
    ['MXN', 0],
    ['USD', 0],
  ]);
  for (const f of filas) {
    if (f.estado === 'aplicado') {
      aplicados += 1;
      micro.set(f.moneda, (micro.get(f.moneda) ?? 0) + Math.round((Number(f.monto) || 0) * 1_000_000));
    } else {
      revertidos += 1;
    }
  }
  return {
    aplicados,
    revertidos,
    porDivisa: [...micro].map(([moneda, m]) => ({ moneda, monto: m / 1_000_000 })),
  };
}

/** Importe con 2 a 4 decimales («604,450.50», «237,002.955»): los depósitos pueden tener hasta 4. */
export const fmtImporte = (n: number): string =>
  (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
