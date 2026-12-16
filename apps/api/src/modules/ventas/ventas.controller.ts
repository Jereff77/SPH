import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import type { ZodSchema } from 'zod';
import { DashboardService } from './dashboard.service.js';
import { PagosVentaService } from './pagos-venta.service.js';
import { PlanesService } from './planes.service.js';
import { EscriturasService } from './escrituras.service.js';
import { exportarEscriturasQuerySchema, type ExportarEscriturasQuery } from './escrituras.filtros.js';
import { ReportesService } from './reportes.service.js';
import {
  activoPlanSchema,
  comentarioSchema,
  crearPlanPagosSchema,
  docSchema,
  escrituraEstatusSchema,
  escrituraFechaRealSchema,
  inversionistaSchema,
  montosPlanSchema,
  partidaFechaSchema,
  partidaMontoSchema,
  propiedadSchema,
  registrarPagoSchema,
  tipoPagoSchema,
  trasladarSaldoSchema,
  type ActivoPlanDto,
  type CrearPlanPagosDto,
  type DocDto,
  type EscrituraEstatusDto,
  type EscrituraFechaRealDto,
  type InversionistaDto,
  type MontosPlanDto,
  type PartidaFechaDto,
  type PartidaMontoDto,
  type PropiedadDto,
  type RegistrarPagoDto,
  type TipoPagoDto,
  type TrasladarSaldoDto,
} from './ventas.schemas.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { PermisoGuard } from '../../common/auth/permiso.guard.js';
import { RequierePermiso } from '../../common/auth/permisos.decorator.js';
import { CurrentUser } from '../../common/auth/current-user.decorator.js';
import type { AuthUser } from '../../common/auth/auth.types.js';

const LIMITE_ARCHIVO = 15 * 1024 * 1024; // 15 MB

const EXT_POR_MIME: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function toNum(v: string | undefined, def: number): number {
  if (v === undefined || v === '') return def;
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}
function toBool(v: string | undefined): boolean {
  return v === 'true' || v === '1';
}
/**
 * Lista de meses (1-12) desde el query `meses` (CSV, p. ej. "1,3,6"). Si no
 * llega, cae al `mes` único (compat). Filtra valores fuera de rango.
 */
function toMeses(meses: string | undefined, mes: string | undefined, def: number): number[] {
  const fuente = meses && meses.trim() ? meses : mes;
  if (!fuente || !fuente.trim()) return [def];
  const nums = fuente
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 12);
  return nums.length ? [...new Set(nums)] : [def];
}

/** Query repetible (`?x=a&x=b`) o único → arreglo de strings no vacíos (o undefined). */
function toArr(v: string | string[] | undefined): string[] | undefined {
  if (v == null) return undefined;
  const arr = (Array.isArray(v) ? v : [v]).map((s) => s?.trim()).filter((s): s is string => !!s);
  return arr.length ? [...new Set(arr)] : undefined;
}
/** Igual que `toArr` pero a números (descarta los no finitos). */
function toNumArr(v: string | string[] | undefined): number[] | undefined {
  const a = toArr(v);
  if (!a) return undefined;
  const nums = a.map((s) => Number(s)).filter((n) => Number.isFinite(n));
  return nums.length ? [...new Set(nums)] : undefined;
}

/**
 * Módulo Ventas (Inversionistas/Propietarios). Dashboard (clave 600) y Planes +
 * Configuración (clave 610). Todas las escrituras se auditan (comoActor).
 */
@Controller('ventas')
@UseGuards(JwtAuthGuard, PermisoGuard)
export class VentasController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly pagos: PagosVentaService,
    private readonly planes: PlanesService,
    private readonly escrituras: EscriturasService,
    private readonly reportes: ReportesService,
  ) {}

  // ============================ Dashboard (600) ============================

  @Get('dashboard/filtros')
  @RequierePermiso(600)
  filtros() {
    return this.dashboard.filtros();
  }

  @Get('dashboard/tabla')
  @RequierePermiso(600)
  tabla(
    @Query('anio') anio?: string,
    @Query('mes') mes?: string,
    @Query('meses') meses?: string,
    @Query('activo') activo?: string,
  ) {
    const ahora = new Date();
    return this.dashboard.tabla({
      anio: toNum(anio, ahora.getFullYear()),
      meses: toMeses(meses, mes, ahora.getMonth() + 1),
      activo: activo === undefined ? true : toBool(activo),
    });
  }

  @Get('dashboard/tarjetas')
  @RequierePermiso(600)
  tarjetas(
    @Query('anio') anio?: string,
    @Query('mes') mes?: string,
    @Query('meses') meses?: string,
    @Query('activo') activo?: string,
  ) {
    const ahora = new Date();
    return this.dashboard.tarjetas(
      toNum(anio, ahora.getFullYear()),
      toMeses(meses, mes, ahora.getMonth() + 1),
      activo === undefined ? true : toBool(activo),
    );
  }

  @Get('dashboard/rentas')
  @RequierePermiso(600)
  rentas(
    @Query('anio') anio?: string,
    @Query('mes') mes?: string,
    @Query('meses') meses?: string,
    @Query('tipo') tipo?: string,
  ) {
    const ahora = new Date();
    return this.dashboard.rentas(
      toNum(anio, ahora.getFullYear()),
      toMeses(meses, mes, ahora.getMonth() + 1),
      tipo || 'Todos',
    );
  }

  @Get('dashboard/pagos/:idPdpDet')
  @RequierePermiso(600)
  detallePagos(@Param('idPdpDet') idPdpDet: string) {
    return this.dashboard.detallePagos(idPdpDet);
  }

  @Post('dashboard/pagos/:idPdpDet')
  @RequierePermiso(600)
  @UseInterceptors(FileInterceptor('comprobante', { limits: { fileSize: LIMITE_ARCHIVO } }))
  async registrarPago(
    @CurrentUser() actor: AuthUser,
    @Param('idPdpDet') idPdpDet: string,
    @Body(new ZodValidationPipe(registrarPagoSchema)) dto: RegistrarPagoDto,
    @UploadedFile() comprobante?: Express.Multer.File,
  ) {
    const arch = comprobante
      ? {
          buffer: comprobante.buffer,
          contentType: comprobante.mimetype,
          ext: EXT_POR_MIME[comprobante.mimetype] ?? 'bin',
        }
      : null;
    return this.pagos.registrarPago(idPdpDet, dto, arch, actor.uid);
  }

  @Delete('dashboard/pagos/:idPago')
  @RequierePermiso(600)
  async eliminarPago(@CurrentUser() actor: AuthUser, @Param('idPago') idPago: string) {
    await this.pagos.eliminarPago(idPago, actor.uid);
    return { ok: true };
  }

  /** Adjunta/reemplaza el comprobante PDF de un pago ya registrado (sin recrearlo). */
  @Post('dashboard/pagos/:idPago/comprobante')
  @RequierePermiso(600)
  @UseInterceptors(FileInterceptor('comprobante', { limits: { fileSize: LIMITE_ARCHIVO } }))
  async subirComprobantePago(
    @CurrentUser() actor: AuthUser,
    @Param('idPago') idPago: string,
    @UploadedFile() comprobante?: Express.Multer.File,
  ) {
    if (!comprobante) throw new BadRequestException('Falta el archivo del comprobante.');
    return this.pagos.subirComprobante(
      idPago,
      {
        buffer: comprobante.buffer,
        contentType: comprobante.mimetype,
        ext: EXT_POR_MIME[comprobante.mimetype] ?? 'bin',
      },
      actor.uid,
    );
  }

  // ============================ Planes (610) ============================

  @Get('planes/inversionistas')
  @RequierePermiso(610)
  inversionistas() {
    return this.planes.inversionistas();
  }

  @Get('planes/propiedades')
  @RequierePermiso(610)
  propiedades(@Query('idInversionista') idInversionista: string) {
    return this.planes.propiedadesDe(idInversionista);
  }

  @Get('planes/plan/:idPropiedad')
  @RequierePermiso(610)
  plan(@Param('idPropiedad') idPropiedad: string) {
    return this.planes.planDePagos(idPropiedad);
  }

  @Get('planes/renta-garantizada/:idPropiedad')
  @RequierePermiso(610)
  rentaGarantizada(@Param('idPropiedad') idPropiedad: string) {
    return this.planes.rentaGarantizada(idPropiedad);
  }

  @Get('planes/renta-administrada/:idPropiedad')
  @RequierePermiso(610)
  rentaAdministrada(@Param('idPropiedad') idPropiedad: string) {
    return this.planes.rentaAdministrada(idPropiedad);
  }

  // ----- Comentarios de una parcialidad -----
  @Get('planes/comentarios/:idPdpDet')
  @RequierePermiso(610)
  comentarios(@Param('idPdpDet') idPdpDet: string) {
    return this.planes.comentariosDe(idPdpDet);
  }

  @Post('planes/comentarios/:idPdpDet')
  @RequierePermiso(610)
  async agregarComentario(
    @CurrentUser() actor: AuthUser,
    @Param('idPdpDet') idPdpDet: string,
    @Body(new ZodValidationPipe(comentarioSchema)) dto: { comentario: string },
  ) {
    await this.planes.agregarComentario(idPdpDet, dto.comentario, actor.uid);
    return { ok: true };
  }

  // ----- Config: Datos Generales -----
  @Get('planes/inversionista/:id')
  @RequierePermiso(610)
  getInversionista(@Param('id') id: string) {
    return this.planes.getInversionista(id);
  }

  @Patch('planes/inversionista/:id')
  @RequierePermiso(610)
  async actualizarInversionista(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(inversionistaSchema)) dto: InversionistaDto,
  ) {
    await this.planes.actualizarInversionista(id, dto, actor.uid);
    return { ok: true };
  }

  // ----- Config: Documentos -----
  @Get('planes/docs')
  @RequierePermiso(610)
  docs(@Query('idInversionista') idInversionista: string) {
    return this.planes.listarDocs(idInversionista);
  }

  @Post('planes/docs')
  @RequierePermiso(610)
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: LIMITE_ARCHIVO } }))
  async subirDoc(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(docSchema)) dto: DocDto,
    @UploadedFile() archivo?: Express.Multer.File,
  ) {
    if (!archivo) throw new BadRequestException('Falta el archivo del documento.');
    return this.planes.subirDoc(
      dto,
      {
        buffer: archivo.buffer,
        contentType: archivo.mimetype,
        ext: EXT_POR_MIME[archivo.mimetype] ?? 'bin',
      },
      actor.uid,
    );
  }

  @Delete('planes/docs/:idDocumento')
  @RequierePermiso(610)
  async eliminarDoc(
    @CurrentUser() actor: AuthUser,
    @Param('idDocumento') idDocumento: string,
  ) {
    await this.planes.eliminarDoc(idDocumento, actor.uid);
    return { ok: true };
  }

  // ----- Config: Propiedades -----
  @Get('planes/parques')
  @RequierePermiso(610)
  parques() {
    return this.planes.parquesDisponibles();
  }

  @Get('planes/naves-disponibles')
  @RequierePermiso(610)
  navesDisponibles(@Query('idParque') idParque?: string) {
    return this.planes.navesDisponibles(idParque || undefined);
  }

  @Post('planes/propiedades')
  @RequierePermiso(610)
  async vincularNave(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(propiedadSchema)) dto: PropiedadDto,
  ) {
    return this.planes.vincularNave(dto, actor.uid);
  }

  @Delete('planes/propiedades/:idPropiedad')
  @RequierePermiso(610)
  async desvincularNave(
    @CurrentUser() actor: AuthUser,
    @Param('idPropiedad') idPropiedad: string,
    @Query('motivo') motivo?: string,
  ) {
    // El motivo (opcional) alimenta la trazabilidad de la nave (motivoBaja, auditado).
    // Se acota aquí; se guarda parametrizado en el service (sin SQL en string).
    return this.planes.desvincularNave(idPropiedad, actor.uid, motivo?.slice(0, 400));
  }

  // ----- Plan de Pagos: cambiar tipo de pago de una parcialidad -----
  @Patch('planes/tipo-pago/:idPdpDet')
  @RequierePermiso(610)
  async actualizarTipoPago(
    @CurrentUser() actor: AuthUser,
    @Param('idPdpDet') idPdpDet: string,
    @Body(new ZodValidationPipe(tipoPagoSchema)) dto: TipoPagoDto,
  ) {
    return this.planes.actualizarTipoPago(idPdpDet, dto.tipoPago, actor.uid);
  }

  // ----- Config: Crear Plan de Pagos -----
  @Post('planes/plan-pagos')
  @RequierePermiso(610)
  async crearPlanPagos(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(crearPlanPagosSchema)) dto: CrearPlanPagosDto,
  ) {
    return this.planes.crearPlanPagos(dto, actor.uid);
  }

  // ----- Config: Activar/Desactivar Plan de Pagos (pdpActivo) -----
  @Patch('planes/plan/:idPropiedad/activo')
  @RequierePermiso(610)
  async setActivoPlan(
    @CurrentUser() actor: AuthUser,
    @Param('idPropiedad') idPropiedad: string,
    @Body(new ZodValidationPipe(activoPlanSchema)) dto: ActivoPlanDto,
  ) {
    return this.planes.setActivoPlan(idPropiedad, dto.activo, actor.uid);
  }

  // ----- Config: Edición del PDP (solo plan inactivo) -----
  @Get('planes/pdp/:idPropiedad')
  @RequierePermiso(610)
  cabeceraPdp(@Param('idPropiedad') idPropiedad: string) {
    return this.planes.cabeceraPdp(idPropiedad);
  }

  @Patch('planes/plan/:idPropiedad/montos')
  @RequierePermiso(610)
  async editarMontosPlan(
    @CurrentUser() actor: AuthUser,
    @Param('idPropiedad') idPropiedad: string,
    @Body(new ZodValidationPipe(montosPlanSchema)) dto: MontosPlanDto,
  ) {
    return this.planes.editarMontosPlan(idPropiedad, dto.terreno, dto.obra, actor.uid);
  }

  @Post('planes/plan/:idPropiedad/partida')
  @RequierePermiso(610)
  async agregarPartida(
    @CurrentUser() actor: AuthUser,
    @Param('idPropiedad') idPropiedad: string,
  ) {
    return this.planes.agregarPartida(idPropiedad, actor.uid);
  }

  @Patch('planes/partida/:idPdpDet/monto')
  @RequierePermiso(610)
  async editarMontoPartida(
    @CurrentUser() actor: AuthUser,
    @Param('idPdpDet') idPdpDet: string,
    @Body(new ZodValidationPipe(partidaMontoSchema)) dto: PartidaMontoDto,
  ) {
    return this.planes.editarMontoPartida(idPdpDet, dto.monto, actor.uid);
  }

  @Patch('planes/partida/:idPdpDet/fecha')
  @RequierePermiso(610)
  async editarFechaPartida(
    @CurrentUser() actor: AuthUser,
    @Param('idPdpDet') idPdpDet: string,
    @Body(new ZodValidationPipe(partidaFechaSchema)) dto: PartidaFechaDto,
  ) {
    return this.planes.editarFechaPartida(idPdpDet, dto.fecha, actor.uid);
  }

  @Delete('planes/partida/:idPdpDet')
  @RequierePermiso(610)
  async eliminarPartida(
    @CurrentUser() actor: AuthUser,
    @Param('idPdpDet') idPdpDet: string,
  ) {
    return this.planes.eliminarPartida(idPdpDet, actor.uid);
  }

  /** Elimina el plan completo (solo desactivado y sin pagos); libera la propiedad. */
  @Delete('planes/plan/:idPropiedad')
  @RequierePermiso(610)
  async eliminarPlanPagos(
    @CurrentUser() actor: AuthUser,
    @Param('idPropiedad') idPropiedad: string,
  ) {
    return this.planes.eliminarPlanPagos(idPropiedad, actor.uid);
  }

  // ----- Trasladar saldo entre parcialidades (candado: clave 611) -----
  /**
   * Traslada saldo de una parcialidad a otra **futura** del mismo plan. Acción
   * candada con la clave **611** (independiente de la 610 de Planes): solo los
   * usuarios con ese permiso pueden aplicarla. Conserva el total del plan, por lo
   * que NO requiere desactivarlo.
   */
  @Patch('planes/trasladar-saldo')
  @RequierePermiso(611)
  async trasladarSaldo(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(trasladarSaldoSchema)) dto: TrasladarSaldoDto,
  ) {
    return this.planes.trasladarSaldo(dto, actor.uid);
  }

  // ============================ Dashboard gráfico (620) ============================

  @Get('reporte')
  @RequierePermiso(620)
  reporteGrafico(@Query('anio') anio?: string, @Query('meses') meses?: string) {
    // Meses (CSV "1,3,6"); vacío = todo el año (sin caer a un mes por defecto).
    const sel = (meses ?? '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 12);
    return this.dashboard.reporteGrafico(toNum(anio, new Date().getFullYear()), [...new Set(sel)]);
  }

  // ============================ Reportes (620) ============================

  @Get('reportes/combos')
  @RequierePermiso(620)
  reporteCombos(@Query('sinA3') sinA3?: string) {
    return this.reportes.combosFiltros(toBool(sinA3));
  }

  @Get('reportes/filtros')
  @RequierePermiso(620)
  reporteFiltros(@Query('tipo') tipo: string, @Query('sinA3') sinA3?: string) {
    return this.reportes.valoresUnicos(toNum(tipo, 1), toBool(sinA3));
  }

  @Get('reportes/filtros-dependientes')
  @RequierePermiso(620)
  reporteFiltrosDependientes(
    @Query('razonsocial') razonsocial?: string,
    @Query('parque') parque?: string,
  ) {
    return this.reportes.filtrosDependientes(razonsocial, parque);
  }

  @Get('reportes/edo-cuenta')
  @RequierePermiso(620)
  reporteEdoCuenta(
    @Query('anio') anio?: string | string[],
    @Query('mes') mes?: string | string[],
    @Query('razonsocial') razonsocial?: string | string[],
    @Query('parque') parque?: string | string[],
    @Query('propiedad') propiedad?: string | string[],
  ) {
    return this.reportes.estadoCuenta({
      anios: toNumArr(anio),
      meses: toNumArr(mes),
      razonsocial: toArr(razonsocial),
      parque: toArr(parque),
      propiedad: toArr(propiedad),
    });
  }

  @Get('reportes/vencidos')
  @RequierePermiso(620)
  reporteVencidos(
    @Query('anio') anio?: string | string[],
    @Query('mes') mes?: string | string[],
    @Query('razonsocial') razonsocial?: string | string[],
    @Query('parque') parque?: string | string[],
    @Query('propiedad') propiedad?: string | string[],
  ) {
    return this.reportes.saldosVencidos({
      anios: toNumArr(anio),
      meses: toNumArr(mes),
      razonsocial: toArr(razonsocial),
      parque: toArr(parque),
      propiedad: toArr(propiedad),
    });
  }

  @Get('reportes/vencidos-resumen')
  @RequierePermiso(620)
  reporteVencidosResumen(
    @Query('anio') anio?: string | string[],
    @Query('mes') mes?: string | string[],
    @Query('razonsocial') razonsocial?: string | string[],
  ) {
    return this.reportes.resumenVencidos({
      anios: toNumArr(anio),
      meses: toNumArr(mes),
      razonsocial: toArr(razonsocial),
    });
  }

  @Get('reportes/vencidos-evolucion')
  @RequierePermiso(620)
  reporteVencidosEvolucion(
    @Query('razonsocial') razonsocial?: string | string[],
    @Query('parque') parque?: string | string[],
  ) {
    return this.reportes.evolucionVencidos(toArr(razonsocial), toArr(parque));
  }

  // ============================ Escrituras (630) ============================

  @Get('escrituras')
  @RequierePermiso(630)
  listarEscrituras() {
    return this.escrituras.listar();
  }

  /**
   * Exporta Escrituras a Excel/PDF. ⛔ La arma el servidor: el cliente solo manda `formato` y el ESTADO de
   * filtros (`filtros` = JSON `{columna: [valores]}`, `q` = búsqueda, `orden` = `columna:asc|desc`), validado
   * con Zod; el servidor vuelve a consultar y filtrar. Clave 630 (ver) o 631 (exportar): cualquiera basta.
   * Va ANTES de las rutas con parámetro (`escrituras/:idNave/...`) para que nada la capture.
   */
  @Get('escrituras/exportar')
  @RequierePermiso(630, 631)
  async exportarEscrituras(
    @CurrentUser() actor: AuthUser,
    // El esquema transforma la entrada (JSON de filtros → objeto): el pipe pide entrada = salida, de ahí el tipado por su salida.
    @Query(
      new ZodValidationPipe(
        exportarEscriturasQuerySchema as unknown as ZodSchema<ExportarEscriturasQuery>,
        'DATOS_INVALIDOS',
      ),
    )
    q: ExportarEscriturasQuery,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const a = await this.escrituras.exportar(q, actor.uid);
    res.set({
      'Content-Type': a.contentType,
      'Content-Disposition': `attachment; filename="${a.nombre}"`,
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(a.buffer);
  }

  /** Estatus manual de escrituración de una nave (Escriturada / Pendiente). */
  @Patch('escrituras/:idNave/estatus')
  @RequierePermiso(630)
  async actualizarEstatusEscritura(
    @CurrentUser() actor: AuthUser,
    @Param('idNave') idNave: string,
    @Body(new ZodValidationPipe(escrituraEstatusSchema)) dto: EscrituraEstatusDto,
  ) {
    return this.escrituras.actualizarEstatus(idNave, dto.escriturada, dto.fecha, actor.uid);
  }

  /** Fecha real de escrituración de una nave (`null` la limpia). */
  @Patch('escrituras/:idNave/fecha-escrituracion')
  @RequierePermiso(630)
  async actualizarFechaEscrituracion(
    @CurrentUser() actor: AuthUser,
    @Param('idNave') idNave: string,
    @Body(new ZodValidationPipe(escrituraFechaRealSchema)) dto: EscrituraFechaRealDto,
  ) {
    return this.escrituras.actualizarFechaEscrituracion(idNave, dto.fecha, actor.uid);
  }
}
