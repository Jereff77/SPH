import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseService } from '../../common/supabase/supabase.service.js';
import {
  CONTENT_TYPE_PDF,
  CONTENT_TYPE_XLSX,
  descargarLogoPdf,
  generadoMexico,
  hoyMexico,
  type ArchivoExportado,
} from '../../common/utils/exportacion.js';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';
import { generarPdf, generarXlsx } from './escrituras.export.js';
import {
  aplicarFiltros,
  describirFiltros,
  totalesEscrituras,
  type ExportarEscriturasQuery,
} from './escrituras.filtros.js';

type Db = ReturnType<SupabaseService['comoActor']>;

const fmtFecha = (f: string | null | undefined) => f ?? '-';

/** Tamaño de página al leer tablas completas (PostgREST corta en 1000 filas por petición). */
const PAGE = 1000;
/** Máximo de ids por consulta `.in(...)`: evita URLs enormes. */
const LOTE_IN = 150;
/** Máximo de naves que entran en un archivo; más que eso → 400 con instrucción de acotar con filtros. */
export const MAX_FILAS_EXPORTACION = 5000;
/** Máximo para PDF (armarlo es CPU síncrona que bloquea el hilo; mismo tope que el reporte de Traspasos). */
export const MAX_FILAS_PDF = 1500;
const MAX_COMENTARIO_ACTIVIDAD = 900;

const lotes = <T>(xs: T[], n: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
};

/**
 * Fila de la pantalla Escrituras: una por nave (con o sin plan de pagos). El estatus y la
 * fecha de escrituración viven en la nave (`naves.escriturada` / `naves.fechaEscrituracion`).
 */
export interface EscrituraRow {
  /** Plan de pagos activo de la nave (solo informativo); `null` si no tiene. */
  idPdp: string | null;
  idPropiedad: string | null;
  idNave: string;
  idInversionista: string | null;
  /** Parque (nomParque) — para filtrar por parque de forma independiente. */
  parque: string | null;
  /** Número de nave (numNaveNAME) — para filtrar por nave de forma independiente. */
  numNave: string | null;
  /** Razón social del inversionista (con respaldo a nombre+apellido). */
  inversionista: string | null;
  /** `false` = la nave no tiene plan de pagos (informativo: no limita la captura). */
  tienePlan: boolean;
  /** Estatus manual: `true` = Escriturada, `false` = Pendiente. */
  escriturada: boolean;
  /** Fecha de escrituración (obligatoria cuando está Escriturada). */
  fechaEscrituracion: string | null;
}

/** Respuesta del listado: todas las filas y los conteos (escrituradas/pendientes cuentan todas las naves). */
export interface EscriturasResp {
  filas: EscrituraRow[];
  /** Todas las naves mostradas (con plan + sin plan). */
  total: number;
  conPlan: number;
  sinPlan: number;
  escrituradas: number;
  pendientes: number;
}

interface PlanDb {
  idPdp: string;
  idPropiedad: string | null;
}
interface PropiedadDb {
  idPropiedad: string;
  idNave: string | null;
  idInversionista: string | null;
  status: boolean | null;
  PActual: boolean | null;
}
interface NaveDb {
  idNave: string;
  numNave: number | null;
  numNaveNAME: string | null;
  idParque: string | null;
  escriturada: boolean;
  fechaEscrituracion: string | null;
}
interface ParqueDb {
  idParque: string;
  nomParque: string | null;
}
/** Fila intermedia antes de resolver nombres. */
type FilaBase = Pick<
  EscrituraRow,
  'idPdp' | 'idPropiedad' | 'idNave' | 'idInversionista' | 'tienePlan' | 'escriturada' | 'fechaEscrituracion'
>;

const COLS_NAVE = 'idNave, numNave, numNaveNAME, idParque, escriturada, fechaEscrituracion';

/**
 * Ventas > Escrituras (clave 630). Seguimiento de la escrituración **por nave**: una fila
 * por nave (tenga o no plan de pagos), con su estatus (`naves.escriturada`) y su fecha
 * (`naves.fechaEscrituracion`), ambos editables aquí. Desde 2026-12-16 el dato vive en la
 * nave y no en el plan (`pdp.escriturada` ya no se lee ni se escribe).
 * Cálculos sin vistas (desde tablas base) y **excluyendo el parque de Tickets**
 * (regla del módulo). Toda mutación se audita con `comoActor(uid)`: el trigger
 * `trg_auditoria` de `naves` la deja en la línea de tiempo de la nave (+ bitácora `actividad`).
 */
@Injectable()
export class EscriturasService {
  private readonly logger = new Logger(EscriturasService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  async listar(): Promise<EscriturasResp> {
    const [planes, propiedades, parquesLista] = await Promise.all([
      this.leerPaginas<PlanDb>('pdp', (desde, hasta) =>
        this.supabase.admin
          .from('pdp')
          .select('idPdp, idPropiedad')
          .eq('status', true)
          .eq('esTicket', false)
          .order('idPdp', { ascending: true })
          .range(desde, hasta),
      ),
      this.leerPaginas<PropiedadDb>('propiedades', (desde, hasta) =>
        this.supabase.admin
          .from('propiedades')
          .select('idPropiedad, idNave, idInversionista, status, PActual')
          .order('idPropiedad', { ascending: true })
          .range(desde, hasta),
      ),
      // Parques que NO son de Tickets (regla del módulo).
      this.leerPaginas<ParqueDb>('parques', (desde, hasta) =>
        this.supabase.admin
          .from('parques')
          .select('idParque, nomParque')
          .eq('status', true)
          .eq('esTicket', false)
          .order('idParque', { ascending: true })
          .range(desde, hasta),
      ),
    ]);

    const parquesMap = new Map<string, string | null>(
      parquesLista.map((p) => [p.idParque, p.nomParque]),
    );

    // Naves visibles: activas, que no son de Tickets y de un parque que tampoco lo es.
    const idsParque = [...parquesMap.keys()];
    const visibles: NaveDb[] =
      idsParque.length === 0
        ? []
        : await this.leerPaginas<NaveDb>('naves', (desde, hasta) =>
            this.supabase.admin
              .from('naves')
              .select(COLS_NAVE)
              .eq('status', true)
              .eq('esTicket', false)
              .in('idParque', idsParque)
              .order('idNave', { ascending: true })
              .range(desde, hasta),
          );
    const navesMap = new Map<string, NaveDb>(visibles.map((n) => [n.idNave, n]));

    const propPorId = new Map<string, PropiedadDb>(propiedades.map((p) => [p.idPropiedad, p]));

    // Un plan activo SIEMPRE se muestra, aunque su nave no cumpla el filtro de «visibles»
    // (comportamiento previo de la pantalla): se completan sus naves y parques.
    const navesDePlanes = [
      ...new Set(
        planes
          .map((pl) => (pl.idPropiedad ? propPorId.get(pl.idPropiedad)?.idNave : null))
          .filter((x): x is string => !!x && !navesMap.has(x)),
      ),
    ];
    for (const grupo of lotes(navesDePlanes, LOTE_IN)) {
      const { data, error } = await this.supabase.admin
        .from('naves')
        .select(COLS_NAVE)
        .in('idNave', grupo);
      if (error) this.fallo('naves de planes', error.message);
      for (const n of (data ?? []) as NaveDb[]) navesMap.set(n.idNave, n);
    }
    const parquesFaltan = [
      ...new Set(
        [...navesMap.values()]
          .map((n) => n.idParque)
          .filter((x): x is string => !!x && !parquesMap.has(x)),
      ),
    ];
    for (const grupo of lotes(parquesFaltan, LOTE_IN)) {
      const { data, error } = await this.supabase.admin
        .from('parques')
        .select('idParque, nomParque')
        .in('idParque', grupo);
      if (error) this.fallo('parques de planes', error.message);
      for (const p of (data ?? []) as ParqueDb[]) parquesMap.set(p.idParque, p.nomParque);
    }

    // Dueño vigente de cada nave (para las que aún no tienen plan): propiedad activa y actual.
    const duenoVigente = new Map<string, string>();
    for (const p of propiedades) {
      if (p.idNave && p.idInversionista && p.status === true && p.PActual === true && !duenoVigente.has(p.idNave))
        duenoVigente.set(p.idNave, p.idInversionista);
    }

    // Una fila por nave: las visibles + las de un plan activo (aunque no cumplan el filtro).
    // El estatus y la fecha salen de la nave; el plan solo aporta el inversionista y «tienePlan».
    const planPorNave = new Map<string, PlanDb>();
    for (const pl of planes) {
      const idNave = pl.idPropiedad ? propPorId.get(pl.idPropiedad)?.idNave : null;
      if (idNave && !planPorNave.has(idNave)) planPorNave.set(idNave, pl);
    }
    const bases: FilaBase[] = [];
    for (const nv of navesMap.values()) {
      const pl = planPorNave.get(nv.idNave);
      const prop = pl?.idPropiedad ? propPorId.get(pl.idPropiedad) : undefined;
      bases.push({
        idPdp: pl?.idPdp ?? null,
        idPropiedad: pl?.idPropiedad ?? null,
        idNave: nv.idNave,
        idInversionista: prop?.idInversionista ?? duenoVigente.get(nv.idNave) ?? null,
        tienePlan: !!pl,
        escriturada: nv.escriturada,
        fechaEscrituracion: nv.fechaEscrituracion,
      });
    }

    // Inversionista → razón social (con respaldo a nombre + apellido).
    const idsInv = [...new Set(bases.map((b) => b.idInversionista).filter((x): x is string => !!x))];
    const invMap = new Map<string, string | null>();
    for (const grupo of lotes(idsInv, LOTE_IN)) {
      const { data: invs, error } = await this.supabase.admin
        .from('inversionista')
        .select('idInversionista, razonsocial, nombre, apellido1')
        .in('idInversionista', grupo);
      if (error) this.fallo('inversionistas', error.message);
      for (const i of invs ?? [])
        invMap.set(
          i.idInversionista,
          (i.razonsocial?.trim()
            ? i.razonsocial
            : [i.nombre, i.apellido1].filter(Boolean).join(' ')) || null,
        );
    }

    const filas: EscrituraRow[] = bases.map((b) => {
      const nv = navesMap.get(b.idNave);
      return {
        ...b,
        parque: nv?.idParque ? (parquesMap.get(nv.idParque) ?? null) : null,
        numNave: nv?.numNaveNAME ?? (nv?.numNave != null ? String(nv.numNave) : null),
        inversionista: b.idInversionista ? (invMap.get(b.idInversionista) ?? null) : null,
      };
    });

    // Orden por parque → nave (numérico) → inversionista.
    filas.sort(
      (a, b) =>
        (a.parque ?? '').localeCompare(b.parque ?? '', 'es') ||
        (a.numNave ?? '').localeCompare(b.numNave ?? '', 'es', { numeric: true }) ||
        (a.inversionista ?? '').localeCompare(b.inversionista ?? '', 'es'),
    );

    const conPlan = filas.filter((f) => f.tienePlan).length;
    const escrituradas = filas.filter((f) => f.escriturada).length;
    return {
      filas,
      total: filas.length,
      conPlan,
      sinPlan: filas.length - conPlan,
      escrituradas,
      pendientes: filas.length - escrituradas,
    };
  }

  /**
   * `GET ventas/escrituras/exportar`: vuelve a consultar (`listar`), aplica el mismo estado de filtros que
   * muestra la pantalla y arma el archivo (Excel o PDF) con los filtros activos y el resumen impresos.
   * ⛔ El cliente solo manda el estado de filtros, nunca filas. Deja rastro en la bitácora `actividad`.
   */
  async exportar(q: ExportarEscriturasQuery, actorUid: string): Promise<ArchivoExportado> {
    const { filas } = await this.listar();
    const filtradas = aplicarFiltros(filas, q.filtros, q.q, q.orden);
    if (filtradas.length > MAX_FILAS_EXPORTACION)
      throw new BadRequestException(
        `El reporte tiene ${filtradas.length.toLocaleString('es-MX')} naves y el máximo para exportar es ${MAX_FILAS_EXPORTACION.toLocaleString('es-MX')}. Acota el reporte con filtros o con la búsqueda e inténtalo de nuevo.`,
      );
    if (q.formato === 'pdf' && filtradas.length > MAX_FILAS_PDF)
      throw new BadRequestException(
        `El reporte tiene ${filtradas.length.toLocaleString('es-MX')} naves y el PDF admite como máximo ${MAX_FILAS_PDF.toLocaleString('es-MX')}. Descárgalo en Excel o acota el reporte con filtros o con la búsqueda.`,
      );

    const filtrosTexto = describirFiltros(q.filtros, q.q);
    const datos = {
      filas: filtradas,
      totales: totalesEscrituras(filtradas),
      filtrosTexto,
      generado: generadoMexico(),
    };

    const archivo: ArchivoExportado =
      q.formato === 'xlsx'
        ? {
            buffer: await generarXlsx(datos),
            nombre: `escrituras_${hoyMexico()}.xlsx`,
            contentType: CONTENT_TYPE_XLSX,
          }
        : {
            buffer: generarPdf({ ...datos, logo: await descargarLogoPdf(this.configuracion) }),
            nombre: `escrituras_${hoyMexico()}.pdf`,
            contentType: CONTENT_TYPE_PDF,
          };

    await this.registrarExportacion(actorUid, q, filtradas.length, filtrosTexto);
    return archivo;
  }

  /**
   * Rastro de la exportación en la bitácora `actividad` (entorno 3 = web/servidor). Si el registro falla, la
   * descarga no se corta, pero el detalle queda en el log del servidor.
   */
  private async registrarExportacion(
    actorUid: string,
    q: ExportarEscriturasQuery,
    nFilas: number,
    filtrosTexto: string,
  ): Promise<void> {
    const comentario = `Exportó las escrituras a ${q.formato === 'xlsx' ? 'Excel' : 'PDF'} (${nFilas} ${nFilas === 1 ? 'nave' : 'naves'}). Filtros: ${filtrosTexto}`.slice(
      0,
      MAX_COMENTARIO_ACTIVIDAD,
    );
    try {
      const { error } = await this.supabase.comoActor(actorUid).from('actividad').insert({
        uid: actorUid,
        entorno: 3,
        logeado: true,
        pantalla: 'Escrituras',
        widget: 'Button',
        nomwidget: 'ExportarEscrituras',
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

  /** Lee una consulta completa por páginas de 1000 (hay que ordenar por una clave estable). */
  private async leerPaginas<T>(
    etiqueta: string,
    pagina: (
      desde: number,
      hasta: number,
    ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
  ): Promise<T[]> {
    const filas: T[] = [];
    for (let desde = 0; ; desde += PAGE) {
      const { data, error } = await pagina(desde, desde + PAGE - 1);
      if (error) this.fallo(etiqueta, error.message);
      filas.push(...((data ?? []) as T[]));
      if (!data || data.length < PAGE) break;
    }
    return filas;
  }

  private fallo(etiqueta: string, mensaje: string): never {
    this.logger.error(`Error listando escrituras (${etiqueta}): ${mensaje}`);
    throw new InternalServerErrorException('No se pudieron cargar las escrituras.');
  }

  /**
   * Reprograma la fecha de una parcialidad de escrituración (`pdpDetalle.fecha`).
   * Lo consume Fideicomiso (partidas); no forma parte de la pantalla Escrituras.
   */
  async actualizarFecha(idPdpDet: string, fecha: string, actorUid: string): Promise<{ ok: true }> {
    const { data: det, error: errCarga } = await this.supabase.admin
      .from('pdpDetalle')
      .select('idPdpDet, fecha, status')
      .eq('idPdpDet', idPdpDet)
      .maybeSingle();
    if (errCarga) {
      this.logger.error(`Error cargando parcialidad ${idPdpDet}: ${errCarga.message}`);
      throw new InternalServerErrorException('No se pudo cargar la parcialidad.');
    }
    if (!det || det.status === false) throw new NotFoundException('Parcialidad no encontrada.');
    const db = this.supabase.comoActor(actorUid);
    const { error } = await db.from('pdpDetalle').update({ fecha }).eq('idPdpDet', idPdpDet);
    if (error) {
      this.logger.error(`Error actualizando fecha ${idPdpDet}: ${error.message}`);
      throw new InternalServerErrorException('No se pudo actualizar la fecha.');
    }
    await this.registrarActividad(db, {
      widget: 'input',
      nomwidget: 'Modificar Fecha',
      comentario: `Se actualiza fecha de ${fmtFecha(det.fecha)} a ${fecha} | idPdpDet${idPdpDet}`,
      actorUid,
    });
    return { ok: true };
  }

  /**
   * Cambia el estatus (Escriturada / Pendiente) de una nave. Para marcar Escriturada hace
   * falta una fecha: la que llega en `fecha` o, si no, la que ya tiene la nave.
   */
  async actualizarEstatus(
    idNave: string,
    escriturada: boolean,
    fecha: string | null | undefined,
    actorUid: string,
  ): Promise<{ ok: true }> {
    const nave = await this.cargar(idNave);
    const fechaFinal = fecha ?? nave.fechaEscrituracion;
    if (escriturada && !fechaFinal) {
      throw new BadRequestException('Captura la fecha de escrituración para marcarla como Escriturada.');
    }
    // Sin cambio real no se escribe ni se registra nada (la bitácora no debe decir «Escriturada → Escriturada»).
    if (nave.escriturada === escriturada && (!fecha || fecha === nave.fechaEscrituracion)) return { ok: true };
    const cambios: { escriturada: boolean; fechaEscrituracion?: string } = { escriturada };
    if (fecha) cambios.fechaEscrituracion = fecha;

    const db = this.supabase.comoActor(actorUid);
    const { error } = await db.from('naves').update(cambios).eq('idNave', idNave);
    if (error) this.falloEscritura('estatus', idNave, error);
    await this.registrarActividad(db, {
      widget: 'switch',
      nomwidget: 'Estatus de escrituración',
      comentario: `Estatus de escrituración: ${nave.escriturada ? 'Escriturada' : 'Pendiente'} → ${
        escriturada ? 'Escriturada' : 'Pendiente'
      }${fecha ? ` (fecha ${fecha})` : ''} | idNave${idNave}`,
      actorUid,
    });
    return { ok: true };
  }

  /** Actualiza la fecha de escrituración (`null` la limpia; no se puede limpiar si está Escriturada). */
  async actualizarFechaEscrituracion(
    idNave: string,
    fecha: string | null,
    actorUid: string,
  ): Promise<{ ok: true }> {
    const nave = await this.cargar(idNave);
    if (!fecha && nave.escriturada) {
      throw new BadRequestException(
        'Una escrituración marcada como Escriturada necesita fecha. Cámbiala a Pendiente primero.',
      );
    }
    if ((fecha ?? null) === (nave.fechaEscrituracion ?? null)) return { ok: true };
    const db = this.supabase.comoActor(actorUid);
    const { error } = await db.from('naves').update({ fechaEscrituracion: fecha }).eq('idNave', idNave);
    if (error) this.falloEscritura('fecha', idNave, error);
    await this.registrarActividad(db, {
      widget: 'input',
      nomwidget: 'Fecha de escrituración',
      comentario: `Fecha de escrituración de ${nave.fechaEscrituracion ?? '-'} a ${
        fecha ?? '-'
      } | idNave${idNave}`,
      actorUid,
    });
    return { ok: true };
  }

  /**
   * Nave editable = la que `listar` muestra: activa, que no es de Tickets y de un parque activo
   * que tampoco lo es — o, como excepción histórica, una nave con plan de pagos activo.
   */
  private async cargar(idNave: string) {
    const { data, error } = await this.supabase.admin
      .from('naves')
      .select('idNave, idParque, status, esTicket, escriturada, fechaEscrituracion')
      .eq('idNave', idNave)
      .maybeSingle();
    if (error) {
      this.logger.error(`Error cargando nave ${idNave}: ${error.message}`);
      throw new InternalServerErrorException('No se pudo cargar la nave.');
    }
    if (!data || !(await this.esEditable(data))) throw new NotFoundException('Nave no encontrada.');
    return data;
  }

  private async esEditable(nave: {
    idNave: string;
    idParque: string | null;
    status: boolean | null;
    esTicket: boolean;
  }): Promise<boolean> {
    if (nave.status === true && !nave.esTicket && nave.idParque) {
      const { data, error } = await this.supabase.admin
        .from('parques')
        .select('idParque')
        .eq('idParque', nave.idParque)
        .eq('status', true)
        .eq('esTicket', false)
        .maybeSingle();
      if (error) this.fallo('parque de la nave', error.message);
      if (data) return true;
    }
    // Nave fuera del filtro pero con plan de pagos activo: `listar` la sigue mostrando.
    const { data: props, error: errProps } = await this.supabase.admin
      .from('propiedades')
      .select('idPropiedad')
      .eq('idNave', nave.idNave);
    if (errProps) this.fallo('propiedades de la nave', errProps.message);
    const ids = (props ?? []).map((p) => p.idPropiedad);
    if (ids.length === 0) return false;
    const { data: planes, error: errPlanes } = await this.supabase.admin
      .from('pdp')
      .select('idPdp')
      .in('idPropiedad', ids)
      .eq('status', true)
      .eq('esTicket', false)
      .limit(1);
    if (errPlanes) this.fallo('plan de la nave', errPlanes.message);
    return (planes ?? []).length > 0;
  }

  /** La restricción `naves_escriturada_requiere_fecha` respalda la regla ante una carrera de dos usuarios. */
  private falloEscritura(que: string, idNave: string, error: { code?: string; message: string }): never {
    this.logger.error(`Error actualizando ${que} de escrituración ${idNave}: ${error.message}`);
    if (error.code === '23514') {
      throw new BadRequestException('Una nave Escriturada necesita fecha de escrituración.');
    }
    throw new InternalServerErrorException('No se pudo actualizar la escrituración.');
  }

  /** Inserta un registro en la bitácora `actividad` (entorno 3 = web/servidor). */
  private async registrarActividad(
    db: Db,
    a: { widget: string; nomwidget: string; comentario: string; actorUid: string },
  ): Promise<void> {
    const { error } = await db.from('actividad').insert({
      uid: a.actorUid,
      entorno: 3,
      logeado: true,
      pantalla: 'Escrituras',
      widget: a.widget,
      nomwidget: a.nomwidget,
      comentario: a.comentario,
      version: 'erp-v2',
    });
    if (error) this.logger.warn(`No se pudo registrar actividad: ${error.message}`);
  }
}
