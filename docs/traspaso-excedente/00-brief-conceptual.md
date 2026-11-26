# 00 · Brief conceptual — Devolución de excedente del traspaso de depósito (pendiente 9)

> # ⛔ DESCARTADO por Jereff el 2026-11-26 — NO se construye ni se aplica
> Jereff confirmó que **no ha pasado** renovar con un depósito menor al anterior (el depósito sube o se queda igual); el traspaso de depósito de v2.81.0 cubre el caso real.
> Este paquete (documentos, mockup de 8 marcos y el SQL de la migración #3 probado en laboratorio, `temp/traspaso-deposito/migracion-3/`) queda **archivado como referencia**
> por si el caso aparece algún día. Mientras tanto el sistema **bloquea** (`EXCEDE_DESTINO`) cuando lo traspasable supera el depósito del contrato nuevo y se resuelve fuera de la plataforma.
> El hallazgo de seguridad H1/X1 que salió de esta revisión **no está descartado**: sigue como pendiente #1 del tablero (ver `.sessions/handoff-x1-seguridad.md`).
>
> **ACTUALIZACIÓN 2026-11-26 (tras el gate adversarial de 3 Opus; MANDA sobre el texto de abajo si chocan; el detalle y las razones están en `02-TRD.md` §11 y §12):**
> **R2 estricta**: se rechaza (`ORIGEN_SOBRANTE`) si algún origen elegido `i` cumple `Σ − disponible_i ≥ N` (no hace falta); desempate del orden `fecInicio → fecFin → idArrePdp` (`collate "C"`).
> **Códigos finales**: bloqueo de la reversa = `EXCEDENTE_DEVUELTO` (no `DEVOLUCION_REGISTRADA`); `COMPLEMENTO_SIN_COBRAR` (el origen que cargaría el excedente recibió un traspaso y su complemento aún no se cobró);
> `EXCEDENTE_CAMBIO` (lo que la persona vio ≠ lo que calcula la BD). **El excedente que la persona acepta viaja a la BD**: `arre_traspasar_deposito` gana un 7.º parámetro `p_excedente_esperado`;
> la firma de 6 parámetros queda como envoltorio que responde `EXCEDE_DESTINO` si habría excedente (compatible con el código viejo). **Rastro de «deshacer»**: `motivoDeshacerDevolucion`, `deshechaPor`, `fecDeshacerDevolucion`.
> CHECKs: `excedente = 0 OR marcoPagada`, `fecDevolucion >= fecTraspaso`, índice único parcial «a lo sumo una fila con excedente por envío». **Permisos**: ver pestaña = 20; marcar/deshacer = clave 26 (P1);
> exportar = 20 o 25. Preguntas abiertas para Jereff en `01-PRD.md` (P1–P7).
>
> **Estado:** BORRADOR de diseño para el gate (2026-11-26). Nada de esto se construye ni se aplica hasta que Jereff apruebe el paquete
> (texto **y** mockup) y autorice el SQL exacto. Extiende el paquete `docs/traspaso-deposito/` (v2.81.0 + migración #2 v2.86.0): **léelo primero**
> (`00-brief-conceptual.md` D1–D17 y `05-BACKEND.md`). Nomenclatura canónica de esa carpeta; aquí solo se agrega lo nuevo.

## 1. Problema (en lenguaje de negocio)
Hoy el traspaso exige que **lo traspasado ≤ el depósito nuevo** (D3, error `EXCEDE_DESTINO`). Si los depósitos viejos suman **más** que el nuevo
(p. ej. viejo $600,000 y nuevo $500,000), el sistema **bloquea** y el problema se resuelve «fuera» del sistema. Con la devolución de excedente, el
sistema **traspasa lo que hace falta, cubre el depósito nuevo y deja constancia de los $100,000 que sobran como «por devolver» al arrendatario**;
cuando Contabilidad los paga (fuera de la plataforma), alguien con permiso marca **«Devuelto»** con fecha y nota.

## 2. Decisiones de Jereff ya tomadas (2026-11-25 y 26)
- **Opción (a): solo constancia.** La plataforma **no** mueve dinero ni crea movimientos bancarios (`movbancarios`) ni `arre_pagos`: registra que sobran $X
  y después que se devolvieron.
- **a) Quién aporta el excedente:** el **depósito viejo más reciente** de los elegidos (los más antiguos se aplican completos primero).
- **b) Quién marca «Devuelto»:** Contabilidad, con **fecha** y **nota**. *(La clave de permiso exacta es decisión abierta de Jereff — ver §8 P1.)*
- Siguen vigentes las reglas del traspaso v1: se **eligen contratos, nunca se teclean montos** (D3); nota ≥10 caracteres; casilla «confirmo que el depósito
  anterior fue recibido»; mismo arrendador y misma moneda; sin segundo aprobador; el origen no se modifica en `arrePdpDetalle` (D5).

## 3. Reglas de negocio nuevas
**R1 — Consumo oldest-first.** Los orígenes elegidos se ordenan del contrato **más antiguo al más reciente** (`fecInicio` asc; desempate `idArrePdp`).
Cada uno aporta su `disponible` **completo**, salvo el último que haga falta: se aplica **solo lo que falta** para dejar el destino en 0. Lo que sobra de ese
último es el **excedente**.

**R2 — Conjunto mínimo (nada sobrante).** Sea `N` = `cantidad` actual del destino y `Σ` la suma de los `disponible` elegidos.
- Si `Σ ≤ N`: igual que hoy (todo se aplica; `excedente = 0`; el destino queda con complemento `N − Σ` o en 0).
- Si `Σ > N`: debe cumplirse `Σ − disponible(más reciente elegido) < N` (el último realmente hace falta). Si no, **rechazo `ORIGEN_SOBRANTE`**
  nombrando el contrato que sobra («El contrato X ya no hace falta: el depósito nuevo se cubre sin él. Quítalo»). **Nunca** queda un origen con 0 aplicado.
- `excedente = Σ − N` (< `disponible` del más reciente) y la fila del traspaso del más reciente lleva `monto = disponible − excedente`.

**R3 — Efecto en el destino.** Igual que D4: `pm2 −= aplicado`; con `excedente > 0` el destino **siempre** queda en 0 → `fecPago = fecTraspaso`, `marcoPagada = true`
en la fila que lo deja en 0 (es la fila del contrato más reciente). Sin `arre_pagos`.

**R4 — Disponible del origen.** `emitido` pasa a ser `Σ (monto + excedente)` de las filas **aplicadas**: el contrato más reciente queda con `disponible = 0`
(su excedente ya está «comprometido» a devolverse y no se puede volver a traspasar). La cobranza (`pagos()`) lo oculta como hoy.

**R5 — Ciclo de la devolución (por fila con excedente).** `por_devolver` → `devuelto` (con `fecDevolucion` no futura ≥ `fecTraspaso`, `notaDevolucion` ≥10 caracteres
—p. ej. folio de la transferencia—, actor y hora). **Deshacer devolución** (motivo 5–400 caracteres) regresa a `por_devolver`. Nunca se borra nada.

**R6 — Reversa del traspaso con excedente.** Si el excedente está `por_devolver`: se revierte el traspaso completo (el excedente desaparece con la fila `revertido`; el
origen recupera su disponible completo). Si está `devuelto`: **bloqueo `DEVOLUCION_REGISTRADA`** («Primero deshaz la devolución del excedente»). Resto de bloqueos de D8 igual.

**R7 — Aplicación a dinero real.** El excedente es el mismo que el depósito de garantía **ya recibido** por SPH; devolverlo es una salida de dinero real de Contabilidad **fuera** del sistema.
Por eso el paso «Devuelto» exige permiso propio y deja rastro (auditoría `trg_auditoria` + historial del plan).

## 4. Modelo de datos propuesto (a verificar contra producción en `05-BACKEND`)
Opción elegida por Toribio: **columnas nuevas en `arre_traspasos_deposito`** (la tabla está en 0 filas; `ADD COLUMN … DEFAULT` es solo metadatos):
`excedente numeric(15,8) not null default 0 check (excedente >= 0)`, `estadoExcedente text` (`NULL` si no hay excedente; `'por_devolver'|'devuelto'`),
`fecDevolucion date`, `notaDevolucion text`, `devueltoPor uuid → catUsers`, `fecRegDevolucion timestamptz`; CHECKs que amarran los estados (si `excedente = 0` todo lo demás NULL;
si `devuelto` entonces fecha/nota/actor obligatorios; `arre_traspasos_pm2antes (pm2Antes >= monto)` se mantiene).
Descartado: tabla aparte (duplica llaves y auditoría para 0 ganancia).
Funciones: **cambian** `arre_traspaso_candidatos` (emitido = monto + excedente), `arre_traspasar_deposito` (R1–R3; sustituye `EXCEDE_DESTINO`), `arre_revertir_traspaso` (R6);
**nuevas** `arre_registrar_devolucion_excedente(p_id_traspaso, p_fec, p_nota)` y `arre_deshacer_devolucion_excedente(p_id_traspaso, p_motivo)`.
Mismo patrón de seguridad que la #1/#2: `SECURITY INVOKER`, `search_path` fijo, `lock_timeout 3s`, actor = `auth.uid()` (con `ACTOR_INVALIDO`), EXECUTE solo `service_role`,
errores `SPH01`, JSON `{exito,codigo,mensaje,detalles}`. **No tocar** el candado D13 salvo para confirmar que no choca (no escribe en `arrePdpDetalle`).
Gotcha ya conocido: **Supabase no admite `SET <parámetro propio>` a nivel función**; usar `set_config('sph.traspaso_fn', …, true)` en el cuerpo si hiciera falta.

## 5. Superficie que se toca (inventario a completar en `02-TRD`)
- **BD:** 1 `ALTER TABLE` (columnas), 3 funciones reemplazadas, 2 nuevas, grants, `GRANT SELECT` del asistente ya existe.
- **API** (`apps/api/src/modules/arrendatarios/`): `traspasos-deposito.service.ts` (códigos nuevos `ORIGEN_SOBRANTE`, `DEVOLUCION_REGISTRADA`, `DEVOLUCION_YA_REGISTRADA`…; dos métodos nuevos),
  controlador/esquemas Zod (2 rutas nuevas + permiso), `cobranza.service.ts` (`pagos()`: emitido = monto + excedente), `deposito.util.ts`, estado de cuenta (`reportes-arre.service.ts`),
  `historial-plan.service.ts` (evento «devolución de excedente»), soporte (`consultas.service.ts`: el prompt del asistente aprende `excedente`/`estadoExcedente`), el reporte de traspasos (pendiente 4: columnas «Excedente» y «Devolución»).
- **Web:** `TraspasoDepositoForm`/`TraspasarDepositoModal`/`RenovarPlanModal` (vista previa del excedente + casilla de enterado + error `ORIGEN_SOBRANTE`), `ResumenDeposito` («Por devolver»),
  pestaña nueva de Reportes **«Excedentes por devolver»** con la acción «Marcar devuelto» (modal) y «Deshacer», `traspaso-deposito.util.ts`.
- **KB/ayuda:** `arrendatarios.md`, glosario; manual si aplica.

## 6. Qué se ve (resumen de pantallas para el mockup — `03-UI-UX`)
1. **Formulario de traspaso con excedente** (modal «Traspasar depósito» y sección en Renovar): al elegir orígenes cuya suma supera el depósito nuevo aparece una franja ámbar
   «**Sobran $100,000.00 MXN**: quedan por devolver al arrendatario (salen del contrato más reciente elegido)», el desglose por contrato («se aplican $X de $Y») y el resultado
   («Complemento a cobrar: $0.00 · Por devolver: $100,000.00»); casilla extra «Entiendo que $100,000.00 quedan por devolver al arrendatario; Contabilidad lo registra al pagarlo».
   Variante de error `ORIGEN_SOBRANTE` (contrato que ya no hace falta, resaltado, botón confirmar deshabilitado).
2. **Franja «Depósito de garantía»** del plan: chip «Por devolver $100,000.00» (ámbar) o «Devuelto el dd/mm/aaaa» (verde).
3. **Pestaña «Excedentes por devolver»** (Reportes): tarjetas (por devolver / devueltos, por divisa), tabla con filtros por columna, exportación (Excel/PDF servidor, como el reporte de traspasos) y botón «Marcar devuelto» por fila (solo con permiso).
4. **Modal «Marcar devuelto»**: arrendatario, contrato de origen, importe; fecha dd/mm/aaaa, nota/folio (≥10), casilla «Confirmo que se devolvieron $X a <arrendatario>». **«Deshacer devolución»**: motivo.
5. **Reversa bloqueada** por devolución registrada (mensaje y acción «Deshacer devolución»).
Reglas de UI del proyecto (skill `reglas-ui`): tablas con filtros por columna, exportación por servidor, fechas dd/mm/aaaa con componente propio, modales/flotantes en portal, indicador de carga, divisa en todo importe. **Lo existente no cambia de aspecto**; lo nuevo se marca.

## 7. Fuera de alcance
- Cualquier movimiento bancario / conciliación del pago real (la plataforma solo registra la constancia).
- Devolución del depósito completo al terminar un contrato **sin** traspaso (otro flujo; se evalúa aparte).
- Excedente cuando el origen y el destino tienen monedas distintas (ya imposible: candidatos exigen la misma moneda).

## 8. Preguntas abiertas para Jereff (negocio; se resuelven en la presentación del paquete)
- **P1 — ¿Quién marca «Devuelto»?** Recomendación de Toribio: **clave nueva `26 · Marcar devolución de excedente`** (separación de funciones: quien registra el traspaso, clave 25,
  no confirma que el dinero salió). Requiere una fila en `segModulos` y que Jereff asigne usuarios. Alternativa: reusar la 25 (más simple, sin separación). *Cambia quién ve el botón → decide Jereff.*
- **P2 — ¿La casilla extra «entiendo que queda por devolver» es obligatoria?** Recomendación: sí (es dinero que el arrendatario espera recibir).
- *(Resuelto por Jereff: a) más reciente; b) Contabilidad con fecha y nota; constancia solo, sin banco.)*

## 9. Riesgo y verificación
Dinero + migración + cambio de funciones de producción ⇒ **riesgo alto**: paquete completo, **gate adversarial de varios Opus** (seguridad/dinero, consumidores/contratos, casos reales y concurrencia),
SQL probado en Postgres desechable (Docker, esquema real + datos sintéticos + concurrencia con 2 sesiones), validador final Opus, **autorización de Jereff del SQL exacto** y verificación posterior
(md5 de funciones, grants). Orden de despliegue: migración primero, luego push.
