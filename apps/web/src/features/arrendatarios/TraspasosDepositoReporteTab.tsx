import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiRequestError } from '@/lib/api';
import { useAuth } from '@/features/auth/useAuth';
import { Badge } from '@/components/Badge';
import { Cargando } from '@/components/ui/Cargando';
import { Tooltip } from '@/components/ui/Tooltip';
import { FiltroColumnaOpciones } from '@/components/tabla/FiltroColumnaOpciones';
import { useSort, type Accessors } from '@/components/tabla/useSort';
import { SortableTh, THEAD_STICKY, THEAD_TR } from '@/components/tabla/SortableTh';
import {
  arrendatariosApi,
  fechaCorta,
  hoyMexico,
  type ColumnaTraspaso,
  type TraspasoReporteRow,
} from './arrendatarios.api';
import { descargar } from './csv-export';
import {
  ACCESORES_ORDEN,
  filtrarFilas,
  filtrosActivos,
  fmtImporte,
  opcionesDe,
  seleccionVacia,
  totalesDe,
  type Seleccion,
} from './traspasos-reporte.util';

/** Encabezados de la tabla (el orden es el de la pantalla y el de la lista blanca del servidor). */
const COLUMNAS: Array<{
  id: ColumnaTraspaso;
  titulo: string;
  /** Título del menú de filtro de la columna. */
  filtro: string;
  align?: 'left' | 'center' | 'right';
  /** Texto del valor vacío en el menú de filtro. */
  vacio?: string;
  className?: string;
}> = [
  { id: 'fecha', titulo: 'Fecha del traspaso', filtro: 'Fecha del traspaso', className: 'min-w-[7.5rem]' },
  { id: 'arrendatario', titulo: 'Arrendatario', filtro: 'Arrendatario', className: 'min-w-[9rem]' },
  { id: 'contratoOrigen', titulo: 'Contrato de origen', filtro: 'Contrato de origen', className: 'min-w-[12rem]' },
  { id: 'contratoDestino', titulo: 'Contrato destino', filtro: 'Contrato destino', className: 'min-w-[12rem]' },
  { id: 'monto', titulo: 'Monto traspasado', filtro: 'Divisa', align: 'right', className: 'min-w-[9.5rem]' },
  {
    id: 'dejoEnCero',
    titulo: '¿Dejó el depósito nuevo en 0?',
    filtro: '¿Dejó el depósito nuevo en 0?',
    align: 'center',
    className: 'min-w-[8.5rem]',
  },
  { id: 'estado', titulo: 'Estado', filtro: 'Estado', align: 'center', className: 'min-w-[7rem]' },
  { id: 'nota', titulo: 'Nota', filtro: 'Nota', vacio: '(sin nota)', className: 'min-w-[11rem]' },
  {
    id: 'registradoPor',
    titulo: 'Registrado por · fecha y hora',
    filtro: 'Registrado por',
    className: 'min-w-[10.5rem]',
  },
  {
    id: 'revertidoPor',
    titulo: 'Revertido por · fecha y hora · motivo',
    filtro: 'Revertido por',
    vacio: '(no revertido)',
    className: 'min-w-[12rem]',
  },
];

const BOTON_EXPORTAR =
  'inline-flex items-center gap-1.5 rounded-lg border border-[#1f2a4d] px-3 py-2 text-sm font-medium text-[#1f2a4d] hover:bg-[#1f2a4d] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-[#1f2a4d]';

function IconoDocumento() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h6" />
    </svg>
  );
}

/** Chip de la divisa junto a un importe. */
function ChipDivisa({ moneda }: { moneda: string }) {
  return (
    <span className="rounded-md bg-[#e8ecf7] px-1.5 py-0.5 text-[11px] font-semibold text-[#1f2a4d]">{moneda}</span>
  );
}

function Tarjeta({
  etiqueta,
  cargando,
  children,
  pie,
}: {
  etiqueta: string;
  cargando: boolean;
  children: ReactNode;
  pie: ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-white p-3">
      <div className="text-[10px] uppercase tracking-wide text-gray-400">{etiqueta}</div>
      {cargando ? (
        <div className="mt-2 space-y-2" aria-hidden>
          <div className="h-7 w-2/3 animate-pulse rounded-md bg-gray-100" />
          <div className="h-3 w-1/3 animate-pulse rounded-md bg-gray-100" />
        </div>
      ) : (
        <>
          <div className="mt-1 flex items-center gap-2 text-2xl font-bold tabular-nums text-gray-800">{children}</div>
          <div className="mt-1">{pie}</div>
        </>
      )}
    </div>
  );
}

/**
 * Pestaña «Traspasos de depósito» de Arrendatarios › Reportes (SOLO LECTURA). Una fila por traspaso, tarjetas
 * resumen que respetan los filtros, buscador, filtros por columna estilo Excel (componente compartido), orden por
 * columna y exportación a Excel/PDF. ⛔ El archivo lo arma el SERVIDOR: aquí solo se manda el estado de filtros.
 * Ver = clave 20; exportar = clave 20 o 25 (soporte ve todo).
 */
export function TraspasosDepositoTab() {
  const { tienePermiso } = useAuth();
  const puedeExportar = tienePermiso(20) || tienePermiso(25);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['arre-rep-traspasos'],
    queryFn: () => arrendatariosApi.reporteTraspasos(),
    staleTime: 60 * 1000,
  });
  const todas = useMemo(() => data?.filas ?? [], [data]);

  const [sel, setSel] = useState<Seleccion>(seleccionVacia);
  const [busqueda, setBusqueda] = useState('');
  const [generando, setGenerando] = useState<'xlsx' | 'pdf' | null>(null);
  const [errorExportar, setErrorExportar] = useState<string | null>(null);

  const opciones = useMemo(() => opcionesDe(todas), [todas]);
  const filtradas = useMemo(() => filtrarFilas(todas, sel, busqueda), [todas, sel, busqueda]);
  const { ordenados, sortKey, dir, toggle } = useSort<TraspasoReporteRow>(
    filtradas,
    ACCESORES_ORDEN as Accessors<TraspasoReporteRow>,
    { key: 'fecha', dir: 'desc' },
  );
  // Las tarjetas respetan los filtros activos y la búsqueda.
  const totales = useMemo(() => totalesDe(filtradas), [filtradas]);
  const hayFiltros = busqueda.trim() !== '' || COLUMNAS.some((c) => sel[c.id].size > 0);

  const cambiarSel = (c: ColumnaTraspaso, s: Set<string>) => setSel((prev) => ({ ...prev, [c]: s }));
  const limpiarFiltros = () => {
    setSel(seleccionVacia());
    setBusqueda('');
  };

  async function exportar(formato: 'xlsx' | 'pdf') {
    setGenerando(formato);
    setErrorExportar(null);
    try {
      // Solo el ESTADO de filtros (columnas con selección parcial, búsqueda y orden): el servidor vuelve a consultar.
      const blob = await arrendatariosApi.exportarReporteTraspasos({
        formato,
        filtros: filtrosActivos(sel, opciones),
        q: busqueda,
        ...(sortKey ? { orden: { col: sortKey as ColumnaTraspaso, dir } } : {}),
      });
      descargar(`traspasos-deposito_${hoyMexico()}.${formato}`, blob);
    } catch (e) {
      setErrorExportar(
        e instanceof ApiRequestError && e.message
          ? e.message
          : 'No se pudo generar el archivo. Inténtalo de nuevo.',
      );
    } finally {
      setGenerando(null);
    }
  }

  const usd = totales.porDivisa.find((d) => d.moneda === 'USD')?.monto ?? 0;
  const mxn = totales.porDivisa.find((d) => d.moneda === 'MXN')?.monto ?? 0;
  const otras = totales.porDivisa.filter((d) => d.moneda !== 'MXN' && d.moneda !== 'USD');
  const sinBotones = isLoading || isError || todas.length === 0;
  const colSpan = COLUMNAS.length;

  return (
    <div className="space-y-3">
      {/* Tarjetas resumen (respetan filtros y búsqueda; el monto, solo de los traspasos aplicados) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tarjeta etiqueta="Traspasos aplicados" cargando={isLoading} pie={<Badge color="verde">Aplicado</Badge>}>
          {totales.aplicados}
        </Tarjeta>
        <Tarjeta etiqueta="Traspasos revertidos" cargando={isLoading} pie={<Badge color="gris">Revertido</Badge>}>
          {totales.revertidos}
        </Tarjeta>
        <Tarjeta
          etiqueta="Monto traspasado · MXN"
          cargando={isLoading}
          pie={<span className="text-[11px] text-gray-400">solo traspasos aplicados</span>}
        >
          {fmtImporte(mxn)}
          <ChipDivisa moneda="MXN" />
        </Tarjeta>
        <Tarjeta
          etiqueta="Monto traspasado · USD"
          cargando={isLoading}
          pie={<span className="text-[11px] text-gray-400">solo traspasos aplicados</span>}
        >
          {fmtImporte(usd)}
          <ChipDivisa moneda="USD" />
        </Tarjeta>
      </div>
      {otras.length > 0 && (
        <p className="text-xs text-gray-500">
          También hay montos en otras divisas (aplicados):{' '}
          {otras.map((d) => `${fmtImporte(d.monto)} ${d.moneda}`).join(' · ')}
        </p>
      )}

      {/* Buscador + exportación */}
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-gray-600">
          Buscar
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Arrendatario, nave, parque o nota…"
            className="mt-1 block w-72 max-w-full rounded border px-2 py-1.5 text-sm"
          />
        </label>
        {hayFiltros && (
          <button type="button" onClick={limpiarFiltros} className="pb-2 text-xs text-[#3f5b87] hover:underline">
            Limpiar filtros
          </button>
        )}
        {puedeExportar && (
          <div className="ml-auto flex gap-2">
            <Tooltip contenido="Descargar Excel (con los filtros activos)">
              <button
                type="button"
                disabled={sinBotones || filtradas.length === 0 || generando !== null}
                onClick={() => void exportar('xlsx')}
                className={BOTON_EXPORTAR}
              >
                <IconoDocumento />
                {generando === 'xlsx' ? 'Generando…' : 'Excel'}
              </button>
            </Tooltip>
            <Tooltip contenido="Descargar PDF (con los filtros activos)">
              <button
                type="button"
                disabled={sinBotones || filtradas.length === 0 || generando !== null}
                onClick={() => void exportar('pdf')}
                className={BOTON_EXPORTAR}
              >
                <IconoDocumento />
                {generando === 'pdf' ? 'Generando…' : 'PDF'}
              </button>
            </Tooltip>
          </div>
        )}
      </div>

      {errorExportar && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{errorExportar}</span>
          <button type="button" onClick={() => setErrorExportar(null)} aria-label="Cerrar aviso" className="text-red-400 hover:text-red-700">
            ✕
          </button>
        </div>
      )}

      {/* Error al cargar el reporte */}
      {isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm font-medium text-red-700">No se pudo cargar el reporte de traspasos.</p>
          <p className="mt-1 text-xs text-red-600">
            {error instanceof ApiRequestError && error.message ? error.message : 'Inténtalo de nuevo en unos segundos.'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="mt-3 rounded-lg border border-red-400 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
          >
            {isFetching ? 'Reintentando…' : 'Reintentar'}
          </button>
        </div>
      ) : (
        <div className="scrollbar-hide overflow-auto rounded-xl border bg-white" style={{ maxHeight: '60vh' }}>
          <table className="min-w-[1500px] border-collapse text-sm">
            <thead className={THEAD_STICKY}>
              <tr className={THEAD_TR}>
                {COLUMNAS.map((c) => (
                  <SortableTh
                    key={c.id}
                    campo={c.id}
                    sortKey={sortKey}
                    dir={dir}
                    onSort={toggle}
                    align={c.align}
                    className={c.className}
                    filtro={
                      <FiltroColumnaOpciones
                        etiqueta={c.filtro}
                        opciones={opciones[c.id]}
                        seleccion={sel[c.id]}
                        onChange={(s) => cambiarSel(c.id, s)}
                        placeholderVacio={c.vacio}
                      />
                    }
                  >
                    {/* El botón del encabezado centra el texto por defecto: se alinea como la columna. */}
                    <span className={c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'}>
                      {c.titulo}
                    </span>
                  </SortableTh>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {isLoading ? (
                <tr>
                  <td colSpan={colSpan}>
                    <Cargando texto="Cargando traspasos de depósito…" className="py-12" />
                  </td>
                </tr>
              ) : todas.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="px-4 py-10 text-center">
                    <p className="font-medium text-gray-600">Aún no hay traspasos de depósito</p>
                    <p className="mt-1 text-xs text-gray-400">
                      Cuando se traspase el depósito de un contrato a otro, aparecerá aquí.
                    </p>
                  </td>
                </tr>
              ) : ordenados.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="px-4 py-10 text-center text-gray-400">
                    No hay traspasos con los filtros actuales.
                  </td>
                </tr>
              ) : (
                ordenados.map((f) => <FilaTraspaso key={f.id} f={f} />)
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Un traspaso; si está revertido, la fila va atenuada. */
function FilaTraspaso({ f }: { f: TraspasoReporteRow }) {
  const revertido = f.estado === 'revertido';
  const tenue = revertido ? 'text-gray-400' : 'text-gray-700';
  const sub = 'block text-[11px] text-gray-400';
  return (
    <tr className={`align-top hover:bg-gray-50 ${tenue}`}>
      <td className="whitespace-nowrap px-4 py-2">{fechaCorta(f.fecTraspaso)}</td>
      <td className="px-4 py-2">{f.arrendatario}</td>
      <td className="px-4 py-2">
        {f.contratoOrigen}
        {f.vigenciaOrigen && <span className={sub}>{f.vigenciaOrigen}</span>}
      </td>
      <td className="px-4 py-2">
        {f.contratoDestino}
        {f.vigenciaDestino && <span className={sub}>{f.vigenciaDestino}</span>}
      </td>
      <td className="px-4 py-2 text-right">
        <span className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap tabular-nums">
          {fmtImporte(f.monto)}
          <ChipDivisa moneda={f.moneda} />
        </span>
      </td>
      <td className="px-4 py-2 text-center">
        {f.dejoEnCero ? <Badge color="azul">Sí</Badge> : <span>No</span>}
      </td>
      <td className="px-4 py-2 text-center">
        {revertido ? <Badge color="gris">Revertido</Badge> : <Badge color="verde">Aplicado</Badge>}
      </td>
      <td className="max-w-[16rem] truncate px-4 py-2" title={f.nota}>
        {f.nota || '—'}
      </td>
      <td className="px-4 py-2">
        {f.registradoPor}
        <span className={`${sub} whitespace-nowrap`}>{fechaCorta(f.fechaRegistro, true)}</span>
      </td>
      <td className="px-4 py-2">
        {revertido ? (
          <>
            {f.revertidoPor ?? '—'}
            <span className={`${sub} whitespace-nowrap`}>{fechaCorta(f.fechaReversion, true)}</span>
            {f.motivoReversion && (
              <span className={`${sub} max-w-[14rem] italic`} title={f.motivoReversion}>
                «{f.motivoReversion}»
              </span>
            )}
          </>
        ) : (
          '—'
        )}
      </td>
    </tr>
  );
}
