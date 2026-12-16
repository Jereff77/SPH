import type { EscrituraRow } from './ventas.api';

/**
 * Lógica pura de la tabla de Ventas › Escrituras (clave 630): opciones de filtro, filtrado, búsqueda,
 * orden y totales. ⛔ Es LA MISMA semántica que aplica el servidor al exportar
 * (`apps/api/src/modules/ventas/escrituras.filtros.ts`): el texto de cada columna (`valorFiltro`) es el que
 * lista el menú de filtros y el que se manda al exportar, así coinciden letra por letra. Sin React ni alias
 * de rutas: se puede ejecutar suelta para comprobar la paridad con el servidor
 * (`escrituras.paridad-web.spec.ts`).
 */

/** Columnas de la tabla (y claves de orden). Es la misma lista blanca del servidor, en el mismo orden. */
export const COLUMNAS = ['parque', 'nave', 'inversionista', 'estatus', 'fechaEscrituracion'] as const;
export type ColumnaEscritura = (typeof COLUMNAS)[number];

/** Texto del filtro de las naves que aún no tienen fecha de escrituración. */
export const SIN_FECHA = 'Sin fecha';

/** Selección de cada filtro por columna (vacía = sin filtro), como la usa `FiltroColumnaOpciones`. */
export type Seleccion = Record<ColumnaEscritura, Set<string>>;

export const seleccionVacia = (): Seleccion =>
  Object.fromEntries(COLUMNAS.map((c) => [c, new Set<string>()])) as Seleccion;

/** Estado de filtros que se manda al exportar (el servidor vuelve a consultar y filtra). */
export interface ExportarEscriturasParams {
  formato: 'xlsx' | 'pdf';
  /** `{ columna: [valores seleccionados] }`; solo las columnas con filtro activo. */
  filtros: Partial<Record<ColumnaEscritura, string[]>>;
  q: string;
  orden?: { col: ColumnaEscritura; dir: 'asc' | 'desc' };
}

/** `aaaa-mm-dd[…]` → `dd/mm/aaaa` (vacío si no hay fecha). */
export function fmtFecha(iso: string | null | undefined): string {
  const t = typeof iso === 'string' ? iso.slice(0, 10) : '';
  const [y, m, d] = t.split('-');
  return y && m && d ? `${d}/${m}/${y}` : '';
}

export const estatusLabel = (escriturada: boolean): string => (escriturada ? 'Escriturada' : 'Pendiente');

/** Texto de cada columna para filtrar (lo mismo que arma el servidor). */
export function valorFiltro(f: EscrituraRow): Record<ColumnaEscritura, string> {
  return {
    parque: f.parque ?? '',
    nave: f.numNave ?? '',
    inversionista: f.inversionista ?? '',
    estatus: estatusLabel(f.escriturada),
    fechaEscrituracion: fmtFecha(f.fechaEscrituracion) || SIN_FECHA,
  };
}

const alfabetico = (a: string, b: string): number => a.localeCompare(b, 'es', { numeric: true });
/** `dd/mm/aaaa` más reciente primero. */
const fechaDesc = (a: string, b: string): number =>
  b.split('/').reverse().join('').localeCompare(a.split('/').reverse().join(''));

/**
 * Valores distintos de cada columna, para llenar el menú de filtros. El vacío (`''`, p. ej. una nave sin
 * inversionista) se lista solo si existe, para que «Seleccionar todos» equivalga exactamente a no filtrar.
 */
export function opcionesDe(filas: EscrituraRow[]): Record<ColumnaEscritura, string[]> {
  const out = Object.fromEntries(COLUMNAS.map((c) => [c, new Set<string>()])) as Record<ColumnaEscritura, Set<string>>;
  for (const f of filas) {
    const v = valorFiltro(f);
    for (const c of COLUMNAS) out[c].add(v[c]);
  }
  const ordenado = (c: ColumnaEscritura): string[] => {
    const valores = [...out[c]];
    if (c === 'estatus') return ['Escriturada', 'Pendiente'];
    if (c === 'fechaEscrituracion') {
      const fechas = valores.filter((x) => x !== SIN_FECHA).sort(fechaDesc);
      return valores.includes(SIN_FECHA) ? [...fechas, SIN_FECHA] : fechas;
    }
    // El vacío (si hay) va al principio.
    return valores.sort(alfabetico);
  };
  return Object.fromEntries(COLUMNAS.map((c) => [c, ordenado(c)])) as Record<ColumnaEscritura, string[]>;
}

/** Filtros por columna (Y entre columnas, O dentro de una) + búsqueda general. Mismo criterio que el servidor. */
export function filtrarFilas(filas: EscrituraRow[], sel: Seleccion, busca: string): EscrituraRow[] {
  const q = busca.trim().toLowerCase();
  const activos = COLUMNAS.filter((c) => sel[c].size > 0);
  return filas.filter((f) => {
    if (
      q &&
      !(
        (f.parque ?? '').toLowerCase().includes(q) ||
        (f.numNave ?? '').toLowerCase().includes(q) ||
        (f.inversionista ?? '').toLowerCase().includes(q)
      )
    )
      return false;
    if (activos.length === 0) return true;
    const v = valorFiltro(f);
    return activos.every((c) => sel[c].has(v[c]));
  });
}

/**
 * Filtros que de verdad restringen: columnas con una selección parcial (algunos valores, no todos).
 * Es lo que se manda al exportar; «todos seleccionados» equivale a no filtrar y no se manda.
 */
export function filtrosActivos(
  sel: Seleccion,
  opciones: Record<ColumnaEscritura, string[]>,
): ExportarEscriturasParams['filtros'] {
  const out: ExportarEscriturasParams['filtros'] = {};
  for (const c of COLUMNAS) if (sel[c].size > 0 && sel[c].size < opciones[c].length) out[c] = [...sel[c]];
  return out;
}

/** Orden por defecto y desempate: parque → nave (numérico). */
export const porParqueNave = (a: EscrituraRow, b: EscrituraRow): number =>
  (a.parque ?? '').localeCompare(b.parque ?? '', 'es') ||
  (a.numNave ?? '').localeCompare(b.numNave ?? '', 'es', { numeric: true });

/** Valor por el que se ordena cada columna (los nulos van al final, como en el servidor). */
export const ACCESORES_ORDEN: Record<ColumnaEscritura, (f: EscrituraRow) => string | number | null> = {
  parque: (f) => f.parque,
  nave: (f) => f.numNave,
  inversionista: (f) => f.inversionista,
  estatus: (f) => (f.escriturada ? 1 : 0),
  fechaEscrituracion: (f) => f.fechaEscrituracion,
};

/** Conteos de las filas dadas (las tarjetas cuentan todas las naves, tengan plan de pagos o no). */
export function totalesDe(filas: EscrituraRow[]): {
  total: number;
  escrituradas: number;
  pendientes: number;
  sinPlan: number;
} {
  const escrituradas = filas.filter((f) => f.escriturada).length;
  return {
    total: filas.length,
    escrituradas,
    pendientes: filas.length - escrituradas,
    sinPlan: filas.filter((f) => !f.tienePlan).length,
  };
}
