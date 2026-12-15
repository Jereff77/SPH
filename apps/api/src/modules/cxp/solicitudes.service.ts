import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PDFParse } from 'pdf-parse';
import { SupabaseService } from '../../common/supabase/supabase.service.js';
import { ClavesSatService } from './claves-sat.service.js';
import { BloqueoService } from './bloqueo.service.js';
import { firmarDocumentos } from './documentos.util.js';
import { recontarNumPagosPpd } from './ppd-contador.js';
import {
  parsearCfdi,
  validarDeducciones,
  IVA_TASA,
  type CfdiData,
} from './cfdi.js';
import type {
  EditarSolicitudDto,
  CrearUrgenteDto,
  CrearLineaCapturaDto,
  CrearDevolucionDto,
  CrearSinXmlDto,
} from './solicitudes.schemas.js';

const BUCKET_CFDI = 'CFDIproveedores';

const ID_ALFABETO =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/**
 * CxP > Solicitudes de pago (lectura). Muestra SOLO las solicitudes del usuario
 * activo (`uidr`), filtradas por `rangoSemana`. El frontend las agrupa en las 4
 * etapas (Urgentes/Devolución, Guardados/Rechazados, Enviados/Aprobados,
 * Reprogramados/Pagados).
 */
@Injectable()
export class SolicitudesService {
  private readonly logger = new Logger(SolicitudesService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly clavesSat: ClavesSatService,
    private readonly bloqueo: BloqueoService,
  ) {}

  private generarId(n = 10): string {
    const bytes = randomBytes(n);
    let id = '';
    for (let i = 0; i < n; i++) id += ID_ALFABETO[bytes[i]! % ID_ALFABETO.length];
    return id;
  }

  private readonly COLS =
    'idCxp, folio, idProveedor, nombreProveedor, nomCFDI, concepto, idCategoria, idEstado, tipoOperacion, esUrgente, diferido, subtotal, total, moneda, fecCFDI, fecSolicitud, rangoSemana, urlCFDI, urlXLM, uidGerente, nomGerente';

  /** Semanas (rangoSemana) con solicitudes del usuario, de la más reciente a la
   * más antigua. Se ordena por la fecha real (fecSolicitud máx. de cada rango).
   * `verComo` = uid observado (solo soporte) para ver las semanas de ese usuario. */
  async semanas(actorUid: string, verComo?: string): Promise<string[]> {
    const uid = await this.supabase.uidEfectivo(actorUid, verComo);
    const { data, error } = await this.supabase.admin
      .from('cxp')
      .select('rangoSemana, fecSolicitud')
      .eq('status', true)
      .eq('uidr', uid)
      .not('rangoSemana', 'is', null);
    if (error) throw new InternalServerErrorException(error.message);

    const maxPorRango = new Map<string, string>();
    for (const r of data ?? []) {
      const rango = r.rangoSemana;
      if (!rango) continue;
      const f = r.fecSolicitud ?? '';
      const prev = maxPorRango.get(rango);
      if (prev === undefined || f > prev) maxPorRango.set(rango, f);
    }
    return [...maxPorRango.entries()]
      .sort((a, b) => b[1].localeCompare(a[1]))
      .map(([rango]) => rango);
  }

  /** Solicitudes del usuario activo en la semana indicada (o todas si no se da). */
  async listar(actorUid: string, rangoSemana?: string, verComo?: string) {
    const uid = await this.supabase.uidEfectivo(actorUid, verComo);
    let query = this.supabase.admin
      .from('cxp')
      .select(this.COLS)
      .eq('status', true)
      .eq('uidr', uid);
    if (rangoSemana) query = query.eq('rangoSemana', rangoSemana);
    query = query
      .order('fecCFDI', { ascending: false, nullsFirst: false })
      .order('fc', { ascending: false });

    const { data, error } = await query;
    if (error) throw new InternalServerErrorException(error.message);
    const filas = data ?? [];

    // Enriquecer: Categoría/Clasificación (PresCategorias), Justificación (primer
    // comentario), respuesta del aprobador (rechazo/regreso) y "Asignado a".
    // Todas las filas son del mismo usuario (`uid`), así que el solicitante de
    // cada comentario se compara contra `uid` para detectar respuestas del gerente.
    const [cuentas, coments, nombres, firmadas] = await Promise.all([
      this.resolverCuentas(filas.map((r) => r.idCategoria)),
      this.resolverComentariosListado(filas.map((r) => r.idCxp), uid),
      this.resolverUsuarios(filas.map((r) => r.uidGerente)),
      firmarDocumentos(
        this.supabase.admin,
        filas.flatMap((r) => [r.urlCFDI, r.urlXLM]),
        BUCKET_CFDI,
      ),
    ]);
    for (const r of filas) {
      r.urlCFDI = r.urlCFDI ? (firmadas.get(r.urlCFDI) ?? null) : null;
      r.urlXLM = r.urlXLM ? (firmadas.get(r.urlXLM) ?? null) : null;
    }
    return filas.map((r) => ({
      ...r,
      categoria: cuentas.get(r.idCategoria)?.cuenta ?? null,
      clasificacion: cuentas.get(r.idCategoria)?.seccion ?? null,
      justificacion: coments.justif.get(r.idCxp) ?? null,
      tieneRespuestaGerente: coments.conResp.has(r.idCxp),
      asignadoA:
        (r.nomGerente && r.nomGerente !== '' ? r.nomGerente : null) ??
        (r.uidGerente ? (nombres.get(r.uidGerente) ?? null) : null),
    }));
  }

  /**
   * Hilo de comentarios de una solicitud (para el icono 💬 del listado). Valida
   * que la solicitud pertenezca al usuario activo (respeta "Ver como"). Devuelve
   * cada comentario con su autor y la marca `esSolicitante` para distinguir en el
   * front los mensajes del aprobador (rechazo/regreso) de los del propio usuario.
   */
  async comentarios(idCxp: string, actorUid: string, verComo?: string) {
    const uid = await this.supabase.uidEfectivo(actorUid, verComo);
    const { data: sol, error: errSol } = await this.supabase.admin
      .from('cxp')
      .select('idCxp, uidr')
      .eq('idCxp', idCxp)
      .maybeSingle();
    if (errSol) throw new InternalServerErrorException(errSol.message);
    if (!sol) throw new NotFoundException('Solicitud no encontrada.');
    if (sol.uidr !== uid)
      throw new ForbiddenException('La solicitud no pertenece al usuario.');

    const { data, error } = await this.supabase.admin
      .from('cxpComentarios')
      .select('idCxpComentarios, comentario, fc, uidr')
      .eq('idCxP', idCxp)
      .eq('status', true)
      .order('fc', { ascending: true });
    if (error) throw new InternalServerErrorException(error.message);
    const filas = data ?? [];
    const nombres = await this.resolverUsuarios(filas.map((c) => c.uidr));
    return filas.map((c) => ({
      idCxpComentarios: c.idCxpComentarios,
      comentario: c.comentario,
      fc: c.fc,
      autor: c.uidr ? (nombres.get(c.uidr) ?? null) : null,
      esSolicitante: c.uidr === sol.uidr,
    }));
  }

  private async resolverCuentas(ids: (string | null)[]) {
    const unicos = [...new Set(ids.filter((x): x is string => !!x))];
    const mapa = new Map<string, { cuenta: string | null; seccion: string | null }>();
    if (unicos.length === 0) return mapa;
    const { data } = await this.supabase.admin
      .from('PresCategorias')
      .select('idCategoria, cuenta, seccion')
      .in('idCategoria', unicos);
    for (const c of data ?? []) mapa.set(c.idCategoria, { cuenta: c.cuenta, seccion: c.seccion });
    return mapa;
  }

  /**
   * Para el listado: primer comentario (justificación) por solicitud + el set de
   * solicitudes que tienen al menos un comentario de alguien distinto al
   * solicitante (= respuesta del aprobador: rechazo, regreso o nota al aprobar).
   */
  private async resolverComentariosListado(
    ids: (string | null)[],
    solicitanteUid: string,
  ): Promise<{ justif: Map<string, string>; conResp: Set<string> }> {
    const unicos = [...new Set(ids.filter((x): x is string => !!x))];
    const justif = new Map<string, string>();
    const conResp = new Set<string>();
    if (unicos.length === 0) return { justif, conResp };
    const { data } = await this.supabase.admin
      .from('cxpComentarios')
      .select('idCxP, comentario, fc, uidr')
      .eq('status', true)
      .in('idCxP', unicos)
      .order('fc', { ascending: true });
    for (const c of data ?? []) {
      if (!c.idCxP) continue;
      if (c.comentario && !justif.has(c.idCxP)) justif.set(c.idCxP, c.comentario);
      if (c.uidr && c.uidr !== solicitanteUid) conResp.add(c.idCxP);
    }
    return { justif, conResp };
  }

  private async resolverUsuarios(ids: (string | null)[]) {
    const unicos = [...new Set(ids.filter((x): x is string => !!x))];
    const mapa = new Map<string, string>();
    if (unicos.length === 0) return mapa;
    const { data } = await this.supabase.admin
      .from('catUsers')
      .select('uid, nomCompleto, nombre, apellidos')
      .in('uid', unicos);
    for (const u of data ?? []) {
      mapa.set(
        u.uid,
        u.apellidos && u.nombre
          ? `${u.apellidos}, ${u.nombre}`
          : (u.nomCompleto ?? u.nombre ?? u.uid),
      );
    }
    return mapa;
  }

  // ===================== Catálogos (para el editor) =====================

  async catalogos() {
    const [provs, cats] = await Promise.all([
      this.supabase.admin
        .from('catProveedores')
        .select('idProveedor, razonSocial, tipoCuenta')
        .eq('status', true)
        .order('razonSocial', { ascending: true }),
      this.supabase.admin
        .from('PresCategorias')
        .select('idCategoria, cuenta, seccion')
        .eq('status', true)
        .order('cuenta', { ascending: true }),
    ]);
    if (provs.error) throw new InternalServerErrorException(provs.error.message);
    if (cats.error) throw new InternalServerErrorException(cats.error.message);
    return { proveedores: provs.data ?? [], categorias: cats.data ?? [] };
  }

  // ===================== Acciones (solo solicitudes GUARDADAS) =====================

  /** ¿La fecha (YYYY-MM-DD) pertenece al mes/año en curso? */
  private esMesActual(fecISO: string | null | undefined): boolean {
    if (!fecISO) return false;
    const ahora = new Date();
    const [a, m] = fecISO.split('-');
    return Number(a) === ahora.getFullYear() && Number(m) === ahora.getMonth() + 1;
  }

  /** Lee y valida que la solicitud sea del usuario y esté en estado editable (idEstado<=1). */
  private async editable(idCxp: string, actorUid: string) {
    const { data, error } = await this.supabase.admin
      .from('cxp')
      .select(
        'idCxp, uidr, idEstado, idCategoria, fecCFDI, urlCFDI, urlXLM, idCxpPPD, diferido, idProveedor, folio, subtotal, total, moneda',
      )
      .eq('idCxp', idCxp)
      .maybeSingle();
    if (error) throw new InternalServerErrorException(error.message);
    if (!data) throw new NotFoundException('Solicitud no encontrada.');
    if (data.uidr !== actorUid)
      throw new ForbiddenException('La solicitud no pertenece al usuario.');
    if ((data.idEstado ?? 0) > 1)
      throw new BadRequestException(
        'Solo se pueden modificar solicitudes en estado Guardado.',
      );
    return data;
  }

  /** Extrae bucket + path de una URL pública de Supabase Storage. */
  private pathDeUrlPublica(url: string): { bucket: string; path: string } | null {
    const marker = '/storage/v1/object/public/';
    const i = url.indexOf(marker);
    if (i < 0) return null;
    const resto = url.slice(i + marker.length);
    const slash = resto.indexOf('/');
    if (slash < 0) return null;
    return {
      bucket: resto.slice(0, slash),
      path: decodeURIComponent(resto.slice(slash + 1)),
    };
  }

  /**
   * Elimina una solicitud guardada: archivos CFDI/XML, comentarios y el registro.
   * En una parcialidad PPD (`idCxpPPD`) NO se borran los archivos: son los MISMOS de la
   * factura (el maestro `cxp_ppd` y todas sus parcialidades comparten XML/PDF) y borrarlos
   * dejaría a la factura sin comprobante. En su lugar se recuenta `numPagos` del maestro.
   */
  async eliminar(idCxp: string, actorUid: string): Promise<{ facturaConservada: boolean }> {
    const sol = await this.editable(idCxp, actorUid);
    const db = this.supabase.comoActor(actorUid);

    // Exige que siga en Guardado: pudo enviarse después de leerla.
    const { data: borradas, error } = await db
      .from('cxp')
      .delete()
      .eq('idCxp', idCxp)
      .eq('idEstado', 1)
      .select('idCxp');
    if (error) {
      this.logger.error(`Error eliminando cxp ${idCxp}: ${error.message}`);
      throw new InternalServerErrorException('No se pudo eliminar la solicitud.');
    }
    if (!borradas?.length)
      throw new ConflictException(
        'La solicitud cambió al mismo tiempo y no se eliminó. Actualice la pantalla e intente de nuevo.',
      );
    await db.from('cxpComentarios').delete().eq('idCxP', idCxp);

    if (!sol.idCxpPPD) {
      for (const url of [sol.urlCFDI, sol.urlXLM]) {
        if (!url) continue;
        const p = this.pathDeUrlPublica(url);
        if (p) {
          try {
            await this.supabase.admin.storage.from(p.bucket).remove([p.path]);
          } catch (e) {
            this.logger.warn(`No se pudo borrar archivo ${url}: ${(e as Error).message}`);
          }
        }
      }
    }

    if (sol.idCxpPPD) {
      const err = await recontarNumPagosPpd(this.supabase.admin, db, sol.idCxpPPD);
      if (err) this.logger.warn(`No se pudo recontar numPagos de ${sol.idCxpPPD}: ${err}`);
      return { facturaConservada: await this.eliminarFacturaPpdSinPagos(sol.idCxpPPD, actorUid, db) };
    }
    return { facturaConservada: false };
  }

  /**
   * Tras eliminar el último pago de una factura PPD, elimina también la factura para que se
   * pueda volver a subir (antes quedaba registrada y la nueva carga se rechazaba). Solo si
   * la subió quien elimina, no le queda NINGÚN pago (ni rechazado ni dado de baja) y no
   * tiene monto aplicado. Los archivos se conservan: la nueva carga los reemplaza.
   *
   * La FK de `cxp` borra en cascada, así que un pago nuevo simultáneo no debe perderse: el
   * contador ya se puso en 0 ANTES de esta lectura y el borrado exige que siga en 0;
   * `PpdService.nuevaParcial` lo sube al insertar y después comprueba que la factura exista.
   * La solicitud ya se eliminó: si algo falla aquí no se lanza error y la factura permanece.
   * Devuelve `true` si la factura se quedó registrada SIN pagos, para avisarle al usuario.
   */
  private async eliminarFacturaPpdSinPagos(
    idCxpPPD: string,
    actorUid: string,
    db: ReturnType<SupabaseService['comoActor']>,
  ): Promise<boolean> {
    const { count, error: cErr } = await this.supabase.admin
      .from('cxp')
      .select('idCxp', { count: 'exact', head: true })
      .eq('idCxpPPD', idCxpPPD);
    const { data: factura, error: fErr } = await this.supabase.admin
      .from('cxp_ppd')
      .select('uidr, montoAplicado')
      .eq('idCxpPPD', idCxpPPD)
      .maybeSingle();
    if (cErr || fErr) {
      this.logger.warn(`No se revisó si ${idCxpPPD} quedó sin pagos: ${(cErr ?? fErr)?.message}`);
      return count === 0;
    }
    if (count !== 0 || !factura) return false;
    if (factura.uidr !== actorUid || (factura.montoAplicado ?? 0) !== 0) return true;
    const { data: borradas, error } = await db
      .from('cxp_ppd')
      .delete()
      .eq('idCxpPPD', idCxpPPD)
      .eq('numPagos', 0)
      .select('idCxpPPD');
    if (error) this.logger.warn(`No se pudo eliminar la factura PPD ${idCxpPPD}: ${error.message}`);
    return !borradas?.length;
  }

  /** Envía la solicitud a aprobación (idEstado 1 -> 2) + comentario. */
  async enviar(idCxp: string, actorUid: string): Promise<void> {
    const sol = await this.editable(idCxp, actorUid);
    // Sin categoría real ('-') la solicitud no puede enviarse: el trigger de BD
    // la regresaría a Guardado sin explicación. Devolvemos un mensaje claro.
    if (!sol.idCategoria || sol.idCategoria === '-') {
      throw new BadRequestException(
        'No se puede enviar: asigne una categoría válida antes de enviar la solicitud.',
      );
    }
    // El CFDI debe ser del mes en curso (misma regla que el alta): una factura de
    // un mes anterior no puede enviarse a aprobación. Las parcialidades PPD (`diferido` o
    // `idCxpPPD`) quedan exentas: sus facturas son de meses anteriores por definición.
    const esPpd = !!sol.idCxpPPD || sol.diferido === true;
    if (!esPpd && !this.esMesActual(sol.fecCFDI)) {
      throw new BadRequestException(
        `No se puede enviar: el CFDI (${sol.fecCFDI ?? 'sin fecha'}) no corresponde al mes en curso.`,
      );
    }
    const db = this.supabase.comoActor(actorUid);

    const { error } = await db
      .from('cxp')
      .update({ idEstado: 2 })
      .eq('idCxp', idCxp);
    if (error) {
      this.logger.error(`Error enviando cxp ${idCxp}: ${error.message}`);
      throw new InternalServerErrorException('No se pudo enviar la solicitud.');
    }
    await db.from('cxpComentarios').insert({
      idCxpComentarios: this.generarId(10),
      idCxP: idCxp,
      status: true,
      uidr: actorUid,
      tipo: 1,
      comentario: 'Se envió la solicitud a aprobación',
    });
  }

  // ===================== Alta de solicitud (CFDI con XML) =====================

  /** RFC(s) receptor autorizados (la empresa) desde SPHConfiguraciones. */
  async rfcReceptoresAutorizados(): Promise<string[]> {
    const { data } = await this.supabase.admin
      .from('SPHConfiguraciones')
      .select('valor')
      .eq('parametro', 'RFC_RECEPTORES_AUTORIZADOS')
      .eq('status', true)
      .maybeSingle();
    return (data?.valor ?? '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
  }

  /** Extrae el texto de un PDF (para validar correspondencia con el XML). */
  private async textoDePdf(pdf: Buffer): Promise<string> {
    const parser = new PDFParse({ data: new Uint8Array(pdf) });
    try {
      const res = await parser.getText();
      return res.text ?? '';
    } catch (e) {
      this.logger.warn(`No se pudo extraer texto del PDF: ${(e as Error).message}`);
      return '';
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }

  private normalizar(s: string): string {
    return s.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  }

  /**
   * Comprueba que el PDF sea de la factura del XML: su folio fiscal (UUID) debe
   * aparecer en el texto del PDF. Compartido por solicitudes (PUE), PPD y el
   * complemento de pago (REP) para que todos validen igual.
   */
  async verificarPdfCorrespondeXml(pdf: Buffer, uuid: string): Promise<void> {
    // pdf-parse agrega marcadores de página ("-- 1 of 1 --") aun sin texto real:
    // se quitan para detectar bien el PDF escaneado/imagen.
    const texto = (await this.textoDePdf(pdf)).replace(/--\s*\d+\s+of\s+\d+\s*--/gi, '');
    if (!texto.trim()) {
      throw new BadRequestException(
        'No se pudo leer texto del PDF (¿es un PDF escaneado o imagen?). No se pudo validar que corresponda al XML.',
      );
    }
    if (!this.normalizar(texto).includes(this.normalizar(uuid))) {
      throw new BadRequestException(
        `El PDF no corresponde al XML: no se encontró el folio fiscal del XML (${uuid}) dentro del PDF. Revise que ambos archivos sean de la misma factura.`,
      );
    }
  }

  /**
   * Ejecuta TODAS las validaciones de negocio sobre el CFDI. Lanza
   * BadRequestException con un mensaje claro en el primer fallo. Devuelve los
   * datos del CFDI y el proveedor detectado. No sube archivos ni inserta.
   *
   * `opts` permite reutilizar la misma validación para PPD (módulo `ppd`):
   * - `metodoPago` (def. 'PUE'): método de pago exigido al CFDI.
   * - `exigirMesActual` (def. true): si false, acepta CFDI de meses anteriores
   *   (las PPD se emiten en un mes y se abonan en meses posteriores).
   * - `verificarDuplicado` (def. true): si false, NO valida el folio contra `cxp`
   *   (en PPD el mismo folio se repite en cada parcialidad; el control de
   *   duplicado del maestro lo hace `PpdService`).
   */
  async validarCfdi(
    xmlText: string,
    pdf: Buffer | null,
    opts: {
      metodoPago?: 'PUE' | 'PPD';
      exigirMesActual?: boolean;
      verificarDuplicado?: boolean;
    } = {},
  ): Promise<{
    cfdi: CfdiData;
    proveedor: { idProveedor: string; razonSocial: string | null; rfc: string | null };
    totalEsperado: number;
  }> {
    const {
      metodoPago: metodoEsperado = 'PUE',
      exigirMesActual = true,
      verificarDuplicado = true,
    } = opts;

    // 1) Parseo del XML
    let cfdi: CfdiData;
    try {
      cfdi = parsearCfdi(xmlText);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }

    // 2) UUID presente
    if (!cfdi.uuid) {
      throw new BadRequestException('El XML no contiene el folio fiscal (UUID/Timbre).');
    }

    // 3) El PDF debe ser de ESTE XML. Va antes que cualquier regla de negocio: si
    //    los archivos son de facturas distintas, los errores del XML (mes,
    //    duplicado…) confunden al usuario porque no explican la causa real.
    if (pdf) await this.verificarPdfCorrespondeXml(pdf, cfdi.uuid);

    // 4) Tipo de comprobante = Ingreso (I)
    if (cfdi.tipoComprobante && cfdi.tipoComprobante !== 'I') {
      throw new BadRequestException(
        `El CFDI no es de tipo Ingreso (es "${cfdi.tipoComprobante}"). No puede registrarse como solicitud de pago.`,
      );
    }

    // 5) RFC del receptor autorizado (la empresa)
    const receptores = await this.rfcReceptoresAutorizados();
    if (receptores.length > 0 && !receptores.includes(cfdi.receptorRfc)) {
      throw new BadRequestException(
        `La factura está emitida al RFC ${cfdi.receptorRfc || '(vacío)'}, que no es un receptor autorizado de la empresa.`,
      );
    }

    // 6) Método de pago (PUE para solicitudes normales; PPD para el módulo PPD)
    if (cfdi.metodoPago !== metodoEsperado) {
      throw new BadRequestException(
        `Solo se aceptan facturas con método de pago ${metodoEsperado} (esta es ${cfdi.metodoPago ?? 'desconocido'}).`,
      );
    }

    // 7) Fecha del mes actual (no aplica a PPD)
    if (exigirMesActual && !this.esMesActual(cfdi.fechaCFDI)) {
      throw new BadRequestException(
        `Solo se aceptan facturas del mes en curso. La factura es del ${cfdi.fechaCFDI || 'fecha desconocida'}.`,
      );
    }

    // 8) Folio fiscal no duplicado (no aplica a PPD: el folio se repite por parcialidad)
    if (verificarDuplicado) {
      const { data: dup, error: dupErr } = await this.supabase.admin
        .from('cxp')
        .select('idCxp')
        .eq('status', true)
        .eq('folio', cfdi.uuid)
        .limit(1);
      if (dupErr) throw new InternalServerErrorException(dupErr.message);
      if (dup && dup.length > 0) {
        throw new BadRequestException(
          `Ya existe una solicitud registrada con este CFDI (folio fiscal ${cfdi.uuid}).`,
        );
      }
    }

    // 9) Periodo de captura abierto
    const { data: puede, error: rpcErr } = await this.supabase.admin.rpc(
      'cxp_puede_insertar',
    );
    if (rpcErr) throw new InternalServerErrorException(rpcErr.message);
    if (puede === false) {
      throw new BadRequestException(
        'El periodo de captura está cerrado; no se pueden registrar solicitudes en este momento.',
      );
    }

    // 10) Proveedor (emisor) registrado
    const { data: prov, error: provErr } = await this.supabase.admin
      .from('catProveedores')
      .select('idProveedor, razonSocial, rfc')
      .eq('status', true)
      .ilike('rfc', cfdi.emisorRfc)
      .limit(1)
      .maybeSingle();
    if (provErr) throw new InternalServerErrorException(provErr.message);
    if (!prov) {
      throw new BadRequestException(
        `El proveedor con RFC ${cfdi.emisorRfc} no está registrado. Regístrelo primero en Proveedores.`,
      );
    }

    // 11) Deducciones (retenciones) según régimen + catálogo de claves
    const reglas = await this.clavesSat.reglas(
      cfdi.conceptos.map((c) => c.claveProdServ),
    );
    const erroresDed = validarDeducciones(cfdi, reglas);
    if (erroresDed.length > 0) {
      throw new BadRequestException(erroresDed.join(' '));
    }

    const totalEsperado =
      cfdi.subtotal +
      cfdi.subtotal * IVA_TASA -
      cfdi.impuestos.retIVA -
      cfdi.impuestos.retISR;

    return {
      cfdi,
      proveedor: {
        idProveedor: prov.idProveedor,
        razonSocial: prov.razonSocial,
        rfc: prov.rfc,
      },
      totalEsperado: Math.round(totalEsperado * 100) / 100,
    };
  }

  /**
   * Analiza el CFDI (XML + PDF) y devuelve los datos extraídos + el proveedor
   * detectado, tras pasar TODAS las validaciones. No persiste nada.
   */
  async analizar(xml: Buffer, pdf: Buffer | null, _actorUid: string) {
    const { cfdi, proveedor, totalEsperado } = await this.validarCfdi(
      xml.toString('utf8'),
      pdf,
    );
    return {
      proveedor,
      totalEsperado,
      cfdi: {
        uuid: cfdi.uuid,
        folio: cfdi.folio,
        fechaCFDI: cfdi.fechaCFDI,
        emisorRfc: cfdi.emisorRfc,
        emisorNombre: cfdi.emisorNombre,
        emisorRegimen: cfdi.emisorRegimen,
        receptorRfc: cfdi.receptorRfc,
        moneda: cfdi.moneda,
        metodoPago: cfdi.metodoPago,
        subtotal: cfdi.subtotal,
        total: cfdi.total,
        conceptoResumen: cfdi.conceptoResumen,
        conceptos: cfdi.conceptos,
        impuestos: cfdi.impuestos,
      },
    };
  }

  /**
   * Crea la solicitud de pago: re-valida el CFDI (no confía en el cliente), sube
   * PDF y XML al bucket y registra en `cxp` (idEstado=1) + comentario inicial.
   */
  async crear(
    xml: Buffer,
    pdf: Buffer,
    dto: { idCategoria: string; justificacion: string },
    actorUid: string,
  ): Promise<{ idCxp: string }> {
    const { cfdi, proveedor } = await this.validarCfdi(xml.toString('utf8'), pdf);
    await this.bloqueo.verificar(actorUid, proveedor.idProveedor);
    const uuid = cfdi.uuid!;
    const carpeta = cfdi.emisorRfc || 'sin-rfc';
    const pathPdf = `${carpeta}/${uuid}.pdf`;
    const pathXml = `${carpeta}/${uuid}.xml`;

    // Subida de archivos (service_role). upsert=false: si ya existiera, falla.
    const subir = async (path: string, buf: Buffer, contentType: string) => {
      const { error } = await this.supabase.admin.storage
        .from(BUCKET_CFDI)
        .upload(path, buf, { contentType, upsert: true });
      if (error) {
        this.logger.error(`Error subiendo ${path}: ${error.message}`);
        throw new InternalServerErrorException('No se pudieron subir los archivos del CFDI.');
      }
      return this.supabase.admin.storage.from(BUCKET_CFDI).getPublicUrl(path)
        .data.publicUrl;
    };
    const urlPdf = await subir(pathPdf, pdf, 'application/pdf');
    const urlXml = await subir(pathXml, xml, 'application/xml');

    const idCxp = this.generarId(15);
    const hoy = new Date().toISOString().split('T')[0]!;
    const db = this.supabase.comoActor(actorUid);

    const { error } = await db.from('cxp').insert({
      idCxp,
      uidr: actorUid,
      status: true,
      idProveedor: proveedor.idProveedor,
      tipoProveedor: 1,
      nombreProveedor: proveedor.razonSocial,
      fecCFDI: cfdi.fechaCFDI,
      fecSolicitud: hoy,
      folio: uuid,
      idCategoria: dto.idCategoria,
      concepto: cfdi.conceptoResumen,
      subtotal: cfdi.subtotal,
      total: cfdi.total,
      montoAplicado: 0,
      urlXLM: urlXml,
      urlCFDI: urlPdf,
      ultimoComentario: dto.justificacion,
      nomCFDI: cfdi.emisorNombre,
      idEstado: 1,
      moneda: cfdi.moneda,
      tipoOperacion: 1,
      esUrgente: false,
      diferido: false,
      tdc: false,
    });
    if (error) {
      this.logger.error(`Error creando cxp: ${error.message}`);
      throw new InternalServerErrorException('No se pudo crear la solicitud.');
    }

    await db.from('cxpComentarios').insert({
      idCxpComentarios: this.generarId(10),
      idCxP: idCxp,
      status: true,
      uidr: actorUid,
      tipo: 1,
      comentario: dto.justificacion,
    });

    return { idCxp };
  }

  /**
   * Edita los datos de una solicitud guardada (sin tocar los archivos CFDI).
   * Un pago de factura PPD (`diferido` o con `idCxpPPD`) solo admite cambiar el
   * concepto y la cuenta: su monto, subtotal, folio, proveedor y moneda vienen de la
   * factura y repartirlos mal rompe el subtotal del presupuesto. La cuenta sigue siendo
   * UNA por factura: al corregirla cambia en la factura y en sus pagos en Guardado
   * (ver `cambiarCuentaPpd`).
   */
  async editar(
    idCxp: string,
    dto: EditarSolicitudDto,
    actorUid: string,
  ): Promise<void> {
    const sol = await this.editable(idCxp, actorUid);
    const db = this.supabase.comoActor(actorUid);

    const esPpd = sol.diferido === true || !!sol.idCxpPPD;
    const cambiaCuenta = (dto.idCategoria ?? sol.idCategoria) !== sol.idCategoria;
    if (esPpd) {
      const dif = (guardado: number | null, nuevo: number) =>
        Math.abs((guardado ?? 0) - nuevo) > 0.005;
      const cambiaFactura =
        dto.idProveedor !== sol.idProveedor ||
        (dto.folio || null) !== ((sol.folio ?? '').trim() || null) ||
        (dto.moneda || 'MXN') !== (sol.moneda || 'MXN') ||
        dif(sol.subtotal, dto.subtotal) ||
        dif(sol.total, dto.total);
      if (cambiaFactura)
        throw new BadRequestException(
          'En un pago de factura PPD solo se pueden cambiar la cuenta y el concepto; los demás datos vienen de la factura.',
        );
      if (cambiaCuenta) {
        if (!sol.idCxpPPD)
          throw new BadRequestException(
            'Este pago no está ligado a una factura PPD registrada; no se puede cambiar su cuenta. Avise a soporte.',
          );
        await this.cambiarCuentaPpd(sol.idCxpPPD, dto.idCategoria, db);
      }
    }

    const { error } = await db
      .from('cxp')
      .update(
        esPpd
          ? { concepto: dto.concepto }
          : {
              idProveedor: dto.idProveedor,
              nombreProveedor: dto.nombreProveedor || null,
              nomCFDI: dto.nomCFDI ?? '',
              idCategoria: dto.idCategoria,
              concepto: dto.concepto,
              folio: dto.folio || null,
              subtotal: dto.subtotal,
              total: dto.total,
              moneda: dto.moneda || 'MXN',
              fecCFDI: dto.fecCFDI ?? null,
            },
      )
      .eq('idCxp', idCxp);
    if (error) {
      this.logger.error(`Error editando cxp ${idCxp}: ${error.message}`);
      throw new InternalServerErrorException('No se pudo actualizar la solicitud.');
    }
  }

  /**
   * Corrige la cuenta de una factura PPD y de sus pagos en Guardado, para que la factura
   * nunca quede repartida entre dos cuentas. Solo si ningún otro pago está enviado,
   * aprobado o pagado: un enviado ya está en manos del aprobador de la cuenta actual y un
   * aprobado ya apartó el presupuesto en ella. Al cambiar la cuenta, la BD reasigna el
   * aprobador del pago (trigger `trigger_cxp_actualizar_gerente`).
   */
  private async cambiarCuentaPpd(
    idCxpPPD: string,
    idCategoria: string,
    db: ReturnType<SupabaseService['comoActor']>,
  ): Promise<void> {
    await this.responsableDeCategoria(idCategoria); // existe y tiene aprobador

    const { data: factura, error: fErr } = await this.supabase.admin
      .from('cxp_ppd')
      .select('idCategoria, status')
      .eq('idCxpPPD', idCxpPPD)
      .maybeSingle();
    if (fErr) throw new InternalServerErrorException(fErr.message);
    if (!factura || factura.status === false)
      throw new NotFoundException('Factura PPD no encontrada.');

    const pagosVivos = async () => {
      const { data, error } = await this.supabase.admin
        .from('cxp')
        .select('idCxp, idEstado, idCategoria, uidGerente')
        .eq('idCxpPPD', idCxpPPD)
        .eq('status', true);
      if (error) throw new InternalServerErrorException(error.message);
      return (data ?? []).filter((p) => p.idEstado !== 3); // rechazado: ya no cuenta
    };
    const antes = await pagosVivos();
    if (antes.some((p) => (p.idEstado ?? 0) > 2))
      throw new BadRequestException(
        'No se puede cambiar la cuenta: otro pago de esta factura ya está aprobado o pagado y su presupuesto está apartado en la cuenta actual.',
      );
    if (antes.some((p) => p.idEstado === 2))
      throw new BadRequestException(
        'No se puede cambiar la cuenta: otro pago de esta factura está enviado a aprobación. Pida que se lo devuelvan e intente de nuevo.',
      );

    const actualizarPagos = async (
      ids: string[],
      cambio: { idCategoria: string } | { uidGerente: string },
    ) => {
      const { error } = await db.from('cxp').update(cambio).in('idCxp', ids).eq('idEstado', 1);
      return error;
    };
    const actualizarFactura = async (cuenta: string) => {
      const { error } = await db
        .from('cxp_ppd')
        .update({ idCategoria: cuenta })
        .eq('idCxpPPD', idCxpPPD);
      return error;
    };
    // Deja cada pago con su cuenta y su aprobador anteriores, y la factura con la suya.
    const deshacer = async () => {
      for (const p of antes) {
        if (!p.idCategoria) continue;
        let e = await actualizarPagos([p.idCxp], { idCategoria: p.idCategoria });
        // Aparte: al cambiar la cuenta, el trigger pone al responsable de la cuenta y
        // borraría un aprobador asignado a mano.
        if (!e && p.uidGerente) e = await actualizarPagos([p.idCxp], { uidGerente: p.uidGerente });
        if (e) this.logger.error(`No se pudo revertir la cuenta de ${p.idCxp}: ${e.message}`);
      }
      const e = await actualizarFactura(factura.idCategoria);
      if (e) this.logger.error(`No se pudo revertir la cuenta de ${idCxpPPD}: ${e.message}`);
    };

    // Primero la factura: si el proceso se corta a la mitad, el pago conserva la cuenta
    // anterior y volver a guardar repite el cambio completo.
    const err =
      (await actualizarFactura(idCategoria)) ??
      (await actualizarPagos(antes.map((p) => p.idCxp), { idCategoria }));
    if (err) {
      this.logger.error(`Error cambiando la cuenta de ${idCxpPPD}: ${err.message}`);
      await deshacer();
      throw new InternalServerErrorException('No se pudo cambiar la cuenta de la factura.');
    }

    // Verificación posterior (concurrencia): si mientras tanto se envió o se capturó un
    // pago con la cuenta anterior, la factura quedaría repartida en dos cuentas. El caso
    // inverso (el pago se inserta después de esta lectura) lo cubre `PpdService.nuevaParcial`.
    if ((await pagosVivos()).some((p) => p.idCategoria !== idCategoria)) {
      await deshacer();
      throw new ConflictException(
        'Otro pago de esta factura cambió al mismo tiempo. Actualice la pantalla e intente de nuevo.',
      );
    }
  }

  // ===================== Tipos de solicitud especiales =====================
  // Urgentes (2), Línea de Captura (4), Devoluciones (5) y Facturas sin XML (6).
  // Reescriben los flujos de FlutterFlow `linea_solicitud_urgente`, `linea_captura`,
  // `linea_devolucion` y `linea_factura_sin_x_m_l`. Todos capturan el monto manual,
  // resuelven el aprobador desde `PresCategorias.uidResponsable` (server-side, no del
  // cliente) e insertan un comentario inicial. Escrituras auditadas (`comoActor`).

  /**
   * Nombre con el que se muestra un cliente: su razón social o, si no la tiene,
   * su nombre completo. Mismo patrón que Fideicomiso/Arrendatarios/KVAs.
   */
  private etiquetaCliente(i: {
    idInversionista: string;
    razonsocial: string | null;
    nombre: string | null;
    apellido1: string | null;
    apellido2: string | null;
  }): string {
    return (
      (i.razonsocial?.trim()
        ? i.razonsocial
        : [i.nombre, i.apellido1, i.apellido2].filter(Boolean).join(' ')) ||
      i.idInversionista
    );
  }

  /**
   * Clientes/inversionistas para el selector de Devoluciones (activos, no en la
   * papelera), ya con su etiqueta resuelta en el backend.
   *
   * ⛔ NO se filtra por la bandera `inversionista`/`ticket` (cualquier cliente
   * puede recibir una devolución) ni por `razonsocial IS NOT NULL`. Ese filtro
   * existió hasta 2026-09-01 y ESCONDÍA del selector a quien no tuviera razón
   * social (casos *Mauricio Valdez Salgado* y *Gabriela Ruiz Ruiz*): convertía un
   * problema de presentación en uno de elegibilidad. La razón social vacía ya no
   * debería ocurrir (trigger `v2_trg_inversionista_razonsocial` + validación en
   * `clientes.schemas.ts`); este fallback es la red por si un dato viejo se cuela.
   */
  async inversionistas(): Promise<
    { idInversionista: string; razonsocial: string | null; etiqueta: string }[]
  > {
    const { data, error } = await this.supabase.admin
      .from('inversionista')
      .select('idInversionista, razonsocial, nombre, apellido1, apellido2')
      .eq('status', true)
      .or('pruebas.is.null,pruebas.eq.false')
      .order('razonsocial', { ascending: true, nullsFirst: false });
    if (error) throw new InternalServerErrorException(error.message);
    // `razonsocial` se sigue devolviendo (aunque el front use `etiqueta`) para que
    // un bundle web anterior no se quede sin etiquetas durante el redeploy.
    return (data ?? []).map((i) => ({
      idInversionista: i.idInversionista,
      razonsocial: i.razonsocial,
      etiqueta: this.etiquetaCliente(i),
    }));
  }

  /**
   * ¿Está abierto hoy el periodo de captura para subir solicitudes? (Fechas CxP,
   * RPC `cxp_puede_insertar`). Permite al front evitar abrir el alta cuando está
   * cerrado. NO aplica a Solicitudes Urgentes, que pueden registrarse siempre.
   */
  async puedeInsertar(): Promise<{ habilitado: boolean }> {
    const { data, error } = await this.supabase.admin.rpc('cxp_puede_insertar');
    if (error) throw new InternalServerErrorException(error.message);
    return { habilitado: data !== false };
  }

  /** Valida la clasificación y devuelve su aprobador (`uidResponsable`). */
  async responsableDeCategoria(idCategoria: string): Promise<string> {
    if (!idCategoria || idCategoria === '-')
      throw new BadRequestException('Seleccione una clasificación válida.');
    const { data, error } = await this.supabase.admin
      .from('PresCategorias')
      .select('idCategoria, uidResponsable')
      .eq('idCategoria', idCategoria)
      .maybeSingle();
    if (error) throw new InternalServerErrorException(error.message);
    if (!data)
      throw new BadRequestException('La clasificación seleccionada no existe.');
    if (!data.uidResponsable)
      throw new BadRequestException(
        'La clasificación no tiene un responsable configurado; no se puede asignar la solicitud.',
      );
    return data.uidResponsable;
  }

  /** Razón social del proveedor (para desnormalizar `nombreProveedor`). */
  async razonSocialProveedor(idProveedor: string): Promise<string | null> {
    const { data } = await this.supabase.admin
      .from('catProveedores')
      .select('razonSocial')
      .eq('idProveedor', idProveedor)
      .maybeSingle();
    return data?.razonSocial ?? null;
  }

  /**
   * Nombre de la contraparte de una devolución (razón social o, en su defecto, el
   * nombre completo). Devuelve null SOLO si el cliente no existe — antes devolvía
   * null también cuando existía sin razón social, y el alta lo rechazaba con un
   * "El cliente/inversionista no existe" falso.
   */
  private async nombreInversionista(id: string): Promise<string | null> {
    const { data } = await this.supabase.admin
      .from('inversionista')
      .select('idInversionista, razonsocial, nombre, apellido1, apellido2')
      .eq('idInversionista', id)
      .maybeSingle();
    return data ? this.etiquetaCliente(data) : null;
  }

  /** Tipos de archivo permitidos como documento adjunto → extensión. */
  private readonly MIME_DOCUMENTO: Record<string, string> = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  /** Sube un archivo al bucket de CFDI (path `yyyy-MM/<proveedor>/<idCxp>.<ext>`)
   * y devuelve su URL (se firma al vuelo en cada lectura, ver `documentos.util`). */
  private async subirArchivoCxp(
    buffer: Buffer,
    contentType: string,
    ext: string,
    idProveedor: string,
    idCxp: string,
  ): Promise<string> {
    // Defensa en profundidad: el segmento <proveedor> no debe alterar la ruta
    // (los ids reales son alfanuméricos; un id con `/`, `\` o `..` no existe en BD,
    // pero blindamos el helper para que ningún flujo futuro abra path traversal).
    if (/[/\\]|\.\./.test(idProveedor))
      throw new BadRequestException('Identificador de contraparte inválido.');
    const ym = new Date().toISOString().slice(0, 7); // yyyy-MM
    const path = `${ym}/${idProveedor}/${idCxp}.${ext}`;
    const { error } = await this.supabase.admin.storage
      .from(BUCKET_CFDI)
      .upload(path, buffer, { contentType, upsert: true });
    if (error) {
      this.logger.error(`Error subiendo archivo ${path}: ${error.message}`);
      throw new InternalServerErrorException('No se pudo subir el archivo.');
    }
    return this.supabase.admin.storage.from(BUCKET_CFDI).getPublicUrl(path).data
      .publicUrl;
  }

  /** Sube un comprobante PDF al bucket de CFDI y devuelve su URL pública. */
  private async subirComprobante(
    pdf: Buffer,
    idProveedor: string,
    idCxp: string,
  ): Promise<string> {
    return this.subirArchivoCxp(pdf, 'application/pdf', 'pdf', idProveedor, idCxp);
  }

  /**
   * Verifica que el CONTENIDO real del buffer coincida con el tipo declarado
   * (magic bytes), porque el mimetype del multipart lo fija el cliente y es
   * falsificable. Evita guardar contenido arbitrario disfrazado de PDF/imagen.
   */
  private contenidoCoincide(buffer: Buffer, ext: string): boolean {
    const b = buffer;
    switch (ext) {
      case 'pdf':
        return b.length >= 4 && b.toString('latin1', 0, 4) === '%PDF';
      case 'jpg':
        return b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
      case 'png':
        return (
          b.length >= 8 &&
          b[0] === 0x89 &&
          b[1] === 0x50 &&
          b[2] === 0x4e &&
          b[3] === 0x47 &&
          b[4] === 0x0d &&
          b[5] === 0x0a &&
          b[6] === 0x1a &&
          b[7] === 0x0a
        );
      case 'webp':
        return (
          b.length >= 12 &&
          b.toString('latin1', 0, 4) === 'RIFF' &&
          b.toString('latin1', 8, 12) === 'WEBP'
        );
      default:
        return false;
    }
  }

  /** Valida y sube el documento adjunto OPCIONAL de una devolución (PDF o imagen). */
  private async subirDocumentoDevolucion(
    archivo: { buffer: Buffer; mimetype: string },
    idProveedor: string,
    idCxp: string,
  ): Promise<string> {
    const ext = this.MIME_DOCUMENTO[archivo.mimetype];
    if (!ext)
      throw new BadRequestException(
        'El documento adjunto debe ser PDF o imagen (JPG, PNG o WEBP).',
      );
    if (!this.contenidoCoincide(archivo.buffer, ext))
      throw new BadRequestException(
        'El contenido del archivo no corresponde a un PDF o imagen válidos.',
      );
    return this.subirArchivoCxp(
      archivo.buffer,
      archivo.mimetype,
      ext,
      idProveedor,
      idCxp,
    );
  }

  /** Inserta una solicitud + su comentario inicial (auditado). */
  private async insertarEspecial(
    fila: Record<string, unknown>,
    justificacion: string,
    actorUid: string,
  ): Promise<{ idCxp: string }> {
    const idCxp = fila.idCxp as string;
    const db = this.supabase.comoActor(actorUid);
    const { error } = await db.from('cxp').insert(fila as never);
    if (error) {
      this.logger.error(`Error creando solicitud especial: ${error.message}`);
      throw new InternalServerErrorException('No se pudo crear la solicitud.');
    }
    await db.from('cxpComentarios').insert({
      idCxpComentarios: this.generarId(10),
      idCxP: idCxp,
      status: true,
      uidr: actorUid,
      tipo: 1,
      comentario: justificacion,
    });
    return { idCxp };
  }

  /** Campos base compartidos por todos los tipos especiales. */
  private filaBase(idCxp: string, actorUid: string, uidGerente: string) {
    return {
      idCxp,
      uidr: actorUid,
      status: true,
      fecSolicitud: new Date().toISOString().split('T')[0]!,
      montoAplicado: 0,
      uidGerente,
      nomCFDI: '',
      diferido: false,
      tdc: false,
    };
  }

  /** Urgentes (tipoOperacion=2, idEstado=2 → directo a aprobación, esUrgente). */
  async crearUrgente(dto: CrearUrgenteDto, actorUid: string): Promise<{ idCxp: string }> {
    await this.bloqueo.verificar(actorUid, dto.idProveedor);
    const uidGerente = await this.responsableDeCategoria(dto.idCategoria);
    const nombreProveedor = await this.razonSocialProveedor(dto.idProveedor);
    const idCxp = this.generarId(15);
    return this.insertarEspecial(
      {
        ...this.filaBase(idCxp, actorUid, uidGerente),
        idProveedor: dto.idProveedor,
        nombreProveedor,
        tipoProveedor: 1,
        idCategoria: dto.idCategoria,
        concepto: dto.concepto,
        total: dto.total,
        ultimoComentario: dto.justificacion,
        idEstado: 2,
        esUrgente: true,
        completada: false,
        tipoOperacion: 2,
      },
      dto.justificacion,
      actorUid,
    );
  }

  /** Línea de Captura (tipoOperacion=4, idEstado=2). Requiere PDF. */
  async crearLineaCaptura(
    dto: CrearLineaCapturaDto,
    pdf: Buffer,
    actorUid: string,
  ): Promise<{ idCxp: string }> {
    await this.bloqueo.verificar(actorUid, dto.idProveedor);
    const uidGerente = await this.responsableDeCategoria(dto.idCategoria);
    // Duplicado coherente (corrige el chequeo roto de v1): misma línea de captura activa.
    const { data: dup } = await this.supabase.admin
      .from('cxp')
      .select('idCxp')
      .eq('status', true)
      .eq('lineaCaptura', dto.lineaCaptura)
      .limit(1);
    if (dup && dup.length > 0)
      throw new BadRequestException(
        `Ya existe una solicitud con la línea de captura ${dto.lineaCaptura}.`,
      );
    const nombreProveedor = await this.razonSocialProveedor(dto.idProveedor);
    const idCxp = this.generarId(15);
    const urlCFDI = await this.subirComprobante(pdf, dto.idProveedor, idCxp);
    return this.insertarEspecial(
      {
        ...this.filaBase(idCxp, actorUid, uidGerente),
        idProveedor: dto.idProveedor,
        nombreProveedor,
        tipoProveedor: 1,
        idCategoria: dto.idCategoria,
        concepto: dto.concepto,
        total: dto.total,
        lineaCaptura: dto.lineaCaptura,
        referencia: dto.referencia,
        fechaLimite: dto.fechaLimite,
        pagoInmediato: dto.pagoInmediato,
        urlCFDI,
        ultimoComentario: dto.justificacion,
        idEstado: 2,
        esUrgente: false,
        tipoOperacion: 4,
      },
      dto.justificacion,
      actorUid,
    );
  }

  /**
   * Devoluciones (tipoOperacion=5, idEstado=1). La contraparte es un Inversionista.
   * `archivo` es un documento adjunto OPCIONAL (PDF o imagen, p. ej. la nota de crédito).
   */
  async crearDevolucion(
    dto: CrearDevolucionDto,
    actorUid: string,
    archivo?: { buffer: Buffer; mimetype: string },
  ): Promise<{ idCxp: string }> {
    await this.bloqueo.verificar(actorUid, null); // contraparte = inversionista (sin PPD)
    const uidGerente = await this.responsableDeCategoria(dto.idCategoria);
    const nombreProveedor = await this.nombreInversionista(dto.idInversionista);
    if (!nombreProveedor)
      throw new BadRequestException('El cliente/inversionista no existe.');
    const idCxp = this.generarId(15);
    const urlCFDI = archivo
      ? await this.subirDocumentoDevolucion(archivo, dto.idInversionista, idCxp)
      : null;
    return this.insertarEspecial(
      {
        ...this.filaBase(idCxp, actorUid, uidGerente),
        idProveedor: dto.idInversionista, // la contraparte es un inversionista
        nombreProveedor,
        tipoProveedor: 2, // 2 = inversionista/cliente
        idCategoria: dto.idCategoria,
        concepto: dto.conceptoDevolucion,
        referencia: dto.conceptoDevolucion,
        total: dto.total,
        ...(urlCFDI ? { urlCFDI } : {}),
        ultimoComentario: dto.justificacion,
        idEstado: 1,
        esUrgente: false,
        tipoOperacion: 5,
      },
      dto.justificacion,
      actorUid,
    );
  }

  /** Facturas sin XML (tipoOperacion=6, idEstado=1). Requiere PDF. */
  async crearSinXml(
    dto: CrearSinXmlDto,
    pdf: Buffer,
    actorUid: string,
  ): Promise<{ idCxp: string }> {
    await this.bloqueo.verificar(actorUid, dto.idProveedor);
    const uidGerente = await this.responsableDeCategoria(dto.idCategoria);
    // Duplicado coherente: mismo proveedor + folio activo.
    const { data: dup } = await this.supabase.admin
      .from('cxp')
      .select('idCxp')
      .eq('status', true)
      .eq('idProveedor', dto.idProveedor)
      .eq('folio', dto.folio)
      .limit(1);
    if (dup && dup.length > 0)
      throw new BadRequestException(
        `Ya existe una solicitud de este proveedor con el folio ${dto.folio}.`,
      );
    const nombreProveedor = await this.razonSocialProveedor(dto.idProveedor);
    const idCxp = this.generarId(15);
    const urlCFDI = await this.subirComprobante(pdf, dto.idProveedor, idCxp);
    return this.insertarEspecial(
      {
        ...this.filaBase(idCxp, actorUid, uidGerente),
        idProveedor: dto.idProveedor,
        nombreProveedor,
        tipoProveedor: 1,
        idCategoria: dto.idCategoria,
        concepto: dto.concepto,
        total: dto.total,
        folio: dto.folio,
        fecCFDI: dto.fecFactura,
        fechaLimite: dto.fecFactura,
        moneda: dto.moneda,
        urlCFDI,
        ultimoComentario: dto.justificacion,
        idEstado: 1,
        esUrgente: false,
        tipoOperacion: 6,
      },
      dto.justificacion,
      actorUid,
    );
  }
}
