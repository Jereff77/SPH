import { ExecutionContext, ForbiddenException, StreamableFile } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { PERMISO_KEY } from '../../common/auth/permisos.decorator.js';
import { PermisoGuard } from '../../common/auth/permiso.guard.js';
import { ArrendatariosController } from './arrendatarios.controller.js';
import type { ReporteTraspasosService } from './reporte-traspasos.service.js';
import { crearSupabaseFalso, type Fila } from './supabase-falso.testing-spec.js';

/**
 * Editar la corrida del plan (campos de partida y moneda) exige el permiso 25 (editar planes),
 * no el 20 (solo ver). Guarda contra una regresión que vuelva a abrir esas rutas a quien solo ve.
 */
const permisoDe = (metodo: keyof ArrendatariosController): number[] | undefined =>
  Reflect.getMetadata(PERMISO_KEY, ArrendatariosController.prototype[metodo]) as number[] | undefined;

describe('ArrendatariosController: permisos de edición del plan', () => {
  it('PATCH planes/:id/detalle (editarCampo) exige 25', () => {
    expect(permisoDe('editarCampo')).toEqual([25]);
  });

  it('PATCH planes/:id/detalle/moneda (cambiarMoneda) exige 25', () => {
    expect(permisoDe('cambiarMoneda')).toEqual([25]);
  });

  it('el resto de las rutas de edición del plan siguen exigiendo 25', () => {
    for (const m of ['crearPlan', 'marcarContratoFirmado', 'agregarConcepto', 'eliminarConcepto'] as const)
      expect(permisoDe(m)).toEqual([25]);
  });
});

/**
 * Reporte «Traspasos de depósito» (acuerdo con Jereff, 2026-11-25): ver = clave 20; exportar = clave
 * 20 o 25 (cualquiera). Sin clave nueva. Se prueba la declaración Y el comportamiento real de
 * `PermisoGuard` (que delega en `exigirPermiso`, la única implementación de la regla) con usuarios de
 * prueba: solo-20, solo-25, sin permisos y soporte.
 */
describe('ArrendatariosController: reporte «Traspasos de depósito» (20 / 20 o 25)', () => {
  const UID = '11111111-1111-4111-8111-111111111111';

  it('declara las claves: ver = [20], exportar = [20, 25]', () => {
    expect(permisoDe('reporteTraspasosDeposito')).toEqual([20]);
    expect(permisoDe('exportarTraspasosDeposito')).toEqual([20, 25]);
  });

  const usuario = (claves: number[], isSupport = false): Record<string, Fila[]> => ({
    catUsers: [{ uid: UID, isSupport }],
    segModulosUsuarios: claves.map((clave) => ({ uid: UID, clave, acceso: true })),
  });

  /** Ejecuta el guard real contra la ruta; `true` = pasa, `false` = 403. */
  async function pasa(
    metodo: 'reporteTraspasosDeposito' | 'exportarTraspasosDeposito',
    tablas: Record<string, Fila[]>,
  ): Promise<boolean> {
    const guard = new PermisoGuard(new Reflector(), crearSupabaseFalso({ tablas }).supabase);
    const ctx = {
      getHandler: () => ArrendatariosController.prototype[metodo],
      getClass: () => ArrendatariosController,
      switchToHttp: () => ({ getRequest: () => ({ user: { uid: UID, email: null, role: 'authenticated' } }) }),
    } as unknown as ExecutionContext;
    try {
      return await guard.canActivate(ctx);
    } catch (e) {
      if (e instanceof ForbiddenException) return false;
      throw e;
    }
  }

  it('clave 20: puede ver Y exportar', async () => {
    expect(await pasa('reporteTraspasosDeposito', usuario([20]))).toBe(true);
    expect(await pasa('exportarTraspasosDeposito', usuario([20]))).toBe(true);
  });

  it('clave 25 (sin la 20): NO ve el reporte, pero SÍ puede exportar', async () => {
    expect(await pasa('reporteTraspasosDeposito', usuario([25]))).toBe(false);
    expect(await pasa('exportarTraspasosDeposito', usuario([25]))).toBe(true);
  });

  it('sin permiso (ni 20 ni 25, aunque tenga otras claves): 403 en ambas rutas', async () => {
    expect(await pasa('reporteTraspasosDeposito', usuario([]))).toBe(false);
    expect(await pasa('exportarTraspasosDeposito', usuario([]))).toBe(false);
    expect(await pasa('reporteTraspasosDeposito', usuario([10, 23, 212]))).toBe(false);
    expect(await pasa('exportarTraspasosDeposito', usuario([10, 23, 212]))).toBe(false);
  });

  it('una clave concedida con acceso=false no cuenta', async () => {
    const tablas = {
      catUsers: [{ uid: UID, isSupport: false }],
      segModulosUsuarios: [
        { uid: UID, clave: 20, acceso: false },
        { uid: UID, clave: 25, acceso: false },
      ],
    };
    expect(await pasa('reporteTraspasosDeposito', tablas)).toBe(false);
    expect(await pasa('exportarTraspasosDeposito', tablas)).toBe(false);
  });

  it('soporte ve y exporta todo, sin claves (regla global: soporte ve y opera todo)', async () => {
    expect(await pasa('reporteTraspasosDeposito', usuario([], true))).toBe(true);
    expect(await pasa('exportarTraspasosDeposito', usuario([], true))).toBe(true);
  });

  it('la ruta de exportar devuelve el archivo con Content-Type y Content-Disposition correctos, a nombre del actor del JWT', async () => {
    const buffer = Buffer.from('contenido');
    const exportar = jest.fn().mockResolvedValue({
      buffer,
      nombre: 'traspasos-deposito_2026-11-26.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const ctrl = new ArrendatariosController(
      {} as never,
      {} as never,
      {} as never,
      { exportar } as unknown as ReporteTraspasosService,
      {} as never,
      {} as never,
    );
    const set = jest.fn();
    const q = { formato: 'xlsx' as const, filtros: { estado: ['Aplicado'] }, q: '' };
    const r = await ctrl.exportarTraspasosDeposito(
      { uid: UID, email: null, role: 'authenticated' },
      q,
      { set } as unknown as Response,
    );
    expect(exportar).toHaveBeenCalledWith(q, UID);
    expect(set).toHaveBeenCalledWith({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="traspasos-deposito_2026-11-26.xlsx"',
      'Cache-Control': 'no-store',
    });
    expect(r).toBeInstanceOf(StreamableFile);
  });
});
