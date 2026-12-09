// Pruebas de la validación de retenciones (validarDeducciones). Corren con `node --test`:
//   pnpm --filter @erp/api test:unit
//
// Cubre la excepción de ISR acordada el 2026-12-09 (reunión «SPH - CFDI Morales»): una
// persona física con actividad empresarial (régimen 612) que factura comisiones (clave
// 80131601) solo retiene IVA. Y, sobre todo, que TODO LO DEMÁS sigue exactamente igual.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validarDeducciones, EXCEPCIONES_SIN_ISR, type CfdiData } from './cfdi.ts';

const RFC_FISICA = 'NOCJ550311958'; // 13 caracteres
const RFC_MORAL = 'ABC180101AB1'; // 12 caracteres
const COMISION = '80131601';
const OTRA = '90101500';

/** Reglas del catálogo `catClavesProdServ`. 80131601 = IVA + ISR encendidos (estado real). */
const reglas = (
  extra: Record<string, { retieneIVA: boolean; retieneISR: boolean }> = {},
) =>
  new Map(
    Object.entries({
      [COMISION]: { retieneIVA: true, retieneISR: true },
      [OTRA]: { retieneIVA: true, retieneISR: true },
      ...extra,
    }),
  );

function cfdi(o: {
  regimen: string;
  rfc?: string;
  claves?: string[];
  retIVA?: number;
  retISR?: number;
  subtotal?: number;
}): CfdiData {
  const subtotal = o.subtotal ?? 10000;
  const claves = o.claves ?? [COMISION];
  return {
    emisorRegimen: o.regimen,
    emisorRfc: o.rfc ?? RFC_FISICA,
    subtotal,
    descuento: 0,
    conceptos: claves.map((k) => ({
      claveProdServ: k,
      descripcion: '',
      importe: subtotal / claves.length,
    })),
    impuestos: { traslIVA: subtotal * 0.16, retIVA: o.retIVA ?? 0, retISR: o.retISR ?? 0 },
  } as CfdiData;
}

describe('excepción 612 + comisiones (80131601): solo IVA', () => {
  it('caso real de Jorge: 612, solo IVA ($12,500 → 1,333.34) → pasa', () => {
    const c = cfdi({ regimen: '612', subtotal: 12500, retIVA: 1333.34 });
    assert.deepEqual(validarDeducciones(c, reglas()), []);
  });

  it('612 + comisión SIN retención de IVA → sigue rechazando por el IVA', () => {
    const e = validarDeducciones(cfdi({ regimen: '612' }), reglas());
    assert.deepEqual(e, ['La factura debería incluir retención de IVA y no la trae.']);
  });

  it('612 + comisión que SÍ trae ISR → no se rechaza (no se agregan rechazos nuevos)', () => {
    const c = cfdi({ regimen: '612', retIVA: 1066.67, retISR: 1000 });
    assert.deepEqual(validarDeducciones(c, reglas()), []);
  });

  it('funciona igual con la casilla ISR del catálogo apagada', () => {
    const r = reglas({ [COMISION]: { retieneIVA: true, retieneISR: false } });
    assert.deepEqual(validarDeducciones(cfdi({ regimen: '612', retIVA: 1066.67 }), r), []);
  });

  it('dos conceptos: la comisión + otra clave que pide ISR → sigue exigiendo ISR', () => {
    const c = cfdi({ regimen: '612', claves: [COMISION, OTRA], retIVA: 1066.67 });
    assert.deepEqual(validarDeducciones(c, reglas()), [
      'La factura debería incluir retención de ISR y no la trae.',
    ]);
  });
});

describe('lo demás NO cambia', () => {
  it('caso real de Julieta: 626 + comisión con IVA e ISR 1.25 % → pasa', () => {
    const c = cfdi({
      regimen: '626',
      subtotal: 17500,
      retIVA: 1866.55,
      retISR: 218.75,
    });
    assert.deepEqual(validarDeducciones(c, reglas()), []);
  });

  it('626 + comisión sin ISR → sigue rechazando (la excepción es solo del 612)', () => {
    const c = cfdi({ regimen: '626', retIVA: 1066.67 });
    assert.deepEqual(validarDeducciones(c, reglas()), [
      'La factura debería incluir retención de ISR y no la trae.',
    ]);
  });

  it('612 + OTRA clave sin ISR → sigue exigiendo ISR', () => {
    const c = cfdi({ regimen: '612', claves: [OTRA], retIVA: 1066.67 });
    assert.deepEqual(validarDeducciones(c, reglas()), [
      'La factura debería incluir retención de ISR y no la trae.',
    ]);
  });

  it('612 + OTRA clave con IVA e ISR 10 % → pasa', () => {
    const c = cfdi({ regimen: '612', claves: [OTRA], retIVA: 1066.67, retISR: 1000 });
    assert.deepEqual(validarDeducciones(c, reglas()), []);
  });

  it('606 + comisión sin ISR → sigue exigiendo ISR (no hay excepción para 606)', () => {
    const c = cfdi({ regimen: '606', retIVA: 1066.67 });
    assert.deepEqual(validarDeducciones(c, reglas()), [
      'La factura debería incluir retención de ISR y no la trae.',
    ]);
  });

  it('persona moral en 626 o 612 → exenta de todo (como desde la v2.70.1)', () => {
    for (const regimen of ['626', '612']) {
      const c = cfdi({ regimen, rfc: RFC_MORAL });
      assert.deepEqual(validarDeducciones(c, reglas()), []);
    }
  });

  it('régimen fuera de la lista (601) → no se valida', () => {
    assert.deepEqual(validarDeducciones(cfdi({ regimen: '601' }), reglas()), []);
  });

  it('clave que no está en el catálogo → exige registrarla (también en 612)', () => {
    const c = cfdi({ regimen: '612', claves: ['11111111'] });
    const e = validarDeducciones(c, reglas());
    assert.equal(e.length, 1);
    assert.match(e[0]!, /no registradas en el catálogo de Claves SAT: 11111111/);
  });

  it('612 + OTRA clave que trae ISR sin que el catálogo lo pida → sigue rechazando', () => {
    const r = reglas({ [OTRA]: { retieneIVA: true, retieneISR: false } });
    const c = cfdi({ regimen: '612', claves: [OTRA], retIVA: 1066.67, retISR: 1000 });
    assert.deepEqual(validarDeducciones(c, r), [
      'La factura trae retención de ISR que no corresponde según el catálogo.',
    ]);
  });
});

describe('la lista de excepciones', () => {
  it('hoy solo hay una: 612 → 80131601 (cualquier ampliación debe pasar por aquí)', () => {
    assert.deepEqual(EXCEPCIONES_SIN_ISR, { '612': ['80131601'] });
  });
});
