import { BadRequestException } from '@nestjs/common';
import {
  aplicarFiltros,
  COLUMNAS_ESCRITURA,
  describirFiltros,
  exportarEscriturasQuerySchema,
  fmtFecha,
  SIN_FECHA,
  totalesEscrituras,
  valorFiltro,
  type EscrituraFiltrable,
} from './escrituras.filtros.js';

/**
 * Filtros por columna estilo Excel, búsqueda general, orden y totales de Ventas › Escrituras. La misma
 * semántica la aplica la pantalla web (ver `escrituras.paridad-web.spec.ts`).
 */

interface Fila extends EscrituraFiltrable {
  id: string;
}
const fila = (id: string, parque: string | null, nave: string | null, extra: Partial<Fila> = {}): Fila => ({
  id,
  parque,
  numNave: nave,
  inversionista: 'UNO SA',
  tienePlan: true,
  escriturada: false,
  fechaEscrituracion: null,
  ...extra,
});

const FILAS: Fila[] = [
  fila('a', 'Acupark II', '1'),
  fila('b', 'Acupark II', '2', { escriturada: true, fechaEscrituracion: '2026-05-12', inversionista: 'DOS SA' }),
  fila('c', 'Acupark II', '10', { tienePlan: false, inversionista: null }),
  fila('d', 'Actitek', '3', { escriturada: true, fechaEscrituracion: '2026-01-03', inversionista: 'Ñandú Industrial' }),
  fila('e', 'Actitek', '4', { tienePlan: false, fechaEscrituracion: '2026-05-12' }),
];
const ids = (xs: Fila[]): string[] => xs.map((x) => x.id);

describe('valorFiltro / fmtFecha', () => {
  it('texto de cada columna: fecha dd/mm/aaaa, «Sin fecha», estatus y vacíos como ""', () => {
    expect(valorFiltro(FILAS[1]!)).toEqual({
      parque: 'Acupark II',
      nave: '2',
      inversionista: 'DOS SA',
      estatus: 'Escriturada',
      fechaEscrituracion: '12/05/2026',
    });
    expect(valorFiltro(FILAS[2]!)).toEqual({
      parque: 'Acupark II',
      nave: '10',
      inversionista: '',
      estatus: 'Pendiente',
      fechaEscrituracion: SIN_FECHA,
    });
    expect(valorFiltro(fila('x', null, null)).parque).toBe('');
  });

  it('fmtFecha: acepta aaaa-mm-dd con o sin hora; sin dato → vacío', () => {
    expect(fmtFecha('2026-12-16')).toBe('16/12/2026');
    expect(fmtFecha('2026-12-16T10:00:00Z')).toBe('16/12/2026');
    expect(fmtFecha(null)).toBe('');
    expect(fmtFecha('')).toBe('');
  });
});

describe('aplicarFiltros', () => {
  it('sin filtros ni orden: todas las filas por parque → nave numérico (10 después de 2)', () => {
    const desordenadas = [FILAS[2]!, FILAS[4]!, FILAS[0]!, FILAS[3]!, FILAS[1]!];
    expect(ids(aplicarFiltros(desordenadas))).toEqual(['d', 'e', 'a', 'b', 'c']);
  });

  it('no modifica el arreglo recibido', () => {
    const copia = [...FILAS].reverse();
    const antes = ids(copia);
    aplicarFiltros(copia, { parque: ['Actitek'] }, '', { col: 'nave', dir: 'desc' });
    expect(ids(copia)).toEqual(antes);
  });

  it('una columna: O entre valores', () => {
    expect(ids(aplicarFiltros(FILAS, { parque: ['Actitek'] }))).toEqual(['d', 'e']);
    expect(ids(aplicarFiltros(FILAS, { nave: ['1', '10'] }))).toEqual(['a', 'c']);
  });

  it('varias columnas: Y entre columnas', () => {
    expect(ids(aplicarFiltros(FILAS, { parque: ['Acupark II'], estatus: ['Pendiente'] }))).toEqual(['a', 'c']);
  });

  it('estatus y fecha de escrituración (dd/mm/aaaa y «Sin fecha»)', () => {
    expect(ids(aplicarFiltros(FILAS, { estatus: ['Escriturada'] }))).toEqual(['d', 'b']);
    expect(ids(aplicarFiltros(FILAS, { fechaEscrituracion: ['12/05/2026'] }))).toEqual(['e', 'b']);
    expect(ids(aplicarFiltros(FILAS, { fechaEscrituracion: [SIN_FECHA] }))).toEqual(['a', 'c']);
    expect(ids(aplicarFiltros(FILAS, { fechaEscrituracion: ['03/01/2026', SIN_FECHA] }))).toEqual(['d', 'a', 'c']);
  });

  it('el valor vacío "" selecciona las naves sin inversionista', () => {
    expect(ids(aplicarFiltros(FILAS, { inversionista: [''] }))).toEqual(['c']);
  });

  it('arreglo vacío o columna ausente = sin filtro; un valor inexistente no deja filas', () => {
    expect(aplicarFiltros(FILAS, { parque: [] })).toHaveLength(5);
    expect(aplicarFiltros(FILAS, { parque: ['Nadie'] })).toHaveLength(0);
  });

  it('búsqueda: parque, nave o inversionista; minúsculas pero SIN quitar acentos (como la pantalla)', () => {
    expect(ids(aplicarFiltros(FILAS, {}, 'ACTITEK'))).toEqual(['d', 'e']);
    expect(ids(aplicarFiltros(FILAS, {}, '  dos sa '))).toEqual(['b']);
    expect(ids(aplicarFiltros(FILAS, {}, 'ñandú'))).toEqual(['d']);
    expect(ids(aplicarFiltros(FILAS, {}, 'nandu'))).toEqual([]); // sin normalizar acentos
    expect(ids(aplicarFiltros(FILAS, {}, '10'))).toEqual(['c']);
  });

  it('la búsqueda no toca otras columnas (estatus, fecha, plan)', () => {
    expect(aplicarFiltros(FILAS, {}, 'escriturada')).toHaveLength(0);
    expect(aplicarFiltros(FILAS, {}, '2026')).toHaveLength(0);
  });

  it('búsqueda + filtros se combinan con Y', () => {
    expect(ids(aplicarFiltros(FILAS, { estatus: ['Pendiente'] }, 'acupark'))).toEqual(['a', 'c']);
  });

  it('orden por columna asc/desc; el empate cae en parque → nave', () => {
    expect(ids(aplicarFiltros(FILAS, {}, '', { col: 'estatus', dir: 'asc' }))).toEqual(['e', 'a', 'c', 'd', 'b']);
    expect(ids(aplicarFiltros(FILAS, {}, '', { col: 'estatus', dir: 'desc' }))).toEqual(['d', 'b', 'e', 'a', 'c']);
    expect(ids(aplicarFiltros(FILAS, {}, '', { col: 'nave', dir: 'desc' }))).toEqual(['c', 'e', 'd', 'b', 'a']);
    expect(ids(aplicarFiltros(FILAS, {}, '', { col: 'parque', dir: 'desc' }))).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('orden por fecha: ISO ascendente; las naves sin fecha van al final en ambas direcciones', () => {
    expect(ids(aplicarFiltros(FILAS, {}, '', { col: 'fechaEscrituracion', dir: 'asc' }))).toEqual(['d', 'e', 'b', 'a', 'c']);
    expect(ids(aplicarFiltros(FILAS, {}, '', { col: 'fechaEscrituracion', dir: 'desc' }))).toEqual(['e', 'b', 'd', 'a', 'c']);
  });

  it('inversionista nulo va al final al ordenar por esa columna', () => {
    const r = aplicarFiltros(FILAS, {}, '', { col: 'inversionista', dir: 'asc' });
    expect(r[r.length - 1]!.id).toBe('c');
  });

  it('columna fuera de la lista blanca (filtros u orden) → 400', () => {
    expect(() => aplicarFiltros(FILAS, { idNave: ['x'] } as never)).toThrow(BadRequestException);
    expect(() => aplicarFiltros(FILAS, {}, '', { col: 'idNave', dir: 'asc' } as never)).toThrow(BadRequestException);
  });
});

describe('totalesEscrituras', () => {
  it('total, escrituradas, pendientes y sin plan (cuentan todas las naves)', () => {
    expect(totalesEscrituras(FILAS)).toEqual({ total: 5, escrituradas: 2, pendientes: 3, sinPlan: 2 });
    expect(totalesEscrituras([])).toEqual({ total: 0, escrituradas: 0, pendientes: 0, sinPlan: 0 });
  });
});

describe('describirFiltros', () => {
  it('sin filtros', () => {
    expect(describirFiltros()).toBe('Sin filtros (todas las naves)');
    expect(describirFiltros({ parque: [] }, '   ')).toBe('Sin filtros (todas las naves)');
  });

  it('imprime los filtros en el orden de las columnas, con la búsqueda al final', () => {
    expect(
      describirFiltros(
        { estatus: ['Pendiente'], parque: ['Acupark II', 'Actitek'], fechaEscrituracion: [SIN_FECHA] },
        'nave 12',
      ),
    ).toBe('Parque: Acupark II, Actitek · Estatus: Pendiente · Fecha de escrituración: Sin fecha · Búsqueda: «nave 12»');
  });

  it('el valor vacío se nombra y las listas largas se resumen', () => {
    expect(describirFiltros({ inversionista: [''] })).toBe('Inversionista: (sin valor)');
    const muchas = Array.from({ length: 9 }, (_, i) => `N${i}`);
    expect(describirFiltros({ nave: muchas })).toBe('Nave: N0, N1, N2, N3, N4, N5 y 3 más');
  });
});

describe('exportarEscriturasQuerySchema (Zod)', () => {
  it('solo formato: sin filtros, sin búsqueda, sin orden', () => {
    expect(exportarEscriturasQuerySchema.parse({ formato: 'xlsx' })).toEqual({ formato: 'xlsx', filtros: {}, q: '' });
  });

  it('formato + filtros (JSON) + búsqueda + orden', () => {
    expect(
      exportarEscriturasQuerySchema.parse({
        formato: 'pdf',
        filtros: JSON.stringify({ parque: ['Actitek'], estatus: ['Pendiente'] }),
        q: 'nave',
        orden: 'fechaEscrituracion:desc',
      }),
    ).toEqual({
      formato: 'pdf',
      filtros: { parque: ['Actitek'], estatus: ['Pendiente'] },
      q: 'nave',
      orden: { col: 'fechaEscrituracion', dir: 'desc' },
    });
  });

  it('formato inválido o ausente → error', () => {
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'csv' }).success).toBe(false);
    expect(exportarEscriturasQuerySchema.safeParse({}).success).toBe(false);
  });

  it('filtros que no son JSON, columnas fuera de la lista blanca o forma equivocada → error', () => {
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filtros: '{no' }).success).toBe(false);
    for (const col of ['idNave', '__proto__', 'numNave', 'escriturada'])
      expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filtros: JSON.stringify({ [col]: ['x'] }) }).success).toBe(false);
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filtros: JSON.stringify({ parque: 'Actitek' }) }).success).toBe(false);
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filtros: JSON.stringify({ parque: [1] }) }).success).toBe(false);
  });

  it('las columnas aceptadas son exactamente la lista blanca', () => {
    for (const col of COLUMNAS_ESCRITURA) {
      expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filtros: JSON.stringify({ [col]: ['x'] }), orden: `${col}:asc` }).success).toBe(true);
    }
  });

  it('tamaños máximos: JSON de filtros, valor, número de valores, búsqueda', () => {
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filtros: 'x'.repeat(20_001) }).success).toBe(false);
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filtros: JSON.stringify({ parque: ['x'.repeat(301)] }) }).success).toBe(false);
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filtros: JSON.stringify({ parque: Array.from({ length: 501 }, (_, i) => String(i)) }) }).success).toBe(false);
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', q: 'x'.repeat(201) }).success).toBe(false);
  });

  it('orden mal formado → error', () => {
    for (const orden of ['nave', 'nave:arriba', 'idNave:asc', ':asc', 'nave:asc:x'])
      expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', orden }).success).toBe(false);
  });

  it('⛔ parámetros de más (p. ej. filas del cliente) → error (lista cerrada)', () => {
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filas: '[{"parque":"x"}]' }).success).toBe(false);
  });
});
