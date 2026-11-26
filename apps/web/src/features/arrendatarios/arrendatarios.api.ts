import { api } from '@/lib/api';
import type { EventoHistorial } from '@/components/notas/notas.api';

// ============================ Planes de Renta ============================

export interface ArrendatarioOpt {
  idInversionista: string;
  nombre: string | null;
  apellido1: string | null;
  apellido2: string | null;
  razonsocial: string | null;
}

/**
 * Nombre a mostrar de un arrendatario. Igual que en Ventas: se prioriza la razón
 * social; si está vacía, se arma con nombre + apellidos. (Gotcha del módulo:
 * el "arrendador" es un registro de `inversionista`.)
 */
export function nombreArrendatario(a: {
  nombre?: string | null;
  apellido1?: string | null;
  apellido2?: string | null;
  razonsocial?: string | null;
}): string {
  return a.razonsocial?.trim()
    ? a.razonsocial
    : [a.nombre, a.apellido1, a.apellido2].filter(Boolean).join(' ');
}

/** Nave arrendada (vista `v_arrendadasNaves`). */
export interface PropiedadArrendada {
  idNavArrend: string;
  idArrendadoPdp: string | null;
  nomDescriptivo: string | null;
  idParque: string | null;
  idNave: string | null;
  nomParque: string | null;
  numNave: number | null;
  numNaveNAME: string | null;
  tienePdp: boolean | null;
  pdpActivo: boolean | null;
}

export type ArrePdpVigente = 'Si' | '3 Meses' | '2 Meses' | '1 Mes' | 'No';

/** Cabecera de un plan de pago de renta (`arrePdp`). */
export interface PlanRenta {
  idArrePdp: string;
  idNavArrend: string | null;
  idArrendador: string | null;
  fecInicio: string | null;
  fecFin: string | null;
  plazo: number | null;
  deposito: number | null;
  precioM2: number | null;
  construccionM2: number | null;
  rtaBase: number | null;
  INPC: number | null;
  INPCPlus: number | null;
  pm2Admin: number | null;
  pm2Mtto: number | null;
  pm2Vig: number | null;
  Moneda: string | null;
  vigente: boolean | null;
  arrePdpVigente: ArrePdpVigente | null;
  contratoFirmado: boolean;
  idContratoDoc: string | null;
}

/** Fila de la corrida resumida (RPC `arrepdpdetalle_obtener_resumen_por_plan`). */
export interface ResumenPartida {
  numPartida: number;
  anio: number;
  fecha: string;
  pm2: number;
  constM2: number;
  INPC: number;
  ptsINPC: number;
  totalINPC: number;
  ciclo: number;
  total_cantidad: number;
  /** Solo si el mes mezcla monedas: total por moneda (la del plan primero). */
  montos?: Array<{ moneda: string; total: number }>;
  idArrePdp: string;
  pdpactivo: boolean;
}

export type MesGratis = 'No' | 'Si' | 'Medio';

/** Partida del detalle (`arrePdpDetalle`) — incluye flag de cortesía. */
export interface DetallePartida {
  idArrePdpDet: string;
  idArrePdp: string;
  numPartida: number | null;
  anio: number | null;
  ciclo: number | null;
  concepto: string | null;
  fecha: string | null;
  pm2: number | null;
  constM2: number | null;
  INPC: number | null;
  ptsINPC: number | null;
  inpcTotal: number | null;
  cantidad: number | null;
  cantidadAplicada: number | null;
  tieneMesGratis: MesGratis | null;
  comprobantePago: string | null;
  fecPago: string | null;
  moneda: string | null;
}

export interface InpcRow {
  id: string;
  anio: number | null;
  mes: number | null;
  inpc: number | null;
}

export interface DatosGeneralesArre {
  idInversionista: string;
  personalidad: string | null;
  nombre: string | null;
  apellido1: string | null;
  apellido2: string | null;
  razonsocial: string | null;
  fecNacimiento: string | null;
  telefono: string | null;
  correo: string | null;
  RFC: string | null;
  CURP: string | null;
}

export interface DocArreRow {
  idDocumento: string;
  titulo: string | null;
  descripcion: string | null;
  urldoc: string | null;
}

export interface ParqueOpcion {
  idParque: string;
  nomParque: string | null;
}

export interface NaveDisponible {
  idNave: string;
  idParque: string | null;
  numNave: number | null;
  numNaveNAME: string | null;
  lote: number | null;
  mza: number | null;
  terreno: number | null;
  construccion: number | null;
  precio: number | null;
}

export interface CrearPlanRentaInput {
  idArrendador: string;
  fecInicio: string;
  plazo: number;
  m2Construccion: number;
  deposito: number;
  precioM2: number;
  pm2Admin: number;
  pm2Mtto: number;
  pm2Vig: number;
  inpcPlus: number;
  moneda: 'MXN' | 'USD';
  cortesiaRenta: number;
  cortesiaAdmin: number;
  cortesiaMtto: number;
  cortesiaVig: number;
}

export interface EditarCampoInput {
  anioDesde: number;
  concepto: string;
  campo: 'pm2' | 'constM2' | 'INPC' | 'ptsINPC';
  valor: number;
}

export interface CambiarMonedaInput {
  anioDesde: number;
  concepto: string;
  moneda: 'MXN' | 'USD';
  /** true = solo revisa el alcance y los pagos, sin cambiar nada. */
  simular?: boolean;
}

export interface CambiarMonedaResultado {
  ok: true;
  partidasAlcance: number;
  partidasCambiadas: number;
}

export interface ConceptoInput {
  concepto: string;
  monto: number;
  mesInicio: number;
  periodo: number;
  dividir: boolean;
}

/** Datos para precargar el formulario de renovación (último mes del plan anterior). */
export interface RenovacionPrecarga {
  idArrePdp: string;
  fecInicio: string;
  fecFinActual: string | null;
  arrePdpVigente: ArrePdpVigente | null;
  plazo: number;
  m2Construccion: number;
  deposito: number;
  precioM2: number;
  pm2Admin: number;
  pm2Mtto: number;
  pm2Vig: number;
  inpcPlus: number;
  moneda: 'MXN' | 'USD';
}

export interface RenovarInput {
  plazo: number;
  m2Construccion: number;
  deposito: number;
  precioM2: number;
  pm2Admin: number;
  pm2Mtto: number;
  pm2Vig: number;
  inpcPlus: number;
  moneda: 'MXN' | 'USD';
  cortesiaRenta: number;
  cortesiaAdmin: number;
  cortesiaMtto: number;
  cortesiaVig: number;
  /** Traspaso de depósito de contratos anteriores (opcional; sin él no hay traspaso). */
  traspaso?: TraspasarInput;
}

/**
 * Respuesta de `POST planes/:id/renovar` (02-TRD §2): el plan se crea siempre (HTTP 200);
 * el traspaso va después y puede salir `omitido`, `aplicado` (con sus totales) o `fallido`.
 */
export interface RenovarResultado {
  idArrePdp: string;
  mensaje: string;
  traspaso:
    | { estado: 'omitido' }
    | ({ estado: 'aplicado' } & TraspasarResultado)
    | { estado: 'fallido'; codigo: string; mensaje: string };
}

// ====================== Traspaso de depósito de garantía (02-TRD §2) ======================
// Tipos espejo de los DTO de `apps/api/.../traspasos-deposito.service.ts`.

/**
 * Motivo por el que un candidato a origen no se puede elegir (lo decide la BD:
 * `arre_traspaso_candidatos`; la pantalla solo lo muestra).
 */
export type BloqueoTraspaso =
  | 'DEPOSITO_AMBIGUO'
  | 'MONEDA_DISTINTA'
  | 'DEPOSITO_NO_ESTANDAR'
  | 'DEPOSITO_EN_CERO'
  | 'YA_TRASPASADO'
  | 'INCLUIDO_EN_SIGUIENTE'
  | 'SUCESOR_SIN_DEPOSITO';

/** Cómo se relaciona el candidato con el destino (la API lo calcula). */
export type TipoCandidato = 'RENOVADO' | 'MISMA_NAVE' | 'HERMANA';

/**
 * Candidato a origen de un traspaso: fila de `arre_traspaso_candidatos` (05 §3-B) más la
 * nave y el parque que añade la API. Los importes del depósito llegan con hasta 4
 * decimales (p. ej. 237,002.955): mostrar con `montoExacto`, nunca con `moneda`.
 */
export interface TraspasoCandidato {
  idArrePdp: string;
  idNavArrend: string;
  idArrePdpDet: string;
  fecInicio: string | null;
  fecFin: string | null;
  /** Fin real del contrato (la cancelación anticipada, si existe, o el fin). */
  finEfectivo: string | null;
  /** true = misma nave que el destino; false = nave hermana (vence el día anterior). */
  mismaNave: boolean;
  tipo: TipoCandidato;
  /** Número/nombre de la nave sin el prefijo («12»); se muestra como «Nave 12». */
  nave: string | null;
  parque: string | null;
  /** Moneda efectiva de la partida de depósito ('MXN' | 'USD'). */
  moneda: string | null;
  cantidad: number;
  recibido: number;
  emitido: number;
  /** `cantidad + recibido − emitido` (D5): lo que este plan puede traspasar hoy. */
  disponible: number;
  /** Depósito que dice el plan (`arrePdp.deposito`); distinto de `cantidad` si la corrida está en 0. */
  depositoPlan: number | null;
  bloqueo: BloqueoTraspaso | null;
  /** Texto del bloqueo escrito por la API (respaldo si el código no se conoce). */
  bloqueoTexto: string | null;
}

/** Cuerpo de `POST planes/:id/traspasos` (el cliente NO envía montos, D3). */
export interface TraspasarInput {
  origenes: string[];
  /** yyyy-MM-dd, no futura. */
  fecTraspaso: string;
  /** 10–400 caracteres (folio o número de contrato del depósito anterior). */
  nota: string;
  confirmado: true;
  /** UUID por envío (D15): el mismo valor en un reintento evita duplicar. */
  claveIdempotencia: string;
}

/** Respuesta de `POST planes/:id/traspasos`. */
export interface TraspasarResultado {
  total: number;
  cantidadRestante: number;
  pagadaPorTraspaso: boolean;
  /** true si era un reintento del mismo envío (idempotencia): no se duplicó nada. */
  yaAplicado: boolean;
  traspasos: Array<{ id: string; idArrePdpOrigen: string; monto: number }>;
}

/** Partida de depósito del plan con sus cifras (`GET planes/:id/deposito`). */
export interface DepositoPlanResumen {
  idArrePdpDet: string;
  moneda: string | null;
  /** Monto actual de la partida (ya descontados los traspasos recibidos). */
  cantidad: number;
  recibido: number;
  emitido: number;
  /** `cantidad + recibido`: lo que valía la partida antes de recibir traspasos. */
  contractual: number;
  porCobrar: number;
  /** `cantidad + recibido − emitido` (D5): lo que el plan puede emitir hoy. */
  disponible: number;
  /** La partida tiene `fecPago` (pago bancario real o pagada por traspaso). */
  pagada: boolean;
  fecPago: string | null;
  /** Una fila recibida aplicada dejó la partida en 0 → «Pagado por traspaso». */
  pagadaPorTraspaso: boolean;
}

/** Identificación legible de un plan (la contraparte de un traspaso). */
export interface PlanEtiqueta {
  idArrePdp: string;
  nave: string | null;
  parque: string | null;
  fecInicio: string | null;
  fecFin: string | null;
}

/** Una fila de traspaso vista desde el plan consultado (`direccion`). */
export interface TraspasoDto {
  id: string;
  /** `recibido` = el plan consultado es el destino; `emitido` = es el origen. */
  direccion: 'recibido' | 'emitido';
  estado: 'aplicado' | 'revertido';
  monto: number;
  moneda: string | null;
  fecTraspaso: string;
  nota: string;
  /** Esta fila dejó el destino en 0 (pagado por traspaso, sin pago bancario). */
  marcoPagada: boolean;
  /** El otro plan del par (origen si `recibido`, destino si `emitido`). */
  contraparte: PlanEtiqueta | null;
  registro: { uid: string; autor: string | null; fecha: string };
  reversion: { uid: string | null; autor: string | null; fecha: string; motivo: string | null } | null;
}

export interface DepositoPlanRespuesta {
  deposito: DepositoPlanResumen | null;
  traspasos: TraspasoDto[];
}

/** Partida candidata a cancelación (mes de la corrida). */
export interface CancelacionPartida {
  numPartida: number;
  fecha: string;
  monto: number;
  pagada: boolean;
}

/** Precarga del modal de cancelación anticipada. */
export interface CancelacionPrecarga {
  /** Primera partida cancelable (último mes pagado + 1). */
  primerCancelable: number;
  partidas: CancelacionPartida[];
}

export interface CancelarAnticipadoInput {
  /** Primera partida que YA NO se cobra; se conservan las anteriores. */
  numPartidaCorte: number;
  motivo: string;
}

/** Fila del reporte de Cancelaciones Anticipadas. */
export interface CancelacionReporteRow {
  idArrePdp: string;
  arrendatario: string;
  parque: string | null;
  nave: string | null;
  fecInicio: string | null;
  fecFin: string | null;
  fecCancelacion: string | null;
  motivo: string | null;
  cancelo: string | null;
  moneda: string | null;
}

/** Fila del reporte de Vencimientos: contrato activo vencido o por vencer. */
export interface VencimientoReporteRow {
  idArrePdp: string;
  idNavArrend: string;
  arrendatario: string;
  parque: string | null;
  nave: string | null;
  fecInicio: string | null;
  fecFin: string | null;
  /** 'No' (vencido) | '1 Mes' | '2 Meses' | '3 Meses'. */
  estado: string;
  rentaBase: number;
  moneda: string | null;
}

/** Columnas del reporte «Traspasos de depósito» (lista blanca de filtros y de orden; igual en el API). */
export type ColumnaTraspaso =
  | 'fecha'
  | 'arrendatario'
  | 'contratoOrigen'
  | 'contratoDestino'
  | 'monto'
  | 'dejoEnCero'
  | 'estado'
  | 'nota'
  | 'registradoPor'
  | 'revertidoPor';

/** Fila del reporte «Traspasos de depósito»: un traspaso (una fila por contrato de origen → destino). */
export interface TraspasoReporteRow {
  id: string;
  /** `aaaa-mm-dd`. */
  fecTraspaso: string;
  arrendatario: string;
  /** «Nave 12 · Acupark II». */
  contratoOrigen: string;
  /** «01/12/2023 – 30/11/2026» (vacío si no se pudo identificar). */
  vigenciaOrigen: string;
  contratoDestino: string;
  vigenciaDestino: string;
  monto: number;
  moneda: string;
  /** El traspaso dejó en 0 el depósito del contrato nuevo. */
  dejoEnCero: boolean;
  estado: 'aplicado' | 'revertido';
  nota: string;
  registradoPor: string;
  /** `aaaa-mm-ddTHH:mm` en hora de México (se muestra literal con `fechaCorta(x, true)`). */
  fechaRegistro: string;
  revertidoPor: string | null;
  fechaReversion: string | null;
  motivoReversion: string | null;
  /** Texto de cada columna para filtrar: lo que lista el filtro Excel y lo que se manda al exportar. */
  filtro: Record<ColumnaTraspaso, string>;
  /** Arrendatario, nave, parque y nota sin acentos y en minúsculas (buscador general). */
  busqueda: string;
}

export interface TotalesTraspasos {
  aplicados: number;
  revertidos: number;
  /** Monto traspasado por divisa, solo de los aplicados (MXN y USD nunca se suman). */
  porDivisa: Array<{ moneda: string; monto: number }>;
}

export interface ReporteTraspasos {
  filas: TraspasoReporteRow[];
  totales: TotalesTraspasos;
}

/** Estado de filtros de la tabla que se manda al exportar (el servidor vuelve a consultar y filtra). */
export interface ExportarTraspasosParams {
  formato: 'xlsx' | 'pdf';
  /** `{ columna: [valores seleccionados] }`; solo las columnas con filtro activo. */
  filtros: Partial<Record<ColumnaTraspaso, string[]>>;
  q: string;
  orden?: { col: ColumnaTraspaso; dir: 'asc' | 'desc' };
}

/** Plan (arrePdp) de una nave para el selector del estado de cuenta. */
export interface EstadoCuentaPlanOpcion {
  idArrePdp: string;
  fecInicio: string | null;
  fecFin: string | null;
  plazo: number | null;
  moneda: string | null;
  vigencia: string | null;
}

/** Nave arrendada con sus planes (selectores Parque → Nave → Plan). */
export interface EstadoCuentaNave {
  idNavArrend: string;
  idParque: string;
  parque: string;
  nave: string;
  arrendatario: string;
  planes: EstadoCuentaPlanOpcion[];
}

/** Cabecera del estado de cuenta (datos del plan arrePdp). */
export interface EstadoCuentaCabecera {
  idArrePdp: string;
  arrendatario: string;
  parque: string;
  nave: string;
  moneda: string;
  estado: 'VIGENTE' | 'TERMINADO' | 'CANCELADO';
  fecInicio: string | null;
  fecFin: string | null;
  plazo: number | null;
  deposito: number;
  vigencia: string | null;
  precioM2: number;
  construccionM2: number;
  pm2Admin: number;
  pm2Mtto: number;
  pm2Vig: number;
  inpcPlus: number;
  /** Depósito recibido por traspaso de otros contratos (D14). Ausente si el plan no tiene traspasos. */
  depositoTraspasado?: number;
  /** Depósito que aún falta cobrar en efectivo (D14). */
  depositoPorCobrar?: number;
}

/** Partida (mes) de la corrida desglosada por concepto. */
export interface EstadoCuentaPartida {
  numPartida: number;
  anio: number | null;
  ciclo: number | null;
  fecha: string | null;
  /** Moneda de este renglón (un mes con dos monedas sale en dos renglones). */
  moneda: string;
  pm2: number;
  constM2: number;
  inpc: number;
  inpcTotal: number;
  renta: number;
  admin: number;
  mtto: number;
  vig: number;
  otros: number;
  nota: string;
  total: number;
  montoPagado: number;
  fecPago: string | null;
  pagado: boolean;
  /** Renglón 0 de un plan ORIGEN cuyo depósito se traspasó: sale «Traspasado» y no suma al pendiente. */
  traspasado?: boolean;
}

/** Estado de cuenta de un plan: cabecera + corrida. */
export interface EstadoCuentaCorrida {
  cabecera: EstadoCuentaCabecera;
  /** Monedas presentes en la corrida (la del plan primero). >1 = plan mixto. */
  monedas: string[];
  partidas: EstadoCuentaPartida[];
}

// ============================ Cobranza ============================

export interface FiltrosCobranza {
  anios: number[];
  parques: ParqueOpcion[];
}

/** Fila del tablero (RPC `pagos_arrendatarios`). */
export interface PagoArreRow {
  id_detalle: string;
  fecha: string | null;
  nave: string | null;
  parque: string | null;
  razon_social: string | null;
  concepto: string | null;
  /** Monto **con IVA incluido** (`base + iva`); es el que cuadra con la transferencia. */
  monto: number | null;
  /** Monto sin IVA (cantidad de la partida). */
  base?: number | null;
  /** IVA de la partida (0 para Depósito Garantía). */
  iva?: number | null;
  divisa: string | null;
  fec_pago: string | null;
  id_arrepdp: string | null;
  num_partida: number | null;
  /** Solo depósito de garantía que recibió traspasos (D16): lo ya traspasado, para etiquetar «complemento». */
  traspasoRecibido?: number | null;
}

export interface ContratoPorVencer {
  nave: string | null;
  parque: string | null;
  razon_social: string | null;
  fec_fin: string | null;
  moneda: string | null;
}

export interface ContratoVencido extends ContratoPorVencer {
  dias_vencido: number | null;
}

export interface DepositoSinAplicar {
  idmov: string;
  fec_operacion: string | null;
  ordenante: string | null;
  importe: number | null;
  /** Lo ya aplicado del depósito (suma en `arre_pagos`). */
  aplicado?: number | null;
  /** Saldo a favor disponible (importe − aplicado): lo que se puede aplicar ahora. */
  saldoDisponible?: number | null;
  rastreo: string | null;
  moneda: string | null;
  /** Concepto del depósito (ayuda a identificar a quién corresponde). */
  concepto?: string | null;
  /** true si el ordenante ya pagó antes a este arrendatario (mapeo aprendido). */
  sugerido?: boolean;
}

export interface AplicarPagoInput {
  idmov: string;
  idsDetalle: string[];
  fecPago: string;
}

/** Detalle de una aplicación de pago: a qué nave/concepto/mes se aplicó y cuánto. */
export interface DetalleAplicacionRow {
  idArrePdpDet: string;
  concepto: string | null;
  fecha: string | null;
  numPartida: number | null;
  nave: string | null;
  parque: string | null;
  monto: number;
}

/** Entrada del registro de movimientos (una aplicación de pago agrupada por uidPago). */
export interface MovimientoPago {
  uidPago: string;
  idmov: string;
  idArrendador: string | null;
  fecPago: string;
  uid: string | null;
  /** 'aplicado' | 'desaplicado'. */
  estado: string;
  aplicadoEn: string;
  desaplicadoPor: string | null;
  desaplicadoEn: string | null;
  motivo: string | null;
  monto: number;
  partidas: number;
  ordenante?: string | null;
  razonSocial?: string | null;
  /** Periodos (yyyy-MM) de las partidas a las que se aplicó el depósito. */
  periodos?: string[];
}

/** Fila nueva registrada al importar un estado de cuenta. */
export interface MovimientoImportado {
  fecOperacion: string | null;
  ordenante: string | null;
  bancoEmisor: string | null;
  cancepto: string | null;
  importe: number;
  rastreo: string | null;
}

/** Resumen de la importación de un estado de cuenta (BanBajío). */
export interface ImportarEstadoCuentaResultado {
  leidos: number;
  totalSpei: number;
  nuevos: number;
  yaExistian: number;
  montoNuevos: number;
  filas: MovimientoImportado[];
}

function dq(
  params: Record<string, string | number | boolean | (string | number)[] | undefined>,
): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '') continue;
    if (Array.isArray(v)) {
      for (const it of v) if (it !== undefined && it !== '') sp.append(k, String(it));
    } else {
      sp.set(k, String(v));
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const arrendatariosApi = {
  // Planes de Renta
  lista: () => api.get<ArrendatarioOpt[]>('/arrendatarios/lista'),
  /** Historial del plan (solo lectura): avisos de MontseAI + eventos de trazabilidad. */
  historialPlan: (idArrePdp: string) =>
    api.get<EventoHistorial[]>(`/arrendatarios/planes/${idArrePdp}/historial`),
  propiedades: (idArrendador: string) =>
    api.get<PropiedadArrendada[]>(`/arrendatarios/${idArrendador}/propiedades`),
  planes: (idNavArrend: string, idArrendador: string) =>
    api.get<PlanRenta[]>(`/arrendatarios/propiedades/${idNavArrend}/planes${dq({ idArrendador })}`),
  resumen: (idArrePdp: string) =>
    api.get<ResumenPartida[]>(`/arrendatarios/planes/${idArrePdp}/resumen`),
  detalle: (idArrePdp: string, numPartida?: number) =>
    api.get<DetallePartida[]>(`/arrendatarios/planes/${idArrePdp}/detalle${dq({ numPartida })}`),
  crearPlan: (idNavArrend: string, dto: CrearPlanRentaInput) =>
    api.post<{ idArrePdp: string; mensaje: string }>(
      `/arrendatarios/propiedades/${idNavArrend}/planes`,
      dto,
    ),
  editarCampo: (idArrePdp: string, dto: EditarCampoInput) =>
    api.patch<{ ok: true }>(`/arrendatarios/planes/${idArrePdp}/detalle`, dto),
  cambiarMoneda: (idArrePdp: string, dto: CambiarMonedaInput) =>
    api.patch<CambiarMonedaResultado>(`/arrendatarios/planes/${idArrePdp}/detalle/moneda`, dto),
  marcarContratoFirmado: (
    idArrePdp: string,
    dto: { contratoFirmado: boolean; idContratoDoc: string | null },
  ) => api.patch<{ ok: true }>(`/arrendatarios/planes/${idArrePdp}/contrato`, dto),
  agregarConcepto: (idArrePdp: string, dto: ConceptoInput) =>
    api.post<{ ok: true }>(`/arrendatarios/planes/${idArrePdp}/conceptos`, dto),
  eliminarConcepto: (idArrePdp: string, concepto: string) =>
    api.delete<{ ok: true }>(
      `/arrendatarios/planes/${idArrePdp}/conceptos/${encodeURIComponent(concepto)}`,
    ),
  activar: (idArrePdp: string, idNavArrend: string) =>
    api.post<{ ok: true }>(`/arrendatarios/planes/${idArrePdp}/activar${dq({ idNavArrend })}`, {}),
  desactivar: (idArrePdp: string, idNavArrend: string) =>
    api.post<{ ok: true }>(`/arrendatarios/planes/${idArrePdp}/desactivar${dq({ idNavArrend })}`, {}),
  eliminarPlan: (idArrePdp: string) =>
    api.delete<{ mensaje: string }>(`/arrendatarios/planes/${idArrePdp}`),
  renovacionPrecarga: (idArrePdp: string) =>
    api.get<RenovacionPrecarga>(`/arrendatarios/planes/${idArrePdp}/renovacion-precarga`),
  renovar: (idArrePdp: string, dto: RenovarInput) =>
    api.post<RenovarResultado>(`/arrendatarios/planes/${idArrePdp}/renovar`, dto),

  // Traspaso de depósito de garantía
  /** Depósito del plan (contractual · traspasado · por cobrar) y sus traspasos (permiso 20). */
  depositoPlan: (idArrePdp: string) =>
    api.get<DepositoPlanRespuesta>(`/arrendatarios/planes/${idArrePdp}/deposito`),
  /** Candidatos a origen para el destino `idArrePdp` (permiso 25). */
  traspasoOrigenes: (idArrePdp: string) =>
    api.get<TraspasoCandidato[]>(`/arrendatarios/planes/${idArrePdp}/traspaso-origenes`),
  /** Candidatos para la renovación de `idArrePdp` (el destino aún no existe; permisos 23 y 25). */
  renovacionTraspasoOrigenes: (idArrePdp: string, moneda: string) =>
    api.get<TraspasoCandidato[]>(
      `/arrendatarios/planes/${idArrePdp}/renovacion-traspaso-origenes${dq({ moneda })}`,
    ),
  traspasarDeposito: (idArrePdpDestino: string, dto: TraspasarInput) =>
    api.post<TraspasarResultado>(`/arrendatarios/planes/${idArrePdpDestino}/traspasos`, dto),
  revertirTraspaso: (idTraspaso: string, motivo: string) =>
    api.post<{ ok: true }>(`/arrendatarios/traspasos/${idTraspaso}/revertir`, { motivo }),
  cancelacionPrecarga: (idArrePdp: string) =>
    api.get<CancelacionPrecarga>(`/arrendatarios/planes/${idArrePdp}/cancelacion-precarga`),
  cancelarAnticipado: (idArrePdp: string, dto: CancelarAnticipadoInput) =>
    api.post<{ mensaje: string; fecCancelacion: string | null }>(
      `/arrendatarios/planes/${idArrePdp}/cancelar`,
      dto,
    ),

  // Reportes
  reporteCancelaciones: (f: { anio?: number; parque?: string; busqueda?: string }) =>
    api.get<CancelacionReporteRow[]>(`/arrendatarios/reportes/cancelaciones${dq(f)}`),
  reporteVencimientos: () =>
    api.get<VencimientoReporteRow[]>('/arrendatarios/reportes/vencimientos'),
  estadoCuentaOpciones: () =>
    api.get<EstadoCuentaNave[]>('/arrendatarios/reportes/estado-cuenta/opciones'),
  estadoCuentaCorrida: (idArrePdp: string) =>
    api.get<EstadoCuentaCorrida>(`/arrendatarios/reportes/estado-cuenta/${idArrePdp}`),
  /** Todos los traspasos de depósito (sin filtros: la tabla filtra por columna en memoria) + totales por divisa. */
  reporteTraspasos: () => api.get<ReporteTraspasos>('/arrendatarios/reportes/traspasos-deposito'),
  /**
   * Excel o PDF del reporte, armado por el servidor: se manda SOLO el estado de filtros (nunca filas) y el
   * servidor vuelve a consultar. Devuelve el archivo.
   */
  exportarReporteTraspasos: (p: ExportarTraspasosParams) => {
    const qs = new URLSearchParams({ formato: p.formato });
    if (Object.keys(p.filtros).length > 0) qs.set('filtros', JSON.stringify(p.filtros));
    if (p.q.trim()) qs.set('q', p.q.trim());
    if (p.orden) qs.set('orden', `${p.orden.col}:${p.orden.dir}`);
    return api.getBlob(`/arrendatarios/reportes/traspasos-deposito/exportar?${qs.toString()}`);
  },

  // Config
  datos: (id: string) => api.get<DatosGeneralesArre>(`/arrendatarios/${id}/datos`),
  docs: (id: string) => api.get<DocArreRow[]>(`/arrendatarios/${id}/documentos`),
  subirDoc: (idInversionista: string, titulo: string, descripcion: string, archivo: File) => {
    const fd = new FormData();
    fd.append('idInversionista', idInversionista);
    fd.append('titulo', titulo);
    fd.append('descripcion', descripcion);
    fd.append('archivo', archivo);
    return api.postForm<{ idDocumento: string }>('/arrendatarios/documentos', fd);
  },
  eliminarDoc: (idDocumento: string) =>
    api.delete<{ ok: true }>(`/arrendatarios/documentos/${idDocumento}`),
  parques: () => api.get<ParqueOpcion[]>('/arrendatarios/parques'),
  navesDisponibles: (idParque?: string) =>
    api.get<NaveDisponible[]>(`/arrendatarios/naves-disponibles${dq({ idParque })}`),
  vincularNave: (dto: { idArrendador: string; idNave: string; idParque?: string }) =>
    api.post<{ idNavArrend: string }>('/arrendatarios/propiedades', dto),
  liberarNave: (idNavArrend: string, motivo?: string) =>
    api.post<{ ok: true }>(`/arrendatarios/propiedades/${idNavArrend}/liberar`, {
      motivo: motivo ?? '',
    }),
  inpc: () => api.get<InpcRow[]>('/arrendatarios/inpc'),

  // Cobranza
  filtrosCobranza: () => api.get<FiltrosCobranza>('/arrendatarios/cobranza/filtros'),
  cobranza: (p: {
    anios?: number[];
    meses?: number[];
    parque?: string;
    arrendatario?: string;
    soloPendientes?: boolean;
  }) =>
    api.get<PagoArreRow[]>(
      `/arrendatarios/cobranza/pagos${dq({
        anio: p.anios,
        mes: p.meses,
        parque: p.parque,
        arrendatario: p.arrendatario,
        soloPendientes: p.soloPendientes,
      })}`,
    ),
  contratosPorVencer: (desde?: string, hasta?: string) =>
    api.get<ContratoPorVencer[]>(`/arrendatarios/cobranza/contratos-por-vencer${dq({ desde, hasta })}`),
  contratosVencidos: () =>
    api.get<ContratoVencido[]>('/arrendatarios/cobranza/contratos-vencidos'),
  contratosSinFirma: () =>
    api.get<ContratoPorVencer[]>('/arrendatarios/cobranza/contratos-sin-firma'),
  depositosSinAplicar: (busqueda?: string, anio?: number, mes?: number, idArrePdp?: string) =>
    api.get<DepositoSinAplicar[]>(
      `/arrendatarios/cobranza/depositos-sin-aplicar${dq({ busqueda, anio, mes, idArrePdp })}`,
    ),
  /** TODAS las partidas pendientes del arrendatario (cualquier mes), para aplicar pago. */
  partidasPendientes: (arrendatario: string) =>
    api.get<PagoArreRow[]>(`/arrendatarios/cobranza/partidas-pendientes${dq({ arrendatario })}`),
  /** Detalle de una aplicación (a qué naves/conceptos/meses se aplicó un depósito). */
  aplicacionDetalle: (uidPago: string) =>
    api.get<DetalleAplicacionRow[]>(`/arrendatarios/cobranza/aplicacion-detalle${dq({ uidPago })}`),
  /** Margen de tolerancia (pesos) para aplicar pagos (configurable en SPHConfiguraciones). */
  toleranciaPago: () =>
    api.get<{ tolerancia: number }>('/arrendatarios/cobranza/tolerancia-pago'),
  /** Quita la sugerencia (⭐) del ordenante de un depósito para un arrendatario. */
  quitarSugerencia: (idArrePdp: string, ordenante: string) =>
    api.post<{ ok: true }>('/arrendatarios/cobranza/quitar-sugerencia', { idArrePdp, ordenante }),
  /** Agrega un concepto libre (penalización/interés) a la partida (mes/nave) de referencia. */
  agregarConceptoPartida: (idArrePdpDet: string, concepto: string, monto: number) =>
    api.post<{ ok: true; idArrePdpDet: string }>('/arrendatarios/cobranza/agregar-concepto', {
      idArrePdpDet,
      concepto,
      monto,
    }),
  aplicarPago: (dto: AplicarPagoInput) =>
    api.post<{ importe: number; aplicado: number; saldoAFavor: number; agotado: boolean }>(
      '/arrendatarios/cobranza/aplicar-pago',
      dto,
    ),
  desaplicarPago: (uidPago: string, motivo?: string) =>
    api.post<{ ok: true; partidas: number; idmov: string }>(
      '/arrendatarios/cobranza/desaplicar-pago',
      { uidPago, motivo },
    ),
  historialPagos: (
    p: { idArrendador?: string; idArrePdp?: string; anio?: number; mes?: number; limite?: number } = {},
  ) => api.get<MovimientoPago[]>(`/arrendatarios/cobranza/historial-pagos${dq(p)}`),
  importarEstadoCuenta: (archivo: File) => {
    const fd = new FormData();
    fd.append('archivo', archivo);
    return api.postForm<ImportarEstadoCuentaResultado>(
      '/arrendatarios/cobranza/importar-estado-cuenta',
      fd,
    );
  },
};

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/** "Hoy" en horario de México (yyyy-MM-dd), igual que en Ventas. */
export const hoyMexico = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

/** Moneda según divisa (MXN/USD); nunca mezcla divisas. */
export const moneda = (n: number | null | undefined, divisa: string = 'MXN'): string =>
  (n ?? 0).toLocaleString('es-MX', {
    style: 'currency',
    currency: divisa === 'USD' ? 'USD' : 'MXN',
  });

/**
 * Importe del depósito de garantía con su divisa: mínimo 2 y **máximo 4 decimales**
 * (los depósitos guardan hasta 4: 237,002.955). Así 2 × 237,002.955 se ve cuadrado
 * (474,005.91) y no 474,005.92 como lo mostraría `moneda()` (2 decimales).
 */
export const montoExacto = (n: number | null | undefined, divisa: string = 'MXN'): string =>
  (n ?? 0).toLocaleString('es-MX', {
    style: 'currency',
    currency: divisa === 'USD' ? 'USD' : 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });

export const num = (n: number | null | undefined): string =>
  (n ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * dd/mm/aaaa con ceros (regla 7b); con `conHora`, `dd/mm/aaaa HH:mm`. Único helper de fecha del
 * módulo. Se lee el texto `aaaa-mm-dd[Thh:mm…]` de forma LITERAL (sin pasar por `Date`), así que
 * nunca se desfasa un día por la zona horaria; la hora, si se pide, se muestra tal como viene
 * en el texto, SIN convertirla de zona.
 */
export const fechaCorta = (iso: string | null | undefined, conHora = false): string => {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(iso);
  if (!m) return iso;
  const fecha = `${m[3]}/${m[2]}/${m[1]}`;
  return conHora && m[4] ? `${fecha} ${m[4]}:${m[5]}` : fecha;
};
