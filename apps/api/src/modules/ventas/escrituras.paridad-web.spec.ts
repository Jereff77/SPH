import {
  ACCESORES_ORDEN,
  COLUMNAS as COLUMNAS_WEB,
  filtrarFilas,
  filtrosActivos,
  opcionesDe,
  porParqueNave as porParqueNaveWeb,
  seleccionVacia,
  totalesDe,
  valorFiltro as valorFiltroWeb,
  type ColumnaEscritura,
} from '../../../../web/src/features/ventas/escrituras-filtros.util';
import type { EscrituraRow } from '../../../../web/src/features/ventas/ventas.api';
import {
  aplicarFiltros,
  COLUMNAS_ESCRITURA,
  totalesEscrituras,
  valorFiltro,
  type OrdenEscritura,
} from './escrituras.filtros.js';

/**
 * PARIDAD web ⇄ servidor. La pantalla Escrituras filtra/ordena/cuenta en memoria con
 * `apps/web/src/features/ventas/escrituras-filtros.util.ts`; el archivo que exporta el servidor usa
 * `aplicarFiltros`/`totalesEscrituras`. Si dejaran de coincidir, el Excel/PDF no sería «lo que se ve en
 * pantalla». Se comparan ambas implementaciones con cientos de combinaciones al azar (semilla fija).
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

const PARQUES = ['Acupark II', 'Actitek', 'Parque Norte', 'ÁGUILA Industrial', 'Ñandú Park', null];
const NAVES = ['1', '2', '3', '7', '10', '12', '21', 'B-04', 'B-10', 'B-2', null];
const INVERSIONISTAS = ['UNO SA', 'DOS SA', 'Plásticos del Bajío', 'Ñandú Industrial', 'ÁGUILA Textil', 'Maria Lopez', null, null];
const FECHAS = ['2026-12-01', '2026-05-12', '2026-01-03', '2025-12-31', '2026-05-12', null, null];

function generarFilas(az: ReturnType<typeof crearAzar>, n: number): EscrituraRow[] {
  return Array.from({ length: n }, (_, i) => {
    const fecha = az.de(FECHAS);
    return {
      idPdp: null,
      idPropiedad: null,
      idNave: `N${String(i).padStart(4, '0')}`,
      idInversionista: null,
      parque: az.de(PARQUES),
      numNave: az.de(NAVES),
      inversionista: az.de(INVERSIONISTAS),
      tienePlan: az.prob() < 0.6,
      escriturada: fecha != null && az.prob() < 0.6,
      fechaEscrituracion: fecha,
    };
  });
}

/**
 * Orden de la tabla de la web: COPIA literal del cuerpo de `useSort` (`apps/web/src/components/tabla/useSort.ts`),
 * con el desempate parque → nave; es un hook de React y no se puede importar aquí. Sin clave, conserva el orden recibido.
 */
function ordenarComoUseSort(items: EscrituraRow[], key: ColumnaEscritura | null, dir: 'asc' | 'desc'): EscrituraRow[] {
  const acc = key ? ACCESORES_ORDEN[key] : undefined;
  if (!acc) return items;
  const copia = [...items];
  copia.sort((a, b) => {
    const va = acc(a);
    const vb = acc(b);
    if (va == null && vb == null) return porParqueNaveWeb(a, b);
    if (va == null) return 1;
    if (vb == null) return -1;
    let cmp: number;
    if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
    else cmp = String(va).localeCompare(String(vb), 'es', { numeric: true });
    if (cmp === 0) return porParqueNaveWeb(a, b);
    return dir === 'asc' ? cmp : -cmp;
  });
  return copia;
}

/** Estado que produce la web: selecciones por columna + búsqueda + orden (siempre hay una columna de orden activa). */
function estadoAleatorio(az: ReturnType<typeof crearAzar>, filas: EscrituraRow[]) {
  const opciones = opcionesDe(filas);
  const sel = seleccionVacia();
  for (const c of COLUMNAS_WEB) {
    const r = az.prob();
    if (r < 0.3) {
      // Selección parcial (1..n valores)…
      const ops = opciones[c];
      const k = Math.max(1, az.entero(Math.max(ops.length, 1)));
      sel[c] = new Set(Array.from({ length: k }, () => az.de(ops)));
    } else if (r < 0.35) {
      // …o «Seleccionar todos» (equivale a no filtrar).
      sel[c] = new Set(opciones[c]);
    }
  }
  const palabras = ['acupark', 'ACTITEK', 'águila', 'AGUILA', 'ñandú', 'nandu', 'sa', '1', 'b-0', '  ', '', 'zzz', 'maria', 'plásticos'];
  const q = az.prob() < 0.4 ? az.de(palabras) : '';
  // La pantalla arranca con `parque asc` y el usuario puede cambiar de columna/dirección; nunca queda sin orden.
  const orden: OrdenEscritura = az.prob() < 0.25
    ? { col: 'parque', dir: 'asc' }
    : { col: az.de(COLUMNAS_ESCRITURA), dir: az.de(['asc', 'desc'] as const) };
  return { sel, q, orden, opciones };
}

describe('paridad web ⇄ servidor (filtros, búsqueda, orden y totales de Escrituras)', () => {
  it('las columnas de la web son exactamente la lista blanca del servidor, en el mismo orden', () => {
    expect([...COLUMNAS_WEB]).toEqual([...COLUMNAS_ESCRITURA]);
  });

  it('el texto de filtro de cada columna es idéntico en web y servidor', () => {
    const az = crearAzar(11);
    for (const f of generarFilas(az, 200)) expect(valorFiltroWeb(f)).toEqual(valorFiltro(f));
  });

  it('500 combinaciones al azar: la tabla de la web y el archivo del servidor listan las MISMAS filas, en el mismo orden, con los mismos totales', () => {
    const az = crearAzar(20261216);
    let conFiltros = 0;
    let conBusqueda = 0;
    const columnasOrden = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const filas = generarFilas(az, 1 + az.entero(60));
      const { sel, q, orden, opciones } = estadoAleatorio(az, filas);

      // Web: filtra en memoria, luego ordena con `useSort`.
      const web = ordenarComoUseSort(filtrarFilas(filas, sel, q), orden.col, orden.dir);
      // Servidor: recibe SOLO el estado (columnas con selección parcial), la búsqueda y el orden.
      const filtrosParaServidor = filtrosActivos(sel, opciones);
      const srv = aplicarFiltros(filas, filtrosParaServidor, q, orden);

      expect(srv.map((f) => f.idNave)).toEqual(web.map((f) => f.idNave));
      expect(totalesEscrituras(srv)).toEqual(totalesDe(web));
      if (Object.keys(filtrosParaServidor).length > 0) conFiltros++;
      if (q.trim() !== '') conBusqueda++;
      columnasOrden.add(`${orden.col}:${orden.dir}`);
    }
    // La prueba ejercitó de verdad filtros, búsqueda y los distintos órdenes (no solo el caso «sin nada»).
    expect(conFiltros).toBeGreaterThan(150);
    expect(conBusqueda).toBeGreaterThan(120);
    expect(columnasOrden.size).toBeGreaterThanOrEqual(9);
  });

  it('sin orden el servidor usa el orden por defecto de la pantalla (parque → nave numérico)', () => {
    const az = crearAzar(5);
    for (let i = 0; i < 100; i++) {
      const filas = generarFilas(az, 1 + az.entero(40));
      const web = [...filas].sort(porParqueNaveWeb).map((f) => f.idNave);
      expect(aplicarFiltros(filas).map((f) => f.idNave)).toEqual(web);
    }
  });

  it('«Seleccionar todos» en una columna no se manda al servidor y da lo mismo que no filtrar (incluye filas con valor vacío)', () => {
    const az = crearAzar(7);
    const filas = generarFilas(az, 60);
    const opciones = opcionesDe(filas);
    expect(opciones.inversionista).toContain(''); // hay naves sin inversionista: el menú lo lista
    const sel = seleccionVacia();
    for (const c of COLUMNAS_WEB) sel[c] = new Set(opciones[c]);
    expect(filtrosActivos(sel, opciones)).toEqual({});
    expect(filtrarFilas(filas, sel, '').map((f) => f.idNave)).toEqual(filas.map((f) => f.idNave));
  });

  it('los textos del menú de filtros son los que entiende el servidor (cada opción selecciona las mismas filas)', () => {
    const az = crearAzar(99);
    const filas = generarFilas(az, 120);
    const opciones = opcionesDe(filas);
    for (const c of COLUMNAS_ESCRITURA) {
      expect(opciones[c].length).toBeGreaterThan(0);
      for (const valor of opciones[c]) {
        const sel = seleccionVacia();
        sel[c] = new Set([valor]);
        // La web conserva el orden recibido (el orden lo aplica `useSort`); el servidor ordena: se compara el conjunto.
        const esperado = filtrarFilas(filas, sel, '').map((f) => f.idNave).sort();
        expect(esperado.length).toBeGreaterThan(0);
        expect(aplicarFiltros(filas, { [c]: [valor] }).map((f) => f.idNave).sort()).toEqual(esperado);
      }
    }
  });
});
