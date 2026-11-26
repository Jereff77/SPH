import { BadRequestException, HttpException, InternalServerErrorException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { ConfiguracionService } from '../configuracion/configuracion.service.js';
import { textoPdf as limpiarTextoPdf } from './reporte-traspasos.export.js';
import { exportarTraspasosQuerySchema } from './reporte-traspasos.filtros.js';
import { MAX_FILAS_EXPORTACION, MAX_FILAS_PDF, ReporteTraspasosService } from './reporte-traspasos.service.js';
import { crearSupabaseFalso, type Fila } from './supabase-falso.testing-spec.js';
import { TraspasosDepositoService } from './traspasos-deposito.service.js';

/**
 * Reporte «Traspasos de depósito»: filas con sus joins por lote, totales por divisa y exportación a
 * Excel/PDF armada por el servidor (con filtros activos y totales impresos), con rastro en `actividad`.
 * Todo con datos FALSOS en memoria (la tabla real está vacía).
 */

const ACTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const U_CAROLINA = '11111111-1111-4111-8111-111111111111';
const U_RICARDO = '22222222-2222-4222-8222-222222222222';
const CLAVE = '33333333-3333-4333-8333-333333333333';
const CORREO_SECRETO = 'carolina.mendoza@ejemplo-privado.mx';

const plan = (id: string, nav: string, ini: string, fin: string): Fila => ({
  idArrePdp: id, idNavArrend: nav, idArrendador: 'ARR1', fecInicio: ini, fecFin: fin, status: true,
});

const traspaso = (n: number, extra: Fila = {}): Fila => ({
  id: `t${String(n).padStart(4, '0')}`, seq: n,
  idArrePdpOrigen: 'P_ORI_12', idArrePdpDestino: 'P_DES_12',
  idDetOrigen: 'D1', idDetDestino: 'D2', idArrendador: 'ARR1',
  moneda: 'USD', monto: 85000, pm2Antes: 0, marcoPagada: true, fecTraspaso: '2026-11-24',
  nota: 'Renovación a 3 años', confirmadoRecibido: true, estado: 'aplicado', claveIdempotencia: CLAVE,
  uid: U_CAROLINA, fc: '2026-11-24T16:32:11.123456+00:00',
  revertidoPor: null, fecReversion: null, motivoReversion: null, ...extra,
});

const tablas = (traspasos: Fila[]): Record<string, Fila[]> => ({
  arre_traspasos_deposito: traspasos,
  inversionista: [
    { idInversionista: 'ARR1', razonsocial: 'Deumex', nombre: null, apellido1: null, apellido2: null },
    { idInversionista: 'ARR2', razonsocial: '', nombre: 'Ana', apellido1: 'Ríos', apellido2: 'Soto' },
  ],
  arrePdp: [
    plan('P_ORI_12', 'NAV12', '2023-12-01', '2026-11-30'),
    plan('P_DES_12', 'NAV12', '2026-12-01', '2029-11-30'),
    plan('P_ORI_07', 'NAV07', '2024-01-01', '2025-12-31'),
    plan('P_DES_09', 'NAV09', '2027-01-01', '2027-12-31'),
  ],
  arrenPropiedades: [
    { idNavArrend: 'NAV12', idNave: 'N12', status: true },
    { idNavArrend: 'NAV07', idNave: 'N07', status: true },
    { idNavArrend: 'NAV09', idNave: 'N09', status: true },
  ],
  naves: [
    { idNave: 'N12', numNave: 12, numNaveNAME: '12', idParque: 'PQ' },
    { idNave: 'N07', numNave: 7, numNaveNAME: '07', idParque: 'PQ' },
    { idNave: 'N09', numNave: 9, numNaveNAME: '09', idParque: 'PQ' },
  ],
  parques: [{ idParque: 'PQ', nomParque: 'Acupark II' }],
  catUsers: [
    { uid: U_CAROLINA, nomCompleto: 'Mendoza, Carolina', nombre: 'Carolina', apellidos: 'Mendoza', correo: CORREO_SECRETO, isSupport: false },
    { uid: U_RICARDO, nomCompleto: 'Ortega Ruiz, Ricardo', nombre: 'Ricardo', apellidos: 'Ortega Ruiz', correo: 'ricardo@ejemplo-privado.mx', isSupport: false },
  ],
  actividad: [],
});

/** Los 4 traspasos de la prueba: 2 USD aplicados, 1 MXN aplicado de otra nave y 1 USD revertido. */
const DATOS = (): Fila[] => [
  traspaso(1),
  traspaso(2, {
    idArrePdpOrigen: 'P_ORI_07', idArrePdpDestino: 'P_DES_09', idArrendador: 'ARR2', moneda: 'MXN', monto: 312000.5,
    marcoPagada: false, fecTraspaso: '2026-11-20', nota: 'Cambio de nave', uid: U_RICARDO, fc: '2026-11-20T22:05:00+00:00',
  }),
  traspaso(3, {
    moneda: 'USD', monto: 30000, marcoPagada: false, fecTraspaso: '2026-11-12', nota: 'Traspaso equivocado',
    estado: 'revertido', revertidoPor: U_RICARDO, fecReversion: '2026-11-13T15:15:00+00:00', motivoReversion: 'Contrato destino equivocado',
    fc: '2026-11-12T18:48:00+00:00',
  }),
  traspaso(4, { moneda: 'USD', monto: 54000, fecTraspaso: '2026-10-28', nota: '', fc: '2026-10-28T17:47:00+00:00' }),
];

const sinLogo = {
  obtenerLogos: async () => ({ claro: { url: null, ancho: null, alto: null }, oscuro: { url: null, ancho: null, alto: null }, favicon: null }),
} as unknown as ConfiguracionService;

function servicio(traspasos: Fila[] = DATOS(), op: { errores?: Record<string, { message: string }>; configuracion?: ConfiguracionService } = {}) {
  const f = crearSupabaseFalso({ tablas: tablas(traspasos), errores: op.errores });
  const svc = new ReporteTraspasosService(f.supabase, new TraspasosDepositoService(f.supabase), op.configuracion ?? sinLogo);
  return { svc, ...f };
}

const query = (q: Record<string, unknown>) => exportarTraspasosQuerySchema.parse(q);

async function rechazo(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('Se esperaba un rechazo y la promesa se resolvió.');
}

/**
 * Texto y nº de páginas de un PDF de jsPDF (sin comprimir): las cadenas de cada celda van tal cual en el
 * flujo de contenido, codificadas en WinAnsi (windows-1252). La lectura con `pdf-parse` (que necesita ESM)
 * se hace aparte, en la verificación manual de los archivos de prueba.
 */
function leerPdf(buf: Buffer): { paginas: number; texto: string } {
  const bruto = new TextDecoder('windows-1252').decode(buf);
  return {
    paginas: (bruto.match(/\/Type \/Page\b(?!s)/g) ?? []).length,
    // En el PDF, los paréntesis y la barra dentro de una cadena van escapados con «\».
    texto: bruto.replace(/\\([()\\])/g, '$1'),
  };
}

async function leerXlsx(buf: Buffer): Promise<ExcelJS.Worksheet> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb.worksheets[0]!;
}

describe('ReporteTraspasosService.listar', () => {
  it('una fila por traspaso con arrendatario, contratos (nave · parque + vigencia) y personas', async () => {
    const { svc } = servicio();
    const { filas } = await svc.listar();
    expect(filas).toHaveLength(4);
    const f1 = filas.find((f) => f.id === 't0001')!;
    expect(f1).toMatchObject({
      fecTraspaso: '2026-11-24',
      arrendatario: 'Deumex',
      contratoOrigen: 'Nave 12 · Acupark II',
      vigenciaOrigen: '01/12/2023 – 30/11/2026',
      contratoDestino: 'Nave 12 · Acupark II',
      vigenciaDestino: '01/12/2026 – 30/11/2029',
      monto: 85000,
      moneda: 'USD',
      dejoEnCero: true,
      estado: 'aplicado',
      nota: 'Renovación a 3 años',
      registradoPor: 'Mendoza, Carolina',
      revertidoPor: null,
      fechaReversion: null,
      motivoReversion: null,
    });
    // 16:32 UTC = 10:32 en México.
    expect(f1.fechaRegistro).toBe('2026-11-24T10:32');
    expect(f1.filtro.estado).toBe('Aplicado');
    expect(f1.filtro.monto).toBe('USD');
  });

  it('arrendatario sin razón social: nombre + apellidos; otro contrato de otra nave', async () => {
    const { svc } = servicio();
    const f2 = (await svc.listar()).filas.find((f) => f.id === 't0002')!;
    expect(f2.arrendatario).toBe('Ana Ríos Soto');
    expect(f2.contratoOrigen).toBe('Nave 07 · Acupark II');
    expect(f2.contratoDestino).toBe('Nave 09 · Acupark II');
    expect(f2.monto).toBe(312000.5);
    expect(f2.registradoPor).toBe('Ortega Ruiz, Ricardo');
    expect(f2.fechaRegistro).toBe('2026-11-20T16:05');
  });

  it('un traspaso revertido trae quién, cuándo (hora de México) y el motivo', async () => {
    const { svc } = servicio();
    const f3 = (await svc.listar()).filas.find((f) => f.id === 't0003')!;
    expect(f3).toMatchObject({
      estado: 'revertido',
      revertidoPor: 'Ortega Ruiz, Ricardo',
      fechaReversion: '2026-11-13T09:15',
      motivoReversion: 'Contrato destino equivocado',
    });
    expect(f3.filtro.revertidoPor).toBe('Ortega Ruiz, Ricardo');
  });

  it('orden por defecto: fecha del traspaso, más reciente primero', async () => {
    const { svc } = servicio();
    expect((await svc.listar()).filas.map((f) => f.id)).toEqual(['t0001', 't0002', 't0003', 't0004']);
  });

  it('totales por divisa: solo los aplicados suman monto (MXN y USD separados)', async () => {
    const { svc } = servicio();
    const { totales } = await svc.listar();
    expect(totales).toEqual({
      aplicados: 3,
      revertidos: 1,
      porDivisa: [
        { moneda: 'MXN', monto: 312000.5 },
        { moneda: 'USD', monto: 139000 }, // 85,000 + 54,000; los 30,000 revertidos no cuentan
      ],
    });
  });

  it('sin traspasos: filas vacías, totales en cero y ninguna consulta a las tablas de apoyo', async () => {
    const { svc, ctx } = servicio([]);
    const r = await svc.listar();
    expect(r.filas).toEqual([]);
    expect(r.totales.porDivisa).toEqual([
      { moneda: 'MXN', monto: 0 },
      { moneda: 'USD', monto: 0 },
    ]);
    expect(ctx.consultas).toEqual(['arre_traspasos_deposito']);
  });

  it('consultas POR LOTE: el número de consultas no crece con el número de traspasos (sin N+1)', async () => {
    const pocas = servicio(DATOS());
    await pocas.svc.listar();
    const muchas = servicio(Array.from({ length: 60 }, (_, i) => traspaso(i + 1, i % 2 ? { idArrePdpOrigen: 'P_ORI_07', idArrePdpDestino: 'P_DES_09', uid: U_RICARDO } : {})));
    await muchas.svc.listar();
    expect(muchas.ctx.consultas.length).toBe(pocas.ctx.consultas.length);
    const cuenta = (c: string[], t: string) => c.filter((x) => x === t).length;
    expect(cuenta(muchas.ctx.consultas, 'arre_traspasos_deposito')).toBe(1);
    expect(cuenta(muchas.ctx.consultas, 'inversionista')).toBe(1);
    expect(cuenta(muchas.ctx.consultas, 'catUsers')).toBe(1);
  });

  it('solo se expone el nombre visible: ni correo ni uid de las personas', async () => {
    const { svc } = servicio();
    const texto = JSON.stringify(await svc.listar());
    expect(texto).not.toContain(CORREO_SECRETO);
    expect(texto).not.toContain('ejemplo-privado');
    expect(texto).not.toContain(U_CAROLINA);
    expect(texto).not.toContain(U_RICARDO);
    expect(texto).not.toContain('correo');
  });

  it('un contrato o usuario que no se pudo identificar no rompe el reporte', async () => {
    const { svc } = servicio([traspaso(1, { idArrePdpOrigen: 'P_BORRADO', uid: '99999999-9999-4999-8999-999999999999', idArrendador: 'NO_EXISTE' })]);
    const f = (await svc.listar()).filas[0]!;
    expect(f.contratoOrigen).toBe('Contrato no identificado');
    expect(f.vigenciaOrigen).toBe('');
    expect(f.registradoPor).toBe('—');
    expect(f.arrendatario).toBe('—');
  });

  it('error de la BD → 500 genérico con código, sin filtrar el mensaje crudo', async () => {
    const SECRETO = 'relation "arre_traspasos_deposito" violates constraint fk_secreto';
    const { svc } = servicio(DATOS(), { errores: { arre_traspasos_deposito: { message: SECRETO } } });
    const e = (await rechazo(svc.listar())) as InternalServerErrorException;
    expect(e).toBeInstanceOf(InternalServerErrorException);
    expect(JSON.stringify(e.getResponse())).not.toContain('fk_secreto');
    expect(JSON.stringify(e.getResponse())).toContain('ERROR_INTERNO');
  });
});

describe('ReporteTraspasosService.exportar (Excel)', () => {
  it('sin filtros: todas las filas, título, generado, filtros, resumen y totales por divisa', async () => {
    const { svc } = servicio();
    const a = await svc.exportar(query({ formato: 'xlsx' }), ACTOR);
    expect(a.contentType).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(a.nombre).toMatch(/^traspasos-deposito_\d{4}-\d{2}-\d{2}\.xlsx$/);
    const ws = await leerXlsx(a.buffer);
    expect(ws.getCell('A1').value).toBe('Traspasos de depósito · Arrendatarios');
    expect(String(ws.getCell('A2').value)).toMatch(/^Generado \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(hora de México\)$/);
    expect(ws.getCell('A3').value).toBe('Filtros: Sin filtros (todos los traspasos)');
    expect(String(ws.getCell('A4').value)).toContain('Traspasos aplicados: 3 · Revertidos: 1 · Monto MXN: 312,000.50 · Monto USD: 139,000.00');
    // Encabezado en la fila 6 y 4 filas de datos.
    expect(ws.getRow(6).getCell(1).value).toBe('Fecha del traspaso');
    expect(ws.getRow(6).getCell(7).value).toBe('Monto traspasado');
    const fila = (n: number) => ws.getRow(6 + n);
    expect(fila(1).getCell(2).value).toBe('Deumex');
    expect(fila(1).getCell(3).value).toBe('Nave 12 · Acupark II');
    expect(fila(1).getCell(4).value).toBe('01/12/2023 – 30/11/2026');
    expect(fila(1).getCell(7).value).toBe(85000);
    expect(fila(1).getCell(8).value).toBe('USD');
    expect(fila(1).getCell(9).value).toBe('Sí');
    expect(fila(1).getCell(10).value).toBe('Aplicado');
    expect(fila(1).getCell(12).value).toBe('Mendoza, Carolina');
    // Fechas como fecha real de Excel (el mismo reloj de México, leído en UTC).
    expect((fila(1).getCell(1).value as Date).toISOString()).toBe('2026-11-24T00:00:00.000Z');
    expect((fila(1).getCell(13).value as Date).toISOString()).toBe('2026-11-24T10:32:00.000Z');
    expect(fila(3).getCell(10).value).toBe('Revertido');
    expect(fila(3).getCell(14).value).toBe('Ortega Ruiz, Ricardo');
    expect(fila(3).getCell(16).value).toBe('Contrato destino equivocado');
    expect(fila(5).getCell(1).value).toBeNull(); // sin filas de más
    // Totales por divisa debajo de la tabla (solo aplicados).
    const textoTotales: Array<[unknown, unknown]> = [];
    ws.eachRow((r) => {
      if (String(r.getCell(1).value ?? '').startsWith('Total traspasado')) textoTotales.push([r.getCell(1).value, r.getCell(7).value]);
    });
    expect(textoTotales).toEqual([
      ['Total traspasado (solo aplicados) · MXN', 312000.5],
      ['Total traspasado (solo aplicados) · USD', 139000],
    ]);
  });

  it('el archivo trae SOLO las filas filtradas, imprime los filtros y los totales respetan el filtro', async () => {
    const { svc } = servicio();
    const a = await svc.exportar(
      query({ formato: 'xlsx', filtros: JSON.stringify({ estado: ['Aplicado'], monto: ['USD'] }) }),
      ACTOR,
    );
    const ws = await leerXlsx(a.buffer);
    expect(ws.getCell('A3').value).toBe('Filtros: Divisa: USD · Estado: Aplicado');
    const nombres: unknown[] = [];
    ws.eachRow((r, n) => {
      if (n > 6 && r.getCell(8).value === 'USD' && r.getCell(10).value) nombres.push(r.getCell(10).value);
    });
    expect(nombres).toEqual(['Aplicado', 'Aplicado']); // t0001 y t0004
    expect(String(ws.getCell('A4').value)).toContain('Traspasos aplicados: 2 · Revertidos: 0 · Monto MXN: 0.00 · Monto USD: 139,000.00');
    const totales: Array<[unknown, unknown]> = [];
    ws.eachRow((r) => {
      if (String(r.getCell(1).value ?? '').startsWith('Total traspasado')) totales.push([r.getCell(1).value, r.getCell(7).value]);
    });
    expect(totales).toEqual([
      ['Total traspasado (solo aplicados) · MXN', 0],
      ['Total traspasado (solo aplicados) · USD', 139000],
    ]);
  });

  it('búsqueda y orden del cliente se aplican en el servidor', async () => {
    const { svc } = servicio();
    const a = await svc.exportar(query({ formato: 'xlsx', q: 'CAMBIO DE NAVE' }), ACTOR);
    const ws = await leerXlsx(a.buffer);
    expect(ws.getCell('A3').value).toBe('Filtros: Búsqueda: «CAMBIO DE NAVE»');
    expect(ws.getRow(7).getCell(2).value).toBe('Ana Ríos Soto');
    expect(ws.getRow(8).getCell(2).value).toBeNull();

    const b = await svc.exportar(query({ formato: 'xlsx', orden: 'monto:desc' }), ACTOR);
    const wsb = await leerXlsx(b.buffer);
    expect([7, 8, 9, 10].map((n) => wsb.getRow(n).getCell(7).value)).toEqual([312000.5, 85000, 54000, 30000]);
  });

  it('⛔ el contenido sale de la BD: el cliente no puede mandar filas (parámetro desconocido = 400 en el esquema)', () => {
    expect(exportarTraspasosQuerySchema.safeParse({ formato: 'xlsx', filas: '[{"monto":1}]' }).success).toBe(false);
  });

  it('filtro sin coincidencias: archivo válido con 0 filas y totales en cero', async () => {
    const { svc } = servicio();
    const a = await svc.exportar(query({ formato: 'xlsx', filtros: JSON.stringify({ arrendatario: ['Nadie, S.A.'] }) }), ACTOR);
    const ws = await leerXlsx(a.buffer);
    expect(String(ws.getCell('A4').value)).toContain('Traspasos aplicados: 0 · Revertidos: 0');
    expect(ws.getRow(7).getCell(2).value).not.toBe('Deumex');
  });
});

describe('ReporteTraspasosService.exportar (PDF)', () => {
  it('PDF con título, fecha de generación, filtros activos, tabla y totales por divisa', async () => {
    const { svc } = servicio();
    const a = await svc.exportar(
      query({ formato: 'pdf', filtros: JSON.stringify({ estado: ['Aplicado'], monto: ['MXN'] }) }),
      ACTOR,
    );
    expect(a.contentType).toBe('application/pdf');
    expect(a.nombre).toMatch(/^traspasos-deposito_\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(a.buffer.subarray(0, 5).toString()).toBe('%PDF-');
    const { paginas, texto } = leerPdf(a.buffer);
    expect(paginas).toBeGreaterThan(0);
    expect(texto).toContain('Traspasos de depósito · Arrendatarios');
    expect(texto).toMatch(/Generado \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(hora de México\)/);
    expect(texto).toContain('Filtros: Divisa: MXN · Estado: Aplicado');
    expect(texto).toContain('Traspasos aplicados: 1 · Revertidos: 0 · Monto MXN: 312,000.50 · Monto USD: 0.00');
    expect(texto).toContain('Ana Ríos Soto');
    expect(texto).toContain('312,000.50 MXN');
    expect(texto).toContain('TOTAL TRASPASADO (SOLO APLICADOS) · MXN');
    expect(texto).toContain('TOTAL TRASPASADO (SOLO APLICADOS) · USD');
    expect(texto).toContain('Página 1 de 1');
    // Lo filtrado no aparece.
    expect(texto).not.toContain('Deumex');
    expect(texto).not.toContain('equivocado');
  });

  it('sin filtros incluye el revertido con su motivo y fechas dd/mm/aaaa', async () => {
    const { svc } = servicio();
    const a = await svc.exportar(query({ formato: 'pdf' }), ACTOR);
    const { texto } = leerPdf(a.buffer);
    expect(texto).toContain('Filtros: Sin filtros (todos los traspasos)');
    expect(texto).toContain('Revertido');
    // El motivo (entre comillas angulares) se parte en dos renglones dentro de la celda.
    expect(texto).toContain('«Contrato destino');
    expect(texto).toContain('equivocado»');
    expect(texto).toContain('13/11/2026 09:15');
    expect(texto).toContain('24/11/2026 10:32');
    expect(texto).toContain('01/12/2023 – 30/11/2026');
    expect(texto).toContain('85,000.00 USD');
  });

  it('texto fuera de WinAnsi (emoji, flechas) no desordena el PDF', async () => {
    const { svc } = servicio([traspaso(1, { nota: '📌 KVAS → Nave 12 ✔ Sí' })]);
    const a = await svc.exportar(query({ formato: 'pdf' }), ACTOR);
    const { texto } = leerPdf(a.buffer);
    expect(texto).toContain('KVAS Nave 12 Sí');
    expect(texto).toContain('Traspasos de depósito · Arrendatarios'); // el título sigue legible
    expect(texto).not.toMatch(/T r a s p/);
    expect(limpiarTextoPdf('📌 KVAS → Nave 12 ✔ Sí')).toBe('KVAS Nave 12 Sí');
    // Lo que sí cabe en WinAnsi (acentos, ñ, guion largo, comillas) y los saltos de línea se conservan.
    expect(limpiarTextoPdf('Año – «nota» “x”\nsegunda línea')).toBe('Año – «nota» “x”\nsegunda línea');
  });

  it('cero filas: el PDF lo dice', async () => {
    const { svc } = servicio();
    const a = await svc.exportar(query({ formato: 'pdf', filtros: JSON.stringify({ arrendatario: ['Nadie'] }) }), ACTOR);
    const { texto } = leerPdf(a.buffer);
    expect(texto).toContain('No hay traspasos de depósito con los filtros indicados.');
  });

  it('con logo PNG disponible lo incrusta; si la descarga falla, sale sin logo', async () => {
    // PNG de 1×1 píxel.
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const conLogo = {
      obtenerLogos: async () => ({ claro: { url: 'https://cdn.ejemplo.mx/logo.png', ancho: null, alto: null }, oscuro: { url: null, ancho: null, alto: null }, favicon: null }),
    } as unknown as ConfiguracionService;
    const spy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Uint8Array(png), { status: 200, headers: { 'content-type': 'image/png' } }),
    );
    try {
      const { svc } = servicio(DATOS(), { configuracion: conLogo });
      const a = await svc.exportar(query({ formato: 'pdf' }), ACTOR);
      expect(a.buffer.toString('latin1')).toContain('/Subtype /Image');
      expect(spy).toHaveBeenCalledTimes(1);

      spy.mockRejectedValue(new Error('sin red'));
      const b = await svc.exportar(query({ formato: 'pdf' }), ACTOR);
      expect(b.buffer.toString('latin1')).not.toContain('/Subtype /Image');
      expect(leerPdf(b.buffer).paginas).toBeGreaterThan(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('un logo que no es https se ignora (no se hace ninguna descarga)', async () => {
    const http = {
      obtenerLogos: async () => ({ claro: { url: 'http://interno.local/logo.png', ancho: null, alto: null }, oscuro: { url: null, ancho: null, alto: null }, favicon: null }),
    } as unknown as ConfiguracionService;
    const spy = jest.spyOn(globalThis, 'fetch');
    try {
      const { svc } = servicio(DATOS(), { configuracion: http });
      await svc.exportar(query({ formato: 'pdf' }), ACTOR);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('ReporteTraspasosService.exportar: tope y rastro', () => {
  it(`más de ${MAX_FILAS_EXPORTACION} traspasos en el resultado → 400 claro (se acota con filtros)`, async () => {
    const muchos = Array.from({ length: MAX_FILAS_EXPORTACION + 1 }, (_, i) => traspaso(i + 1));
    const { svc } = servicio(muchos);
    const e = (await rechazo(svc.exportar(query({ formato: 'xlsx' }), ACTOR))) as BadRequestException;
    expect(e).toBeInstanceOf(BadRequestException);
    expect(e.message).toContain('5,000');
    expect(e.message).toContain('filtros');
    // Con un filtro que lo acota, sí se genera.
    const ok = await svc.exportar(query({ formato: 'xlsx', filtros: JSON.stringify({ fecha: ['01/01/2020'] }) }), ACTOR);
    expect(ok.buffer.length).toBeGreaterThan(0);
  }, 60000);

  it(`en PDF el tope es ${MAX_FILAS_PDF}: más → 400 que sugiere Excel; el mismo resultado sí sale en Excel`, async () => {
    const muchos = Array.from({ length: MAX_FILAS_PDF + 1 }, (_, i) => traspaso(i + 1));
    const { svc } = servicio(muchos);
    const e = (await rechazo(svc.exportar(query({ formato: 'pdf' }), ACTOR))) as BadRequestException;
    expect(e).toBeInstanceOf(BadRequestException);
    expect(e.message).toContain('1,000');
    expect(e.message).toContain('Excel');
    const ok = await svc.exportar(query({ formato: 'xlsx' }), ACTOR);
    expect(ok.buffer.length).toBeGreaterThan(0);
  }, 60000);

  it('cada exportación deja rastro en `actividad` a nombre de quien exportó (formato, nº de filas y filtros)', async () => {
    const { svc, ctx } = servicio();
    await svc.exportar(query({ formato: 'xlsx', filtros: JSON.stringify({ monto: ['USD'] }), q: 'deumex' }), ACTOR);
    await svc.exportar(query({ formato: 'pdf' }), ACTOR);
    const escrituras = ctx.escrituras.filter((e) => e.tabla === 'actividad');
    expect(escrituras).toHaveLength(2);
    expect(escrituras.every((e) => e.tipo === 'insert' && e.uid === ACTOR)).toBe(true);
    const a = escrituras[0]!.fila as Record<string, unknown>;
    expect(a).toMatchObject({ uid: ACTOR, entorno: 3, logeado: true, pantalla: 'Arrendatarios', nomwidget: 'ExportarReporteTraspasos', version: 'erp-v2' });
    expect(a.comentario).toBe('Exportó el reporte de traspasos de depósito a Excel (3 traspasos). Filtros: Divisa: USD · Búsqueda: «deumex»');
    const b = escrituras[1]!.fila as Record<string, unknown>;
    expect(b.comentario).toBe('Exportó el reporte de traspasos de depósito a PDF (4 traspasos). Filtros: Sin filtros (todos los traspasos)');
  });

  it('si el registro en `actividad` falla, la descarga NO se corta', async () => {
    const { svc } = servicio(DATOS(), { errores: { actividad: { message: 'permission denied' } } });
    const a = await svc.exportar(query({ formato: 'xlsx' }), ACTOR);
    expect(a.buffer.length).toBeGreaterThan(0);
  });

  it('el servicio solo LEE las tablas del negocio: la única escritura es el rastro en `actividad`', async () => {
    const { svc, ctx } = servicio();
    await svc.listar();
    await svc.exportar(query({ formato: 'xlsx' }), ACTOR);
    await svc.exportar(query({ formato: 'pdf' }), ACTOR);
    expect(ctx.escrituras.every((e) => e.tabla === 'actividad')).toBe(true);
    expect(ctx.rpcs).toEqual([]);
  });

  it('un error de la BD al exportar no filtra el mensaje crudo', async () => {
    const { svc } = servicio(DATOS(), { errores: { inversionista: { message: 'secreto_interno_tabla' } } });
    const e = (await rechazo(svc.exportar(query({ formato: 'xlsx' }), ACTOR))) as HttpException;
    expect(e).toBeInstanceOf(InternalServerErrorException);
    expect(JSON.stringify(e.getResponse())).not.toContain('secreto_interno_tabla');
  });
});
