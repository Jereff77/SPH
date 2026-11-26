import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fallaBd } from '../../common/utils/db-error.js';
import { SupabaseService } from '../../common/supabase/supabase.service.js';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';
import { fmtFechaCorta, num } from './deposito.util.js';
import {
  CONTENT_TYPE_PDF,
  CONTENT_TYPE_XLSX,
  generarPdf,
  generarXlsx,
  type LogoPdf,
} from './reporte-traspasos.export.js';
import {
  aFechaHoraMexico,
  aplicarFiltros,
  describirFiltros,
  enriquecerFila,
  fmtFechaHora,
  ordenarPorDefecto,
  totalesPorDivisa,
  type ExportarTraspasosQuery,
  type TotalesTraspasos,
  type TraspasoReporteBase,
  type TraspasoReporteRow,
} from './reporte-traspasos.filtros.js';
import { TraspasosDepositoService, type PlanEtiqueta } from './traspasos-deposito.service.js';

/** Respuesta de `GET reportes/traspasos-deposito`: todas las filas (sin filtros) y los totales de todas. */
export interface ReporteTraspasos {
  filas: TraspasoReporteRow[];
  totales: TotalesTraspasos;
}

export interface ArchivoExportado {
  buffer: Buffer;
  /** `traspasos-deposito_AAAA-MM-DD.xlsx|pdf` (fecha de hoy en México). */
  nombre: string;
  contentType: string;
}

/** Máximo de traspasos que entran en un archivo; más que eso → 400 con instrucción de acotar con filtros. */
export const MAX_FILAS_EXPORTACION = 5000;
/**
 * Máximo para PDF. Armar el PDF es CPU síncrona que bloquea el hilo del servidor (medido el 2026-11-26: 5,000 filas = 3.9 s y 13 MB;
 * el Excel de 5,000 filas tarda 0.7 s). Con 1,000 filas el PDF ronda 0.8 s; para más, se pide Excel o se acotan los filtros.
 */
export const MAX_FILAS_PDF = 1000;
/** Tope defensivo de lectura de la tabla (hoy tiene decenas de filas; esto solo evita una lectura sin fin). */
const MAX_FILAS_LECTURA = 20_000;
const TAM_PAGINA = 1000;
/** Ids por consulta `in(...)`: acota el largo de la URL de PostgREST. */
const TAM_LOTE_IN = 150;
const MSG_GENERICO = 'No se pudo completar la operación. Inténtalo de nuevo.';
/** Logo del PDF: se descarta si tarda o pesa de más (el PDF sale igual, sin logo). */
const LOGO_TIMEOUT_MS = 5000;
const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const MAX_COMENTARIO_ACTIVIDAD = 900;

const COLS_TRASPASO =
  'id, seq, idArrePdpOrigen, idArrePdpDestino, idArrendador, moneda, monto, marcoPagada, fecTraspaso, nota, estado, uid, fc, revertidoPor, fecReversion, motivoReversion';

interface FilaTraspasoBd {
  id: string;
  idArrePdpOrigen: string;
  idArrePdpDestino: string;
  idArrendador: string | null;
  moneda: string;
  monto: number | string;
  marcoPagada: boolean | null;
  fecTraspaso: string;
  nota: string | null;
  estado: string;
  uid: string;
  fc: string;
  revertidoPor: string | null;
  fecReversion: string | null;
  motivoReversion: string | null;
}

interface InversionistaBd {
  idInversionista: string;
  nombre: string | null;
  apellido1: string | null;
  apellido2: string | null;
  razonsocial: string | null;
}

const lotes = <T>(items: T[], tam = TAM_LOTE_IN): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += tam) out.push(items.slice(i, i + tam));
  return out;
};

const nombreInversionista = (i: InversionistaBd): string =>
  i.razonsocial?.trim()
    ? i.razonsocial.trim()
    : [i.nombre, i.apellido1, i.apellido2].filter(Boolean).join(' ').trim();

/** «Nave 12 · Acupark II». */
const textoContrato = (e: PlanEtiqueta | undefined): string => {
  const partes = [e?.nave ? `Nave ${e.nave}` : null, e?.parque ?? null].filter(
    (x): x is string => !!x,
  );
  return partes.length > 0 ? partes.join(' · ') : 'Contrato no identificado';
};

/** «01/12/2023 – 30/11/2026» (vacío si el contrato no tiene fechas). */
const textoVigencia = (e: PlanEtiqueta | undefined): string =>
  e && (e.fecInicio || e.fecFin) ? `${fmtFechaCorta(e.fecInicio)} – ${fmtFechaCorta(e.fecFin)}` : '';

/** Hoy en México, `aaaa-mm-dd`. */
const hoyMexico = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

/**
 * Arrendatarios › Reportes › «Traspasos de depósito» (SOLO LECTURA). Una fila por traspaso de
 * `arre_traspasos_deposito`, con arrendatario, contratos de origen y destino (nave · parque · vigencia)
 * y nombres de quien registró/revirtió. Consultas por lote (sin N+1) y exportación a Excel/PDF armada
 * AQUÍ, volviendo a consultar y filtrando: el cliente solo manda el estado de sus filtros.
 *
 * Permisos (en el controlador): ver = clave 20; exportar = clave 20 o 25 (acuerdo con Jereff, 2026-11-25).
 */
@Injectable()
export class ReporteTraspasosService {
  private readonly logger = new Logger(ReporteTraspasosService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly traspasos: TraspasosDepositoService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  private falla(contexto: string, error: unknown): never {
    return fallaBd(this.logger, contexto, error, MSG_GENERICO, 'ERROR_INTERNO');
  }

  /** `arre_traspasos_deposito` aún no está en @erp/types: cliente sin tipar, localizado aquí. */
  private tabla() {
    return (this.supabase.admin as unknown as SupabaseClient).from('arre_traspasos_deposito');
  }

  /** Todos los traspasos, por páginas, de la `seq` más antigua a la más reciente. */
  private async leerTraspasos(): Promise<FilaTraspasoBd[]> {
    const out: FilaTraspasoBd[] = [];
    for (let desde = 0; desde < MAX_FILAS_LECTURA; desde += TAM_PAGINA) {
      const { data, error } = await this.tabla()
        .select(COLS_TRASPASO)
        .order('seq', { ascending: true })
        .range(desde, desde + TAM_PAGINA - 1);
      if (error) this.falla('reporte-traspasos.leer', error);
      const pagina = (data ?? []) as unknown as FilaTraspasoBd[];
      out.push(...pagina);
      if (pagina.length < TAM_PAGINA) return out;
    }
    this.logger.warn(`reporte-traspasos: se alcanzó el tope de lectura (${MAX_FILAS_LECTURA} filas).`);
    return out;
  }

  private async inversionistasDe(ids: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const unicos = [...new Set(ids.filter(Boolean))];
    await Promise.all(
      lotes(unicos).map(async (lote) => {
        const { data, error } = await this.supabase.admin
          .from('inversionista')
          .select('idInversionista, nombre, apellido1, apellido2, razonsocial')
          .in('idInversionista', lote);
        if (error) this.falla('reporte-traspasos.arrendatarios', error);
        for (const i of (data ?? []) as InversionistaBd[]) out.set(i.idInversionista, nombreInversionista(i));
      }),
    );
    return out;
  }

  private async etiquetasDe(ids: string[]): Promise<Map<string, PlanEtiqueta>> {
    const out = new Map<string, PlanEtiqueta>();
    const unicos = [...new Set(ids.filter(Boolean))];
    const partes = await Promise.all(lotes(unicos).map((l) => this.traspasos.etiquetasDePlanes(l)));
    for (const m of partes) for (const [k, v] of m) out.set(k, v);
    return out;
  }

  private async nombresDe(uids: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const unicos = [...new Set(uids.filter(Boolean))];
    const partes = await Promise.all(lotes(unicos).map((l) => this.traspasos.nombresDe(l)));
    for (const m of partes) for (const [k, v] of m) out.set(k, v);
    return out;
  }

  /** `GET reportes/traspasos-deposito`: todas las filas (más reciente primero) y los totales por divisa. */
  async listar(): Promise<ReporteTraspasos> {
    const traspasos = await this.leerTraspasos();
    if (traspasos.length === 0) return { filas: [], totales: totalesPorDivisa([]) };

    // Una consulta (por lote) a cada tabla de apoyo: arrendatarios, contratos (nave/parque/vigencia) y usuarios.
    const [arrendatarios, etiquetas, nombres] = await Promise.all([
      this.inversionistasDe(traspasos.map((t) => t.idArrendador ?? '')),
      this.etiquetasDe(traspasos.flatMap((t) => [t.idArrePdpOrigen, t.idArrePdpDestino])),
      this.nombresDe(traspasos.flatMap((t) => [t.uid, t.revertidoPor ?? ''])),
    ]);

    const filas = traspasos.map((t): TraspasoReporteRow => {
      const revertido = t.estado === 'revertido';
      const base: TraspasoReporteBase = {
        id: String(t.id),
        fecTraspaso: String(t.fecTraspaso ?? '').slice(0, 10),
        arrendatario: (t.idArrendador && arrendatarios.get(t.idArrendador)) || '—',
        contratoOrigen: textoContrato(etiquetas.get(t.idArrePdpOrigen)),
        vigenciaOrigen: textoVigencia(etiquetas.get(t.idArrePdpOrigen)),
        contratoDestino: textoContrato(etiquetas.get(t.idArrePdpDestino)),
        vigenciaDestino: textoVigencia(etiquetas.get(t.idArrePdpDestino)),
        monto: num(t.monto),
        moneda: String(t.moneda ?? ''),
        dejoEnCero: t.marcoPagada === true,
        estado: revertido ? 'revertido' : 'aplicado',
        nota: String(t.nota ?? ''),
        registradoPor: nombres.get(t.uid) ?? '—',
        fechaRegistro: aFechaHoraMexico(t.fc) ?? '',
        revertidoPor: revertido ? ((t.revertidoPor && nombres.get(t.revertidoPor)) || '—') : null,
        fechaReversion: revertido ? aFechaHoraMexico(t.fecReversion) : null,
        motivoReversion: revertido ? (t.motivoReversion ?? '') : null,
      };
      return enriquecerFila(base);
    });

    const ordenadas = ordenarPorDefecto(filas);
    return { filas: ordenadas, totales: totalesPorDivisa(ordenadas) };
  }

  /**
   * `GET reportes/traspasos-deposito/exportar`: vuelve a consultar todo, aplica el mismo estado de filtros
   * que muestra la tabla y arma el archivo (Excel o PDF) con filtros activos y totales por divisa impresos.
   * Deja rastro en la bitácora `actividad` (quién, cuándo, formato, filtros, nº de filas).
   */
  async exportar(q: ExportarTraspasosQuery, actorUid: string): Promise<ArchivoExportado> {
    const { filas } = await this.listar();
    const filtradas = aplicarFiltros(filas, q.filtros, q.q, q.orden);
    if (filtradas.length > MAX_FILAS_EXPORTACION)
      throw new BadRequestException(
        `El reporte tiene ${filtradas.length.toLocaleString('es-MX')} traspasos y el máximo para exportar es ${MAX_FILAS_EXPORTACION.toLocaleString('es-MX')}. Acota el reporte con filtros o con la búsqueda e inténtalo de nuevo.`,
      );
    if (q.formato === 'pdf' && filtradas.length > MAX_FILAS_PDF)
      throw new BadRequestException(
        `El reporte tiene ${filtradas.length.toLocaleString('es-MX')} traspasos y el PDF admite como máximo ${MAX_FILAS_PDF.toLocaleString('es-MX')}. Descárgalo en Excel o acota el reporte con filtros o con la búsqueda.`,
      );

    const filtrosTexto = describirFiltros(q.filtros, q.q);
    const datos = {
      filas: filtradas,
      totales: totalesPorDivisa(filtradas),
      filtrosTexto,
      generado: fmtFechaHora(aFechaHoraMexico(new Date().toISOString())),
    };

    const archivo: ArchivoExportado =
      q.formato === 'xlsx'
        ? {
            buffer: await generarXlsx(datos),
            nombre: `traspasos-deposito_${hoyMexico()}.xlsx`,
            contentType: CONTENT_TYPE_XLSX,
          }
        : {
            buffer: generarPdf({ ...datos, logo: await this.logoPdf() }),
            nombre: `traspasos-deposito_${hoyMexico()}.pdf`,
            contentType: CONTENT_TYPE_PDF,
          };

    await this.registrarExportacion(actorUid, q, filtradas.length, filtrosTexto);
    return archivo;
  }

  /**
   * Rastro de la exportación en la bitácora de actividad que ya usa el módulo (`actividad`, entorno 3 =
   * web/servidor; mismo patrón que `TraspasosDepositoService.registrarActividad`). Si el registro falla, la
   * descarga no se corta, pero el detalle queda en el log del servidor.
   */
  private async registrarExportacion(
    actorUid: string,
    q: ExportarTraspasosQuery,
    nFilas: number,
    filtrosTexto: string,
  ): Promise<void> {
    const comentario = `Exportó el reporte de traspasos de depósito a ${q.formato === 'xlsx' ? 'Excel' : 'PDF'} (${nFilas} ${nFilas === 1 ? 'traspaso' : 'traspasos'}). Filtros: ${filtrosTexto}`.slice(
      0,
      MAX_COMENTARIO_ACTIVIDAD,
    );
    try {
      const { error } = await this.supabase.comoActor(actorUid).from('actividad').insert({
        uid: actorUid,
        entorno: 3,
        logeado: true,
        pantalla: 'Arrendatarios',
        widget: 'Button',
        nomwidget: 'ExportarReporteTraspasos',
        comentario,
        version: 'erp-v2',
      });
      if (error) throw new Error(error.message);
    } catch (e) {
      this.logger.warn(
        `No se pudo registrar la exportación en actividad (uid=${actorUid}, formato=${q.formato}, filas=${nFilas}, filtros="${filtrosTexto}"): ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  /** Logo claro de la plataforma para el PDF (solo PNG/JPEG); cualquier falla → sin logo. */
  private async logoPdf(): Promise<LogoPdf | null> {
    try {
      const { claro } = await this.configuracion.obtenerLogos();
      if (!claro.url || !/^https:\/\//i.test(claro.url)) return null;
      const res = await fetch(claro.url, { signal: AbortSignal.timeout(LOGO_TIMEOUT_MS) });
      if (!res.ok) return null;
      const tipo = res.headers.get('content-type') ?? '';
      const formato = /png/i.test(tipo) ? 'PNG' : /jpe?g/i.test(tipo) ? 'JPEG' : null;
      if (!formato) return null;
      const datos = new Uint8Array(await res.arrayBuffer());
      if (datos.byteLength === 0 || datos.byteLength > LOGO_MAX_BYTES) return null;
      return { datos, formato };
    } catch {
      return null;
    }
  }
}
