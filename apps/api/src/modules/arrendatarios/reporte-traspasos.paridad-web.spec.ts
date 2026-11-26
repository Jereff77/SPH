import {
  ACCESORES_ORDEN,
  COLUMNAS as COLUMNAS_WEB,
  filtrarFilas,
  filtrosActivos,
  opcionesDe,
  seleccionVacia,
  totalesDe,
} from '../../../../web/src/features/arrendatarios/traspasos-reporte.util';
import {
  aplicarFiltros,
  COLUMNAS_TRASPASO,
  enriquecerFila,
  totalesPorDivisa,
  type ColumnaTraspaso,
  type OrdenTraspaso,
  type TraspasoReporteRow,
} from './reporte-traspasos.filtros.js';

/**
 * PARIDAD web ⇄ servidor. La tabla de la web filtra/ordena/suma en memoria con
 * `apps/web/src/features/arrendatarios/traspasos-reporte.util.ts`; el archivo que exporta el servidor usa
 * `aplicarFiltros`/`totalesPorDivisa`. Si alguna vez dejaran de coincidir, el Excel/PDF no sería «lo que se ve
 * en pantalla». Esta prueba compara ambas implementaciones con cientos de combinaciones al azar (semilla fija).
 */

/** Generador pseudoaleatorio determinista (LCG), para que la prueba sea reproducible. */
function crearAzar(semilla: number) {
  let s = semilla >>> 0;
  const siguiente = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  return {
    prob: siguiente,
    entero: (n: number): number => Math.floor(siguiente() * n),
    de: <T>(xs: readonly T[]): T => xs[Math.floor(siguiente() * xs.length)]!,
  };
}

const ARRENDATARIOS = ['Deumex', 'Plásticos del Bajío', 'Maquinas Fénix', 'Grupo Logístico Aldama', 'Transportes Ríos', 'Ñandú Industrial', 'ÁGUILA Textil', 'Distribuidora del Centro'];
const CONTRATOS = ['Nave 03 · Parque Norte', 'Nave 05 · Acupark II', 'Nave 07 · Acupark II', 'Nave 12 · Acupark II', 'Nave B-04 · Parque Norte', 'Nave 21 · Acupark II', 'Contrato no identificado'];
const NOTAS = ['Renovación a 3 años', 'Cambio de nave', '', 'Ampliación a nave contigua', 'Renovación; depósito parcial', 'Traspaso a la nave B-06', 'ÚNICA vez', 'Renovación'];
const PERSONAS = ['Mendoza, Carolina', 'Ortega Ruiz, Ricardo', 'Soto Vega, Mariana', '—'];
const FECHAS = ['2026-11-24', '2026-11-20', '2026-11-12', '2026-11-05', '2026-10-28', '2026-10-15', '2026-10-02', '2025-12-31'];
const MONTOS = [30000, 54000, 67300.5, 85000, 96400, 128750, 237002.955, 312000, 0.5];

function generarFilas(az: ReturnType<typeof crearAzar>, n: number): TraspasoReporteRow[] {
  return Array.from({ length: n }, (_, i) => {
    const revertido = az.prob() < 0.2;
    const hora = String(az.entero(24)).padStart(2, '0');
    const min = String(az.entero(60)).padStart(2, '0');
    return enriquecerFila({
      id: `t${String(i).padStart(4, '0')}`,
      fecTraspaso: az.de(FECHAS),
      arrendatario: az.de(ARRENDATARIOS),
      contratoOrigen: az.de(CONTRATOS),
      vigenciaOrigen: '01/12/2023 – 30/11/2026',
      contratoDestino: az.de(CONTRATOS),
      vigenciaDestino: '',
      monto: az.de(MONTOS),
      moneda: az.de(['MXN', 'MXN', 'USD']),
      dejoEnCero: az.prob() < 0.5,
      estado: revertido ? 'revertido' : 'aplicado',
      nota: az.de(NOTAS),
      registradoPor: az.de(PERSONAS),
      fechaRegistro: `${az.de(FECHAS)}T${hora}:${min}`,
      revertidoPor: revertido ? az.de(PERSONAS) : null,
      fechaReversion: revertido ? `${az.de(FECHAS)}T${hora}:${min}` : null,
      motivoReversion: revertido ? 'Contrato destino equivocado' : null,
    });
  });
}

/**
 * Orden de la tabla de la web: COPIA literal del cuerpo de `useSort` (`apps/web/src/components/tabla/useSort.ts`),
 * que es un hook de React y no se puede importar aquí.
 */
function ordenarComoUseSort(items: TraspasoReporteRow[], key: ColumnaTraspaso | null, dir: 'asc' | 'desc'): TraspasoReporteRow[] {
  const acc = key ? ACCESORES_ORDEN[key] : undefined;
  if (!acc) return items;
  const copia = [...items];
  copia.sort((a, b) => {
    const va = acc(a);
    const vb = acc(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    let cmp: number;
    if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
    else cmp = String(va).localeCompare(String(vb), 'es', { numeric: true });
    if (cmp === 0) return 0;
    return dir === 'asc' ? cmp : -cmp;
  });
  return copia;
}

/** Estado que produce la web: selecciones por columna + búsqueda + orden. */
function estadoAleatorio(az: ReturnType<typeof crearAzar>, filas: TraspasoReporteRow[]) {
  const opciones = opcionesDe(filas);
  const sel = seleccionVacia();
  for (const c of COLUMNAS_WEB) {
    const r = az.prob();
    if (r < 0.3) {
      // Selección parcial (1..n-1 valores)…
      const ops = opciones[c];
      const k = Math.max(1, az.entero(Math.max(ops.length, 1)));
      sel[c] = new Set(Array.from({ length: k }, () => az.de(ops)));
    } else if (r < 0.35) {
      // …o «Seleccionar todos» (equivale a no filtrar).
      sel[c] = new Set(opciones[c]);
    }
  }
  const palabras = ['renovacion', 'RENOVACIÓN', 'nave 12', 'aguila', 'ñandu', 'parque norte', 'ÚNICA', 'b-06', '  ', '', 'zzz', 'deumex'];
  const q = az.prob() < 0.4 ? az.de(palabras) : '';
  const orden: OrdenTraspaso | undefined = az.prob() < 0.7 ? { col: az.de(COLUMNAS_TRASPASO), dir: az.de(['asc', 'desc'] as const) } : undefined;
  return { sel, q, orden, opciones };
}

describe('paridad web ⇄ servidor (filtros, búsqueda, orden y totales)', () => {
  it('las columnas de la web son exactamente la lista blanca del servidor, en el mismo orden', () => {
    expect([...COLUMNAS_WEB]).toEqual([...COLUMNAS_TRASPASO]);
  });

  it('500 combinaciones al azar: la tabla de la web y el archivo del servidor listan las MISMAS filas, en el mismo orden, con los mismos totales', () => {
    const az = crearAzar(20261126);
    let conFiltros = 0;
    let conOrden = 0;
    for (let i = 0; i < 500; i++) {
      const filas = generarFilas(az, 1 + az.entero(60));
      const { sel, q, orden, opciones } = estadoAleatorio(az, filas);

      // Web: filtra en memoria, luego ordena con `useSort`.
      const web = ordenarComoUseSort(filtrarFilas(filas, sel, q), orden?.col ?? null, orden?.dir ?? 'asc');
      // Servidor: recibe SOLO el estado de filtros (columnas con selección parcial), la búsqueda y el orden.
      const filtrosParaServidor = filtrosActivos(sel, opciones);
      const srv = aplicarFiltros(filas, filtrosParaServidor, q, orden);

      expect(srv.map((f) => f.id)).toEqual(web.map((f) => f.id));
      expect(totalesPorDivisa(srv)).toEqual(totalesDe(web));
      if (Object.keys(filtrosParaServidor).length > 0 || q.trim() !== '') conFiltros++;
      if (orden) conOrden++;
    }
    // La prueba ejercitó de verdad filtros y orden (no solo el caso «sin nada»).
    expect(conFiltros).toBeGreaterThan(200);
    expect(conOrden).toBeGreaterThan(250);
  });

  it('«Seleccionar todos» en una columna no se manda al servidor y da lo mismo que no filtrar', () => {
    const az = crearAzar(7);
    const filas = generarFilas(az, 30);
    const opciones = opcionesDe(filas);
    const sel = seleccionVacia();
    sel.estado = new Set(opciones.estado);
    sel.monto = new Set(opciones.monto);
    expect(filtrosActivos(sel, opciones)).toEqual({});
    expect(filtrarFilas(filas, sel, '').map((f) => f.id)).toEqual(filas.map((f) => f.id));
  });

  it('los textos del menú de filtros son los que entiende el servidor (cada opción selecciona filas)', () => {
    const az = crearAzar(99);
    const filas = generarFilas(az, 80);
    const opciones = opcionesDe(filas);
    for (const c of COLUMNAS_TRASPASO) {
      for (const valor of opciones[c]) {
        const sel = seleccionVacia();
        sel[c] = new Set([valor]);
        const esperado = filtrarFilas(filas, sel, '').map((f) => f.id);
        expect(esperado.length).toBeGreaterThan(0);
        expect(aplicarFiltros(filas, { [c]: [valor] }).map((f) => f.id)).toEqual(esperado);
      }
    }
  });
});
