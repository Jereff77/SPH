import { XMLParser } from 'fast-xml-parser';
import type { ReglaRetencion } from './claves-sat.service.js';

/**
 * Parser de CFDI 4.0 (factura electrónica del SAT) y validación de deducciones.
 * Reemplaza al webhook externo de N8N usado en v1: aquí la lectura del XML y la
 * validación fiscal ocurren server-side, sin dependencias externas.
 *
 * Impuestos SAT: 001 = ISR, 002 = IVA, 003 = IEPS.
 */

export interface ConceptoCfdi {
  claveProdServ: string;
  descripcion: string;
  importe: number;
}

export interface CfdiData {
  version: string;
  fecha: string; // Fecha del comprobante (ISO con hora)
  fechaCFDI: string; // YYYY-MM-DD (solo fecha)
  metodoPago: string | null; // PUE / PPD
  formaPago: string | null;
  tipoComprobante: string | null; // I (ingreso), E (egreso)…
  moneda: string;
  subtotal: number;
  descuento: number; // atributo Descuento (0 si el CFDI no lo trae)
  total: number;
  folio: string | null; // atributo Folio (NO el UUID)
  uuid: string | null; // TimbreFiscalDigital@UUID (folio fiscal)
  emisorRfc: string;
  emisorNombre: string;
  emisorRegimen: string;
  receptorRfc: string;
  receptorNombre: string;
  conceptos: ConceptoCfdi[];
  conceptoResumen: string;
  impuestos: { traslIVA: number; retIVA: number; retISR: number };
}

/** Tasas y reglas fiscales (de la tabla de deducciones por régimen). */
export const IVA_TASA = 0.16;
export const RET_IVA_TASA = 0.106667;
/**
 * Régimen del emisor → tasa de retención de ISR cuando aplica.
 *
 * ⛔ Las tres tasas son las que se le retienen a una **PERSONA FÍSICA**. No
 * basta con mirar el número de régimen para decidir si hay retención: ver
 * `esPersonaMoral` y el comentario de `validarDeducciones`.
 */
export const RET_ISR_POR_REGIMEN: Record<string, number> = {
  '612': 0.1, // P. Físicas Act. Empresariales y Profesionales
  '626': 0.0125, // Régimen Simplificado de Confianza (RESICO)
  '606': 0.1, // Arrendamiento
};
export const REGIMENES_CON_RETENCION = Object.keys(RET_ISR_POR_REGIMEN);

/**
 * Excepción de ISR acordada con el encargado de CxP (reunión «SPH - CFDI Morales»,
 * 2026-12-09): a una **persona física con actividad empresarial** (régimen 612) que
 * factura **comisiones** (clave `80131601`) solo se le retiene IVA, NO ISR. El 10 % de
 * ISR del 612 es para servicios profesionales.
 *
 * Existe porque `catClavesProdServ.retieneISR` es global por clave y esa misma clave la
 * usan también los RESICO (626), a quienes SÍ se les retiene 1.25 %: con una sola casilla
 * había que apagarla y prenderla a mano según el proveedor. ⚠️ La casilla de la clave
 * debe quedarse ENCENDIDA (la excepción solo recorta al 612; el 626 sigue exigiendo ISR).
 *
 * Los dos criterios se cumplen a la vez: régimen del emisor + clave del concepto.
 *
 * ➕ Para agregar otra excepción: otra clave en la lista de su régimen, o un régimen
 * nuevo como llave (ej. `'606': ['xxxxxxxx']`). La opción flexible (reglas por proveedor
 * guardadas en BD, con pantalla) quedó como evolución futura si las excepciones se
 * vuelven frecuentes. Toda excepción nueva lleva su prueba en `cfdi-deducciones.spec.ts`.
 */
export const EXCEPCIONES_SIN_ISR: Readonly<Record<string, readonly string[]>> = {
  '612': ['80131601'], // PF con actividad empresarial · comisiones por venta/renta
};

/**
 * Personalidad fiscal del emisor a partir de su RFC: **12 caracteres = persona
 * MORAL**, 13 = persona física (regla del SAT; la moral no lleva homoclave de
 * fecha de nacimiento).
 *
 * ⚠️ Se decide con el RFC **del comprobante**, no con `catProveedores`: el
 * catálogo puede tener el régimen desfasado o la personalidad sin capturar, y
 * en una discrepancia manda el CFDI.
 */
export function esPersonaMoral(rfc: string): boolean {
  return rfc.trim().length === 12;
}
/** Tolerancia para comparar tasas efectivas (0.5 puntos porcentuales). */
const TOL_TASA = 0.005;

function num(v: unknown): number {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

function str(v: unknown): string {
  return v === null || v === undefined ? '' : String(v).trim();
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true, // quita prefijos cfdi:/tfd: → nodos planos
  parseAttributeValue: false, // mantener strings (RFC, tasas con ceros)
  trimValues: true,
  isArray: (name) =>
    ['Concepto', 'Traslado', 'Retencion', 'Pago', 'DoctoRelacionado'].includes(name),
});

/** Quita el BOM (EF BB BF) si el archivo lo trae; si no, fast-xml-parser no
 * encuentra la raíz y todo el parseo falla. */
function limpiarBom(xml: string): string {
  return xml.charCodeAt(0) === 0xfeff ? xml.slice(1) : xml;
}

/**
 * Avisa con claridad si el archivo es un ZIP al que le cambiaron la extensión a .xml (caso
 * real: factura de un proveedor, 2026-12-15). Solo mira la firma inicial: NUNCA se
 * descomprime un archivo recibido.
 */
function rechazarZip(xml: string): void {
  if (['PK\u0003\u0004', 'PK\u0005\u0006', 'PK\u0007\u0008'].some((firma) => xml.startsWith(firma)))
    throw new Error(
      'Este archivo es un ZIP, no un XML, aunque su nombre termine en .xml. Por seguridad no lo abra: pida al proveedor el XML original, sin comprimir.',
    );
}

interface ImpuestosNodo {
  Traslados?: { Traslado?: Record<string, unknown>[] };
  Retenciones?: { Retencion?: Record<string, unknown>[] };
}

function acumularImpuestos(
  imp: ImpuestosNodo | undefined,
  acc: { traslIVA: number; retIVA: number; retISR: number },
): void {
  if (!imp) return;
  for (const t of imp.Traslados?.Traslado ?? []) {
    if (str(t['@_Impuesto']) === '002') acc.traslIVA += num(t['@_Importe']);
  }
  for (const r of imp.Retenciones?.Retencion ?? []) {
    const code = str(r['@_Impuesto']);
    if (code === '002') acc.retIVA += num(r['@_Importe']);
    else if (code === '001') acc.retISR += num(r['@_Importe']);
  }
}

/**
 * Base del gasto de un CFDI (Jereff, 2026-11-02): SubTotal − Descuento, a 2 decimales.
 * Las retenciones NO restan (el gasto es la base completa); el descuento sí, porque
 * nunca se paga. Es la cifra que debe guardarse en `subtotal` de las solicitudes PPD.
 */
export function baseGastoCfdi(cfdi: Pick<CfdiData, 'subtotal' | 'descuento'>): number {
  return Math.round((cfdi.subtotal - cfdi.descuento) * 100) / 100;
}

/** Parsea el contenido XML de un CFDI 4.0. Lanza Error si no es un CFDI válido. */
export function parsearCfdi(xml: string): CfdiData {
  rechazarZip(xml);
  let root: Record<string, unknown>;
  try {
    const doc = parser.parse(limpiarBom(xml)) as Record<string, unknown>;
    root = (doc.Comprobante ?? {}) as Record<string, unknown>;
  } catch {
    throw new Error('El archivo XML no se pudo leer (formato inválido).');
  }
  if (!root || Object.keys(root).length === 0) {
    throw new Error('El XML no es un CFDI válido (no se encontró el Comprobante).');
  }

  const emisor = (root.Emisor ?? {}) as Record<string, unknown>;
  const receptor = (root.Receptor ?? {}) as Record<string, unknown>;
  const conceptosNodo = (root.Conceptos ?? {}) as {
    Concepto?: Record<string, unknown>[];
  };
  const conceptosRaw = conceptosNodo.Concepto ?? [];

  const conceptos: ConceptoCfdi[] = conceptosRaw.map((c) => ({
    claveProdServ: str(c['@_ClaveProdServ']),
    descripcion: str(c['@_Descripcion']),
    importe: num(c['@_Importe']),
  }));

  // Impuestos: a nivel comprobante; si no hay, se suman desde los conceptos.
  const acc = { traslIVA: 0, retIVA: 0, retISR: 0 };
  const impComprobante = root.Impuestos as ImpuestosNodo | undefined;
  if (impComprobante && (impComprobante.Traslados || impComprobante.Retenciones)) {
    acumularImpuestos(impComprobante, acc);
  } else {
    for (const c of conceptosRaw)
      acumularImpuestos(c.Impuestos as ImpuestosNodo | undefined, acc);
  }

  // UUID del Timbre Fiscal Digital (puede venir como objeto o array).
  const complemento = root.Complemento as
    | Record<string, unknown>
    | Record<string, unknown>[]
    | undefined;
  let uuid: string | null = null;
  const buscarTimbre = (comp: Record<string, unknown> | undefined): void => {
    const tfd = comp?.['TimbreFiscalDigital'] as
      | Record<string, unknown>
      | Record<string, unknown>[]
      | undefined;
    const t = Array.isArray(tfd) ? tfd[0] : tfd;
    if (t && t['@_UUID']) uuid = str(t['@_UUID']);
  };
  if (Array.isArray(complemento)) complemento.forEach(buscarTimbre);
  else buscarTimbre(complemento);

  const fecha = str(root['@_Fecha']);
  const fechaCFDI = fecha ? (fecha.split('T')[0] ?? fecha) : '';

  return {
    version: str(root['@_Version']),
    fecha,
    fechaCFDI,
    metodoPago: str(root['@_MetodoPago']) || null,
    formaPago: str(root['@_FormaPago']) || null,
    tipoComprobante: str(root['@_TipoDeComprobante']) || null,
    moneda: str(root['@_Moneda']) || 'MXN',
    subtotal: num(root['@_SubTotal']),
    descuento: num(root['@_Descuento']),
    total: num(root['@_Total']),
    folio: str(root['@_Folio']) || null,
    uuid,
    emisorRfc: str(emisor['@_Rfc']).toUpperCase(),
    emisorNombre: str(emisor['@_Nombre']),
    emisorRegimen: str(emisor['@_RegimenFiscal']),
    receptorRfc: str(receptor['@_Rfc']).toUpperCase(),
    receptorNombre: str(receptor['@_Nombre']),
    conceptos,
    conceptoResumen:
      conceptos
        .map((c) => c.descripcion)
        .filter(Boolean)
        .join(' | ')
        .slice(0, 500) || '',
    impuestos: acc,
  };
}

/**
 * Valida las deducciones (retenciones IVA/ISR) del CFDI contra el catálogo de
 * claves y el régimen del emisor. Estrategia "presencia + tasa esperada":
 * verifica que existan (o no) las retenciones que corresponden y que su tasa
 * efectiva coincida con la esperada (tolerante a redondeos). Devuelve la lista
 * de errores (vacía = válido). Si alguna clave no está en el catálogo, exige
 * registrarla antes de continuar.
 */
export function validarDeducciones(
  cfdi: CfdiData,
  reglas: Map<string, ReglaRetencion>,
): string[] {
  const errores: string[] = [];
  const regimen = cfdi.emisorRegimen;

  // Solo aplica a los regímenes con retención (612, 626, 606).
  if (!REGIMENES_CON_RETENCION.includes(regimen)) return errores;

  // ⛔ Y solo cuando el emisor es PERSONA FÍSICA.
  //
  // El régimen 626 (RESICO) del catálogo del SAT aplica a personas físicas Y
  // MORALES, pero las retenciones no: el 1.25% de ISR y el 10.6667% de IVA se le
  // retienen a la persona física. Una persona moral emite SIN retenciones, que es
  // lo correcto — y sin este corte se le rechazaba su factura con «La factura
  // debería incluir retención de ISR y no la trae» (caso real reportado el
  // 2026-09-02: proveedor persona moral en RESICO tratado como persona física).
  //
  // 612 y 606 son regímenes exclusivos de persona física, así que un emisor moral
  // con esas claves trae un comprobante mal emitido; tampoco se le aplica una
  // regla de retención que no le corresponde.
  //
  // 📌 Se SALE sin validar, no se valida "que no traiga retenciones": el objetivo
  // es dejar de rechazar lo correcto, no empezar a rechazar casos nuevos en una
  // validación fiscal que ya está en producción.
  if (esPersonaMoral(cfdi.emisorRfc)) return errores;

  // 1) Toda clave del CFDI debe existir en el catálogo.
  let esperaRetIVA = false;
  let esperaRetISR = false;
  // Hay un concepto con clave exenta de ISR para el 612 (comisiones): ese concepto no
  // exige ISR y, si aun así el comprobante lo trae, no se rechaza (ver abajo).
  let hayConceptoSinISR = false;
  const faltantes = new Set<string>();
  for (const c of cfdi.conceptos) {
    const r = reglas.get(c.claveProdServ);
    if (!r) {
      faltantes.add(c.claveProdServ || '(sin clave)');
      continue;
    }
    if (r.retieneIVA) esperaRetIVA = true;
    const exentoISR = EXCEPCIONES_SIN_ISR[regimen]?.includes(c.claveProdServ) ?? false;
    if (exentoISR) hayConceptoSinISR = true;
    else if (r.retieneISR) esperaRetISR = true;
  }
  if (faltantes.size > 0) {
    errores.push(
      `Hay claves de producto/servicio no registradas en el catálogo de Claves SAT: ${[...faltantes].join(', ')}. Regístrelas en Configuraciones → Parámetros → Claves SAT para poder validar la factura.`,
    );
    return errores; // sin reglas no se puede validar el resto
  }

  const base = cfdi.subtotal || cfdi.conceptos.reduce((s, c) => s + c.importe, 0);
  if (base <= 0) {
    errores.push('No se pudo determinar la base (subtotal) de la factura.');
    return errores;
  }
  const { retIVA, retISR } = cfdi.impuestos;

  // 2) Retención de IVA
  if (esperaRetIVA && retIVA <= 0) {
    errores.push('La factura debería incluir retención de IVA y no la trae.');
  } else if (!esperaRetIVA && retIVA > 0) {
    errores.push('La factura trae retención de IVA que no corresponde según el catálogo.');
  } else if (esperaRetIVA && retIVA > 0) {
    const tasa = retIVA / base;
    if (Math.abs(tasa - RET_IVA_TASA) > TOL_TASA)
      errores.push(
        `La tasa de retención de IVA (${(tasa * 100).toFixed(4)}%) no corresponde con la esperada (10.6667%).`,
      );
  }

  // 3) Retención de ISR (tasa según régimen)
  const tasaISR = RET_ISR_POR_REGIMEN[regimen]!;
  if (esperaRetISR && retISR <= 0) {
    errores.push('La factura debería incluir retención de ISR y no la trae.');
  } else if (!esperaRetISR && retISR > 0) {
    // 612 + comisiones: no se le exige ISR, pero tampoco se rechaza si lo trae (el
    // objetivo es dejar de rechazar lo correcto, no empezar a rechazar casos nuevos).
    if (!hayConceptoSinISR)
      errores.push('La factura trae retención de ISR que no corresponde según el catálogo.');
  } else if (esperaRetISR && retISR > 0) {
    const tasa = retISR / base;
    if (Math.abs(tasa - tasaISR) > TOL_TASA)
      errores.push(
        `La tasa de retención de ISR (${(tasa * 100).toFixed(4)}%) no corresponde con la esperada (${(tasaISR * 100).toFixed(2)}%).`,
      );
  }

  return errores;
}

// ======================= Complemento de Pago (REP) =======================
// CFDI 4.0 tipo "P" con complemento Pagos 2.0. Cada `Pago` lleva uno o varios
// `DoctoRelacionado` que referencian la factura pagada por su UUID
// (`IdDocumento`) y el importe aplicado (`ImpPagado`). Se usa para registrar el
// complemento de cada parcialidad PPD y validar que corresponde a la factura.

export interface DoctoRelacionadoRep {
  idDocumento: string; // UUID de la factura pagada (en mayúsculas)
  impPagado: number;
  numParcialidad: string;
  serie: string;
  folio: string;
}

export interface PagoRep {
  monto: number;
  fecha: string;
  moneda: string;
  doctos: DoctoRelacionadoRep[];
}

export interface ComplementoPagoData {
  tipoComprobante: string | null; // debe ser 'P'
  uuid: string | null; // UUID del propio REP (TimbreFiscalDigital)
  emisorRfc: string; // el proveedor que emite el REP
  receptorRfc: string; // la empresa que recibió el pago
  fecha: string;
  pagos: PagoRep[];
}

/** Parsea un CFDI de tipo Pago (REP). Lanza Error si no es un complemento válido. */
export function parsearComplementoPago(xml: string): ComplementoPagoData {
  rechazarZip(xml);
  let root: Record<string, unknown>;
  try {
    const doc = parser.parse(limpiarBom(xml)) as Record<string, unknown>;
    root = (doc.Comprobante ?? {}) as Record<string, unknown>;
  } catch {
    throw new Error('El archivo XML no se pudo leer (formato inválido).');
  }
  if (!root || Object.keys(root).length === 0) {
    throw new Error('El XML no es un CFDI válido (no se encontró el Comprobante).');
  }

  const tipoComprobante = str(root['@_TipoDeComprobante']) || null;
  if (tipoComprobante !== 'P') {
    throw new Error(
      `El XML no es un Complemento de Pago (es un comprobante tipo "${tipoComprobante ?? '?'}", se esperaba "P").`,
    );
  }

  const emisor = (root.Emisor ?? {}) as Record<string, unknown>;
  const receptor = (root.Receptor ?? {}) as Record<string, unknown>;

  // Complemento → Pagos (objeto) → Pago (array por isArray).
  const complemento = root.Complemento as
    | Record<string, unknown>
    | Record<string, unknown>[]
    | undefined;
  const comps = Array.isArray(complemento) ? complemento : complemento ? [complemento] : [];
  let pagosNodo: { Pago?: Record<string, unknown>[] } | undefined;
  let timbre: Record<string, unknown> | undefined;
  for (const c of comps) {
    if (c['Pagos']) pagosNodo = c['Pagos'] as { Pago?: Record<string, unknown>[] };
    const tfd = c['TimbreFiscalDigital'] as
      | Record<string, unknown>
      | Record<string, unknown>[]
      | undefined;
    if (tfd) timbre = Array.isArray(tfd) ? tfd[0] : tfd;
  }
  if (!pagosNodo || !pagosNodo.Pago || pagosNodo.Pago.length === 0) {
    throw new Error('El Complemento de Pago no contiene información de Pagos (Pagos 2.0).');
  }

  const pagos: PagoRep[] = pagosNodo.Pago.map((p) => {
    const doctosRaw = (p.DoctoRelacionado ?? []) as Record<string, unknown>[];
    const doctos: DoctoRelacionadoRep[] = doctosRaw.map((d) => ({
      idDocumento: str(d['@_IdDocumento']).toUpperCase(),
      impPagado: num(d['@_ImpPagado']),
      numParcialidad: str(d['@_NumParcialidad']),
      serie: str(d['@_Serie']),
      folio: str(d['@_Folio']),
    }));
    return {
      monto: num(p['@_Monto']),
      fecha: str(p['@_FechaPago']),
      moneda: str(p['@_MonedaP']) || 'MXN',
      doctos,
    };
  });

  return {
    tipoComprobante,
    uuid: timbre && timbre['@_UUID'] ? str(timbre['@_UUID']).toUpperCase() : null,
    emisorRfc: str(emisor['@_Rfc']).toUpperCase(),
    receptorRfc: str(receptor['@_Rfc']).toUpperCase(),
    fecha: str(root['@_Fecha']),
    pagos,
  };
}

const aCentavos = (n: number): number => Math.round(n * 100);

/**
 * Valida que un REP corresponda a una factura PPD y a un pago concreto:
 * - El receptor es un RFC autorizado de la empresa.
 * - El emisor coincide con el RFC del proveedor de la factura.
 * - Existe al menos un `DoctoRelacionado` cuyo `IdDocumento` = UUID de la factura.
 * - El importe pagado (`ImpPagado`) de esa factura en el REP corresponde al monto de ESTA
 *   parcialidad (±0.01): o bien coincide con UN `DoctoRelacionado`, o bien la suma de los
 *   `DoctoRelacionado` de la factura coincide con el monto (comportamiento histórico, para
 *   un pago repartido en varios nodos).
 *
 * Un mismo REP puede amparar 2 o más parcialidades de la MISMA factura (D3, Jereff
 * 2026-11-02): cada parcialidad se empata con su propio `DoctoRelacionado` por IMPORTE
 * (no por `NumParcialidad`, que es la numeración del emisor y no la nuestra). Para que un
 * documento no ampare dos veces, `montosYaCubiertos` trae los importes de las OTRAS
 * parcialidades de la misma factura que ya registraron este REP: cada una consume el
 * `DoctoRelacionado` de igual importe; si alguna no empata con uno solo (se validó por
 * suma), consume todos los restantes. Sin `montosYaCubiertos` el comportamiento es el de
 * siempre. Devuelve la lista de errores (vacía = válido).
 */
export function validarRepContra(
  rep: ComplementoPagoData,
  opts: {
    folioFactura: string; // UUID de la factura PPD (cxp_ppd.folio)
    montoEsperado: number; // monto pagado de la parcialidad
    rfcProveedor: string | null;
    receptoresAutorizados: string[];
    /** Importes de las otras parcialidades de la misma factura que ya usan este REP. */
    montosYaCubiertos?: number[];
  },
): string[] {
  const errores: string[] = [];
  const folio = (opts.folioFactura || '').toUpperCase();

  if (
    opts.receptoresAutorizados.length > 0 &&
    !opts.receptoresAutorizados.includes(rep.receptorRfc)
  ) {
    errores.push(
      `El complemento está emitido al RFC ${rep.receptorRfc || '(vacío)'}, que no es un receptor autorizado de la empresa.`,
    );
  }

  if (opts.rfcProveedor && rep.emisorRfc !== opts.rfcProveedor.toUpperCase()) {
    errores.push(
      `El complemento lo emite ${rep.emisorRfc || '(sin RFC)'}, que no coincide con el proveedor de la factura (${opts.rfcProveedor.toUpperCase()}).`,
    );
  }

  // Importes (en centavos) de los doctos que referencian esta factura.
  const importes: number[] = [];
  for (const p of rep.pagos) {
    for (const d of p.doctos) {
      if (d.idDocumento === folio) importes.push(aCentavos(d.impPagado));
    }
  }

  if (importes.length === 0) {
    errores.push(
      `El complemento no corresponde a esta factura: no referencia el folio fiscal ${folio}.`,
    );
    return errores; // sin el documento no tiene sentido validar el monto
  }

  // Doctos aún sin asignar: se descuentan los que ya amparan a otra parcialidad.
  let restantes = [...importes];
  for (const otro of opts.montosYaCubiertos ?? []) {
    const c = aCentavos(otro);
    const i = restantes.findIndex((x) => Math.abs(x - c) <= 1);
    if (i >= 0) restantes.splice(i, 1);
    else restantes = []; // se validó por suma: consumió todos los restantes
  }

  const esperado = aCentavos(opts.montoEsperado);
  const sumaRestante = restantes.reduce((s, x) => s + x, 0);
  const coincide =
    restantes.some((x) => Math.abs(x - esperado) <= 1) || Math.abs(sumaRestante - esperado) <= 1;

  if (!coincide) {
    const compartido = (opts.montosYaCubiertos ?? []).length > 0;
    errores.push(
      `El importe pagado en el complemento (${(sumaRestante / 100).toFixed(2)}) no coincide con el monto de la parcialidad (${opts.montoEsperado.toFixed(2)}).` +
        (compartido
          ? ' El complemento ya ampara otras parcialidades de esta factura; cada documento del complemento solo puede amparar una parcialidad.'
          : ''),
    );
  }

  return errores;
}
