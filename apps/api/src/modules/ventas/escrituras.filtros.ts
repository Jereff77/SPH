import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

/**
 * Ventas › Escrituras (clave 630): filtros por columna estilo Excel, búsqueda general, orden y totales de
 * la pantalla, para que el servidor arme el Excel/PDF con EXACTAMENTE lo que se ve. Archivo HOJA (solo
 * funciones puras y tipos, sin Nest/Supabase): lo usan el servicio, el generador de archivos y las pruebas.
 *
 * ⛔ La semántica es LA MISMA que aplica la pantalla web
 * (`apps/web/src/features/ventas/escrituras-filtros.util.ts`): el texto de cada columna (`valorFiltro`),
 * la búsqueda (`includes` sobre minúsculas, sin quitar acentos, como el buscador de la pantalla) y el orden
 * (copia de `useSort` con desempate parque → nave numérico). `escrituras.paridad-web.spec.ts` compara ambas.
 */

// ----------------------------- Columnas -----------------------------

/** Columnas de la tabla (y lista blanca de filtros y de orden). El orden es el de la pantalla. */
export const COLUMNAS_ESCRITURA = ['parque', 'nave', 'inversionista', 'estatus', 'fechaEscrituracion'] as const;
export type ColumnaEscritura = (typeof COLUMNAS_ESCRITURA)[number];

/** Título de cada filtro cuando se imprime en el archivo («Parque: Acupark II», «Estatus: Pendiente»…). */
export const ETIQUETA_FILTRO: Record<ColumnaEscritura, string> = {
  parque: 'Parque',
  nave: 'Nave',
  inversionista: 'Inversionista',
  estatus: 'Estatus',
  fechaEscrituracion: 'Fecha de escrituración',
};

/** Texto del filtro de las naves que aún no tienen fecha de escrituración. */
export const SIN_FECHA = 'Sin fecha';

/** Lo mínimo que estas funciones necesitan de una fila (`EscrituraRow` del servicio lo cumple). */
export interface EscrituraFiltrable {
  parque: string | null;
  numNave: string | null;
  inversionista: string | null;
  tienePlan: boolean;
  escriturada: boolean;
  fechaEscrituracion: string | null;
}

/** `{ columna: [valores seleccionados] }`; columna ausente o arreglo vacío = sin filtro en esa columna. */
export type FiltrosEscritura = Partial<Record<ColumnaEscritura, string[]>>;

export interface OrdenEscritura {
  col: ColumnaEscritura;
  dir: 'asc' | 'desc';
}

// ----------------------------- Textos -----------------------------

/** `aaaa-mm-dd[…]` → `dd/mm/aaaa` (vacío si no hay fecha). */
export function fmtFecha(iso: string | null | undefined): string {
  const t = typeof iso === 'string' ? iso.slice(0, 10) : '';
  const [y, m, d] = t.split('-');
  return y && m && d ? `${d}/${m}/${y}` : '';
}

export const etiquetaEstatus = (escriturada: boolean): string => (escriturada ? 'Escriturada' : 'Pendiente');

/** Texto de cada columna para filtrar: lo que lista el filtro Excel de la pantalla y lo que el cliente devuelve. */
export function valorFiltro(f: EscrituraFiltrable): Record<ColumnaEscritura, string> {
  return {
    parque: f.parque ?? '',
    nave: f.numNave ?? '',
    inversionista: f.inversionista ?? '',
    estatus: etiquetaEstatus(f.escriturada),
    fechaEscrituracion: fmtFecha(f.fechaEscrituracion) || SIN_FECHA,
  };
}

// ----------------------------- Filtros, búsqueda y orden -----------------------------

type Valor = string | number | null;

/** Valor por el que se ordena cada columna (nulos al final, como `useSort` de la web). */
const ACCESOR_ORDEN: Record<ColumnaEscritura, (f: EscrituraFiltrable) => Valor> = {
  parque: (f) => f.parque,
  nave: (f) => f.numNave,
  inversionista: (f) => f.inversionista,
  estatus: (f) => (f.escriturada ? 1 : 0),
  fechaEscrituracion: (f) => f.fechaEscrituracion,
};

/** Orden por defecto y desempate: parque → nave (numérico). */
export const porParqueNave = (a: EscrituraFiltrable, b: EscrituraFiltrable): number =>
  (a.parque ?? '').localeCompare(b.parque ?? '', 'es') ||
  (a.numNave ?? '').localeCompare(b.numNave ?? '', 'es', { numeric: true });

const esColumna = (c: string): c is ColumnaEscritura => (COLUMNAS_ESCRITURA as readonly string[]).includes(c);

/**
 * Aplica filtros por columna (Y entre columnas, O dentro de una columna), búsqueda general y orden.
 * Sin `orden`, ordena por parque → nave (el orden por defecto de la pantalla). Una columna fuera de la lista
 * blanca (en `filtros` u `orden`) es un error 400: la entrada llega validada por Zod, pero esta función no confía en ello.
 */
export function aplicarFiltros<T extends EscrituraFiltrable>(
  filas: T[],
  filtros: FiltrosEscritura = {},
  q = '',
  orden?: OrdenEscritura,
): T[] {
  const activos: Array<[ColumnaEscritura, Set<string>]> = [];
  for (const [col, valores] of Object.entries(filtros)) {
    if (!esColumna(col)) throw new BadRequestException(`Columna no permitida en los filtros: ${col}.`);
    if (Array.isArray(valores) && valores.length > 0) activos.push([col, new Set(valores)]);
  }
  if (orden && !esColumna(orden.col))
    throw new BadRequestException(`Columna no permitida para ordenar: ${String(orden.col)}.`);

  // Igual que el buscador de la pantalla: minúsculas y `includes` (sin quitar acentos).
  const buscado = q.trim().toLowerCase();
  const filtradas = filas.filter((f) => {
    if (
      buscado &&
      !(
        (f.parque ?? '').toLowerCase().includes(buscado) ||
        (f.numNave ?? '').toLowerCase().includes(buscado) ||
        (f.inversionista ?? '').toLowerCase().includes(buscado)
      )
    )
      return false;
    if (activos.length === 0) return true;
    const v = valorFiltro(f);
    return activos.every(([col, sel]) => sel.has(v[col]));
  });

  // `Array.prototype.sort` es estable: los empates conservan el orden recibido.
  if (!orden) return [...filtradas].sort(porParqueNave);
  const acc = ACCESOR_ORDEN[orden.col];
  return [...filtradas].sort((a, b) => {
    const va = acc(a);
    const vb = acc(b);
    if (va == null && vb == null) return porParqueNave(a, b);
    if (va == null) return 1;
    if (vb == null) return -1;
    const cmp =
      typeof va === 'number' && typeof vb === 'number'
        ? va - vb
        : String(va).localeCompare(String(vb), 'es', { numeric: true });
    if (cmp === 0) return porParqueNave(a, b);
    return orden.dir === 'asc' ? cmp : -cmp;
  });
}

// ----------------------------- Totales -----------------------------

export interface TotalesEscrituras {
  total: number;
  escrituradas: number;
  pendientes: number;
  sinPlan: number;
}

/** Conteos de las filas dadas (las tarjetas de la pantalla cuentan todas las naves, tengan plan o no). */
export function totalesEscrituras(filas: EscrituraFiltrable[]): TotalesEscrituras {
  const escrituradas = filas.filter((f) => f.escriturada).length;
  return {
    total: filas.length,
    escrituradas,
    pendientes: filas.length - escrituradas,
    sinPlan: filas.filter((f) => !f.tienePlan).length,
  };
}

// ----------------------------- Filtros impresos -----------------------------

const MAX_VALORES_TEXTO = 6;

/**
 * Texto de los filtros activos para imprimirlo en el archivo: «Parque: Acupark II · Estatus: Pendiente ·
 * Búsqueda: «nave 12»». Sin filtros: «Sin filtros (todas las naves)».
 */
export function describirFiltros(filtros: FiltrosEscritura = {}, q = ''): string {
  const partes: string[] = [];
  for (const col of COLUMNAS_ESCRITURA) {
    const valores = filtros[col];
    if (!valores || valores.length === 0) continue;
    const vistos = valores.map((v) => (v === '' ? '(sin valor)' : v));
    const resto = vistos.length - MAX_VALORES_TEXTO;
    const lista =
      resto > 0 ? `${vistos.slice(0, MAX_VALORES_TEXTO).join(', ')} y ${resto} más` : vistos.join(', ');
    partes.push(`${ETIQUETA_FILTRO[col]}: ${lista}`);
  }
  const busca = q.trim();
  if (busca) partes.push(`Búsqueda: «${busca}»`);
  return partes.length > 0 ? partes.join(' · ') : 'Sin filtros (todas las naves)';
}

// ----------------------------- Validación de la exportación (Zod) -----------------------------

/** Tamaño máximo del JSON de filtros que llega por la URL (acota lo que se parsea). */
const MAX_FILTROS_JSON = 20_000;

const columnaEnum = z.enum(COLUMNAS_ESCRITURA, {
  errorMap: () => ({ message: 'Columna no permitida.' }),
});

const filtrosObjeto = z.record(columnaEnum, z.array(z.string().max(300, 'Valor demasiado largo.')).max(500));

const filtrosDeTexto = z
  .string()
  .max(MAX_FILTROS_JSON, 'Los filtros son demasiado grandes.')
  .transform((s, ctx): unknown => {
    try {
      return JSON.parse(s);
    } catch {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Los filtros no son un JSON válido.' });
      return z.NEVER;
    }
  })
  .pipe(filtrosObjeto);

const ordenDeTexto = z
  .string()
  .max(40)
  .regex(/^[A-Za-z]+:[a-z]+$/, 'El orden debe ser «columna:asc» o «columna:desc».')
  .transform((s) => {
    const [col, dir] = s.split(':');
    return { col, dir };
  })
  .pipe(
    z.object({
      col: columnaEnum,
      dir: z.enum(['asc', 'desc'], { errorMap: () => ({ message: 'La dirección debe ser asc o desc.' }) }),
    }),
  );

export interface ExportarEscriturasQuery {
  formato: 'xlsx' | 'pdf';
  filtros: FiltrosEscritura;
  q: string;
  orden?: OrdenEscritura;
}

/**
 * Query de `GET ventas/escrituras/exportar`: `formato` + el ESTADO de filtros de la tabla (nunca filas).
 * Cualquier parámetro de más o columna fuera de la lista blanca → 400. Valores por defecto: sin filtros,
 * sin búsqueda, sin orden.
 */
export const exportarEscriturasQuerySchema = z
  .object({
    formato: z.enum(['xlsx', 'pdf'], { errorMap: () => ({ message: 'El formato debe ser xlsx o pdf.' }) }),
    filtros: filtrosDeTexto.optional(),
    q: z.string().max(200, 'La búsqueda es demasiado larga.').optional(),
    orden: ordenDeTexto.optional(),
  })
  .strict()
  .transform(
    (v): ExportarEscriturasQuery => ({
      formato: v.formato,
      filtros: (v.filtros ?? {}) as FiltrosEscritura,
      q: v.q ?? '',
      ...(v.orden ? { orden: v.orden as OrdenEscritura } : {}),
    }),
  );
