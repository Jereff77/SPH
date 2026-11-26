import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { aMicro, deMicro, fmtFechaCorta, fmtMonto } from './deposito.util.js';

/**
 * Reporte «Traspasos de depósito» (Arrendatarios › Reportes): filas, filtros por columna estilo
 * Excel, búsqueda general, orden y totales por divisa. Archivo HOJA (solo funciones puras y tipos,
 * sin Nest/Supabase): lo usan el servicio, el generador de Excel/PDF y las pruebas.
 *
 * ⛔ La semántica de filtros/orden/búsqueda es LA MISMA que aplica la tabla de la web
 * (`apps/web/src/features/arrendatarios/traspasos-reporte.util.ts`). Para que no se desfasen, el
 * servidor entrega en cada fila el valor textual de cada columna (`filtro`) y el texto de búsqueda
 * ya normalizado (`busqueda`): la web llena su menú de filtros con esos mismos textos y el servidor
 * los recibe de vuelta tal cual.
 */

// ----------------------------- Columnas -----------------------------

/** Columnas de la tabla (y lista blanca de filtros y de orden). El orden es el de la pantalla. */
export const COLUMNAS_TRASPASO = [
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
] as const;
export type ColumnaTraspaso = (typeof COLUMNAS_TRASPASO)[number];

/** Título de cada filtro cuando se imprime en el archivo («Divisa: MXN», «Estado: Aplicado»…). */
export const ETIQUETA_FILTRO: Record<ColumnaTraspaso, string> = {
  fecha: 'Fecha del traspaso',
  arrendatario: 'Arrendatario',
  contratoOrigen: 'Contrato de origen',
  contratoDestino: 'Contrato destino',
  // El filtro de la columna de monto lista la divisa (MXN/USD), no cada importe.
  monto: 'Divisa',
  dejoEnCero: '¿Dejó el depósito nuevo en 0?',
  estado: 'Estado',
  nota: 'Nota',
  registradoPor: 'Registrado por',
  revertidoPor: 'Revertido por',
};

export type EstadoTraspaso = 'aplicado' | 'revertido';

/** Datos de una fila antes de calcular sus textos de filtro/búsqueda. */
export interface TraspasoReporteBase {
  id: string;
  /** `aaaa-mm-dd`. */
  fecTraspaso: string;
  arrendatario: string;
  /** «Nave 12 · Acupark II». */
  contratoOrigen: string;
  /** «01/12/2023 – 30/11/2026» (vacío si no se pudo identificar). */
  vigenciaOrigen: string;
  contratoDestino: string;
  vigenciaDestino: string;
  monto: number;
  moneda: string;
  /** `marcoPagada`: el traspaso dejó en 0 el depósito del contrato nuevo. */
  dejoEnCero: boolean;
  estado: EstadoTraspaso;
  nota: string;
  registradoPor: string;
  /** `aaaa-mm-ddTHH:mm` en hora de México (la web la lee de forma literal con `fechaCorta`). */
  fechaRegistro: string;
  revertidoPor: string | null;
  fechaReversion: string | null;
  motivoReversion: string | null;
}

/** Una fila del reporte = un traspaso. */
export interface TraspasoReporteRow extends TraspasoReporteBase {
  /** Texto de cada columna para filtrar: lo que lista el filtro Excel y lo que el cliente devuelve. */
  filtro: Record<ColumnaTraspaso, string>;
  /** Arrendatario, nave, parque y nota, sin acentos y en minúsculas (buscador general). */
  busqueda: string;
}

export interface TotalesTraspasos {
  aplicados: number;
  revertidos: number;
  /** Monto traspasado por divisa, SOLO de los aplicados. MXN y USD siempre presentes (nunca se suman). */
  porDivisa: Array<{ moneda: string; monto: number }>;
}

/** `{ columna: [valores seleccionados] }`; columna ausente o arreglo vacío = sin filtro en esa columna. */
export type FiltrosTraspaso = Partial<Record<ColumnaTraspaso, string[]>>;

export interface OrdenTraspaso {
  col: ColumnaTraspaso;
  dir: 'asc' | 'desc';
}

// ----------------------------- Textos -----------------------------

/** Sin acentos, en minúsculas y sin espacios en las puntas (igual que `norm` de `FiltroColumnaOpciones`). */
export function normalizarTexto(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

const ZONA_MEXICO = 'America/Mexico_City';

/**
 * Fecha y hora de un `timestamptz` en hora de México, como `aaaa-mm-ddTHH:mm` (texto literal, sin zona:
 * la web lo muestra tal cual). `null` si no hay fecha o no se puede leer.
 */
export function aFechaHoraMexico(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return null;
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA_MEXICO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const p = (t: string): string => partes.find((x) => x.type === t)?.value ?? '00';
  return `${p('year')}-${p('month')}-${p('day')}T${p('hour')}:${p('minute')}`;
}

/** `aaaa-mm-ddTHH:mm` → `dd/mm/aaaa HH:mm` (`—` si no hay). */
export function fmtFechaHora(s: string | null | undefined): string {
  if (!s) return '—';
  const fecha = fmtFechaCorta(s);
  return s.length >= 16 ? `${fecha} ${s.slice(11, 16)}` : fecha;
}

/** «85,000.00 USD» (2 a 4 decimales: hay depósitos como 237,002.955). */
export function fmtMontoDivisa(monto: number, moneda: string): string {
  return `${fmtMonto(monto)} ${moneda}`.trim();
}

/** Calcula el texto de filtro de cada columna y el texto de búsqueda de una fila. */
export function enriquecerFila(b: TraspasoReporteBase): TraspasoReporteRow {
  const filtro: Record<ColumnaTraspaso, string> = {
    fecha: fmtFechaCorta(b.fecTraspaso),
    arrendatario: b.arrendatario,
    contratoOrigen: b.contratoOrigen,
    contratoDestino: b.contratoDestino,
    monto: b.moneda,
    dejoEnCero: b.dejoEnCero ? 'Sí' : 'No',
    estado: b.estado === 'revertido' ? 'Revertido' : 'Aplicado',
    nota: b.nota,
    registradoPor: b.registradoPor,
    revertidoPor: b.revertidoPor ?? '',
  };
  const busqueda = normalizarTexto(
    [b.arrendatario, b.contratoOrigen, b.contratoDestino, b.nota].join(' '),
  );
  return { ...b, filtro, busqueda };
}

// ----------------------------- Filtros, búsqueda y orden -----------------------------

type Valor = string | number | null;

/** Valor por el que se ordena cada columna (nulos al final, como `useSort` de la web). */
const ACCESOR_ORDEN: Record<ColumnaTraspaso, (r: TraspasoReporteRow) => Valor> = {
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

function comparar(va: Valor, vb: Valor, dir: 'asc' | 'desc'): number {
  // Los nulos van siempre al final, sin importar la dirección.
  if (va == null && vb == null) return 0;
  if (va == null) return 1;
  if (vb == null) return -1;
  const cmp =
    typeof va === 'number' && typeof vb === 'number'
      ? va - vb
      : String(va).localeCompare(String(vb), 'es', { numeric: true });
  return dir === 'asc' ? cmp : -cmp;
}

const esColumna = (c: string): c is ColumnaTraspaso =>
  (COLUMNAS_TRASPASO as readonly string[]).includes(c);

/**
 * Aplica filtros por columna (Y entre columnas, O dentro de una columna), búsqueda general y orden.
 * Sin `orden` conserva el orden recibido. Una columna fuera de la lista blanca (en `filtros` u `orden`)
 * es un error 400: la entrada llega validada por Zod, pero esta función no confía en ello.
 */
export function aplicarFiltros(
  filas: TraspasoReporteRow[],
  filtros: FiltrosTraspaso = {},
  q = '',
  orden?: OrdenTraspaso,
): TraspasoReporteRow[] {
  const activos: Array<[ColumnaTraspaso, Set<string>]> = [];
  for (const [col, valores] of Object.entries(filtros)) {
    if (!esColumna(col)) throw new BadRequestException(`Columna no permitida en los filtros: ${col}.`);
    if (Array.isArray(valores) && valores.length > 0) activos.push([col, new Set(valores)]);
  }
  if (orden && !esColumna(orden.col))
    throw new BadRequestException(`Columna no permitida para ordenar: ${String(orden.col)}.`);

  const buscado = normalizarTexto(q);
  let out = filas.filter(
    (f) =>
      activos.every(([col, sel]) => sel.has(f.filtro[col])) &&
      (buscado === '' || f.busqueda.includes(buscado)),
  );
  if (orden) {
    const acc = ACCESOR_ORDEN[orden.col];
    // `Array.prototype.sort` es estable: los empates conservan el orden recibido.
    out = [...out].sort((a, b) => comparar(acc(a), acc(b), orden.dir));
  }
  return out;
}

/** Orden por defecto del reporte: más reciente primero (fecha del traspaso, luego registro, luego id). */
export function ordenarPorDefecto(filas: TraspasoReporteRow[]): TraspasoReporteRow[] {
  return [...filas].sort(
    (a, b) =>
      b.fecTraspaso.localeCompare(a.fecTraspaso) ||
      b.fechaRegistro.localeCompare(a.fechaRegistro) ||
      a.id.localeCompare(b.id),
  );
}

/** Conteos y monto por divisa de las filas dadas (el monto, SOLO de los aplicados; micro-unidades exactas). */
export function totalesPorDivisa(filas: TraspasoReporteRow[]): TotalesTraspasos {
  let aplicados = 0;
  let revertidos = 0;
  const micro = new Map<string, number>([
    ['MXN', 0],
    ['USD', 0],
  ]);
  for (const f of filas) {
    if (f.estado === 'aplicado') {
      aplicados += 1;
      micro.set(f.moneda, (micro.get(f.moneda) ?? 0) + aMicro(f.monto));
    } else {
      revertidos += 1;
    }
  }
  return {
    aplicados,
    revertidos,
    porDivisa: [...micro].map(([moneda, m]) => ({ moneda, monto: deMicro(m) })),
  };
}

const MAX_VALORES_TEXTO = 6;

/**
 * Texto de los filtros activos para imprimirlo en el archivo: «Estado: Aplicado · Divisa: MXN ·
 * Búsqueda: «nave 12»». Sin filtros: «Sin filtros (todos los traspasos)».
 */
export function describirFiltros(filtros: FiltrosTraspaso = {}, q = ''): string {
  const partes: string[] = [];
  for (const col of COLUMNAS_TRASPASO) {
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
  return partes.length > 0 ? partes.join(' · ') : 'Sin filtros (todos los traspasos)';
}

// ----------------------------- Validación de la exportación (Zod) -----------------------------

/** Tamaño máximo del JSON de filtros que llega por la URL (acota lo que se parsea). */
const MAX_FILTROS_JSON = 20_000;

const columnaEnum = z.enum(COLUMNAS_TRASPASO, {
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

export interface ExportarTraspasosQuery {
  formato: 'xlsx' | 'pdf';
  filtros: FiltrosTraspaso;
  q: string;
  orden?: OrdenTraspaso;
}

/**
 * Query de `GET …/traspasos-deposito/exportar`: `formato` + el ESTADO de filtros de la tabla (nunca filas).
 * Cualquier parámetro de más o columna fuera de la lista blanca → 400. Valores por defecto: sin filtros,
 * sin búsqueda, sin orden.
 */
export const exportarTraspasosQuerySchema = z
  .object({
    formato: z.enum(['xlsx', 'pdf'], { errorMap: () => ({ message: 'El formato debe ser xlsx o pdf.' }) }),
    filtros: filtrosDeTexto.optional(),
    q: z.string().max(200, 'La búsqueda es demasiado larga.').optional(),
    orden: ordenDeTexto.optional(),
  })
  .strict()
  .transform(
    (v): ExportarTraspasosQuery => ({
      formato: v.formato,
      filtros: (v.filtros ?? {}) as FiltrosTraspaso,
      q: v.q ?? '',
      ...(v.orden ? { orden: v.orden as OrdenTraspaso } : {}),
    }),
  );
