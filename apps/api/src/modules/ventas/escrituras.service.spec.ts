import { BadRequestException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { EscriturasService } from './escrituras.service.js';
import { crearSupabaseFalso, type Fila } from '../arrendatarios/supabase-falso.testing-spec.js';
import { escrituraFechaRealSchema } from './ventas.schemas.js';
import { MAX_FILAS_EXPORTACION, MAX_FILAS_PDF } from './escrituras.service.js';
import { exportarEscriturasQuerySchema } from './escrituras.filtros.js';
import ExcelJS from 'exceljs';
import type { ConfiguracionService } from '../configuracion/configuracion.service.js';

/**
 * Ventas > Escrituras: el listado muestra TODAS las naves (excepto el parque de Tickets).
 * El estatus y la fecha de escrituración viven en la NAVE (`naves.escriturada`), tenga o no
 * plan de pagos; el plan solo aporta el inversionista y la marca «tienePlan».
 */

const parque = (idParque: string, nomParque: string, esTicket = false): Fila => ({
  idParque, nomParque, status: true, esTicket,
});
const nave = (idNave: string, idParque: string, num: number | string, extra: Fila = {}): Fila => ({
  idNave, idParque, numNave: Number(num), numNaveNAME: String(num), status: true, esTicket: false,
  escriturada: false, fechaEscrituracion: null, ...extra,
});
const propiedad = (idPropiedad: string, idNave: string, idInversionista: string, extra: Fila = {}): Fila => ({
  idPropiedad, idNave, idInversionista, status: true, PActual: true, ...extra,
});
const plan = (idPdp: string, idPropiedad: string, extra: Fila = {}): Fila => ({
  idPdp, idPropiedad, status: true, esTicket: false, ...extra,
});
const inversionista = (idInversionista: string, razonsocial: string): Fila => ({
  idInversionista, razonsocial, nombre: null, apellido1: null,
});

function servicio(tablas: Record<string, Fila[]>, errores?: Record<string, { message: string }>) {
  const { supabase, ctx } = crearSupabaseFalso({ tablas, errores });
  return { svc: new EscriturasService(supabase), ctx };
}

/** Escenario base: 2 parques normales + 1 de Tickets y naves en todos los estados. */
const base = (): Record<string, Fila[]> => ({
  parques: [parque('PA', 'Acupark II'), parque('PB', 'Actitek'), parque('PT', 'A3 (Tickets)', true)],
  naves: [
    nave('N1', 'PA', 1), // con plan, pendiente
    nave('N2', 'PA', 2, { escriturada: true, fechaEscrituracion: '2026-05-12' }), // con plan, escriturada
    nave('N3', 'PB', 3), // sin plan, sin propiedad
    nave('N4', 'PA', 4), // sin plan, con propiedad vigente
    nave('N5', 'PT', 5), // parque de Tickets → fuera
    nave('N6', 'PA', 6, { esTicket: true }), // nave de Tickets → fuera
    nave('N7', 'PA', 7, { status: false }), // nave dada de baja → fuera
  ],
  propiedades: [
    propiedad('P1', 'N1', 'I1'),
    propiedad('P2', 'N2', 'I2'),
    propiedad('P4', 'N4', 'I4'),
  ],
  pdp: [
    plan('D1', 'P1'),
    plan('D2', 'P2'),
  ],
  inversionista: [inversionista('I1', 'UNO SA'), inversionista('I2', 'DOS SA'), inversionista('I4', 'CUATRO SA')],
});

describe('EscriturasService.listar', () => {
  it('lista TODAS las naves del módulo: con plan (pendiente / escriturada) y sin plan, sin Tickets ni bajas', async () => {
    const { svc } = servicio(base());
    const r = await svc.listar();

    expect(r.filas.map((f) => `${f.parque}|${f.numNave}`)).toEqual([
      'Actitek|3', 'Acupark II|1', 'Acupark II|2', 'Acupark II|4',
    ]);
    expect(r).toMatchObject({ total: 4, conPlan: 2, sinPlan: 2, escrituradas: 1, pendientes: 3 });

    const [n3, n1, n2, n4] = r.filas;
    expect(n1).toMatchObject({ idPdp: 'D1', tienePlan: true, escriturada: false, fechaEscrituracion: null, inversionista: 'UNO SA' });
    expect(n2).toMatchObject({ idPdp: 'D2', tienePlan: true, escriturada: true, fechaEscrituracion: '2026-05-12', inversionista: 'DOS SA' });
    // Sin plan: sin idPdp, pero con su propio estatus y fecha (pendientes en este escenario).
    expect(n3).toMatchObject({ idPdp: null, tienePlan: false, escriturada: false, fechaEscrituracion: null, inversionista: null });
    expect(n4).toMatchObject({ idPdp: null, tienePlan: false, escriturada: false, fechaEscrituracion: null });
  });

  it('una nave SIN plan también puede estar escriturada: cuenta en los totales', async () => {
    const t = base();
    t.naves[2] = nave('N3', 'PB', 3, { escriturada: true, fechaEscrituracion: '2026-06-01' });
    const r = await servicio(t).svc.listar();
    expect(r.filas.find((f) => f.numNave === '3')).toMatchObject({
      tienePlan: false, escriturada: true, fechaEscrituracion: '2026-06-01',
    });
    expect(r).toMatchObject({ total: 4, conPlan: 2, sinPlan: 2, escrituradas: 2, pendientes: 2 });
  });

  it('el inversionista de una nave sin plan es el dueño VIGENTE; una propiedad dada de baja no cuenta', async () => {
    const t = base();
    t.naves.push(nave('N8', 'PA', 8), nave('N9', 'PA', 9), nave('N10', 'PA', 10));
    t.propiedades.push(
      propiedad('P8', 'N8', 'I1', { status: false }), // baja
      propiedad('P9', 'N9', 'I2', { PActual: false }), // ya no es la actual
      propiedad('P10', 'N10', 'I4'), // vigente
    );
    const { svc } = servicio(t);
    const r = await svc.listar();
    const por = (n: string) => r.filas.find((f) => f.numNave === n);

    expect(por('4')?.inversionista).toBe('CUATRO SA');
    expect(por('8')?.inversionista).toBeNull();
    expect(por('9')?.inversionista).toBeNull();
    expect(por('10')?.inversionista).toBe('CUATRO SA');
  });

  it('crear el plan de una nave NO cambia su escrituración: el dato es de la nave', async () => {
    const t = base();
    t.naves[3] = nave('N4', 'PA', 4, { escriturada: true, fechaEscrituracion: '2026-03-20' });
    const antes = await servicio(t).svc.listar();
    expect(antes.filas.find((f) => f.numNave === '4')).toMatchObject({
      tienePlan: false, idPdp: null, escriturada: true, fechaEscrituracion: '2026-03-20',
    });

    t.pdp.push(plan('D4', 'P4')); // se crea el plan de la nave 4
    const despues = await servicio(t).svc.listar();
    expect(despues.filas.find((f) => f.numNave === '4')).toMatchObject({
      idPdp: 'D4', tienePlan: true, escriturada: true, fechaEscrituracion: '2026-03-20', inversionista: 'CUATRO SA',
    });
    // El total y las escrituradas no cambian; solo se mueve de «sin plan» a «con plan».
    expect(despues).toMatchObject({ total: 4, conPlan: 3, sinPlan: 1, escrituradas: 2, pendientes: 2 });
  });

  it('un plan activo se sigue mostrando aunque su nave o su parque no pasen el filtro (comportamiento previo)', async () => {
    const t = base();
    t.naves.push(nave('N11', 'PT', 11, { status: false })); // nave de baja en parque de Tickets
    t.propiedades.push(propiedad('P11', 'N11', 'I1'));
    t.pdp.push(plan('D11', 'P11'));
    const { svc } = servicio(t);
    const r = await svc.listar();

    const f = r.filas.find((x) => x.idPdp === 'D11');
    expect(f).toMatchObject({ tienePlan: true, numNave: '11', parque: 'A3 (Tickets)' });
    expect(r.conPlan).toBe(3);
    // La nave de baja sin plan sigue fuera.
    expect(r.filas.find((x) => x.numNave === '7')).toBeUndefined();
  });

  it('los planes de Tickets (esTicket) o dados de baja no cuentan como plan: la nave sale «sin plan»', async () => {
    const t = base();
    t.pdp = [
      plan('D1', 'P1', { esTicket: true }),
      plan('D2', 'P2', { status: false }),
    ];
    const r = await servicio(t).svc.listar();
    expect(r).toMatchObject({ total: 4, conPlan: 0, sinPlan: 4, escrituradas: 1, pendientes: 3 });
  });

  it('ordena por parque → nave (numérico)', async () => {
    const t = base();
    t.naves = [nave('A', 'PA', 10), nave('B', 'PA', 2), nave('C', 'PA', 1), nave('D', 'PB', 5)];
    t.propiedades = [];
    t.pdp = [];
    const r = await servicio(t).svc.listar();
    expect(r.filas.map((f) => `${f.parque}|${f.numNave}`)).toEqual([
      'Actitek|5', 'Acupark II|1', 'Acupark II|2', 'Acupark II|10',
    ]);
  });

  it('usa el número de nave cuando no hay etiqueta (numNaveNAME)', async () => {
    const t = base();
    t.naves = [nave('A', 'PA', 7, { numNaveNAME: null })];
    t.propiedades = [];
    t.pdp = [];
    const r = await servicio(t).svc.listar();
    expect(r.filas[0].numNave).toBe('7');
  });

  it('lee más de 1000 naves por páginas y resuelve inversionistas por lotes', async () => {
    const naves: Fila[] = [];
    const propiedades: Fila[] = [];
    const pdp: Fila[] = [];
    const invs: Fila[] = [];
    for (let i = 1; i <= 1200; i++) naves.push(nave(`N${String(i).padStart(4, '0')}`, 'PA', i));
    for (let i = 1; i <= 200; i++) {
      const k = String(i).padStart(4, '0');
      propiedades.push(propiedad(`P${k}`, `N${k}`, `I${k}`));
      pdp.push(plan(`D${k}`, `P${k}`));
      invs.push(inversionista(`I${k}`, `INVERSIONISTA ${k}`));
    }
    const { svc, ctx } = servicio({ parques: [parque('PA', 'Acupark II')], naves, propiedades, pdp, inversionista: invs });
    const r = await svc.listar();

    expect(r).toMatchObject({ total: 1200, conPlan: 200, sinPlan: 1000 });
    expect(r.filas.filter((f) => f.tienePlan).every((f) => f.inversionista?.startsWith('INVERSIONISTA'))).toBe(true);
    // 2 páginas de naves (1000 + 200) y 2 lotes de inversionistas (150 + 50).
    expect(ctx.consultas.filter((c) => c === 'naves')).toHaveLength(2);
    expect(ctx.consultas.filter((c) => c === 'inversionista')).toHaveLength(2);
  });

  it('si falla una consulta responde 500 con un mensaje genérico (sin filtrar el error de la BD)', async () => {
    const { svc } = servicio(base(), { naves: { message: 'relation "naves" secreto interno' } });
    const p = svc.listar();
    await expect(p).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(p).rejects.toThrow('No se pudieron cargar las escrituras.');
  });

  it('nunca escribe: el listado es de solo lectura', async () => {
    const { svc, ctx } = servicio(base());
    await svc.listar();
    expect(ctx.escrituras).toHaveLength(0);
    expect(ctx.rpcs).toHaveLength(0);
  });
});

describe('EscriturasService: mutaciones (estatus y fecha en la nave)', () => {
  const ACTOR = 'uid-actor';
  const actualizaciones = (ctx: ReturnType<typeof servicio>['ctx'], tabla: string) =>
    ctx.escrituras.filter((e) => e.tabla === tabla && e.tipo === 'update');

  it('marca Escriturada una nave SIN plan, con fecha, a nombre del actor y en la tabla naves', async () => {
    const { svc, ctx } = servicio(base());
    await expect(svc.actualizarEstatus('N3', true, '2026-07-01', ACTOR)).resolves.toEqual({ ok: true });
    const [u] = actualizaciones(ctx, 'naves');
    expect(u).toMatchObject({ uid: ACTOR, fila: { escriturada: true, fechaEscrituracion: '2026-07-01' } });
    // El plan ya no se toca.
    expect(actualizaciones(ctx, 'pdp')).toHaveLength(0);
  });

  it('no deja marcar Escriturada sin fecha (ni nueva ni ya capturada)', async () => {
    const { svc, ctx } = servicio(base());
    await expect(svc.actualizarEstatus('N3', true, undefined, ACTOR)).rejects.toBeInstanceOf(BadRequestException);
    expect(actualizaciones(ctx, 'naves')).toHaveLength(0);
  });

  it('usa la fecha ya capturada de la nave al marcar Escriturada', async () => {
    const t = base();
    t.naves[0] = nave('N1', 'PA', 1, { fechaEscrituracion: '2026-04-10' });
    const { svc, ctx } = servicio(t);
    await svc.actualizarEstatus('N1', true, undefined, ACTOR);
    expect(actualizaciones(ctx, 'naves')[0]?.fila).toEqual({ escriturada: true });
  });

  it('pasar a Pendiente conserva la fecha', async () => {
    const { svc, ctx } = servicio(base());
    await svc.actualizarEstatus('N2', false, undefined, ACTOR);
    expect(actualizaciones(ctx, 'naves')[0]?.fila).toEqual({ escriturada: false });
  });

  it('captura y limpia la fecha de una nave Pendiente; no deja limpiarla si está Escriturada', async () => {
    const t = base();
    t.naves.push(nave('N13', 'PB', 13, { fechaEscrituracion: '2026-08-15' })); // Pendiente con fecha
    const { svc, ctx } = servicio(t);
    await svc.actualizarFechaEscrituracion('N3', '2026-08-15', ACTOR); // captura
    await svc.actualizarFechaEscrituracion('N13', null, ACTOR); // limpia
    expect(actualizaciones(ctx, 'naves').map((u) => u.fila)).toEqual([
      { fechaEscrituracion: '2026-08-15' },
      { fechaEscrituracion: null },
    ]);
    await expect(svc.actualizarFechaEscrituracion('N2', null, ACTOR)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza naves inexistentes, dadas de baja o de Tickets', async () => {
    const { svc, ctx } = servicio(base());
    for (const id of ['NOEXISTE', 'N7', 'N6']) {
      await expect(svc.actualizarEstatus(id, false, undefined, ACTOR)).rejects.toBeInstanceOf(NotFoundException);
      await expect(svc.actualizarFechaEscrituracion(id, '2026-01-01', ACTOR)).rejects.toBeInstanceOf(NotFoundException);
    }
    expect(actualizaciones(ctx, 'naves')).toHaveLength(0);
  });

  it('misma regla que el listado: no deja editar una nave de un parque de Tickets o dado de baja', async () => {
    const t = base();
    t.naves.push(nave('N12', 'PX', 12)); // parque inexistente / fuera del filtro
    const { svc, ctx } = servicio(t);
    await expect(svc.actualizarEstatus('N5', false, undefined, ACTOR)).rejects.toBeInstanceOf(NotFoundException); // parque de Tickets
    await expect(svc.actualizarEstatus('N12', false, undefined, ACTOR)).rejects.toBeInstanceOf(NotFoundException);
    expect(actualizaciones(ctx, 'naves')).toHaveLength(0);
  });

  it('una nave con plan activo que el listado muestra aunque esté fuera del filtro SÍ se puede editar', async () => {
    const t = base();
    t.naves.push(nave('N11', 'PT', 11, { status: false }));
    t.propiedades.push(propiedad('P11', 'N11', 'I1'));
    t.pdp.push(plan('D11', 'P11'));
    const { svc, ctx } = servicio(t);
    await svc.actualizarFechaEscrituracion('N11', '2026-09-09', ACTOR);
    expect(actualizaciones(ctx, 'naves')).toHaveLength(1);
  });

  it('mandar el mismo valor que ya tiene no escribe ni registra nada', async () => {
    const { svc, ctx } = servicio(base());
    await svc.actualizarEstatus('N2', true, undefined, ACTOR); // ya estaba Escriturada
    await svc.actualizarEstatus('N2', true, '2026-05-12', ACTOR); // misma fecha
    await svc.actualizarEstatus('N1', false, undefined, ACTOR); // ya estaba Pendiente
    await svc.actualizarFechaEscrituracion('N2', '2026-05-12', ACTOR);
    expect(ctx.escrituras).toHaveLength(0);
  });

  it('registra la actividad (bitácora v1) con el idNave', async () => {
    const { svc, ctx } = servicio(base());
    await svc.actualizarEstatus('N3', true, '2026-07-01', ACTOR);
    const ins = ctx.escrituras.find((e) => e.tabla === 'actividad' && e.tipo === 'insert');
    expect(JSON.stringify(ins?.fila)).toContain('idNaveN3');
  });
});

describe('Fechas de escrituración: validación del cuerpo', () => {
  it('acepta fechas reales y null; rechaza formatos malos y fechas imposibles', () => {
    expect(escrituraFechaRealSchema.safeParse({ fecha: '2026-02-28' }).success).toBe(true);
    expect(escrituraFechaRealSchema.safeParse({ fecha: '2028-02-29' }).success).toBe(true);
    expect(escrituraFechaRealSchema.safeParse({ fecha: null }).success).toBe(true);
    expect(escrituraFechaRealSchema.safeParse({ fecha: '2026-02-30' }).success).toBe(false);
    expect(escrituraFechaRealSchema.safeParse({ fecha: '2026-13-01' }).success).toBe(false);
    expect(escrituraFechaRealSchema.safeParse({ fecha: '07/03/2026' }).success).toBe(false);
  });
});

// ============================ Exportación a Excel/PDF (armada en el servidor) ============================

const ACTOR_EXPORTA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const sinLogo = {
  obtenerLogos: async () => ({ claro: { url: null, ancho: null, alto: null }, oscuro: { url: null, ancho: null, alto: null }, favicon: null }),
} as unknown as ConfiguracionService;

function servicioExporta(
  tablas: Record<string, Fila[]> = base(),
  op: { errores?: Record<string, { message: string }>; configuracion?: ConfiguracionService } = {},
) {
  const { supabase, ctx } = crearSupabaseFalso({ tablas, errores: op.errores });
  return { svc: new EscriturasService(supabase, op.configuracion ?? sinLogo), ctx };
}

const consulta = (q: Record<string, unknown>) => exportarEscriturasQuerySchema.parse(q);

async function rechazo(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('Se esperaba un rechazo y la promesa se resolvió.');
}

async function leerXlsx(buf: Buffer): Promise<ExcelJS.Worksheet> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb.worksheets[0]!;
}

/** Texto de un PDF de jsPDF sin comprimir (WinAnsi). */
const textoDePdf = (buf: Buffer): string =>
  new TextDecoder('windows-1252').decode(buf).replace(/\\([()\\])/g, '$1');

/** Escenario con `n` naves sin plan en un solo parque (para probar los topes). */
const muchasNaves = (n: number): Record<string, Fila[]> => ({
  parques: [parque('PA', 'Acupark II')],
  naves: Array.from({ length: n }, (_, i) => nave(`N${i}`, 'PA', i + 1)),
  propiedades: [],
  pdp: [],
  inversionista: [],
});

describe('EscriturasService.exportar (Excel)', () => {
  it('Excel con título, filtros, resumen, columnas y TODAS las naves del módulo en el orden por defecto', async () => {
    const { svc } = servicioExporta();
    const a = await svc.exportar(consulta({ formato: 'xlsx' }), ACTOR_EXPORTA);
    expect(a.contentType).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(a.nombre).toMatch(/^escrituras_\d{4}-\d{2}-\d{2}\.xlsx$/);
    const ws = await leerXlsx(a.buffer);
    expect(ws.getCell('A1').value).toBe('Escrituras — Fechas de escrituración · Ventas');
    expect(String(ws.getCell('A2').value)).toMatch(/^Generado \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(hora de México\)$/);
    expect(ws.getCell('A3').value).toBe('Filtros: Sin filtros (todas las naves)');
    expect(ws.getCell('A4').value).toBe('4 naves · 1 escrituradas · 3 pendientes · 2 sin plan de pagos');
    // Actitek: 3 · Acupark II: 1, 2, 4 (orden por parque → nave; sin Tickets ni bajas).
    const nave = (n: number) => [1, 2, 3, 4, 5].map((c) => ws.getRow(6 + n).getCell(c).value);
    expect(nave(1)).toEqual(['Actitek', '3', '', 'Sin plan', 'Pendiente']);
    expect(nave(2)).toEqual(['Acupark II', '1', 'UNO SA', 'Con plan', 'Pendiente']);
    expect(nave(3)).toEqual(['Acupark II', '2', 'DOS SA', 'Con plan', 'Escriturada']);
    expect((ws.getRow(9).getCell(6).value as Date).toISOString()).toBe('2026-05-12T00:00:00.000Z');
    expect(nave(4)).toEqual(['Acupark II', '4', 'CUATRO SA', 'Sin plan', 'Pendiente']);
    expect(ws.getRow(11).getCell(1).value).toBeNull();
  });

  it('trae SOLO las naves filtradas, imprime los filtros y el resumen respeta el filtro', async () => {
    const { svc } = servicioExporta();
    const a = await svc.exportar(
      consulta({ formato: 'xlsx', filtros: JSON.stringify({ parque: ['Acupark II'], estatus: ['Pendiente'] }) }),
      ACTOR_EXPORTA,
    );
    const ws = await leerXlsx(a.buffer);
    expect(ws.getCell('A3').value).toBe('Filtros: Parque: Acupark II · Estatus: Pendiente');
    expect(ws.getCell('A4').value).toBe('2 naves · 0 escrituradas · 2 pendientes · 1 sin plan de pagos');
    expect([7, 8].map((n) => ws.getRow(n).getCell(2).value)).toEqual(['1', '4']);
    expect(ws.getRow(9).getCell(2).value).not.toBe('2');
  });

  it('filtra por fecha de escrituración («dd/mm/aaaa» y «Sin fecha»)', async () => {
    const { svc } = servicioExporta();
    const con = await leerXlsx((await svc.exportar(consulta({ formato: 'xlsx', filtros: JSON.stringify({ fechaEscrituracion: ['12/05/2026'] }) }), ACTOR_EXPORTA)).buffer);
    expect(con.getCell('A4').value).toBe('1 naves · 1 escrituradas · 0 pendientes · 0 sin plan de pagos');
    expect(con.getRow(7).getCell(2).value).toBe('2');
    const sin = await leerXlsx((await svc.exportar(consulta({ formato: 'xlsx', filtros: JSON.stringify({ fechaEscrituracion: ['Sin fecha'] }) }), ACTOR_EXPORTA)).buffer);
    expect(String(sin.getCell('A4').value)).toMatch(/^3 naves/);
  });

  it('búsqueda y orden del cliente se aplican en el servidor', async () => {
    const { svc } = servicioExporta();
    const a = await leerXlsx((await svc.exportar(consulta({ formato: 'xlsx', q: 'ACTITEK' }), ACTOR_EXPORTA)).buffer);
    expect(a.getCell('A3').value).toBe('Filtros: Búsqueda: «ACTITEK»');
    expect(a.getRow(7).getCell(2).value).toBe('3');
    expect(a.getRow(8).getCell(2).value).toBeNull();

    const b = await leerXlsx((await svc.exportar(consulta({ formato: 'xlsx', orden: 'nave:desc' }), ACTOR_EXPORTA)).buffer);
    expect([7, 8, 9, 10].map((n) => b.getRow(n).getCell(2).value)).toEqual(['4', '3', '2', '1']);
  });

  it('⛔ el contenido sale de la BD: el cliente no puede mandar filas (parámetro desconocido = error en el esquema)', () => {
    expect(exportarEscriturasQuerySchema.safeParse({ formato: 'xlsx', filas: '[{"parque":"x"}]' }).success).toBe(false);
  });

  it('filtro sin coincidencias: archivo válido con 0 filas', async () => {
    const { svc } = servicioExporta();
    const ws = await leerXlsx((await svc.exportar(consulta({ formato: 'xlsx', filtros: JSON.stringify({ parque: ['Nadie'] }) }), ACTOR_EXPORTA)).buffer);
    expect(ws.getCell('A4').value).toBe('0 naves · 0 escrituradas · 0 pendientes · 0 sin plan de pagos');
    expect(ws.getRow(7).getCell(1).value).not.toBe('Acupark II');
  });
});

describe('EscriturasService.exportar (PDF)', () => {
  it('PDF con título, filtros activos, resumen y solo las naves filtradas', async () => {
    const { svc } = servicioExporta();
    const a = await svc.exportar(consulta({ formato: 'pdf', filtros: JSON.stringify({ estatus: ['Escriturada'] }) }), ACTOR_EXPORTA);
    expect(a.contentType).toBe('application/pdf');
    expect(a.nombre).toMatch(/^escrituras_\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(a.buffer.subarray(0, 5).toString()).toBe('%PDF-');
    const t = textoDePdf(a.buffer);
    expect(t).toContain('Escrituras — Fechas de escrituración · Ventas');
    expect(t).toContain('Filtros: Estatus: Escriturada');
    expect(t).toContain('1 naves · 1 escrituradas · 0 pendientes · 0 sin plan de pagos');
    expect(t).toContain('DOS SA');
    expect(t).toContain('12/05/2026');
    expect(t).not.toContain('UNO SA');
  });

  it('con logo PNG disponible lo incrusta; si la descarga falla, sale sin logo; un logo no https se ignora', async () => {
    // PNG de 1×1 píxel.
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const conLogo = {
      obtenerLogos: async () => ({ claro: { url: 'https://cdn.ejemplo.mx/logo.png', ancho: null, alto: null }, oscuro: { url: null, ancho: null, alto: null }, favicon: null }),
    } as unknown as ConfiguracionService;
    const spy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Uint8Array(png), { status: 200, headers: { 'content-type': 'image/png' } }),
    );
    try {
      const { svc } = servicioExporta(base(), { configuracion: conLogo });
      const a = await svc.exportar(consulta({ formato: 'pdf' }), ACTOR_EXPORTA);
      expect(a.buffer.toString('latin1')).toContain('/Subtype /Image');
      expect(spy).toHaveBeenCalledTimes(1);

      spy.mockRejectedValue(new Error('sin red'));
      const b = await svc.exportar(consulta({ formato: 'pdf' }), ACTOR_EXPORTA);
      expect(b.buffer.toString('latin1')).not.toContain('/Subtype /Image');
      expect(b.buffer.subarray(0, 5).toString()).toBe('%PDF-');

      spy.mockClear();
      const http = {
        obtenerLogos: async () => ({ claro: { url: 'http://interno.local/logo.png', ancho: null, alto: null }, oscuro: { url: null, ancho: null, alto: null }, favicon: null }),
      } as unknown as ConfiguracionService;
      await servicioExporta(base(), { configuracion: http }).svc.exportar(consulta({ formato: 'pdf' }), ACTOR_EXPORTA);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('EscriturasService.exportar: topes y rastro', () => {
  it(`más de ${MAX_FILAS_EXPORTACION} naves en el resultado → 400 claro (se acota con filtros); con un filtro que lo acota sí sale`, async () => {
    const { svc } = servicioExporta(muchasNaves(MAX_FILAS_EXPORTACION + 1));
    const e = (await rechazo(svc.exportar(consulta({ formato: 'xlsx' }), ACTOR_EXPORTA))) as BadRequestException;
    expect(e).toBeInstanceOf(BadRequestException);
    expect(e.message).toContain('5,000');
    expect(e.message).toContain('filtros');
    const ok = await svc.exportar(consulta({ formato: 'xlsx', filtros: JSON.stringify({ nave: ['1', '2'] }) }), ACTOR_EXPORTA);
    expect(ok.buffer.length).toBeGreaterThan(0);
  }, 60000);

  it(`en PDF el tope es ${MAX_FILAS_PDF}: más → 400 que sugiere Excel; el mismo resultado sí sale en Excel`, async () => {
    const { svc } = servicioExporta(muchasNaves(MAX_FILAS_PDF + 1));
    const e = (await rechazo(svc.exportar(consulta({ formato: 'pdf' }), ACTOR_EXPORTA))) as BadRequestException;
    expect(e).toBeInstanceOf(BadRequestException);
    expect(e.message).toContain('1,500');
    expect(e.message).toContain('Excel');
    const ok = await svc.exportar(consulta({ formato: 'xlsx' }), ACTOR_EXPORTA);
    expect(ok.buffer.length).toBeGreaterThan(0);
  }, 60000);

  it('cada exportación deja rastro en `actividad` a nombre de quien exportó (formato, nº de naves y filtros)', async () => {
    const { svc, ctx } = servicioExporta();
    await svc.exportar(consulta({ formato: 'xlsx', filtros: JSON.stringify({ parque: ['Actitek'] }), q: 'sin' }), ACTOR_EXPORTA);
    await svc.exportar(consulta({ formato: 'pdf' }), ACTOR_EXPORTA);
    const filas = ctx.escrituras.filter((e) => e.tabla === 'actividad');
    expect(filas).toHaveLength(2);
    expect(filas.every((e) => e.tipo === 'insert' && e.uid === ACTOR_EXPORTA)).toBe(true);
    const a = filas[0]!.fila as Record<string, unknown>;
    expect(a).toMatchObject({
      uid: ACTOR_EXPORTA, entorno: 3, logeado: true, pantalla: 'Escrituras', widget: 'Button', nomwidget: 'ExportarEscrituras', version: 'erp-v2',
    });
    expect(a.comentario).toBe('Exportó las escrituras a Excel (0 naves). Filtros: Parque: Actitek · Búsqueda: «sin»');
    const b = filas[1]!.fila as Record<string, unknown>;
    expect(b.comentario).toBe('Exportó las escrituras a PDF (4 naves). Filtros: Sin filtros (todas las naves)');
  });

  it('si el registro en `actividad` falla, la descarga NO se corta', async () => {
    const { svc } = servicioExporta(base(), { errores: { actividad: { message: 'permission denied' } } });
    const a = await svc.exportar(consulta({ formato: 'xlsx' }), ACTOR_EXPORTA);
    expect(a.buffer.length).toBeGreaterThan(0);
  });

  it('el servicio solo LEE las tablas del negocio al exportar: la única escritura es el rastro en `actividad`', async () => {
    const { svc, ctx } = servicioExporta();
    await svc.exportar(consulta({ formato: 'xlsx' }), ACTOR_EXPORTA);
    await svc.exportar(consulta({ formato: 'pdf' }), ACTOR_EXPORTA);
    expect(ctx.escrituras.every((e) => e.tabla === 'actividad')).toBe(true);
    expect(ctx.rpcs).toEqual([]);
  });

  it('un error de la BD al exportar no filtra el mensaje crudo', async () => {
    const { svc } = servicioExporta(base(), { errores: { inversionista: { message: 'secreto_interno_tabla' } } });
    const e = (await rechazo(svc.exportar(consulta({ formato: 'xlsx' }), ACTOR_EXPORTA))) as InternalServerErrorException;
    expect(e).toBeInstanceOf(InternalServerErrorException);
    expect(JSON.stringify(e.getResponse())).not.toContain('secreto_interno_tabla');
  });
});
