import { ParquesService } from './parques.service.js';

/**
 * Bitácora (línea de tiempo) de la nave: los cambios de escrituración — estatus y fecha —
 * aparecen como eventos de «Escrituración», con el actor tomado del JWT (auditoria.uid).
 * Hoy se registran sobre `naves`; los anteriores a 2026-12-16 están en `pdp` y se conservan.
 */

type Cambios = Record<string, { antes: unknown; despues: unknown }>;

function traducir(entidad: 'naves' | 'pdp', cambios: Cambios, accion = 'UPDATE') {
  const svc = new ParquesService({} as never);
  const fila = {
    fc: '2026-12-16T15:00:00Z',
    uid: 'u1',
    origen: 2,
    entidad,
    accion,
    cambios,
    registro_nuevo: {},
    registro_anterior: {},
  };
  const traductor = (svc as unknown as {
    traducirEventoNave: (r: unknown, a: Map<string, string>, b: Map<string, string>, c: Map<string, string>) => unknown;
  }).traducirEventoNave.bind(svc);
  return traductor(fila, new Map(), new Map(), new Map([['u1', 'Ana López']]));
}

describe('Historial de la nave: eventos de escrituración', () => {
  it('estatus y fecha en la misma edición → un solo evento con ambos datos y el actor', () => {
    expect(
      traducir('naves', {
        escriturada: { antes: false, despues: true },
        fechaEscrituracion: { antes: null, despues: '2026-03-07' },
      }),
    ).toMatchObject({
      dimension: 'venta',
      actor: 'Ana López',
      evento: 'Escrituración',
      detalle: 'Pendiente → Escriturada · Fecha de escrituración: — → 07/03/2026',
    });
  });

  it('solo cambia la fecha → se muestra dd/mm/aaaa antes y después', () => {
    expect(
      traducir('naves', { fechaEscrituracion: { antes: '2026-03-07', despues: '2026-03-09' } }),
    ).toMatchObject({ evento: 'Escrituración', detalle: 'Fecha de escrituración: 07/03/2026 → 09/03/2026' });
  });

  it('solo cambia el estatus a Pendiente', () => {
    expect(traducir('naves', { escriturada: { antes: true, despues: false } })).toMatchObject({
      evento: 'Escrituración',
      detalle: 'Escriturada → Pendiente',
    });
  });

  it('el historial anterior (plan de pagos) se conserva en la misma línea de tiempo', () => {
    expect(traducir('pdp', { escriturada: { antes: false, despues: true } })).toMatchObject({
      evento: 'Escrituración',
      detalle: 'Pendiente → Escriturada',
    });
  });

  it('si en la misma edición cambia también la situación, no se pierde ese dato', () => {
    expect(
      traducir('naves', {
        escriturada: { antes: false, despues: true },
        fechaEscrituracion: { antes: null, despues: '2026-03-07' },
        situacion: { antes: 'Disponible', despues: 'Vendida' },
      }),
    ).toMatchObject({
      evento: 'Escrituración',
      detalle: 'Pendiente → Escriturada · Fecha de escrituración: — → 07/03/2026 · Situación: Disponible → Vendida',
    });
  });

  it('un cambio del plan que no toca la escrituración sigue sin ser evento', () => {
    expect(traducir('pdp', { montoTotal: { antes: 1, despues: 2 } })).toBeNull();
  });

  it('un cambio de situación de la nave sigue funcionando', () => {
    expect(traducir('naves', { situacion: { antes: 'A', despues: 'B' } })).toMatchObject({
      evento: 'Cambio de situación',
      detalle: 'A → B',
    });
  });
});
