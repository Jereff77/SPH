import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ventasApi, type EscrituraRow } from './ventas.api';
import { ApiRequestError } from '@/lib/api';
import { useSort, type Accessors } from '@/components/tabla/useSort';
import { SortableTh, THEAD_STICKY, THEAD_TR } from '@/components/tabla/SortableTh';
import { FiltroColumnaOpciones } from '@/components/tabla/FiltroColumnaOpciones';
import { InputFecha } from '@/components/InputFecha';
import { useAuth } from '@/features/auth/useAuth';
import { descargar } from '@/features/arrendatarios/csv-export';
import {
  ACCESORES_ORDEN,
  estatusLabel,
  filtrarFilas,
  filtrosActivos,
  opcionesDe,
  porParqueNave,
  seleccionVacia,
  totalesDe,
  type ColumnaEscritura,
  type Seleccion,
} from './escrituras-filtros.util';

/** Hoy en México, `aaaa-mm-dd` (nombre del archivo que se descarga; el servidor lo sugiere igual). */
const hoyMexico = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

/** Etiqueta gris junto a la nave que aún no tiene plan de pagos (informativa: la escrituración se captura igual). */
function EtiquetaSinPlan() {
  return (
    <span
      title="Esta nave todavía no tiene plan de pagos."
      className="ml-2 inline-flex items-center rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500"
    >
      Sin plan
    </span>
  );
}

/** Interruptor de estatus Escriturada / Pendiente. */
function SwitchEstatus({
  escriturada,
  onToggle,
  disabled,
}: {
  escriturada: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      role="switch"
      aria-checked={escriturada}
      title={`Marcar como ${escriturada ? 'Pendiente' : 'Escriturada'}`}
      className="inline-flex items-center gap-2 disabled:opacity-50"
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition ${
          escriturada ? 'bg-[#1a7f4b]' : 'bg-gray-300'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
            escriturada ? 'left-[18px]' : 'left-0.5'
          }`}
        />
      </span>
      <span className={`text-xs font-medium ${escriturada ? 'text-[#1a7f4b]' : 'text-gray-500'}`}>
        {estatusLabel(escriturada)}
      </span>
    </button>
  );
}

/** Tarjeta de resumen. */
function Tarjeta({
  titulo,
  valor,
  color,
  detalle,
  children,
}: {
  titulo: string;
  valor: number;
  color: string;
  detalle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border bg-white p-4 shadow-sm">
      <div className="text-sm font-medium text-gray-500">{titulo}</div>
      <div className={`mt-1 text-3xl font-bold tracking-tight ${color}`}>{valor}</div>
      {detalle && <div className="mt-1 text-xs text-gray-500">{detalle}</div>}
      {children}
    </div>
  );
}

const pct = (parte: number, total: number): number =>
  total === 0 ? 0 : Math.round((parte / total) * 100);

/**
 * Ventas → Escrituras (clave 630). Seguimiento de la escrituración por nave: lista
 * **todas las naves** (excepto las del parque de Tickets), tengan o no plan de pagos.
 * Cada una permite marcar el **estatus** (switch Escriturada/Pendiente) y capturar la
 * **fecha de escrituración** (obligatoria para marcar Escriturada). Las tarjetas cuentan
 * todas las naves; las que no tienen plan llevan una etiqueta «Sin plan» informativa.
 */
export function EscriturasPage() {
  const queryClient = useQueryClient();
  const { tienePermiso } = useAuth();
  // Exportar: clave 630 (ver la pantalla) o 631 (exportar); cualquiera basta (soporte ve todo).
  const puedeExportar = tienePermiso(630) || tienePermiso(631);
  const [busca, setBusca] = useState('');
  const [sel, setSel] = useState<Seleccion>(seleccionVacia);
  const [error, setError] = useState<string | null>(null);
  const [generando, setGenerando] = useState<'xlsx' | 'pdf' | null>(null);
  // Se incrementa para restablecer los campos de fecha cuando un cambio se rechaza.
  const [reinicio, setReinicio] = useState(0);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['ventas-escrituras'],
    queryFn: () => ventasApi.escrituras(),
  });
  const filas = useMemo(() => data?.filas ?? [], [data]);

  const onErr = (e: unknown) => {
    setError(e instanceof ApiRequestError ? e.message : 'No se pudo guardar el cambio.');
    setReinicio((n) => n + 1);
  };
  const onOk = () => {
    setError(null);
    void queryClient.invalidateQueries({ queryKey: ['ventas-escrituras'] });
  };

  const mFecha = useMutation({
    mutationFn: ({ id, fecha }: { id: string; fecha: string | null }) =>
      ventasApi.actualizarFechaEscrituracion(id, fecha),
    onSuccess: onOk,
    onError: onErr,
  });
  const mEstatus = useMutation({
    mutationFn: ({ id, escriturada }: { id: string; escriturada: boolean }) =>
      ventasApi.actualizarEstatusEscritura(id, escriturada),
    onSuccess: onOk,
    onError: onErr,
  });
  const guardando = mFecha.isPending || mEstatus.isPending;

  // Opciones distintas para los filtros de columna (multi-selección — regla 7c).
  const opciones = useMemo(() => opcionesDe(filas), [filas]);
  const cambiarSel = (c: ColumnaEscritura) => (s: Set<string>) => setSel((prev) => ({ ...prev, [c]: s }));

  // Buscador global (parque / nave / inversionista) + filtros de columna: lógica pura compartida con el servidor.
  const filtradas = useMemo(() => filtrarFilas(filas, sel, busca), [filas, sel, busca]);

  const { ordenados, sortKey, dir, toggle } = useSort<EscrituraRow>(
    filtradas,
    ACCESORES_ORDEN as Accessors<EscrituraRow>,
    { key: 'parque', dir: 'asc' },
    porParqueNave,
  );

  // Las tarjetas se adaptan a los filtros: cuentan lo que se ve.
  // «Escrituradas» y «Faltan» cuentan todas las naves, tengan plan de pagos o no.
  const { escrituradas, pendientes, sinPlan } = useMemo(() => totalesDe(filtradas), [filtradas]);
  const conPlan = filtradas.length - sinPlan;
  const avance = pct(escrituradas, filtradas.length);

  function alternarEstatus(f: EscrituraRow) {
    if (guardando) return;
    if (!f.escriturada && !f.fechaEscrituracion) {
      setError(
        `Captura primero la fecha de escrituración de la nave ${f.numNave ?? ''} para marcarla como Escriturada.`,
      );
      return;
    }
    setError(null);
    mEstatus.mutate({ id: f.idNave, escriturada: !f.escriturada });
  }

  function cambiarFecha(f: EscrituraRow, iso: string) {
    if (guardando) return;
    const nueva = iso || null;
    if (nueva === (f.fechaEscrituracion ?? null)) return;
    if (!nueva && f.escriturada) {
      setError('Una nave Escriturada necesita fecha. Cámbiala a Pendiente para quitarla.');
      setReinicio((n) => n + 1);
      return;
    }
    setError(null);
    mFecha.mutate({ id: f.idNave, fecha: nueva });
  }

  // Exporta lo que se ve. ⛔ El archivo lo arma el SERVIDOR: aquí solo se manda el ESTADO de filtros
  // (columnas con selección parcial, búsqueda y orden); el servidor vuelve a consultar y filtrar.
  async function exportar(formato: 'xlsx' | 'pdf') {
    setGenerando(formato);
    setError(null);
    try {
      const blob = await ventasApi.exportarEscrituras({
        formato,
        filtros: filtrosActivos(sel, opciones),
        q: busca,
        ...(sortKey ? { orden: { col: sortKey as ColumnaEscritura, dir } } : {}),
      });
      descargar(`escrituras_${hoyMexico()}.${formato}`, blob);
    } catch (e) {
      setError(
        e instanceof ApiRequestError && e.message
          ? e.message
          : 'No se pudo generar el archivo. Inténtalo de nuevo.',
      );
    } finally {
      setGenerando(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-800">Escrituras</h1>
          <p className="text-sm text-gray-500">
            Todas las naves · seguimiento de escrituración
          </p>
        </div>
        {puedeExportar && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { void exportar('xlsx'); }}
              disabled={generando !== null || ordenados.length === 0}
              title="Exportar lo que se ve a Excel"
              className="rounded-lg bg-[#1a7f4b] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {generando === 'xlsx' ? 'Generando…' : 'Exportar Excel'}
            </button>
            <button
              type="button"
              onClick={() => { void exportar('pdf'); }}
              disabled={generando !== null || ordenados.length === 0}
              title="Exportar lo que se ve a PDF"
              className="rounded-lg bg-[#1a7f4b] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {generando === 'pdf' ? 'Generando…' : 'Exportar PDF'}
            </button>
          </div>
        )}
      </div>

      {/* Resumen por estatus, adaptado a los filtros. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tarjeta
          titulo="Total de naves"
          valor={filtradas.length}
          color="text-[#1f2a4d]"
          detalle={`${conPlan} con plan de pagos`}
        />
        <Tarjeta
          titulo="Sin plan de pagos"
          valor={sinPlan}
          color="text-[#3f5b87]"
          detalle={`${pct(sinPlan, filtradas.length)} % de las naves`}
        />
        <Tarjeta
          titulo="Escrituradas"
          valor={escrituradas}
          color="text-[#1a7f4b]"
          detalle={
            filtradas.length === 0 ? 'Sin naves' : `${avance} % de avance (de ${filtradas.length} naves)`
          }
        />
        <Tarjeta
          titulo="Faltan por escriturar"
          valor={pendientes}
          color="text-amber-600"
          detalle={`${filtradas.length === 0 ? 0 : 100 - avance} % pendiente`}
        >
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
            <div className="h-full rounded-full bg-[#1a7f4b]" style={{ width: `${avance}%` }} />
          </div>
        </Tarjeta>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por parque, nave o inversionista…"
          className="w-full max-w-sm rounded-lg border px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-[#3f5b87]/30"
        />
        <span className="text-sm text-gray-500">{filtradas.length} naves</span>
      </div>

      {(error || isError) && (
        <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error ?? 'No se pudieron cargar las escrituras.'}
        </div>
      )}

      <div className="max-h-[calc(100vh-22rem)] overflow-auto rounded-xl border bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-sm">
          <thead className={THEAD_STICKY}>
            <tr className={THEAD_TR}>
              <SortableTh
                campo="parque" sortKey={sortKey} dir={dir} onSort={toggle}
                filtro={<FiltroColumnaOpciones etiqueta="Parque" opciones={opciones.parque} seleccion={sel.parque} onChange={cambiarSel('parque')} />}
              >
                Parque
              </SortableTh>
              <SortableTh
                campo="nave" sortKey={sortKey} dir={dir} onSort={toggle}
                filtro={<FiltroColumnaOpciones etiqueta="Nave" opciones={opciones.nave} seleccion={sel.nave} onChange={cambiarSel('nave')} />}
              >
                Nave
              </SortableTh>
              <SortableTh
                campo="inversionista" sortKey={sortKey} dir={dir} onSort={toggle}
                filtro={<FiltroColumnaOpciones etiqueta="Inversionista" opciones={opciones.inversionista} seleccion={sel.inversionista} onChange={cambiarSel('inversionista')} />}
              >
                Inversionista
              </SortableTh>
              <SortableTh
                campo="estatus" sortKey={sortKey} dir={dir} onSort={toggle}
                filtro={<FiltroColumnaOpciones etiqueta="Estatus" opciones={opciones.estatus} seleccion={sel.estatus} onChange={cambiarSel('estatus')} />}
              >
                Estatus
              </SortableTh>
              <SortableTh
                campo="fechaEscrituracion" sortKey={sortKey} dir={dir} onSort={toggle}
                filtro={<FiltroColumnaOpciones etiqueta="Fecha de escrituración" opciones={opciones.fechaEscrituracion} seleccion={sel.fechaEscrituracion} onChange={cambiarSel('fechaEscrituracion')} />}
              >
                Fecha de escrituración
              </SortableTh>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-400">Cargando…</td>
              </tr>
            )}
            {!isLoading && ordenados.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-400">
                  Sin naves para mostrar.
                </td>
              </tr>
            )}
            {ordenados.map((f) => (
              <tr key={f.idNave} className="hover:bg-gray-50">
                <td className="px-4 py-2 text-gray-700">{f.parque ?? '—'}</td>
                <td className="px-4 py-2 font-semibold text-gray-700">
                  {f.numNave ?? '—'}
                  {!f.tienePlan && <EtiquetaSinPlan />}
                </td>
                <td className="px-4 py-2 text-gray-700">{f.inversionista ?? '—'}</td>
                <td className="px-4 py-2">
                  <SwitchEstatus
                    escriturada={f.escriturada}
                    onToggle={() => alternarEstatus(f)}
                    disabled={guardando}
                  />
                </td>
                <td className="px-4 py-2">
                  <div className="w-40">
                    <InputFecha
                      key={`${f.idNave}-${reinicio}`}
                      value={f.fechaEscrituracion ?? ''}
                      onChange={(iso) => cambiarFecha(f, iso)}
                      disabled={guardando}
                      className={`w-full rounded-md border px-2.5 py-1.5 text-sm tabular-nums outline-none focus:ring-2 focus:ring-[#3f5b87]/30 ${
                        f.fechaEscrituracion ? 'border-gray-200' : 'border-[#3f5b87]'
                      }`}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-gray-400">
        El estatus y la fecha se guardan al instante en la nave, y cada cambio queda en su bitácora.
        Para marcar una nave como Escriturada, captura primero su fecha.
      </p>
    </div>
  );
}
