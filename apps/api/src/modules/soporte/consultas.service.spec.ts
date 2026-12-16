import { ConsultasService } from './consultas.service.js';
import type { PerfilDiag } from './soporte.types.js';

/**
 * Universo de tablas del asistente de soporte (text-to-SQL acotado por claves de permiso).
 * Cubre el traspaso de depósito de garantía: solo quien tiene una clave de Arrendatarios (o es soporte) puede
 * consultar `arre_traspasos_deposito`; quien solo tiene Cuentas por Pagar, no.
 */
const servicio = new ConsultasService({} as never);
const perfil = (claves: number[], esSoporte = false): PerfilDiag => ({
  esSoporte,
  claves: claves.map((clave) => ({ clave })),
});

describe('ConsultasService — traspasos de depósito', () => {
  it('con la clave 20 (ver Arrendatarios) la tabla de traspasos entra al universo', () => {
    expect(servicio.universo(perfil([20])).has('arre_traspasos_deposito')).toBe(true);
  });

  it('soporte la ve aunque no tenga claves', () => {
    expect(servicio.universo(perfil([], true)).has('arre_traspasos_deposito')).toBe(true);
  });

  it('con solo claves de Cuentas por Pagar no la ve', () => {
    expect(servicio.universo(perfil([400, 410])).has('arre_traspasos_deposito')).toBe(false);
  });

  it('sin claves y sin ser soporte no ve ninguna tabla de negocio', () => {
    expect(servicio.universo(perfil([])).has('arre_traspasos_deposito')).toBe(false);
  });

  it('el prompt explica cómo leer los traspasos solo a quien tiene Arrendatarios', () => {
    expect(servicio.esquemaPrompt(perfil([20]))).toContain('arre_traspasos_deposito');
    expect(servicio.esquemaPrompt(perfil([20]))).toContain('Traspaso de depósito de garantía');
    expect(servicio.esquemaPrompt(perfil([400]))).not.toContain('arre_traspasos_deposito');
  });

  it('una consulta a la tabla de traspasos fuera del universo se rechaza por módulo', () => {
    const universo = servicio.universo(perfil([400]));
    const fuera = (
      servicio as unknown as { tablasFueraDeUniverso(sql: string, u: Set<string>): string[] }
    ).tablasFueraDeUniverso('select * from "arre_traspasos_deposito" t', universo);
    expect(fuera).toEqual(['arre_traspasos_deposito']);
  });
});

describe('ConsultasService — escrituración vive en la nave', () => {
  it('quien consulta naves aprende que la fuente es naves.escriturada y que la del plan es obsoleta', () => {
    const p = servicio.esquemaPrompt(perfil([630]));
    expect(p).toContain('"naves"."escriturada"');
    expect(p).toContain('"naves"."fechaEscrituracion"');
    expect(p).toContain('NUNCA respondas con "pdp"."escriturada"');
    expect(p).toContain('OBSOLETAS');
  });

  it('soporte también lo recibe; quien no consulta naves (solo CxP) no', () => {
    expect(servicio.esquemaPrompt(perfil([], true))).toContain('ESCRITURACIÓN (Ventas');
    expect(servicio.esquemaPrompt(perfil([400]))).not.toContain('ESCRITURACIÓN (Ventas');
  });
});
