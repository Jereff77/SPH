import { ExecutionContext, ForbiddenException, StreamableFile } from '@nestjs/common';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { PERMISO_KEY } from '../../common/auth/permisos.decorator.js';
import { PermisoGuard } from '../../common/auth/permiso.guard.js';
import { crearSupabaseFalso, type Fila } from '../arrendatarios/supabase-falso.testing-spec.js';
import type { EscriturasService } from './escrituras.service.js';
import { VentasController } from './ventas.controller.js';

/**
 * Ventas › Escrituras: ver/editar = clave 630; exportar = clave 630 o 631 (cualquiera; mismo precedente que
 * Arrendatarios 20/25). Se prueba la declaración, el orden de rutas y el comportamiento real de `PermisoGuard`.
 */
const permisoDe = (metodo: keyof VentasController): number[] | undefined =>
  Reflect.getMetadata(PERMISO_KEY, VentasController.prototype[metodo]) as number[] | undefined;

describe('VentasController: Escrituras (630 / 630 o 631)', () => {
  const UID = '11111111-1111-4111-8111-111111111111';

  it('declara las claves: ver y editar = [630], exportar = [630, 631]', () => {
    expect(permisoDe('listarEscrituras')).toEqual([630]);
    expect(permisoDe('actualizarEstatusEscritura')).toEqual([630]);
    expect(permisoDe('actualizarFechaEscrituracion')).toEqual([630]);
    expect(permisoDe('exportarEscrituras')).toEqual([630, 631]);
  });

  it('la ruta fija `escrituras/exportar` se declara ANTES de las rutas con parámetro `escrituras/:idNave/...`', () => {
    const rutas = Object.getOwnPropertyNames(VentasController.prototype)
      .filter((m) => m !== 'constructor')
      .map((m) => ({
        m,
        ruta: Reflect.getMetadata(PATH_METADATA, VentasController.prototype[m as keyof VentasController]) as string | undefined,
        metodo: Reflect.getMetadata(METHOD_METADATA, VentasController.prototype[m as keyof VentasController]) as number | undefined,
      }))
      .filter((r) => r.ruta);
    const iExportar = rutas.findIndex((r) => r.ruta === 'escrituras/exportar');
    expect(iExportar).toBeGreaterThanOrEqual(0);
    // Ninguna ruta con parámetro que pueda capturar `escrituras/exportar` va antes (GET `escrituras/:x`).
    const capturaPrevia = rutas.slice(0, iExportar).filter((r) => /^escrituras\/:[^/]+$/.test(r.ruta!));
    expect(capturaPrevia).toEqual([]);
  });

  const usuario = (claves: number[], isSupport = false): Record<string, Fila[]> => ({
    catUsers: [{ uid: UID, isSupport }],
    segModulosUsuarios: claves.map((clave) => ({ uid: UID, clave, acceso: true })),
  });

  /** Ejecuta el guard real contra la ruta; `true` = pasa, `false` = 403. */
  async function pasa(
    metodo: 'listarEscrituras' | 'exportarEscrituras',
    tablas: Record<string, Fila[]>,
  ): Promise<boolean> {
    const guard = new PermisoGuard(new Reflector(), crearSupabaseFalso({ tablas }).supabase);
    const ctx = {
      getHandler: () => VentasController.prototype[metodo],
      getClass: () => VentasController,
      switchToHttp: () => ({ getRequest: () => ({ user: { uid: UID, email: null, role: 'authenticated' } }) }),
    } as unknown as ExecutionContext;
    try {
      return await guard.canActivate(ctx);
    } catch (e) {
      if (e instanceof ForbiddenException) return false;
      throw e;
    }
  }

  it('clave 630: puede ver Y exportar', async () => {
    expect(await pasa('listarEscrituras', usuario([630]))).toBe(true);
    expect(await pasa('exportarEscrituras', usuario([630]))).toBe(true);
  });

  it('clave 631 (sin la 630): NO ve la pantalla, pero SÍ puede exportar', async () => {
    expect(await pasa('listarEscrituras', usuario([631]))).toBe(false);
    expect(await pasa('exportarEscrituras', usuario([631]))).toBe(true);
  });

  it('sin permiso (ni 630 ni 631, aunque tenga otras claves): 403 en ambas rutas', async () => {
    expect(await pasa('listarEscrituras', usuario([]))).toBe(false);
    expect(await pasa('exportarEscrituras', usuario([]))).toBe(false);
    expect(await pasa('exportarEscrituras', usuario([600, 610, 620]))).toBe(false);
  });

  it('una clave concedida con acceso=false no cuenta', async () => {
    const tablas = {
      catUsers: [{ uid: UID, isSupport: false }],
      segModulosUsuarios: [
        { uid: UID, clave: 630, acceso: false },
        { uid: UID, clave: 631, acceso: false },
      ],
    };
    expect(await pasa('exportarEscrituras', tablas)).toBe(false);
  });

  it('soporte ve y exporta todo, sin claves', async () => {
    expect(await pasa('listarEscrituras', usuario([], true))).toBe(true);
    expect(await pasa('exportarEscrituras', usuario([], true))).toBe(true);
  });

  it('la ruta devuelve el archivo con Content-Type, Content-Disposition y no-store, a nombre del actor del JWT', async () => {
    const buffer = Buffer.from('contenido');
    const exportar = jest.fn().mockResolvedValue({
      buffer,
      nombre: 'escrituras_2026-12-16.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const ctrl = new (VentasController as unknown as new (...a: unknown[]) => VentasController)(
      {}, {}, {}, { exportar } as unknown as EscriturasService, {},
    );
    const set = jest.fn();
    const q = { formato: 'xlsx' as const, filtros: { estatus: ['Pendiente'] }, q: '' };
    const r = await ctrl.exportarEscrituras({ uid: UID, email: null, role: 'authenticated' }, q, { set } as unknown as Response);
    expect(exportar).toHaveBeenCalledWith(q, UID);
    expect(set).toHaveBeenCalledWith({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="escrituras_2026-12-16.xlsx"',
      'Cache-Control': 'no-store',
    });
    expect(r).toBeInstanceOf(StreamableFile);
  });
});
