import { BadRequestException } from '@nestjs/common';
import {
  aFechaHoraMexico,
  aplicarFiltros,
  COLUMNAS_TRASPASO,
  describirFiltros,
  enriquecerFila,
  exportarTraspasosQuerySchema,
  fmtFechaHora,
  normalizarTexto,
  ordenarPorDefecto,
  totalesPorDivisa,
  type FiltrosTraspaso,
  type TraspasoReporteBase,
  type TraspasoReporteRow,
} from './reporte-traspasos.filtros.js';

/**
 * Filtros por columna estilo Excel, búsqueda general, orden y totales por divisa del reporte
 * «Traspasos de depósito». La misma semántica la aplica la tabla de la web.
 */

const base = (id: string, extra: Partial<TraspasoReporteBase> = {}): TraspasoReporteBase => ({
  id,
  fecTraspaso: '2026-11-24',
  arrendatario: 'Deumex',
  contratoOrigen: 'Nave 12 · Acupark II',
  vigenciaOrigen: '01/12/2023 – 30/11/2026',
  contratoDestino: 'Nave 12 · Acupark II',
  vigenciaDestino: '01/12/2026 – 30/11/2029',
  monto: 85000,
  moneda: 'USD',
  dejoEnCero: true,
  estado: 'aplicado',
  nota: 'Renovación a 3 años',
  registradoPor: 'Mendoza, Carolina',
  fechaRegistro: '2026-11-24T10:32',
  revertidoPor: null,
  fechaReversion: null,
  motivoReversion: null,
  ...extra,
});

const fila = (id: string, extra: Partial<TraspasoReporteBase> = {}): TraspasoReporteRow =>
  enriquecerFila(base(id, extra));

/** Los 7 traspasos del mockup aprobado (marco 1): 6 aplicados + 1 revertido. */
const MOCK: TraspasoReporteRow[] = [
  fila('t1'),
  fila('t2', {
    fecTraspaso: '2026-11-20',
    arrendatario: 'Plásticos del Bajío',
    contratoOrigen: 'Nave 07 · Acupark II',
    contratoDestino: 'Nave 09 · Acupark II',
    monto: 312000,
    moneda: 'MXN',
    dejoEnCero: false,
    nota: 'Cambio de nave',
    registradoPor: 'Ortega Ruiz, Ricardo',
    fechaRegistro: '2026-11-20T16:05',
  }),
  fila('t3', {
    fecTraspaso: '2026-11-12',
    arrendatario: 'Maquinas Fénix',
    contratoOrigen: 'Nave B-04 · Parque Norte',
    contratoDestino: 'Nave B-06 · Parque Norte',
    monto: 30000,
    moneda: 'USD',
    dejoEnCero: false,
    estado: 'revertido',
    nota: 'Traspaso a la nave B-06',
    fechaRegistro: '2026-11-12T12:48',
    revertidoPor: 'Ortega Ruiz, Ricardo',
    fechaReversion: '2026-11-13T09:15',
    motivoReversion: 'Contrato destino equivocado',
  }),
  fila('t4', {
    fecTraspaso: '2026-11-05',
    arrendatario: 'Grupo Logístico Aldama',
    contratoOrigen: 'Nave 21 · Acupark II',
    contratoDestino: 'Nave 21 · Acupark II',
    monto: 128750,
    moneda: 'MXN',
    nota: '',
    fechaRegistro: '2026-11-05T09:10',
  }),
  fila('t5', {
    fecTraspaso: '2026-10-28',
    arrendatario: 'Transportes Ríos',
    contratoOrigen: 'Nave 03 · Parque Norte',
    contratoDestino: 'Nave 03 · Parque Norte',
    monto: 54000,
    moneda: 'USD',
    nota: 'Renovación; depósito parcial',
    registradoPor: 'Soto Vega, Mariana',
    fechaRegistro: '2026-10-28T11:47',
  }),
  fila('t6', {
    fecTraspaso: '2026-10-15',
    arrendatario: 'Deumex',
    contratoOrigen: 'Nave 05 · Acupark II',
    contratoDestino: 'Nave 08 · Acupark II',
    monto: 96400,
    moneda: 'MXN',
    dejoEnCero: false,
    nota: 'Ampliación a nave contigua',
    registradoPor: 'Ortega Ruiz, Ricardo',
    fechaRegistro: '2026-10-15T13:22',
  }),
  fila('t7', {
    fecTraspaso: '2026-10-02',
    arrendatario: 'Distribuidora del Centro',
    contratoOrigen: 'Nave 15 · Acupark II',
    contratoDestino: 'Nave 15 · Acupark II',
    monto: 67300.5,
    moneda: 'MXN',
    nota: 'Renovación',
    registradoPor: 'Soto Vega, Mariana',
    fechaRegistro: '2026-10-02T15:40',
  }),
];

const ids = (fs: TraspasoReporteRow[]): string[] => fs.map((f) => f.id);

describe('aplicarFiltros', () => {
  it('sin filtros ni búsqueda devuelve todas las filas, en el mismo orden', () => {
    expect(ids(aplicarFiltros(MOCK))).toEqual(['t1', 't2', 't3', 't4', 't5', 't6', 't7']);
    expect(ids(aplicarFiltros(MOCK, {}, '', undefined))).toEqual(ids(MOCK));
  });

  it('no modifica el arreglo recibido', () => {
    const copia = [...MOCK];
    aplicarFiltros(MOCK, { estado: ['Aplicado'] }, 'nave', { col: 'monto', dir: 'desc' });
    expect(MOCK).toEqual(copia);
  });

  it('una columna: valores seleccionados con O entre ellos', () => {
    expect(ids(aplicarFiltros(MOCK, { estado: ['Revertido'] }))).toEqual(['t3']);
    expect(ids(aplicarFiltros(MOCK, { arrendatario: ['Deumex', 'Transportes Ríos'] }))).toEqual(['t1', 't5', 't6']);
  });

  it('el filtro de «monto» es por divisa (MXN / USD)', () => {
    expect(ids(aplicarFiltros(MOCK, { monto: ['MXN'] }))).toEqual(['t2', 't4', 't6', 't7']);
    expect(ids(aplicarFiltros(MOCK, { monto: ['USD'] }))).toEqual(['t1', 't3', 't5']);
  });

  it('varias columnas: Y entre columnas', () => {
    const r = aplicarFiltros(MOCK, { estado: ['Aplicado'], monto: ['MXN'], dejoEnCero: ['No'] });
    expect(ids(r)).toEqual(['t2', 't6']);
    expect(ids(aplicarFiltros(MOCK, { estado: ['Revertido'], monto: ['MXN'] }))).toEqual([]);
  });

  it('el contrato se filtra por «nave · parque» (sin vigencia), como lista el filtro de la pantalla', () => {
    expect(ids(aplicarFiltros(MOCK, { contratoOrigen: ['Nave 12 · Acupark II', 'Nave 21 · Acupark II'] }))).toEqual(['t1', 't4']);
  });

  it('fecha: se filtra por el texto dd/mm/aaaa', () => {
    expect(ids(aplicarFiltros(MOCK, { fecha: ['24/11/2026', '02/10/2026'] }))).toEqual(['t1', 't7']);
  });

  it('valores vacíos: arreglo vacío o columna ausente = sin filtro', () => {
    expect(ids(aplicarFiltros(MOCK, { estado: [], monto: [] }))).toEqual(ids(MOCK));
    expect(ids(aplicarFiltros(MOCK, { estado: undefined }))).toEqual(ids(MOCK));
  });

  it('el valor vacío "" selecciona las filas sin valor (p. ej. los aplicados en «Revertido por», o sin nota)', () => {
    expect(ids(aplicarFiltros(MOCK, { revertidoPor: [''] }))).toEqual(['t1', 't2', 't4', 't5', 't6', 't7']);
    expect(ids(aplicarFiltros(MOCK, { nota: [''] }))).toEqual(['t4']);
    expect(ids(aplicarFiltros(MOCK, { revertidoPor: ['Ortega Ruiz, Ricardo'] }))).toEqual(['t3']);
  });

  it('un valor que no existe no deja filas', () => {
    expect(aplicarFiltros(MOCK, { arrendatario: ['Nadie, S.A.'] })).toEqual([]);
  });

  it('búsqueda general: ignora acentos y mayúsculas (arrendatario, nave, parque y nota)', () => {
    expect(ids(aplicarFiltros(MOCK, {}, 'PLASTICOS del bajio'))).toEqual(['t2']); // arrendatario
    expect(ids(aplicarFiltros(MOCK, {}, 'logistico'))).toEqual(['t4']);
    expect(ids(aplicarFiltros(MOCK, {}, 'parque norte'))).toEqual(['t3', 't5']); // parque
    expect(ids(aplicarFiltros(MOCK, {}, 'nave b-06'))).toEqual(['t3']); // nave destino
    expect(ids(aplicarFiltros(MOCK, {}, 'RENOVACION'))).toEqual(['t1', 't5', 't7']); // nota
    expect(ids(aplicarFiltros(MOCK, {}, '   '))).toEqual(ids(MOCK)); // solo espacios = sin búsqueda
  });

  it('la búsqueda no toca otras columnas (registrado por, estado, monto)', () => {
    expect(aplicarFiltros(MOCK, {}, 'Mendoza')).toEqual([]);
    expect(aplicarFiltros(MOCK, {}, 'revertido')).toEqual([]);
  });

  it('búsqueda + filtros se combinan con Y', () => {
    expect(ids(aplicarFiltros(MOCK, { monto: ['MXN'] }, 'renovacion'))).toEqual(['t7']);
  });

  it('orden por monto asc/desc (numérico, no alfabético)', () => {
    expect(ids(aplicarFiltros(MOCK, {}, '', { col: 'monto', dir: 'asc' }))).toEqual(['t3', 't5', 't7', 't1', 't6', 't4', 't2']);
    expect(ids(aplicarFiltros(MOCK, {}, '', { col: 'monto', dir: 'desc' }))).toEqual(['t2', 't4', 't6', 't1', 't7', 't5', 't3']);
  });

  it('orden por texto (acentos y mayúsculas como en español) y fecha', () => {
    const asc = aplicarFiltros(MOCK, {}, '', { col: 'arrendatario', dir: 'asc' }).map((f) => f.arrendatario);
    expect(asc).toEqual([
      'Deumex',
      'Deumex',
      'Distribuidora del Centro',
      'Grupo Logístico Aldama',
      'Maquinas Fénix',
      'Plásticos del Bajío',
      'Transportes Ríos',
    ]);
    expect(ids(aplicarFiltros(MOCK, {}, '', { col: 'fecha', dir: 'asc' }))).toEqual(['t7', 't6', 't5', 't4', 't3', 't2', 't1']);
  });

  it('los empates conservan el orden recibido (estable) y los nulos van al final en ambas direcciones', () => {
    // «Revertido por» ordena por fecha de reversión: solo t3 tiene; el resto (nulos) al final, en su orden.
    expect(ids(aplicarFiltros(MOCK, {}, '', { col: 'revertidoPor', dir: 'asc' }))).toEqual(['t3', 't1', 't2', 't4', 't5', 't6', 't7']);
    expect(ids(aplicarFiltros(MOCK, {}, '', { col: 'revertidoPor', dir: 'desc' }))).toEqual(['t3', 't1', 't2', 't4', 't5', 't6', 't7']);
    // La nota vacía cuenta como nulo (va al final).
    expect(ids(aplicarFiltros(MOCK, {}, '', { col: 'nota', dir: 'asc' })).at(-1)).toBe('t4');
  });

  it('orden por «Registrado por» = fecha y hora del registro', () => {
    expect(ids(aplicarFiltros(MOCK, {}, '', { col: 'registradoPor', dir: 'desc' }))).toEqual(['t1', 't2', 't3', 't4', 't5', 't6', 't7']);
  });

  it('filtros + orden juntos', () => {
    expect(ids(aplicarFiltros(MOCK, { estado: ['Aplicado'], monto: ['MXN'] }, '', { col: 'monto', dir: 'desc' }))).toEqual(['t2', 't4', 't6', 't7']);
  });

  it('columna fuera de la lista blanca → 400', () => {
    expect(() => aplicarFiltros(MOCK, { idArrendador: ['x'] } as unknown as FiltrosTraspaso)).toThrow(BadRequestException);
    expect(() => aplicarFiltros(MOCK, { filtro: ['x'] } as unknown as FiltrosTraspaso)).toThrow(BadRequestException);
    expect(() => aplicarFiltros(MOCK, {}, '', { col: 'uid' as never, dir: 'asc' })).toThrow(BadRequestException);
  });
});

describe('totalesPorDivisa', () => {
  it('cuenta aplicados y revertidos; el monto por divisa suma SOLO los aplicados y nunca mezcla divisas', () => {
    const t = totalesPorDivisa(MOCK);
    expect(t.aplicados).toBe(6);
    expect(t.revertidos).toBe(1);
    expect(t.porDivisa).toEqual([
      { moneda: 'MXN', monto: 604450.5 }, // 312,000 + 128,750 + 96,400 + 67,300.50
      { moneda: 'USD', monto: 139000 }, // 85,000 + 54,000 (los 30,000 revertidos NO cuentan)
    ]);
  });

  it('sin filas: ceros en MXN y USD (siempre presentes)', () => {
    expect(totalesPorDivisa([])).toEqual({
      aplicados: 0,
      revertidos: 0,
      porDivisa: [
        { moneda: 'MXN', monto: 0 },
        { moneda: 'USD', monto: 0 },
      ],
    });
  });

  it('suma exacta con 3-4 decimales (237,002.955 × 2 = 474,005.91)', () => {
    const t = totalesPorDivisa([
      fila('a', { monto: 237002.955, moneda: 'MXN' }),
      fila('b', { monto: 237002.955, moneda: 'MXN' }),
    ]);
    expect(t.porDivisa[0]).toEqual({ moneda: 'MXN', monto: 474005.91 });
  });

  it('los totales del archivo respetan el filtro (se calculan sobre las filas ya filtradas)', () => {
    const soloMxn = aplicarFiltros(MOCK, { monto: ['MXN'] });
    expect(totalesPorDivisa(soloMxn)).toEqual({
      aplicados: 4,
      revertidos: 0,
      porDivisa: [
        { moneda: 'MXN', monto: 604450.5 },
        { moneda: 'USD', monto: 0 },
      ],
    });
    const soloRevertidos = aplicarFiltros(MOCK, { estado: ['Revertido'] });
    expect(totalesPorDivisa(soloRevertidos)).toEqual({
      aplicados: 0,
      revertidos: 1,
      porDivisa: [
        { moneda: 'MXN', monto: 0 },
        { moneda: 'USD', monto: 0 },
      ],
    });
    const busqueda = aplicarFiltros(MOCK, {}, 'deumex');
    expect(totalesPorDivisa(busqueda).porDivisa).toEqual([
      { moneda: 'MXN', monto: 96400 },
      { moneda: 'USD', monto: 85000 },
    ]);
  });

  it('una divisa inesperada aparece aparte (no se pierde ni se mezcla)', () => {
    const t = totalesPorDivisa([fila('a', { moneda: 'EUR', monto: 10 })]);
    expect(t.porDivisa).toContainEqual({ moneda: 'EUR', monto: 10 });
  });
});

describe('ordenarPorDefecto', () => {
  it('más reciente primero: fecha del traspaso, luego registro, luego id', () => {
    const r = ordenarPorDefecto([
      fila('a', { fecTraspaso: '2026-10-01', fechaRegistro: '2026-10-01T10:00' }),
      fila('b', { fecTraspaso: '2026-11-01', fechaRegistro: '2026-11-01T09:00' }),
      fila('c', { fecTraspaso: '2026-11-01', fechaRegistro: '2026-11-01T15:00' }),
    ]);
    expect(ids(r)).toEqual(['c', 'b', 'a']);
  });
});

describe('enriquecerFila', () => {
  it('calcula el texto de filtro de cada columna', () => {
    const f = MOCK[2]!;
    expect(f.filtro).toEqual({
      fecha: '12/11/2026',
      arrendatario: 'Maquinas Fénix',
      contratoOrigen: 'Nave B-04 · Parque Norte',
      contratoDestino: 'Nave B-06 · Parque Norte',
      monto: 'USD',
      dejoEnCero: 'No',
      estado: 'Revertido',
      nota: 'Traspaso a la nave B-06',
      registradoPor: 'Mendoza, Carolina',
      revertidoPor: 'Ortega Ruiz, Ricardo',
    });
    expect(Object.keys(f.filtro)).toEqual([...COLUMNAS_TRASPASO]);
  });

  it('la búsqueda se guarda normalizada (sin acentos, minúsculas)', () => {
    expect(MOCK[1]!.busqueda).toContain('plasticos del bajio');
    expect(MOCK[1]!.busqueda).not.toMatch(/[A-Z]|í|á/);
  });
});

describe('describirFiltros', () => {
  it('sin filtros', () => {
    expect(describirFiltros()).toBe('Sin filtros (todos los traspasos)');
    expect(describirFiltros({ estado: [] }, '  ')).toBe('Sin filtros (todos los traspasos)');
  });

  it('imprime «Divisa: MXN · Estado: Aplicado» en el orden de las columnas de la tabla, con la búsqueda al final', () => {
    expect(describirFiltros({ estado: ['Aplicado'], monto: ['MXN'] })).toBe('Divisa: MXN · Estado: Aplicado');
    expect(describirFiltros({ arrendatario: ['Deumex', 'Transportes Ríos'] }, 'nave 12')).toBe(
      'Arrendatario: Deumex, Transportes Ríos · Búsqueda: «nave 12»',
    );
  });

  it('el valor vacío se nombra y las listas largas se resumen', () => {
    expect(describirFiltros({ revertidoPor: [''] })).toBe('Revertido por: (sin valor)');
    const largo = describirFiltros({ fecha: ['1', '2', '3', '4', '5', '6', '7', '8'] });
    expect(largo).toBe('Fecha del traspaso: 1, 2, 3, 4, 5, 6 y 2 más');
  });
});

describe('fechas', () => {
  it('aFechaHoraMexico convierte el timestamptz a hora de México (UTC−6, sin horario de verano)', () => {
    expect(aFechaHoraMexico('2026-11-24T16:32:11.123456+00:00')).toBe('2026-11-24T10:32');
    expect(aFechaHoraMexico('2026-07-01T05:30:00+00:00')).toBe('2026-06-30T23:30'); // cruza de día
    expect(aFechaHoraMexico('2026-11-24T00:00:00Z')).toBe('2026-11-23T18:00');
    expect(aFechaHoraMexico('2026-11-24T10:32:00-06:00')).toBe('2026-11-24T10:32');
  });

  it('aFechaHoraMexico: sin dato o ilegible → null', () => {
    expect(aFechaHoraMexico(null)).toBeNull();
    expect(aFechaHoraMexico('')).toBeNull();
    expect(aFechaHoraMexico('no es fecha')).toBeNull();
  });

  it('fmtFechaHora: dd/mm/aaaa HH:mm', () => {
    expect(fmtFechaHora('2026-11-24T10:32')).toBe('24/11/2026 10:32');
    expect(fmtFechaHora(null)).toBe('—');
  });

  it('normalizarTexto quita acentos, pasa a minúsculas y recorta', () => {
    expect(normalizarTexto('  ÁÉÍÓÚ Ñandú ')).toBe('aeiou nandu');
  });
});

describe('exportarTraspasosQuerySchema (Zod)', () => {
  const ok = (q: Record<string, unknown>) => exportarTraspasosQuerySchema.safeParse(q);

  it('solo formato: sin filtros, sin búsqueda, sin orden', () => {
    const r = ok({ formato: 'xlsx' });
    expect(r.success && r.data).toEqual({ formato: 'xlsx', filtros: {}, q: '' });
  });

  it('formato + filtros (JSON) + búsqueda + orden', () => {
    const r = ok({
      formato: 'pdf',
      filtros: JSON.stringify({ estado: ['Aplicado'], monto: ['MXN'] }),
      q: 'nave 12',
      orden: 'monto:desc',
    });
    expect(r.success && r.data).toEqual({
      formato: 'pdf',
      filtros: { estado: ['Aplicado'], monto: ['MXN'] },
      q: 'nave 12',
      orden: { col: 'monto', dir: 'desc' },
    });
  });

  it('formato inválido o ausente → error', () => {
    expect(ok({ formato: 'csv' }).success).toBe(false);
    expect(ok({}).success).toBe(false);
  });

  it('filtros que no son JSON → error', () => {
    expect(ok({ formato: 'xlsx', filtros: '{estado' }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: 'hola' }).success).toBe(false);
  });

  it('columna fuera de la lista blanca → error (también __proto__ y columnas de la BD)', () => {
    expect(ok({ formato: 'xlsx', filtros: JSON.stringify({ idArrendador: ['x'] }) }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: JSON.stringify({ uid: ['x'] }) }).success).toBe(false);
    expect(ok({ formato: 'xlsx', orden: 'uid:asc' }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: '{"__proto__":["x"]}' }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: '{"constructor":["x"]}' }).success).toBe(false);
  });

  it('valores que no son texto, o forma equivocada → error', () => {
    expect(ok({ formato: 'xlsx', filtros: JSON.stringify({ estado: [1] }) }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: JSON.stringify({ estado: 'Aplicado' }) }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: JSON.stringify(['a']) }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: 'null' }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: ['{}', '{}'] }).success).toBe(false); // parámetro repetido
  });

  it('tamaños máximos: JSON de filtros, valor, número de valores, búsqueda', () => {
    expect(ok({ formato: 'xlsx', filtros: JSON.stringify({ nota: ['x'.repeat(301)] }) }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: JSON.stringify({ nota: Array.from({ length: 501 }, (_, i) => String(i)) }) }).success).toBe(false);
    expect(ok({ formato: 'xlsx', filtros: JSON.stringify({ nota: Array.from({ length: 500 }, (_, i) => String(i)) }) }).success).toBe(true);
    expect(ok({ formato: 'xlsx', filtros: ' '.repeat(20_001) }).success).toBe(false);
    expect(ok({ formato: 'xlsx', q: 'x'.repeat(201) }).success).toBe(false);
  });

  it('orden mal formado → error', () => {
    for (const orden of ['monto', 'monto:arriba', ':asc', 'monto:asc:x', '']) expect(ok({ formato: 'xlsx', orden }).success).toBe(false);
  });

  it('parámetros de más → error (lista cerrada)', () => {
    expect(ok({ formato: 'xlsx', filas: '[]' }).success).toBe(false);
    expect(ok({ formato: 'xlsx', limite: '10' }).success).toBe(false);
  });
});
