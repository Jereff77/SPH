# 02 — TRD: Devolución de excedente del traspaso de depósito (pendiente 9)

> Anclado a `00-brief-conceptual.md` (reglas R1–R7, modelo §4, superficie §5; **su bloque «ACTUALIZACIÓN» manda sobre el texto de abajo**). Rutas relativas a `version2/`.
> **Conciliado (2026-11-26) con el SQL final de la #3 ronda 1** (`05-BACKEND.md`; archivo `temp/traspaso-deposito/migracion-3/2026-11-26-traspaso-deposito-3-excedente.sql`, sha256 `a9bce4c64a147761b7ebcfd27bc38f3dab97b45cd794fdeb1ad7edf11cd7bf4f`), **con las resoluciones de Toribio (§11) y con las decisiones tras el gate adversarial de 3 Opus (§12)**. §11 y §12 **mandan sobre §1–§9** y sobre el brief si chocan.
> **El SQL de la ronda 2** (R2 estricta, `COMPLEMENTO_SIN_COBRAR`, 7.º parámetro `p_excedente_esperado` con envoltorio de 6, `CHECK` y índice nuevos, reversa con guarda) lo implementa otro Nicanor: aquí está descrito **en comportamiento**; lo que dependa de su forma exacta (nombres de los `detalles`, md5, orden fino de validaciones) va marcado **«sin verificar (05 ronda 2)»** y se sincroniza cuando se entregue.
> Estado: **BORRADOR para el gate (2026-11-26).** Redactó: Nicanor (Sonnet) para Toribio.
> Convención: **P1** = clave de permiso de «Marcar devuelto / Deshacer» (decisión abierta de Jereff; recomendada **26**; alternativa 25), escrita como `PERMISO_DEVOLUCION_EXCEDENTE` en un solo lugar por capa.

## 1. Componentes tocados

| Capa | Cambio |
|---|---|
| **BD** (SQL en `05-BACKEND.md`) | `ALTER TABLE arre_traspasos_deposito` (**9 columnas**, **4 restricciones** + ajuste del `CHECK` de «devuelto» + **índice único parcial**). **Cambian** `arre_traspaso_candidatos`, `arre_traspasar_deposito` (**ahora 7 parámetros**; la de 6 queda como **envoltorio**) y `arre_revertir_traspaso`. **Nuevas** `arre_registrar_devolucion_excedente`, `arre_deshacer_devolucion_excedente`. `REVOKE`/`GRANT` de todas. Una fila en `segModulos` (clave P1) **aparte**, si P1 = A. |
| **API** (`apps/api/src/modules/arrendatarios/`) | `traspasos-deposito.service.ts` (códigos nuevos, 2 métodos nuevos, DTO, `p_excedente_esperado`), `deposito.util.ts` (`TraspasoRow`, `sumarTraspasos`), `arrendatarios.schemas.ts` (`excedenteEsperado` y 2 esquemas nuevos), `arrendatarios.controller.ts` (rutas nuevas), `cobranza.service.ts` (sin cambio de código; cambia el dato), `reportes-arre.service.ts` (estado de cuenta), `historial-plan.service.ts` (eventos), `reporte-traspasos.*` (**ya commiteado**, v2.87.0: columnas «Excedente» y «Devolución»), **servicio nuevo** del reporte «Excedentes por devolver» y su prueba de paridad. `soporte/consultas.service.ts` (prompt del asistente). |
| **Web** (`apps/web/src/features/arrendatarios/`) | **Nuevo archivo puro** `reparto-deposito.ts` (`repartirDeposito`), `traspaso-deposito.util.ts`, `TraspasoDepositoForm`, `TraspasarDepositoModal`, `RenovarPlanModal`, `ResumenDeposito`, `ArrendatariosPage` (chip), `arrendatarios.api.ts`, `ReportesArrePage` (pestaña + estado de cuenta), `TraspasosDepositoReporteTab.tsx` y `traspasos-reporte.util.ts` (**ya existen**: columnas nuevas), **nuevos** `ExcedentesPorDevolverTab.tsx` y `DevolucionExcedenteModal.tsx`; `components/notas/notas.api.ts` y `PanelNotas.tsx` (tipos de evento); `features/permisos/permisos-descripciones.ts` (clave 26). Se **reutiliza** `components/ui/Cargando.tsx` (ya existe). |
| **No cambia** | `arre_aplicar_pago_atomico`, `arre_guardia_deposito_traspasado` (candado D13), `trg_auditoria`, `pagos_arrendatarios`, `v2_arrepdp_renovar`, `AplicarPagoModal.tsx`, `reportes-arre-export.ts`, `menu.tsx`, `arrendatarios-realtime.service.ts`. Ningún dato existente (la tabla tiene **0 filas**). |

## 2. BD — comportamiento (el SQL exacto y su informe están en `05-BACKEND.md`)

### 2.1 Columnas nuevas de `arre_traspasos_deposito` (9; verificado contra el SQL final)

| Columna | Tipo | Significado |
|---|---|---|
| `excedente` | `numeric(15,8) not null default 0` | Parte del disponible de **esta fila** (origen) que sobra y queda por devolver. `0` = sin excedente. |
| `estadoExcedente` | `text` | `NULL` si no hay excedente; `'por_devolver'` o `'devuelto'`. |
| `fecDevolucion` | `date` | Fecha en que Contabilidad devolvió el excedente (la captura la persona). |
| `notaDevolucion` | `text` | Nota o folio (10–400 caracteres). El mismo folio puede repetirse (no se valida). |
| `devueltoPor` | `uuid → catUsers(uid)` | Actor = `auth.uid()` de quien registró la devolución. |
| `fecRegDevolucion` | `timestamptz` | Cuándo se registró (`now()`). |
| `motivoDeshacerDevolucion` | `text` | Motivo (5–400) del **último** «deshacer devolución». |
| `deshechaPor` | `uuid → catUsers(uid)` | Quién hizo el último «deshacer» (`auth.uid()`). |
| `fecDeshacerDevolucion` | `timestamptz` | Cuándo. La historia completa queda en `auditoria`. |

`ADD COLUMN … DEFAULT` con la tabla en 0 filas es solo metadatos. `trg_auditoria` (`fn_auditoria('id')`, guarda `to_jsonb(OLD/NEW)` y el diff de **todas** las columnas) cubre las nuevas sin tocar el trigger. Hoy la tabla tiene 21 columnas y 16 restricciones (verificado).

### 2.2 Restricciones e índice (ronda 1 + ajustes de la ronda 2; los nombres son los del SQL salvo donde se dice)

1. `arre_traspasos_excedente_nonneg`: `excedente >= 0`.
2. `arre_traspasos_excedente_marco`: **`excedente = 0 OR "marcoPagada"`** — la fila con excedente es siempre la que deja el destino en 0 y, por R1, la del contrato más reciente (en cada envío, la **última por `seq`**).
3. `arre_traspasos_excedente_estado`: sin excedente ⇒ `estadoExcedente`, `fecDevolucion`, `notaDevolucion`, `devueltoPor`, `fecRegDevolucion` en `NULL`. `por_devolver` ⇒ esos cuatro datos de devolución en `NULL`, **en fila aplicada o revertida**. `devuelto` ⇒ **solo en fila aplicada**, con fecha, nota de 10–400, actor y hora y, **desde la ronda 2** (gate seguridad M1), **`fecDevolucion >= fecTraspaso`** (antes solo lo validaba la función). (Las comparaciones con columnas nulables van con `coalesce`: en SQL un `CHECK` que da `NULL` **pasa**.)
4. `arre_traspasos_excedente_deshacer`: el rastro del «deshacer» son las **3 columnas juntas** (motivo 5–400, quién, cuándo) o **ninguna**, y solo con excedente `> 0`. Registrar una devolución **no** las borra.
5. **Índice único parcial (ronda 2, gate seguridad M2):** `(claveIdempotencia, idArrePdpDestino) WHERE excedente > 0 AND estado = 'aplicado'` — **a lo sumo una fila con excedente por envío** (el índice existente `(clave, origen)` no lo impedía con orígenes distintos). *(Nombre y forma exacta: sin verificar, 05 ronda 2.)*

Se mantienen `monto > 0`, `pm2Antes >= monto` (se cumple: la fila del excedente aplica `monto = disponible − excedente` y `pm2Antes >= monto`), `estado ∈ (aplicado, revertido)` y el `CHECK` de reversión (**pregunta abierta a Jereff**: corregir en esta migración el hueco de lógica de 3 valores de `arre_traspasos_reversion`, que deja pasar `revertido` con `motivoReversion = NULL`; recomendado sí, tabla en 0 filas). Dos `FK` nuevas a `catUsers` (`devueltoPor`, `deshechaPor`; `NO ACTION`).
**Fila revertida con excedente:** al revertir un traspaso `por_devolver`, las columnas de excedente quedan **intactas** en la fila `revertido` (no hay 4.º estado). **Todo consumidor filtra `estado = 'aplicado'`** (reporte, tarjetas, exportación, asistente de soporte, estado de cuenta, historial); en el reporte de traspasos (#4) las filas revertidas **sí se listan** pero con «— (revertido)» en las columnas nuevas (§3.6).

### 2.3 `arre_traspaso_candidatos` (cambia: R4)

Misma firma y columnas de salida. El CTE `emi` pasa de `sum(monto)` a **`sum(monto + excedente)`** (solo filas `aplicado`). Efecto: `emitido` incluye el excedente y `disponible = cantidad + recibido − emitido` del contrato que aportó el excedente queda en **0** → `bloqueo = 'YA_TRASPASADO'` (sigue apareciendo en la lista, bloqueado, porque la condición `coalesce(e.s,0) > 0` lo mantiene). `rec` (lo recibido por un destino) **no cambia**: el destino recibe solo `monto` (el excedente nunca entró al destino), así que en una cadena el destino que recibió su depósito completo puede emitirlo después.

### 2.4 `arre_traspasar_deposito` (cambia: R1, R2 estricta, R3, `COMPLEMENTO_SIN_COBRAR`, `p_excedente_esperado`)

**Firma (decisión de Toribio, ronda 2).** La función con la lógica pasa a **7 parámetros**: `(p_id_destino, p_origenes[], p_fec_traspaso, p_nota, p_confirmado, p_clave_idempotencia, p_excedente_esperado numeric)`. La **firma de 6 parámetros queda como envoltorio** que llama a la de 7 con `p_excedente_esperado := 0` y, **si hubiera excedente, responde `EXCEDE_DESTINO`** (el rechazo de siempre). Consecuencia: **el API y la web actuales siguen funcionando aunque la migración se aplique antes del push**, y el excedente no puede nacer sin que quien lo envía mande la cifra. Se agrega una sobrecarga (no hay `DROP`: sigue siendo «solo CREATE» más el `ALTER TABLE`). `REVOKE`/`GRANT` para **las dos** firmas. *(Forma exacta del envoltorio y de sus `detalles`: sin verificar, 05 ronda 2.)*

Los pasos de actor, parámetros, `CLAVE_REVERTIDA`, idempotencia (antes y después del candado), destino y partida, bloqueo `FOR UPDATE` ordenado por `idArrePdpDet`, moneda, `DESTINO_PAGADO`, `DESTINO_SIN_SALDO` **no cambian**. Desde los orígenes:

1. **Candidatos** (sin cambio): `ORIGEN_NO_VALIDO`, `ORIGEN_BLOQUEADO` (+ `detalles.bloq`).
2. **Orden (R1):** los orígenes se ordenan del más antiguo al más reciente: **`fecInicio` asc → `fecFin` asc → `idArrePdp` asc**, este último con **`collate "C"`** (orden binario = el `<` de cadenas de JS/TS, **nunca `localeCompare`**; independiente del collation de la BD; solo da determinismo cuando coinciden las fechas) y con **`NULLS LAST`** si `fecFin` fuera nulo (hoy 0 casos). El orden del arreglo del cliente **no importa**.
3. **Conjunto mínimo (R2 estricta, decisión de Toribio):** sea `Σ` la suma de los `disponible` elegidos y `N` la `cantidad` actual del destino. Se rechaza con **`ORIGEN_SOBRANTE`** si **algún origen `i` cumple `Σ − disponible_i ≥ N`** (quitarlo y aun así se cubre); `detalles = { sobrante, sobrantes[], total, cantidadDestino }` con `sobrantes` = **todos** los que cumplen y `sobrante` = **el primero en orden de consumo**; **no se escribe nada**. Con esto **el excedente (`Σ − N`) es siempre menor que el disponible de cualquier origen elegido**. *(La ronda 1 solo rechazaba el origen que «recibiría $0»; ver §12, gate casos M1.)* Con `Σ ≤ N` ningún origen sobra.
4. **`COMPLEMENTO_SIN_COBRAR` (decisión de Toribio, gate casos M3):** si hay excedente y el origen que lo cargaría (el último en orden de consumo) tiene **`recibido > 0`** y su **propia partida** tiene complemento sin cobrar (`cantidad > 0`, `fecPago` NULL y sin `arre_pagos` aplicado), se rechaza con `COMPLEMENTO_SIN_COBRAR` («El contrato {X} recibió un traspaso y su complemento todavía no está cobrado. Cóbralo con Aplicar pago antes de traspasar su excedente.»). Solo afecta a contratos que ya nacieron dentro de la plataforma; no estorba a los depósitos heredados (sin `recibido`). *(Contenido de `detalles` —se espera el `idArrePdp` del contrato para etiquetarlo—: sin verificar, 05 ronda 2.)*
5. **Cifra aceptada (`EXCEDENTE_CAMBIO`, decisión de Toribio, gate consumidores M1):** si `round(p_excedente_esperado, 2) <> round(excedente calculado, 2)` ⇒ **`EXCEDENTE_CAMBIO`** con `detalles = { excedenteEsperado, excedenteCalculado, reparto[] }` (`reparto[]` = el reparto calculado por origen: `idArrePdp`, `monto`, `excedente`); **no se escribe nada**. `p_excedente_esperado` NULL ⇒ `PARAMETRO_INVALIDO`. La comparación a **2 decimales** es la misma precisión con que se muestra el excedente; la base **no redondea** lo que guarda.
6. **Aplicar (R3):** `aplica = min(disponible, pm2 restante)`, `excedente = disponible − aplica`; cada origen aporta su disponible completo salvo el último necesario. Por cada fila `pm2 -= monto`; con excedente `> 0` el destino termina en **0** y esa fila (la última) pone `fecPago = fecTraspaso`, `cantidadAplicada = 0`, `marcoPagada = true` y `estadoExcedente = 'por_devolver'` (sin `arre_pagos`). Sigue encendiendo `sph.traspaso_fn` con `set_config(..., true)` antes de escribir y apagándolo después (el candado D13 no se toca). Defensa inalcanzable: `ESTADO_INCONSISTENTE` si un origen quedara con $0 aplicado.
7. **Respuesta** (`EXITO` **y** `YA_APLICADO`, **misma forma**): `detalles = { idDestino, total, excedente, cantidadRestante, pagadaPorTraspaso, traspasos: [{ id, idArrePdpOrigen, monto, excedente }] }` con **`total` = Σ `monto` aplicado** (sin el excedente), **`excedente` = Σ excedente** (0 si no hay), **`cantidadRestante` = `pm2` final del destino** (0 con excedente). En `YA_APLICADO`, `cantidadRestante` es el `pm2` **al terminar el envío original** (repetición fiel). Las 3 ramas de `YA_APLICADO` devuelven esa misma forma. *(Un reintento con la clave ya aplicada devuelve `YA_APLICADO` aunque el reparto de hoy sea otro: criterio funcional; la posición exacta del chequeo de `p_excedente_esperado` respecto de la idempotencia: sin verificar, 05 ronda 2.)*
8. **Orden de validaciones (propuesto):** `ORIGEN_NO_VALIDO` → `ORIGEN_BLOQUEADO` → `ORIGEN_SOBRANTE` → `COMPLEMENTO_SIN_COBRAR` → `EXCEDENTE_CAMBIO`. *(Fija 05 ronda 2.)*
9. **Tope del excedente (P5): NO implementado.** Si Jereff elige la opción (b), se agrega un rechazo `EXCEDENTE_REQUIERE_REVISION` cuando `excedente > N` (sobra más de lo que pide el contrato nuevo); hasta su respuesta, la #3 **aceptaría** los dos depósitos de producción que parecen error de captura (excedentes de $710,000.00 y $168,900.94).

### 2.5 `arre_revertir_traspaso` (cambia: R6)

Firma igual. Tras bloquear las partidas y **re-leer la fila con `FOR UPDATE`** (así ve una devolución recién registrada), el orden es: `YA_REVERTIDO` → **`EXCEDENTE_DEVUELTO`** (si `estadoExcedente = 'devuelto'`; mensaje de la BD «El excedente de este traspaso ya se devolvió: primero deshaz la devolución.»; **sin** `detalles`) → `DESTINO_YA_EMITIO` → `REVERTIR_ANTES_OTRO` → `ESTADO_INCONSISTENTE`/`PAGO_APLICADO` (resto de D8 sin cambio).
Con `por_devolver` revierte como siempre: `pm2 += monto` (solo lo aplicado; el excedente nunca bajó el destino), `estado = 'revertido'`; las columnas de excedente **no se tocan**; el origen recupera su disponible completo porque `emi` solo cuenta filas `aplicado`. La respuesta de éxito agrega `detalles.excedente`. La «cordura» (`pm2 + monto ≤ max(pm2Antes)`) sigue valiendo con `monto`.
*Procedimiento (no es función):* corregir **otra** fila de un envío ya devuelto obliga a deshacer una devolución que sí ocurrió (`REVERTIR_ANTES_OTRO` → `EXCEDENTE_DEVUELTO`); funciona y queda auditado, pero la plataforma afirma algo falso mientras dura la corrección: se documenta en la KB.

### 2.6 Funciones nuevas

Ambas: `language plpgsql`, `SECURITY INVOKER`, `set search_path = public, pg_temp`, `set lock_timeout = '3s'`, actor = `auth.uid()` (`SIN_ACTOR` / `ACTOR_INVALIDO`), errores `SPH01`, respuesta `{exito, codigo, mensaje, detalles}`, `OCUPADO` ante `lock_not_available`/`deadlock_detected`. **No escriben `arrePdpDetalle`** (no necesitan `sph.traspaso_fn` ni tocan el candado D13). Toman **un solo candado** (la fila del traspaso, `FOR UPDATE`): no pueden interbloquearse con traspasar/revertir (que toman partidas y luego la fila). **No** piden `confirmado` (lo exige la API con Zod). **Idempotencia por estado**, sin clave.

**`arre_registrar_devolucion_excedente(p_id_traspaso uuid, p_fec_devolucion date, p_nota text) → jsonb`** — orden de validación **real**:
`SIN_ACTOR` → `ACTOR_INVALIDO` → `PARAMETRO_INVALIDO` (id nulo) → *(bloquea la fila `FOR UPDATE`)* `TRASPASO_NO_ENCONTRADO` → **`TRASPASO_REVERTIDO`** (la fila no está `aplicado`) → `SIN_EXCEDENTE` (`excedente = 0`) → `DEVOLUCION_YA_REGISTRADA` (ya `devuelto`; sin `detalles`) → **`FECHA_INVALIDA`** (nula, futura en hora de México, o anterior a `fecTraspaso`) → `NOTA_INVALIDA` (10–400 tras `btrim`). Es decir: con un estado imposible **no se valida la nota**. Escribe `estadoExcedente = 'devuelto'`, `fecDevolucion`, `notaDevolucion = btrim(nota)`, `devueltoPor = actor`, `fecRegDevolucion = now()`; **no** borra el rastro del último «deshacer». Éxito: `detalles = { id, excedente, moneda, idArrePdpOrigen, fecDevolucion }`.

**`arre_deshacer_devolucion_excedente(p_id_traspaso uuid, p_motivo text) → jsonb`** — `SIN_ACTOR` → `ACTOR_INVALIDO` → `PARAMETRO_INVALIDO` → *(bloqueo)* `TRASPASO_NO_ENCONTRADO` → `TRASPASO_REVERTIDO` → `SIN_EXCEDENTE` → `DEVOLUCION_NO_REGISTRADA` (`estadoExcedente <> 'devuelto'`) → `MOTIVO_INVALIDO` (5–400). Vuelve a `por_devolver`, deja `fecDevolucion`, `notaDevolucion`, `devueltoPor`, `fecRegDevolucion` en `NULL` (el valor anterior queda en `auditoria`) y sella `motivoDeshacerDevolucion`, `deshechaPor`, `fecDeshacerDevolucion`; un segundo «deshacer» (tras volver a registrar) sobrescribe ese rastro. Éxito: `detalles = { id, excedente, moneda, idArrePdpOrigen }`.

**Nombres distintos a propósito:** `arre_revertir_traspaso` conserva `YA_REVERTIDO` (existente; cambiarlo rompería a la API actual); las dos funciones nuevas usan `TRASPASO_REVERTIDO`. `DEVOLUCION_YA_REGISTRADA` es **solo** el doble registro; el bloqueo de la reversa es `EXCEDENTE_DEVUELTO`.

### 2.7 Seguridad de BD

`REVOKE ALL … FROM public, anon, authenticated` y `GRANT EXECUTE … TO service_role` en **todas las funciones** (las dos firmas de `arre_traspasar_deposito` incluidas; los *default privileges* de `public` dan `EXECUTE` a `anon`/`authenticated`/`PUBLIC`: el `REVOKE` explícito es **obligatorio**; probado: `anon`/`authenticated` reciben `42501`). La tabla conserva RLS **sin políticas** y `grant select, insert, update` solo a `service_role` (nunca `DELETE`). `v2_agente_ro` (asistente de soporte) tiene `SELECT` **a nivel tabla** (verificado), así que hereda las columnas nuevas **y el rol es `BYPASSRLS`**: el asistente puede leer `notaDevolucion` y los actores (**P6**, recomendado: intencional). Ningún `SECURITY DEFINER` nuevo. Gotcha conocido: Supabase no admite `SET <parámetro propio>` a nivel función (aquí no hace falta).
**Premisa a matizar (gate seguridad H1, ALTA preexistente):** «EXECUTE solo `service_role`» y «actor = `auth.uid()`» son correctos **pero no suficientes** mientras existan funciones de SQL arbitrario abiertas a `anon` (ver §6 y §12). Es un tema de plataforma, no de este SQL.

### 2.8 Huellas (md5 de `prosrc`, **con LF**)

| Función | Producción hoy | Después de la #3 **ronda 1** (laboratorio) | Ronda 2 |
|---|---|---|---|
| `arre_traspaso_candidatos` | `2bb9bd1fe4fa566d45fe48331722a521` | `4d832e2c72a7a992f5eee21939d88d68` | *(la fija 05 ronda 2)* |
| `arre_traspasar_deposito` (6 par.) | `9816d370819b616b45dddc4352c10806` | `914f4e1e7a4a5bcc0d1112400a093cd6` | pasa a ser el **envoltorio**; nueva huella |
| `arre_traspasar_deposito` (7 par.) | *(no existe)* | *(no existe)* | nueva |
| `arre_revertir_traspaso` | `82334a63c68b34c95a59852c1cf187b8` | `9d36b650032c2b04633c213f86a0d048` | *(la fija 05 ronda 2)* |
| `arre_registrar_devolucion_excedente` | *(no existe)* | `6e91fe3707f23cb657fe4978c2475436` | *(la fija 05 ronda 2)* |
| `arre_deshacer_devolucion_excedente` | *(no existe)* | `91cc06f1cf097ddfd2a5a563226cf608` | *(la fija 05 ronda 2)* |
| `arre_aplicar_pago_atomico` | `000ea034fb90deb82d3894ff86761303` | **sin cambio** | **sin cambio** |
| `arre_guardia_deposito_traspasado` | `0661a4964962de382ea886b484a07bde` | **sin cambio** | **sin cambio** |

⚠️ El md5 depende de aplicar el SQL con **LF** (con CRLF cada función incluiría `\r`: mismo comportamiento, otro md5). Con la sobrecarga, la verificación identifica cada función por `pg_get_function_identity_arguments`, no solo por `proname`. Verificado en producción: **solo** estas funciones (+ el candado) y `fn_auditoria` (trigger) referencian la tabla; no hay vistas, vistas materializadas, políticas ni jobs de cron que la lean.

### 2.9 Permiso nuevo (solo si P1 = A; **acción aparte, con autorización explícita de Jereff**)

Una fila en `segModulos`: `modulo = 'Arrendatarios'` (enum `Modulos`), `seccion = 'Planes de Renta'`, `area = 'Devolucion'` *(propuesta; **única** en esa sección: verificado 0 choques)*, `clave = 26`. **Verificado: la 26 está libre**; `idsegModulos` tiene default `gen_random_uuid()`, `fc` default `now()`, `clave smallint` es **UNIQUE** y `trg_auditoria` cubre ambas tablas. Las filas por usuario de `segModulosUsuarios` (sin UNIQUE `(uid, clave)`) se crean solas, con `acceso = false`, cuando se abre la ficha de permisos de cada persona (`segmodulosusuarios_smu`): el **reparto lo hace Jereff**. Es un `INSERT` sobre una **tabla compartida** (el SQL de la #3 **no** lo incluye); su reversa borra esa fila **y** las filas `clave = 26` de `segModulosUsuarios` ya sincronizadas. Si P1 = B, no hay fila nueva. **Dos cuidados para Jereff:** `seg_aplicar_plantilla_a_usuario(…, reemplazar_todos = true)` borra **todas** las filas del usuario y reinserta solo las de la plantilla (hay 7 activas, ninguna con la 26) y empareja por (`modulo`, `seccion`, `area`); y la web carga los permisos al iniciar sesión, así que Contabilidad debe volver a entrar.

## 3. API

### 3.1 Rutas (controlador `arrendatarios`, todo con `JwtAuthGuard + PermisoGuard`)

| Método · Ruta | Permiso | Cuerpo / query | Respuesta |
|---|---|---|---|
| `POST planes/:id/traspasos` *(existente)* | 25 | `traspasarDepositoSchema` **+ `excedenteEsperado`** | 201 / 200 (`yaAplicado`) con `excedente`; 409 `EXCEDENTE_CAMBIO` con `reparto` |
| `POST planes/:id/renovar` *(existente)* | 23 (+25) | `traspaso?` (misma forma, con `excedenteEsperado`) | 200 con `traspaso.estado`; el fallo trae `codigo` |
| `POST traspasos/:id/devolucion` | **P1** (26) | `registrarDevolucionSchema` | 200 `{ ok: true, estadoExcedente: 'devuelto', excedente, moneda, fecDevolucion }` |
| `POST traspasos/:id/devolucion/deshacer` | **P1** (26) | `deshacerDevolucionSchema` | 200 `{ ok: true, estadoExcedente: 'por_devolver' }` |
| `GET reportes/excedentes-devolucion` | **20** | — | `{ filas: ExcedenteReporteRow[], totales }` (todas las filas; la tabla web filtra en memoria, como el reporte de traspasos) |
| `GET reportes/excedentes-devolucion/exportar` | **20 o 25** | `formato`, `filtros` (JSON), `q`, `orden` | archivo `xlsx`/`pdf` (`StreamableFile`, `Cache-Control: no-store`) |

`:id` se valida como UUID en el servicio (igual que `revertir`: 400 `PARAMETRO_INVALIDO` «Identificador de traspaso inválido.»). `@HttpCode(200)` en los dos `POST` nuevos (patrón de `revertirTraspaso`).

### 3.2 DTO Zod (`arrendatarios.schemas.ts`)

- `traspasarDepositoSchema`: **sigue sin montos del cliente** (D3), pero gana **`excedenteEsperado: z.number().min(0).default(0)`** (JSON numérico, hasta 8 decimales; **opcional con default 0**): es **la cifra que la persona aceptó** en la vista previa, no un monto a aplicar. Como `renovarPlanSchema.traspaso = traspasarDepositoSchema.optional()`, aplica también a *Renovar*. La API la pasa a la RPC como `p_excedente_esperado`; un cliente que no la manda (o manda 0) **no puede** crear un excedente: la base responde `EXCEDENTE_CAMBIO`.
- `registrarDevolucionSchema = { fecDevolucion: FECHA_REAL, nota: string.trim().min(10).max(400), confirmado: z.literal(true) }` — mensaje de `confirmado`: «Debes confirmar que el excedente se devolvió al arrendatario.» La fecha futura / anterior al traspaso la valida la BD (hora de México).
- `deshacerDevolucionSchema = { motivo: string.trim().min(5).max(400) }`.
- Query de exportación: mismo esquema que `exportarTraspasosQuerySchema` (`reporte-traspasos.filtros.ts`: `formato` enum, `filtros` JSON con lista blanca de columnas, `q`, `orden`, `.strict()`), con la lista blanca de columnas del reporte de excedentes.

### 3.3 Salidas modificadas

| DTO / función | Campos nuevos |
|---|---|
| `TraspasoDto` (`GET planes/:id/deposito`) | `excedente: number`, `estadoExcedente: 'por_devolver' \| 'devuelto' \| null`, `devolucion: { fecha, nota, uid, autor, registradaEn } \| null`, `deshecha: { motivo, uid, autor, fecha } \| null` (último «deshacer») |
| `EstadoDepositoDto.deposito` | `excedentePorDevolver`, `excedenteDevuelto`, `emitidoAplicado` (Σ `monto`). **`emitido` conserva su significado** (lo que sale del disponible = Σ `monto + excedente`; D5/R4). |
| `TraspasoAplicadoDto` (`POST planes/:id/traspasos`, `traspaso` de `POST planes/:id/renovar`) | `excedente` y `traspasos[].excedente`; `total` = Σ `monto` aplicado; `cantidadRestante`, `pagadaPorTraspaso` **vienen de la BD** (también en `YA_APLICADO`) |
| **409 `EXCEDENTE_CAMBIO`** | cuerpo `{ message, codigo, excedenteEsperado, excedenteCalculado, reparto: [{ idArrePdp, monto, excedente }] }`: solo **números e ids** (nunca texto de la BD); `excepcionConCodigo` admite campos extra. La web rehace la vista previa con `reparto`. |
| `CandidatoDto` | sin cambio de forma (`emitido` y `disponible` ya traen el excedente); el texto de `YA_TRASPASADO` (`bloqueoTexto`) distingue «por devolver» / «devuelto» (§3.4) |
| `EstadoCuentaCabecera` | `depositoPorDevolver?` (solo si > 0); `depositoTraspasado` pasa a ser lo **aplicado** (`emitido − excedente`, no `emitido`) |
| `EventoHistorial` | tipos `devolucion_excedente`, `devolucion_deshecha` (solo el **último** ciclo devolver/deshacer) |

`intentarTraspaso()` **ya no necesita** reconstruir la respuesta de `YA_APLICADO` con `partidasDeposito()` y una consulta de `marcoPagada`: la BD devuelve `total`, `excedente`, `cantidadRestante`, `pagadaPorTraspaso` y `traspasos[]` con la misma forma que `EXITO`. Los números de `EXITO` y `YA_APLICADO` pueden venir con distinta escala (16 vs 8 decimales; mismo valor): **el cliente no compara la respuesta como texto**.

### 3.4 Códigos y mensajes (a mano; ⛔ nunca `mensaje` de la RPC ni `error.message`, **ni los `detalles` de un `ERROR_INTERNO`**)

La BD devuelve textos con ids crudos (p. ej. el de `ORIGEN_SOBRANTE` nombra el `idArrePdp`) y, en `ERROR_INTERNO`, `detalles.detalle` con el texto del error: **la API no los reenvía**; escribe los suyos. Prueba explícita: ninguna respuesta con `codigo = ERROR_INTERNO` contiene `detalles`.

**Nuevos** (mapa de `traspasos-deposito.service.ts`):

| Código | HTTP | Dónde | Texto al usuario |
|---|---|---|---|
| `ORIGEN_SOBRANTE` | 409 | traspasar | «El contrato {Nave X · dd/mm/aaaa – dd/mm/aaaa} ya no hace falta: el depósito nuevo se cubre sin él. Quítalo de la selección.» (etiqueta de `detalles.sobrante`; si `sobrantes` trae más de uno, se agrega «También sobra: …»; sin etiqueta: «Uno de los contratos elegidos ya no hace falta…») |
| **`COMPLEMENTO_SIN_COBRAR`** | 409 | traspasar | «El contrato {X} recibió un traspaso y su complemento todavía no está cobrado. Cóbralo con Aplicar pago antes de traspasar su excedente.» |
| **`EXCEDENTE_CAMBIO`** | 409 | traspasar / renovar | «El reparto cambió mientras lo revisabas. Revisa de nuevo.» (+ [Recargar] en la web) |
| **`EXCEDENTE_DEVUELTO`** | 409 | revertir | «El excedente de este traspaso ya se devolvió: primero deshaz la devolución.» |
| `DEVOLUCION_YA_REGISTRADA` | 409 | registrar (**solo** el doble registro) | «Este excedente ya fue marcado como devuelto. Recarga para ver el estado actual.» |
| `DEVOLUCION_NO_REGISTRADA` | 409 | deshacer | «Este excedente no está marcado como devuelto: no hay nada que deshacer. Recarga para ver el estado actual.» |
| `SIN_EXCEDENTE` | 409 | registrar / deshacer | «Este traspaso no tiene excedente por devolver.» |
| **`TRASPASO_REVERTIDO`** | 409 | registrar / deshacer | registrar: «Este traspaso fue revertido: ya no hay excedente que devolver.» · deshacer: «Este traspaso fue revertido: ya no hay devolución que deshacer.» |
| *(P5, si Jereff elige (b))* `EXCEDENTE_REQUIERE_REVISION` | 409 | traspasar | **sin texto aún**: no implementado |

**Reusados con texto propio en devolución** (el texto genérico habla del «traspaso» o del «contrato anterior»; el mapa de devolución va aparte, `respuestaDeCodigoDevolucion`): `FECHA_INVALIDA` → «La fecha de la devolución es obligatoria, no puede ser futura ni anterior a la fecha del traspaso.»; `NOTA_INVALIDA` → «La nota debe tener entre 10 y 400 caracteres (por ejemplo, el folio de la transferencia).»; `MOTIVO_INVALIDO` → «El motivo debe tener entre 5 y 400 caracteres.»; `OCUPADO` → «Otro usuario está modificando este traspaso. Recarga e inténtalo de nuevo.»; **`PARAMETRO_INVALIDO` → «Falta el traspaso de la devolución. Recarga e inténtalo de nuevo.»**; **`ACTOR_INVALIDO` → «Tu cuenta no tiene ficha de usuario en el sistema. Pide que te den de alta para poder registrar devoluciones.»** (los de traspasar hablan de «revisar los contratos de origen» y de «traspasar o revertir»); `TRASPASO_NO_ENCONTRADO` (404); `SIN_ACTOR`/`ERROR_INTERNO` (500 genérico; el detalle solo al log vía `fallaBd`).
**Sin cambio:** `YA_REVERTIDO` («Ese traspaso ya fue revertido.») sigue siendo el de **revertir**. **`EXCEDE_DESTINO`** **se conserva en el mapa** (el envoltorio de 6 parámetros lo emite para el código viejo; la API nueva siempre llama a la de 7 y no lo recibe).
**Texto que cambia:** `textoBloqueo('YA_TRASPASADO')` para un origen con excedente — **la web usa `bloqueoTexto` del servidor** (hoy `motivoBloqueo` ignora ese campo y usa un texto fijo): «Su depósito ya se aplicó a otro contrato (incluye {E} por devolver al arrendatario).» si `por_devolver`, y «…(incluye {E} ya devuelto al arrendatario).» si `devuelto` (el texto «por devolver» **no puede mostrarse** si ya se devolvió); sin excedente conserva el texto actual. La API consulta el excedente de los orígenes bloqueados (una consulta por lote). {E} con **2 decimales**.
`rechazo()` hoy es síncrono; para etiquetar el contrato sobrante o sin cobrar necesita `etiquetasDePlanes([...])` ⇒ pasa a `async`.

### 3.5 Renovar (`PlanesArreService.renovar()`)

Sin cambio de lógica: `exigirPermiso(23+25)` → `v2_arrepdp_renovar` → `traspasarTrasRenovar`. Solo cambia la **forma de la respuesta** (`traspaso.excedente`) y que el cuerpo del traspaso trae `excedenteEsperado`. Con `ORIGEN_SOBRANTE`, `COMPLEMENTO_SIN_COBRAR` o `EXCEDENTE_CAMBIO` tras crear el plan, el resultado es `fallido` (200); la web **no ofrece Reintentar** (volvería a fallar con el mismo cuerpo) sino el botón manual.

### 3.6 Reportes

**Reporte «Excedentes por devolver» (nuevo).** Patrón del pendiente 4, **ya commiteado** (v2.87.0, commit `57fb0d8`) en `reporte-traspasos.service.ts` (`listar`, `exportar`, `MAX_FILAS_EXPORTACION = 5000`, rastro en `actividad`), `reporte-traspasos.filtros.ts` (columnas con lista blanca, `aplicarFiltros`, `describirFiltros`, `exportarTraspasosQuerySchema`) y `reporte-traspasos.export.ts` (`generarXlsx`, `generarPdf`, `LogoPdf`, `textoPdf`, `CONTENT_TYPE_*`). Servicio hermano nuevo (`reporte-excedentes.service.ts` + `.filtros.ts` + `.export.ts`; nombres propuestos): lee `arre_traspasos_deposito` con `estado = 'aplicado'` **y** `excedente > 0` (**nunca** filas revertidas), arma cada fila con arrendatario, contrato de origen (nave · parque · vigencia), contrato destino, excedente + divisa, estado, fecha/nota de la devolución y quién/cuándo la registró; entrega a cada fila `filtro` y `busqueda` (misma semántica que la tabla web); totales **por divisa** (MXN y USD siempre presentes, nunca sumados): «por devolver» y «devueltos». Exportación: el servidor **vuelve a consultar**, aplica `filtros`/`q`/`orden` como criterios, imprime «Filtros aplicados», tope de 5,000 filas. El generador Excel/PDF de #4 está atado a las columnas del traspaso (`COLUMNAS_PDF`, `TITULO_REPORTE`): se propone un generador hermano que reutilice los helpers sin tocar el de #4. **Prueba de paridad nueva** `reporte-excedentes.paridad-web.spec.ts` (lo que muestra la pantalla = lo que sale en el archivo; mismo precedente que `reporte-traspasos.paridad-web.spec.ts`).

**Reporte «Traspasos de depósito» (#4) — columnas nuevas «Excedente» y «Devolución».** Se agregan a `COLUMNAS_TRASPASO`, `ETIQUETA_FILTRO`, `enriquecerFila`, `ACCESOR_ORDEN`, a la lista `columnaEnum` del esquema `.strict()` de exportación, a `aplicarFiltros`, a `describirFiltros`, al Excel/PDF y a la web (`COLUMNAS` del tab, `ColumnaTraspaso`, `opcionesDe`, `ACCESORES_ORDEN`). En una fila **`revertido`** ambas columnas muestran **«— (revertido)»** aunque la BD conserve `por_devolver` (nunca un «Por devolver» fantasma filtrable o exportable); las **tarjetas siguen sumando solo `aplicado`** y **no** suman excedente (ya está en la pestaña nueva). Se amplía `reporte-traspasos.paridad-web.spec.ts`.

### 3.7 Actor, auditoría y actividad

Todas las llamadas con `comoActor(actor.uid)` (nunca `admin`): las funciones leen `auth.uid()`. `trg_auditoria` registra cada `UPDATE` con el actor y el registro anterior (historial completo de registrar/deshacer); además `registrarActividad` (tabla `actividad`) con `nomwidget` `DevolucionExcedenteTraspaso` / `DeshacerDevolucionExcedente` y el importe, la nota o el motivo. El actor también queda **en la propia fila** (`devueltoPor`, `fecRegDevolucion`; `deshechaPor`, `fecDeshacerDevolucion`). **Sin realtime:** `arrendatarios-realtime.service.ts` solo escucha `arrePdpDetalle` y `movbancarios`; marcar/deshacer no avisa a otros usuarios (verán el cambio al recargar o con el 409): aceptado.

## 4. Web (detalle de pantallas en `03-UI-UX.md`)

| Archivo | Cambio |
|---|---|
| **`reparto-deposito.ts` (nuevo, archivo PURO)** | `repartirDeposito(depósito, candidatos, marcados)` → `{ traspasado (= lo **aplicado**), seleccionado (Σ de disponibles), complemento, excedente, aplicaciones[], sobrantes[], contratos }`. **Solo `import type`** (sin `@/lib/api` ni `./arrendatarios.api` en la cadena de imports, para que el Jest del API pueda importarlo, como `reporte-traspasos.paridad-web.spec.ts` importa `traspasos-reporte.util`). **Ordena como el SQL:** `fecInicio` → `fecFin` (nulos al final) → `idArrePdp` comparando cadenas con `<` simple, **nunca `localeCompare`** (en producción 227 de 235 ids son alfanuméricos de mayúsculas y minúsculas mezcladas, p. ej. `0na9PVMrlzhZjO1`). **Aritmética en micro-unidades enteras** (no `r4`: hay un depósito real con 5 decimales y la BD usa 8). **Aplica R2 estricta** (`Σ − disp_i ≥ N` ⇒ `sobrantes`). |
| `traspaso-deposito.util.ts` | `calcularComplemento` se reemplaza por `repartirDeposito`; `traspasoValido` exige `sobrantes.length === 0` y, si hay excedente y P2 = obligatoria, `enteradoExcedente`; `TraspasoFormValor` gana `enteradoExcedente`; **`motivoBloqueo('YA_TRASPASADO')` usa `bloqueoTexto`**; `CODIGOS_RECARGAR` gana `ORIGEN_SOBRANTE`, `COMPLEMENTO_SIN_COBRAR` y `EXCEDENTE_CAMBIO`; `CODIGOS_REVERSA_BLOQUEADA` gana `EXCEDENTE_DEVUELTO`; códigos de devolución que piden «Recargar»: `DEVOLUCION_YA_REGISTRADA`, `DEVOLUCION_NO_REGISTRADA`, `TRASPASO_REVERTIDO`, `SIN_EXCEDENTE`; **`invalidarTraspasos` agrega `arre-rep-traspasos` (la pestaña de #4, `staleTime` 60 s) y la clave de la pestaña nueva**; constante `PERMISO_DEVOLUCION_EXCEDENTE`. |
| `arrendatarios.api.ts` | Tipos (`TraspasoDto`, `DepositoPlanResumen`, `TraspasarInput` con `excedenteEsperado`, `TraspasarResultado`, `ExcedenteReporteRow`, …) y métodos `registrarDevolucion`, `deshacerDevolucion`, `reporteExcedentes`, `exportarExcedentes` (mismo patrón que `reporteTraspasos` / `exportarReporteTraspasos`). |
| `TraspasoDepositoForm.tsx` | Franja ámbar, reparto por contrato, columna «Se aplica» y pastilla «Aporta el excedente», resultado «Por cobrar / Por devolver», casilla de enterado, error de contrato sobrante (marcos 1 y 2). Manda `excedenteEsperado` = el excedente de la vista previa (0 si no hay). |
| `TraspasarDepositoModal.tsx`, `RenovarPlanModal.tsx` | Tarjetas y mensajes de resultado con «Por devolver»; la tarjeta «Traspasado (esta operación)» usa lo **aplicado**; ante 409 `EXCEDENTE_CAMBIO`: «El reparto cambió mientras lo revisabas. Revisa de nuevo.» con [Recargar] y vista previa rehecha con `reparto`; en Renovar, sin «Reintentar» ante `ORIGEN_SOBRANTE`/`COMPLEMENTO_SIN_COBRAR`/`EXCEDENTE_CAMBIO` (la respuesta ya trae `codigo`; hoy el modal lo descarta). |
| `ResumenDeposito.tsx`, `ArrendatariosPage.tsx` | Chip «Por devolver / Devuelto» (en origen **y** destino), notas del origen, aviso y acción en el modal de revertir (marcos 3 y 6, y marco 8). |
| `ReportesArrePage.tsx` + nuevos `ExcedentesPorDevolverTab.tsx`, `DevolucionExcedenteModal.tsx` | Pestaña (tras «Traspasos de depósito»), tarjetas, tabla, exportación (`Cargando`, `Tooltip`, `Badge`, `FiltroColumnaOpciones`, `useSort` como en `TraspasosDepositoReporteTab.tsx`), modales «Marcar devuelto»/«Deshacer devolución» (marcos 4, 5 y 7); estado de cuenta con «Por devolver» (marco 8). |
| `TraspasosDepositoReporteTab.tsx`, `traspasos-reporte.util.ts` | Columnas «Excedente» y «Devolución» (con «— (revertido)»). |
| `components/notas/notas.api.ts`, `PanelNotas.tsx` | Tipos de evento nuevos (el `Record<TipoEventoHistorial, …>` exhaustivo falla al compilar si falta uno). |
| `features/permisos/permisos-descripciones.ts` | Descripción de la clave 26 (el archivo lo pide: «Al dar de alta una clave nueva en `segModulos`, agrégala aquí; si falta, la pantalla la pinta con «—»»). |

**Presentación del excedente:** a **2 decimales** (`moneda()`); los **montos** traspasados siguen con `montoExacto` (2–4 decimales). La BD no redondea.
La web **no tiene** ejecutor de pruebas (`apps/web/package.json`: solo `build`, `lint`, `typecheck`): la paridad de `reparto-deposito.ts` se prueba **desde el Jest del API** (mismas tablas de casos que el laboratorio).

## 5. Inventario de consumidores de `arre_traspasos_deposito.monto` / «emitido» / «traspasado»

> **Cómo se obtuvo (2026-11-26):** `Grep` real en `apps/api/src` y `apps/web/src` con los patrones `raspas|emitido|sumarTraspasos|calcularDeposito|traspasosPorPartida|filasDePlan`, `arre_traspasos_deposito`, `TraspasoDto|depositoPlan|DepositoPlanResumen|calcularComplemento|invalidarTraspasos`, más `pg_proc.prosrc`, `pg_views` y `pg_matviews` en producción (y el informe del laboratorio: también `pg_policies`, `pg_depend`, `pg_trigger`, `cron.job`). Los **tres validadores del gate** repitieron la búsqueda sin hallar más consumidores salvo `permisos-descripciones.ts` y `invalidarTraspasos` (ya incluidos). En `apps/api` salen además `cfdi.ts`, `jwt-auth.guard.ts` y `clientes.service.ts` (solo coinciden con «emitido» por nombre: **no** son consumidores). No hay consumidores en `packages/`, edge functions ni vistas.
> Riesgo: **A** alto (dinero/contrato) · **M** medio · **B** bajo.

### 5.1 BD

| Objeto | Qué cambia | Riesgo |
|---|---|---|
| Tabla `arre_traspasos_deposito` | 9 columnas, 4 restricciones (+ `CHECK` de fecha), 2 FK, índice único parcial (§2.1–2.2) | B (0 filas) |
| `arre_traspaso_candidatos` | `emi` = Σ(`monto + excedente`) | **A** (alimenta traspasar y la UI) |
| `arre_traspasar_deposito` (7 par.) + envoltorio de 6 | R1–R3, R2 estricta, `COMPLEMENTO_SIN_COBRAR`, `EXCEDENTE_CAMBIO`, JSON con `excedente` (incl. 3 ramas de `YA_APLICADO`) | **A** |
| `arre_revertir_traspaso` | `EXCEDENTE_DEVUELTO` tras el `FOR UPDATE`; `detalles.excedente` | **A** |
| 2 funciones nuevas | Registrar / deshacer devolución | **A** (dinero) |
| `arre_aplicar_pago_atomico`, `arre_guardia_deposito_traspasado`, `trg_auditoria` | **Sin cambio** (md5 idéntico; verificado en laboratorio, p22) | B |
| `segModulos` | Fila clave 26 (si P1 = A; fuera del SQL de la #3) | M (tabla compartida) |

### 5.2 API

| Archivo · función | Qué cambia | Riesgo |
|---|---|---|
| `deposito.util.ts` · `TraspasoRow` | + las 9 columnas | B |
| `deposito.util.ts` · `sumarTraspasos()` | `emitido += monto + excedente` (solo filas `aplicado`); devuelve además `emitidoAplicado`, `excedentePorDevolver`, `excedenteDevuelto` | M (lo usan `estadoPlan` y el estado de cuenta) |
| `deposito.util.ts` · `calcularDeposito()` | Firma intacta (`emitido` ya incluye el excedente); casos nuevos de prueba | B |
| `traspasos-deposito.service.ts` · `COLS_TRASPASO`, `normalizar()` | Columnas nuevas | M (si el API sale antes que la migración, 500) |
| · `traspasosPorPartida()` | `select('idDetOrigen, idDetDestino, monto, excedente')`; `emitido` suma `monto + excedente`; `recibido` solo `monto` | **A** (alimenta D6 de cobranza) |
| · `estadoPlan()` | `TraspasoDto`/`EstadoDepositoDto` con campos nuevos; usa `sumarTraspasos` | M |
| · `intentarTraspaso()` | Pasa `p_excedente_esperado`; lee `detalles.excedente`; **simplifica** la rama `YA_APLICADO`; texto de `actividad` con excedente; **no reenvía `detalles` de `ERROR_INTERNO`** | M |
| · `respuestaDeCodigo()`, `textoBloqueo()`, `rechazo()` | Códigos nuevos (`COMPLEMENTO_SIN_COBRAR`, `EXCEDENTE_CAMBIO`…), `EXCEDE_DESTINO` se conserva, `rechazo` asíncrono | M |
| · `excepcionConCodigo` (`deposito.util.ts`) | Admite campos extra en el cuerpo del 409 `EXCEDENTE_CAMBIO` | B |
| · `consultarCandidatos()` / `candidatos()` / `candidatosRenovacion()` | Sin cambio de forma; `bloqueoTexto` de `YA_TRASPASADO` con excedente (2 variantes) | B |
| · **nuevos** `registrarDevolucion()`, `deshacerDevolucion()` | RPC con `comoActor`, mapa de errores propio, `registrarActividad` | **A** |
| · `revertir()` | `EXCEDENTE_DEVUELTO` entra por `rechazo`; texto de `actividad` | B |
| · `exigirSinTraspasos()`, `convertirChoqueBd()`, `exigirDepositosSinEmision()` | **Sin cambio** (cuentan filas por origen/destino/estado, no por importe) | B |
| `arrendatarios.schemas.ts` | `traspasarDepositoSchema` gana `excedenteEsperado`; 2 esquemas nuevos; `revertirTraspasoSchema` sin cambio | M |
| `arrendatarios.controller.ts` | 4 rutas nuevas (§3.1) | B |
| `arrendatarios.controller.permisos.spec.ts` | Casos para las rutas nuevas (`[26]`; exportar `[20,25]`) | B |
| `cobranza.service.ts` · `ocultarTraspasado()` (~L352-389) | **Sin cambio de código**: cambia el dato (`emitido` con excedente ⇒ el origen sale omitido). Se actualiza el comentario. | **A** (efecto en *Aplicar pago* y dashboard) |
| `cobranza.service.ts` · `aplicarPago`, `respuestaDeCodigoPago`, `desaplicarPago` (~L923-926) | **Sin cambio**; se prueba que un origen con excedente se rechaza (`DEPOSITO_TRASPASADO`) | B |
| `reportes-arre.service.ts` · `estadoCuentaCorrida` (~L572-610) | `depositoTraspasado = recibido > 0 ? recibido : (emitido − excedente)`; `depositoPorDevolver`; nota del renglón 0 «· Por devolver $E» / «· Devuelto» | M |
| `historial-plan.service.ts` · bloque 4b (~L335-378) y `TipoEventoHistorial` | Detalle con excedente; eventos nuevos (último ciclo); **filtra `estado='aplicado'`** | M |
| `reporte-traspasos.service.ts` (`COLS_TRASPASO`, `listar`), `reporte-traspasos.filtros.ts` (`COLUMNAS_TRASPASO`, `ETIQUETA_FILTRO`, `enriquecerFila`, `ACCESOR_ORDEN`, `columnaEnum`, `aplicarFiltros`, `describirFiltros`), `reporte-traspasos.export.ts`, `reporte-traspasos.paridad-web.spec.ts` y demás specs | Columnas «Excedente» y «Devolución» con «— (revertido)» (§3.6). **#4 ya está commiteado (v2.87.0).** | M |
| **nuevos** `reporte-excedentes.service.ts` / `.filtros.ts` / `.export.ts` / `reporte-excedentes.paridad-web.spec.ts` | Reporte nuevo (§3.6) | M |
| `soporte/consultas.service.ts` · `esquemaPrompt` (~L196-199) | Agrega `excedente`, `estadoExcedente`, `fecDevolucion`, `notaDevolucion`; aclara que `monto` es lo aplicado, que lo que sale del origen es `monto + excedente` y que solo cuentan filas `aplicado`. **La lista de claves del dominio Arrendatarios (L44) no cambia** (§12, BAJA 3). `consultas.service.spec.ts` ya prueba que el texto aparece solo con el permiso. | B |
| `arrendatarios.module.ts` | Registrar el servicio nuevo | B |
| Specs: `traspasos-deposito.service.spec.ts`, `cobranza.service.spec.ts`, `historial-plan.service.spec.ts`, `reportes-arre.service.spec.ts`, `planes-arre.service.spec.ts`, `consultas.service.spec.ts`, `supabase-falso.testing-spec.ts` | Filas de prueba con las columnas nuevas; casos nuevos (§7.2) | B |

### 5.3 Web

| Archivo · función | Qué cambia | Riesgo |
|---|---|---|
| **`reparto-deposito.ts` (nuevo)**, `traspaso-deposito.util.ts` · `calcularComplemento`, `traspasoValido`, `sugerenciaAdicional`, `motivoBloqueo('YA_TRASPASADO')`, `CODIGOS_*`, `invalidarTraspasos` | §4. `sugerenciaAdicional` **no cambia** (solo sugiere naves que caben sin excedente). | M |
| `TraspasoDepositoForm.tsx` | Ya no hay «excede» como error: hay excedente o sobrante; manda `excedenteEsperado` | M |
| `TraspasarDepositoModal.tsx` | Tarjetas (`comp.excede`; «Traspasado» = aplicado), mensaje de resultado, tooltip del botón («…cuida que no supere el depósito»), manejo de `EXCEDENTE_CAMBIO` | M |
| `RenovarPlanModal.tsx` · `aplicado()`, `ResultadoRenovar`, error de `traspasoIncompleto` («…cuida que no supere el depósito nuevo») | Incluye `excedente`; textos; conserva `codigo` del fallo | M |
| `ResumenDeposito.tsx` | Muestra `d.emitido` como «traspasado a otro contrato» y `t.monto` en la nota del origen ⇒ con excedente **dirían de más**: usar `emitidoAplicado`; chip; aviso en `RevertirTraspasoModal` | **A** (cifra equivocada) |
| `ArrendatariosPage.tsx` · `chipTraspaso` (L643-648) | «Traspasó {dep.emitido}…» incluiría el excedente: usar `emitidoAplicado` + «· {E} por devolver» | M |
| `ReportesArrePage.tsx` · `traspasoCab` (L96-100, 246-250, 362-366) y `TABS` | Dato «Por devolver» solo si > 0 (pantalla, PDF y Excel salen del mismo arreglo); pestaña nueva | M |
| `TraspasosDepositoReporteTab.tsx`, `traspasos-reporte.util.ts`, tipos en `arrendatarios.api.ts` (`ColumnaTraspaso`, `TraspasoReporteRow`) | Columnas «Excedente» y «Devolución» | M |
| `AplicarPagoModal.tsx` · `traspasoRecibido` | **Sin cambio** (lo recibido no cambia; el origen con excedente ni se ofrece) | B |
| `components/notas/*` | Tipos y estilos de 2 eventos nuevos | B |
| `features/permisos/permisos-descripciones.ts` | Descripción de la clave 26 | B |
| `reportes-arre-export.ts`, `components/layout/menu.tsx` | **Sin cambio** (verificado: no mencionan traspaso; Reportes ya exige la 20) | B |

### 5.4 KB y ayuda (cierre)

`base-conocimiento/modulos/arrendatarios.md`, `GLOSARIO.md` (Excedente, Por devolver, Devuelto), `INDICE.md`, diagrama de BD (skill `diagrama-bd`), bitácora y, si aplica, el manual de la app; procedimiento «corregir una fila ya devuelta» (§2.5).

## 6. Checklist de seguridad (gate de diseño)

- 🛡️ **Frontera de confianza:** el cliente **nunca** envía montos a aplicar; manda **la cifra del excedente que aceptó** (`excedenteEsperado`), que la base **compara** y no usa para calcular. El servidor (SQL) deriva todo. Sin secretos en el front. La API es la única puerta (`service_role` solo en el servidor); `anon`/`authenticated` reciben `42501` en las funciones.
- 🔑 **Identidad y RBAC server-side:** `@RequierePermiso(P1)` en las rutas de devolución; el actor sale del JWT verificado (`@CurrentUser`) y las funciones leen `auth.uid()` (`SIN_ACTOR`, `ACTOR_INVALIDO`). Soporte (`isSupport`) pasa y queda **a su nombre**. Separación de funciones si P1 = A (quien traspasa, 25, no confirma el pago, 26).
- 🔒 **RLS / aislamiento:** RLS activa sin políticas, `REVOKE ALL` a `anon/authenticated/public`; funciones nuevas `SECURITY INVOKER`, `search_path` fijo, `EXECUTE` solo `service_role`. Ningún `SECURITY DEFINER` nuevo. (El aislamiento relevante aquí es **por arrendador**, resuelto en `arre_traspaso_candidatos`; el gate no halló IDOR: el módulo no filtra por usuario; no se revisó si el ERP tiene otro eje de multi-tenant: *sin verificar*.)
- ✅ **Validación:** Zod en forma (fechas reales, longitudes, `confirmado` literal, `excedenteEsperado ≥ 0`), reglas en SQL; consultas por RPC con parámetros (sin SQL armado); filtros del reporte con lista blanca de columnas y `.strict()`; `formato` enum; `CHECK`s de la tabla como última defensa (probados con `INSERT`/`UPDATE` directos).
- 🧾 **Auditoría:** `trg_auditoria` + `actividad` + Historial; actor del JWT en la fila.
- ♻️ **Reutilización (DRY):** `exigirPermiso`/`PermisoGuard`, `fallaBd`, `excepcionConCodigo`, `rpcSinTipar`, `etiquetasDePlanes`, `montoExacto`, `Modal`, `InputFecha`, `SortableTh`, `FiltroColumnaOpciones`, `useSort`, `Cargando`, `Badge`, `Tooltip`, el patrón de reporte de #4. Las reglas R1/R2 viven **una vez** en SQL (autoridad); la copia de presentación es **una sola** (`reparto-deposito.ts`) y se prueba con paridad.
- 🔄 **Ciclo de vida:** «cancelar-por-creador» no aplica (no hay solicitud/aprobación). **Corregir** = *Deshacer devolución* (motivo) y *Revertir traspaso* (motivo); nada se borra; el orden de reversa está definido (R6 + D8).
- **Errores que no filtran (regla 4b):** solo textos propios; códigos estables en el cuerpo (`codigo`); **jamás `detalles` de `ERROR_INTERNO`** (gate seguridad B1).
- **Dinero:** la plataforma **no** crea `movbancarios` ni `arre_pagos` (prueba de conteos antes/después). El excedente nunca nace sin la cifra aceptada (`EXCEDENTE_CAMBIO`/envoltorio) ni de un complemento sin cobrar (`COMPLEMENTO_SIN_COBRAR`); **tope por datos sospechosos pendiente (P5)**.
- **Concurrencia:** orden de candados traspasar/revertir/pago (partidas por `idArrePdpDet`, luego fila) intacto; registrar/deshacer toman solo la fila ⇒ sin ciclo posible. `lock_timeout 3s` ⇒ `OCUPADO`; con `statement_timeout 8s` del rol `authenticator` caben 2 esperas de 3 s. Probado con 2 sesiones reales (ronda 1: 44 comprobaciones; el gate sumó 7 casos más sin romper nada).
- **Exportación:** gate repetido en el servidor (20 o 25), el servidor vuelve a consultar, columnas = las visibles (sin datos sensibles), `filtros` como criterios.
- ⚠️ **Riesgo de plataforma, preexistente y FUERA de esta mejora (gate seguridad H1 y gate casos X1/B7):** en producción hay funciones de SQL arbitrario (`ia_consulta_sql`, `cdg`, `consulta_dinamica`, `consulta_segura_parametrizada`, `agente_consulta_sql`) con `EXECUTE` para `anon` (la primera es `SECURITY DEFINER` del dueño `postgres`); por ahí **cualquiera con la llave pública** podría invocar las funciones de dinero con un actor **falseado** y saltarse el candado D13 (que depende de un GUC de sesión), y `desaplicar_pago_arrendatario`/`aplicar_pago_arrendatario` son `SECURITY DEFINER` abiertas a `anon`/`authenticated`. **No lo causa la #3 ni se arregla editando su SQL;** aplicar la #3 **suma objetivos** de dinero a ese hueco. Es **parada de Jereff** (migración de seguridad aparte: `REVOKE` de esas funciones y candado D13 que no dependa de un GUC falseable). Ver §12.

## 7. Plan de pruebas por capa

### 7.1 SQL — baterías del laboratorio (Postgres desechable; **ronda 1 ya corrida**, informe `temp/traspaso-deposito/migracion-3/resultados.md`; la ronda 2 se vuelve a correr completa)

| Suite | ✔ (ronda 1) | Cubre |
|---|---|---|
| `p20-excedente.sql` | 68 | Σ<N (E1), Σ=N (E2), Σ>N con 2 orígenes (E3: `monto`, `excedente`, `pm2` destino 0, `fecPago`, `marcoPagada` solo en el reciente, disponible/emitido vía candidatos, no vuelve a ser candidato), **arreglo invertido (E3b)**, **desempate por id con mismo inicio y fin (E3c)** y **por `fecFin` (E3d)**, 3 orígenes (E4), un origen mayor que el destino (E4b), `ORIGEN_SOBRANTE` y que **no se escribe nada** (E5/E5b frontera/E5c), Deumex con 3 decimales (E6) y 8 decimales (E6b), `YA_APLICADO` de **misma forma** (E7/E7b), `CLAVE_REVERTIDA` (E8), cadena con dos excedentes y reversa en orden inverso (E9), `ACTOR_INVALIDO`/`SIN_ACTOR`/`sub` no UUID (E10). **Con R2 estricta cambian E4, E5, E5c y T8 (por diseño).** |
| `p21-devolucion-y-reversa.sql` | 51 | registrar y deshacer (fechas, notas, fronteras, doble registro, sin excedente, revertido, no encontrado), rastro del deshacer, auditoría, no escribe `arrePdpDetalle`; **R6** (revertir con `por_devolver` y con `devuelto` → `EXCEDENTE_DEVUELTO`, `REVERTIR_ANTES_OTRO`) |
| `p22-seguridad.sql` | 44 | `EXECUTE` (anon/authenticated falso, service_role verdadero, ACL exacta, `42501`), `SECURITY INVOKER`, `search_path`, `lock_timeout`, 18 pruebas de `CHECK` (23514), candado D13 intacto con excedente, md5 de pago atómico y candado sin cambio |
| `casos3.sh` (2 sesiones psql) | 44 | X1 dos traspasar igual destino · X2 orígenes distintos · X3 misma clave · X4 mismo origen con excedente a otro destino · X5 bloqueos cruzados · X6 dos «registrar» · X7 registrar‖revertir · X8 revertir‖registrar · X9/X10 registrar‖deshacer · X11 `OCUPADO` a los 3 s |
| `upgrade-y-reversa.sh` | 17 | Aplicar la #3 sobre una BD con 3 filas ya traspasadas, abortar por `lock_timeout`, re-aplicar (falla completa), reversa con md5 idéntico a producción |
| Regresión | 394 | Las de la #2 (2 suites ajustadas) y **las mismas 8 fallas viejas conocidas de la #2** |

**Casos nuevos obligatorios en la ronda 2** (los mismos del gate, ya probados por el validador con su `g01`–`g06` en copias, y los A1–A3 del PRD): R2 estricta (**N4** real, **N5** antiguo que sobra, E4/E5/E5c/T8 con sus nuevos `sobrante`/`sobrantes`; E3, E5b, E6, E6b, T8c sin cambio); **`COMPLEMENTO_SIN_COBRAR`** (**N8**: A→B→C) y el caso sin `recibido` (heredados: sin efecto); **`EXCEDENTE_CAMBIO`** (esperado ≠ calculado, a 2 decimales; NULL ⇒ `PARAMETRO_INVALIDO`; `reparto[]` en `detalles`; reintento con clave ya aplicada ⇒ `YA_APLICADO`); **envoltorio de 6 parámetros** (con excedente ⇒ `EXCEDE_DESTINO`, sin excedente ⇒ igual que antes) y `EXECUTE` de ambas firmas; `CHECK` de `fecDevolucion >= fecTraspaso` (rama «devuelto», UPDATE directo con fecha anterior ⇒ 23514); **índice único parcial** (un segundo origen con excedente en el mismo envío ⇒ rechazado); **reversa con guarda** (`do $$ … $$` que aborta si hay filas con excedente aplicado; probada **con** y **sin** filas); A1 (600,000 contra 500,000), A2 (300,000 + 300,000) y A3 (500,000 + 100,000); misma `fecInicio`/misma `fecFin`/distinta `fecFin` con ids de **mayúsculas y minúsculas mezcladas**; fracciones de centavo (excedente 0.005: se guarda exacto); `ORIGEN_BLOQUEADO` de un origen con excedente. **En producción**, tras aplicar: solo el bloque de verificación de lectura y el «humo» con `rollback` del final del SQL (no inserta nada).

### 7.2 API (Jest, patrón de `traspasos-deposito.service.spec.ts`)

Mapa código→HTTP completo (nuevos, `EXCEDENTE_DEVUELTO`, `TRASPASO_REVERTIDO` vs `YA_REVERTIDO`, `COMPLEMENTO_SIN_COBRAR`, `EXCEDENTE_CAMBIO` con su cuerpo numérico, `EXCEDE_DESTINO` conservado, nunca reenvía `mensaje`/`detalle`/`detalles` de `ERROR_INTERNO`); Zod de los esquemas (`excedenteEsperado` default 0, ≥ 0); `traspasosPorPartida` (`emitido` = `monto + excedente`, `recibido` = `monto`); `ocultarTraspasado` omite el origen con excedente y deja pasar el sin excedente **idéntico**; `sumarTraspasos`/`calcularDeposito` con A y B; **`reparto-deposito.ts` importado desde el Jest del API (`reparto-deposito.paridad-web.spec.ts`)** con las **mismas tablas de casos que el laboratorio** (E1–E6b, T8, T8c, N4, N5, N8 no aplica a la vista previa, A1–A3), **ids de mayúsculas y minúsculas mezcladas con `<` (y un caso que fallaría con `localeCompare`)**, `fecFin` nulo al final, un depósito de 5 decimales y la frontera en micro-unidades, `traspasado` = aplicado; `registrarDevolucion`/`deshacerDevolucion` (usa `comoActor`, `registrarActividad`, UUID inválido, errores, textos propios incl. `PARAMETRO_INVALIDO`/`ACTOR_INVALIDO`); `intentarTraspaso` con `YA_APLICADO` (usa `detalles` de la BD) y con `EXCEDENTE_CAMBIO`; **cada consumidor filtra `estado='aplicado'`** (una prueba por consumidor con una fila revertida que conserva `por_devolver`: suma sin filtrar 400,000 vs filtrada 200,000 en el caso del gate); historial (eventos del último ciclo y detalle); estado de cuenta (cabecera y nota); reporte de traspasos (columnas nuevas, «— (revertido)», tarjetas solo `aplicado`) y **`reporte-excedentes.paridad-web.spec.ts`**; controlador: permisos `[26]` y `[20,25]`; prompt de soporte contiene `excedente`; **no regresión**: con `excedente = 0` todas las respuestas existentes son iguales.

### 7.3 Web y flujo

`pnpm --filter @erp/web typecheck && lint && build`; recorrido con Playwright y la cuenta de Toribio **sin mutar producción**: estados vacío, cargando, error y bloqueado de la pestaña; cotejo contra el mockup aprobado (marcos 1–8). Sin ejecutor de pruebas en web (§4); la lógica de reparto se prueba desde el API.

## 8. Orden de despliegue y reversa

1. **Migración primero** (aditiva; el SQL se aplica con **LF**): columnas, restricciones, índice, funciones (incl. la de 7 parámetros y el envoltorio de 6), `GRANT`/`REVOKE`. 2. Verificación posterior de **solo lectura** (huellas del §2.8). 3. **Antes del push: `select count(*) from arre_traspasos_deposito where excedente > 0` debe ser 0** (con el envoltorio ya no debería poder haber, pero se verifica; si no, se revisan esas filas con Jereff). 4. *(Si P1 = A, con autorización aparte)* fila de `segModulos` y reparto de Jereff. 5. **API y web juntos en un mismo push** (paso aparte, nunca automático). 6. Verificación posterior.
- **Ventana migración → push: segura gracias al envoltorio.** El API y la web actuales llaman a la firma de 6 parámetros: si habría excedente, reciben `EXCEDE_DESTINO` (que ya mapean y la web ya bloquea en cliente); si no, todo igual. La ronda 1 **no** era segura (un envío con la vista vieja podía crear un excedente que la web/API viejos no muestran y que `traspasosPorPartida` viejo ignora). El orden inverso (API nueva con BD vieja) **sí rompe** (`select` de columnas inexistentes y llamada a una RPC de 7 parámetros inexistente): por eso BD primero.
- **Reversa de código (decisión de Toribio, gate consumidores M3):** **solo vale con 0 filas con `excedente > 0`**. Con la BD nueva y el código viejo: `traspasosPorPartida` suma solo `monto` (cifras equivocadas en cobranza/dashboard), `EXCEDENTE_DEVUELTO` no está mapeado (revertir un traspaso devuelto da 500 genérico), no hay pantalla de devoluciones y la base seguiría creando excedentes. Si hay excedentes: se revierte código **y** BD juntos tras revertir esos traspasos, o se corrige hacia adelante.
- **Reversa de BD (decisión de Toribio, gate casos M4):** solo con **0 filas con excedente aplicado** (tabla vacía o con filas sin excedente). `reversa-3-generada.sql` empieza con un bloque `do $$ … $$` que **aborta** si hay filas `excedente > 0 and estado = 'aplicado'` (sin él, la reversa borraba la constancia y el excedente se podía **volver a traspasar**: dinero contado dos veces). Las filas **revertidas** con excedente se pierden al borrar columnas: respaldarlas antes (`create table … as select`) o dejar las columnas y reinstalar solo las funciones *(recomendación del gate; confirmar con 05 ronda 2)*. Si ya hay traspasos con excedente: **no** borrar columnas; revertirlos primero desde la herramienta (con `EXCEDENTE_DEVUELTO`, deshaciendo antes). Reinstalar las funciones de la #2/#1 (huellas del §2.8; script probado), `DROP` de las nuevas (incluida la de 7 parámetros), de las restricciones, del índice y de las columnas; borrar la fila 26 y sus filas sincronizadas en `segModulosUsuarios`.

## 9. Verificado y sin verificar

**Verificado (2026-11-26):**
- *Producción (SELECT):* tabla en **0 filas**, 21 columnas, 16 restricciones · md5 de las funciones (§2.8) · solo esas funciones y `fn_auditoria` referencian la tabla; sin vistas · clave 26 libre; 14 usuarios con la 20 y 8 con la 25; `segmodulosusuarios_smu` sincroniza filas nuevas con `acceso = false` · `v2_agente_ro` con `SELECT` a nivel tabla · Deumex: A 2025 y B 2025 inician el 2025-10-17 y terminan el 2026-10-16, depósitos 237,002.955 con `constM2 = 1`, destino 500,645.02.
- *Gate adversarial (3 Opus, 2026-11-26):* `segModulos` (defaults, `clave` UNIQUE, enum `Modulos`, `area` `Devolucion` única, `trg_auditoria`) · `segModulosUsuarios` sin UNIQUE `(uid, clave)` · decimales reales de depósitos (1 con 5 decimales, ninguno con más de 6) · `idArrePdp`: 0 no ASCII y 227 de 235 alfanuméricos con mayúsculas y minúsculas mezcladas · `fecFin` nulo en planes activos: 0 · contrato JSON SQL↔TRD y cobertura de códigos (todos mapeados) · el SQL de la ronda 1 con sha256 `a9bce4c6…7bf4f`, **0 `\r`** · aritmética exacta (Σ monto + Σ excedente = Σ disponible a 8 decimales), ciclo de vida (36 comprobaciones) y concurrencia con 2–3 sesiones reales (K1–K7) sin hallar ALTA atribuible al SQL de la #3.
- *SQL final de la #3 ronda 1 (lectura del archivo y del informe):* 786 líneas; **9 columnas, 4 restricciones, 2 FK, 5 funciones**; desempate `fecInicio → fecFin → idArrePdp` con `collate "C"`; `ORIGEN_SOBRANTE` con `sobrante`/`sobrantes[]`; `EXCEDENTE_DEVUELTO`; `TRASPASO_REVERTIDO` en las funciones nuevas y `YA_REVERTIDO` en `revertir`; JSON de `traspasar` igual en `EXITO` y `YA_APLICADO`.
- *Laboratorio ronda 1 (informe):* **224 ✔ nuevas, 0 ✘** (68 + 51 + 44 + 44 concurrencia + 17 migración); regresión **394 ✔** con las mismas **8 fallas viejas** de la #2; reversa con md5 idéntico a producción.
- *Código y git (lectura):* `exceljs`, `jspdf`, `jspdf-autotable` en `apps/api/package.json`; **#4 está commiteado** (`git log`: **v2.87.0, commit `57fb0d8`**, 2026-11-26; incluye API, web, `Cargando.tsx`, `reporte-traspasos.paridad-web.spec.ts` y `docs/traspaso-deposito/08-reporte-traspasos.md`); `TraspasosDepositoService.nombresDe` es público. Siguen **sin commitear y ajenos a esta obra** cambios en `clientes`, `cxp`, `soporte-admin`, `packages/types/src/database.types.ts` y `.pen` varios (precaución para el commit selectivo).

**Sin verificar:**
- **La forma exacta del SQL de la ronda 2** (7 parámetros, envoltorio, `detalles` de `COMPLEMENTO_SIN_COBRAR` y de `EXCEDENTE_CAMBIO`, nombre del índice, posición del chequeo de `p_excedente_esperado` frente a la idempotencia, huellas md5): la entrega otro Nicanor y se sincroniza.
- El entorno contra el que corre el desarrollo local de la web.
- Si `supabase-falso.testing-spec.ts` necesita cambios (solo se vio que menciona traspasos).
- El comportamiento con **datos reales** de producción (el laboratorio usó datos sintéticos con las cifras de Deumex y nave 18) y el despliegue por el MCP de Supabase (`apply_migration`); sí se probaron la aplicación en `--single-transaction`, el prólogo con `lock_timeout` y la reversa.
- Si hay otros caminos de SQL arbitrario además de los 5 que el gate nombró (H1): el gate no auditó todo el catálogo.
- Que `jest.config.cjs` del API resuelva el import del archivo web puro `reparto-deposito.ts` (precedente verificado con `traspasos-reporte.util`; la nueva ruta se prueba al construir).


## 10. Objeciones de redacción (huecos o contradicciones del brief contra el código real)

> Texto **original** de las objeciones (mañana del 2026-11-26), conservado como historia. **Mandan las resoluciones de §11 y el SQL real de `05-BACKEND.md`.** Nombres definitivos que cambiaron respecto de esta tabla: `EXCEDENTE_DEVUELTO` (en lugar de `DEVOLUCION_REGISTRADA`), `deshechaPor` (en lugar de `deshechoPor`), `FECHA_INVALIDA` (en lugar de `FECHA_DEVOLUCION_INVALIDA`), `TRASPASO_REVERTIDO` en las funciones nuevas, desempate `fecInicio → fecFin → idArrePdp`, y `ORIGEN_SOBRANTE` con `sobrante`/`sobrantes[]`. Además: la Objeción 14 quedó **atendida** (`components/ui/Cargando.tsx` ya existe; lo creó el reporte de traspasos) y la referencia «§2.2 punto 7» de la Objeción 16 es hoy el punto 2 de §2.2 (`arre_traspasos_excedente_marco`).

| # | El brief dice / omite | Lo que hay en el código o en la BD | Recomendación |
|---|---|---|---|
| **1** | §4: la devolución guarda fecha, nota, actor y hora; `arre_deshacer_devolucion_excedente` recibe `p_motivo` (R5: 5–400). **No hay columna** para el motivo ni el actor del «deshacer». | El *Historial* se arma de **tablas** (`historial-plan.service.ts`, bloque 4b), no de la firma de la función; `trg_auditoria` guarda valores de columnas, no parámetros. Al volver a `por_devolver` la fila **pierde** fecha/nota/actor de la devolución (solo quedan en `auditoria`). | Agregar `motivoDeshacerDevolucion`, `deshechoPor`, `fecDeshacerDevolucion` (última vez; el historial completo queda en `auditoria` y `actividad`). Alternativa: tabla de eventos. **Este TRD las marca «sujetas a la Objeción 1».** |
| **2** | R6: «el excedente desaparece con la fila `revertido`». No dice qué pasa con `estadoExcedente`. | Con `CHECK` (excedente > 0 ⇒ estado no nulo) la fila revertida conserva `por_devolver`. Cualquier consulta que agregue `por_devolver` sin filtrar `estado = 'aplicado'` contaría excedentes fantasma (reporte, totales, asistente de soporte). | Dejar las columnas **intactas** al revertir (auditable) y exigir `estado = 'aplicado'` en **todos** los consumidores (ya está en §3.6 y en el prompt de soporte). Alternativa: tercer valor `'anulado'`. |
| **3** | R1: «más reciente» = `fecInicio` ascendente, desempate `idArrePdp`. | En Deumex real A 2025 y B 2025 tienen **la misma** `fecInicio` (2025-10-17): el excedente caería en B (`…184109…` > `…183715…`) por orden alfabético del identificador, no por un criterio de negocio. | Aceptar la regla (el formulario **nombra** el contrato antes de confirmar y la nota queda) o que Jereff elija otro criterio (**D-c** del PRD). Decide Jereff/Toribio. |
| **4** | §6: el formulario muestra el desglose y el excedente antes de confirmar. | Hoy `calcularComplemento` vive en la web y la web **no tiene ejecutor de pruebas**; `calcularDeposito` ya tiene gemela en la API con pruebas de paridad. Una copia de R1/R2 en la web puede divergir de SQL. | Función pura `repartirDeposito()` en `deposito.util.ts` (Jest) y espejo en `traspaso-deposito.util.ts`; mismas tablas de casos en SQL y Jest; el **resultado** muestra el excedente real devuelto por la BD. Opcional (no recomendado): `p_excedente_esperado` como 7.º parámetro cambia la firma (crearía una sobrecarga y obligaría a `DROP` de la vieja: ya no sería «solo CREATE»). |
| **5** | §6/§5: pestaña nueva en *Reportes*; no dice quién la ve. | *Reportes* exige la **20** (`menu.tsx` L66; endpoints de reportes `@RequierePermiso(20)`). Con P1 = clave 26, Contabilidad necesita **20 + 26** para llegar al botón. | Ver = 20, acción = 26; asignar ambas a Contabilidad (PRD, **D-a**). |
| **6** | Exportación Excel/PDF «como el reporte de traspasos». | La regla global pide `<modulo>.exportar`; para el reporte de traspasos Jereff acordó la **excepción 20/25** (08 §3). Para excedentes no hay acuerdo. | Proponer 20, 25 o 26 y asentar la excepción en el contexto del proyecto (**D-b**). |
| **7** | §4: `arre_registrar_devolucion_excedente(p_id_traspaso, p_fec, p_nota)` sin `p_confirmado`; §6 pide la casilla «Confirmo que se devolvieron $X». | `arre_traspasar_deposito` valida la confirmación en servidor (`CONFIRMACION_REQUERIDA`); aquí la casilla quedaría solo cosmética. | `confirmado: z.literal(true)` en la API (sin cambiar la firma SQL). Ya incluido en §3.2. |
| **8** | R4: el origen con excedente queda con `disponible = 0`. | `YA_TRASPASADO` se muestra hoy como «Su depósito ya se traspasó por completo a otro contrato» (`textoBloqueo` y `motivoBloqueo`): para un origen con excedente es **incompleto**. | La API enriquece el candidato: «Su depósito ya se aplicó a otro contrato (incluye {E} por devolver al arrendatario).» Requiere consultar el excedente por origen (una consulta por lote). |
| **9** | §4: el JSON de traspasar «no cambia» salvo códigos. | `detalles.total` hoy es Σ de disponibles; con excedente habría dos lecturas posibles. El modal de resultado y `YA_APLICADO` dependen de ello. | Fijar `total` = Σ `monto` aplicado, `excedente` aparte, `cantidadRestante = 0` (§2.4). |
| **10** | §5: `cobranza.service.ts` (`pagos()`): «emitido = monto + excedente». | El cálculo no está en `cobranza.service.ts` sino en `TraspasosDepositoService.traspasosPorPartida()` (`select('idDetOrigen, idDetDestino, monto')`); `ocultarTraspasado` solo lo consume. | El cambio va en `traspasosPorPartida()`; `cobranza.service.ts` solo actualiza el comentario. Inventario §5.2 ya lo refleja. |
| **11** | §9/§2: verificación de Toribio con datos demo y limpieza (regla global de la cuenta de prueba). | La tabla **no admite `DELETE`** (`grant select, insert, update`; FK `RESTRICT`): un traspaso de prueba en producción queda para siempre como fila `revertido` y bloquea borrar sus contratos. | Verificación posterior **de lectura** y con bloques `DO` + `RAISE EXCEPTION 'ROLLBACK_PRUEBA'` (patrón del paquete anterior, `06-PLAN` §5.1); sin datos demo persistentes. |
| **12** | R5: «Deshacer» exige el mismo permiso P1 (implícito). | Quien tiene solo la 25 y revierte un traspaso `devuelto` verá `DEVOLUCION_REGISTRADA` pero **no podrá** deshacer. | La UI muestra la acción solo con P1 y, si no, dice a quién pedirla (`03` marco 6). |
| **13** | Códigos `DEVOLUCION_REGISTRADA` (revertir) y `DEVOLUCION_YA_REGISTRADA` (registrar). | Nombres casi iguales con significados distintos; la web decide por código. | Conservar los nombres del brief y cubrirlos con pruebas explícitas (§7.2); si Toribio prefiere, `DEVOLUCION_BLOQUEA_REVERSA`. |
| **14** | Regla global de UI #5: toda pantalla muestra un indicador animado mientras carga. | No existe un componente compartido de carga animado (`animate-spin`: 0 usos; el `cargando` del router y los modales muestran solo texto «Cargando…»). | Para lo **nuevo**, un `Cargando` mínimo reutilizable; **no** se cambia lo existente (Jereff: lo existente no cambia de aspecto). |
| **15** | R5: el ciclo es `por_devolver` → `devuelto` (binario, importe completo). | Una devolución real puede hacerse en **parcialidades** (dos transferencias). El modelo no tiene importe devuelto ni parcialidades. | Dejarlo binario (la nota puede citar los folios) y **preguntarle a Jereff** si Contabilidad necesita parcialidades; si sí, es otro diseño (importe devuelto + movimientos). |
| **16** | R3/R4: la fila con excedente es la última del envío y la que deja el destino en 0. | Nada en el esquema actual lo garantiza (el `CHECK` solo ve una fila). Un fallo de ordenamiento dejaría el excedente en un origen intermedio y `marcoPagada` en otro. | Probarlo (X2, X4, X10) y evaluar el `CHECK` `excedente > 0 ⇒ marcoPagada` (§2.2 punto 7). |

## 11. Resoluciones de Toribio a las objeciones de redacción (2026-11-26)

> Toribio es el arquitecto: estas son decisiones técnicas suyas. Donde dice «pregunta a Jereff» es porque cambia lo que él ve o paga; esas
> viajan en la presentación del paquete. **Manda esta tabla sobre el texto de §1–§9 y sobre el brief si chocan.**

| # | Resolución |
|---|---|
| 1 | **Aceptada.** Columnas `motivoDeshacerDevolucion` (CHECK 5–400 si existe), `deshechaPor uuid → catUsers` y `fecDeshacerDevolucion timestamptz` = «la última deshecha»; la historia completa queda en `auditoria`. Registrar una devolución nueva no las borra. |
| 2 | **Aceptada.** Al revertir con `por_devolver` las columnas de excedente quedan **intactas** en la fila `revertido`; todos los consumidores (reporte, tarjetas, asistente, estado de cuenta) filtran `estado = 'aplicado'`. |
| 3 | **Aceptada** con desempate `fecInicio` asc → `fecFin` asc → `idArrePdp` asc. Es solo determinismo: el formulario **nombra** el contrato que aporta el excedente antes de confirmar. (D-c del PRD queda resuelto así; Jereff lo verá en el mockup.) |
| 4 | **Aceptada.** Función pura `repartirDeposito()` en el API (Jest) y espejo en la web, **mismas tablas de casos** que las pruebas SQL; la vista previa es solo informativa: el resultado muestra lo que devolvió la BD. Sin 7.º parámetro. |
| 5 | **Aceptada.** Ver la pestaña = clave 20; «Marcar devuelto»/«Deshacer» = clave 26. Contabilidad necesita ambas (la asigna Jereff). |
| 6 | **Misma excepción que el reporte de traspasos:** exportar = clave 20 o 25 (el 26 ya implica poder ver con la 20). Se asienta junto a la excepción de `08 §3`. *(Se confirma con Jereff en la presentación.)* |
| 7 | **Aceptada:** `confirmado: z.literal(true)` en la API; la firma SQL no cambia. |
| 8 | **Aceptada:** «Su depósito ya se aplicó a otro contrato (incluye {E} por devolver al arrendatario).» |
| 9 | **Aceptada:** `detalles.total` = Σ `monto` aplicado; `detalles.excedente` aparte; `cantidadRestante = 0` con excedente; `traspasos[]` lleva `{id, idArrePdpOrigen, monto, excedente}`; `YA_APLICADO` igual. |
| 10 | **Aceptada:** el cambio de «emitido» va en `TraspasosDepositoService.traspasosPorPartida()`. |
| 11 | **Aceptada:** verificación en producción de **solo lectura** + bloques `DO` con `RAISE` de rollback; cero datos demo persistentes. |
| 12 | **Aceptada:** quien solo tiene la 25 ve `EXCEDENTE_DEVUELTO` y el aviso «Pide a Contabilidad que deshaga la devolución»; no se le ofrece el botón. |
| 13 | **Cambio:** el bloqueo de la reversa se llama **`EXCEDENTE_DEVUELTO`** (en lugar de `DEVOLUCION_REGISTRADA`). `DEVOLUCION_YA_REGISTRADA` se queda para el doble registro. Actualiza web, API, pruebas y textos. |
| 14 | **Aceptada:** componente mínimo `Cargando` (animado) para lo nuevo; no se toca lo existente. Coordinar con el que construyó el reporte de traspasos para no duplicarlo. |
| 15 | **Pregunta a Jereff** (P3): ¿devolución en un solo pago (recomendado, la nota cita el folio) o en parcialidades? Se diseña binario. |
| 16 | **Aceptada:** `CHECK (excedente = 0 OR "marcoPagada")` + prueba de que la fila con excedente es la última por `seq` del envío. |

**Cambios que esta tabla impone a otros documentos:** `03-UI-UX` y el mockup (nombre del código de bloqueo y mensajes; columna «Registrado por» del marco 4 → «Devolución registrada por»),
`04-FLUJOS` y `06-PLAN` (códigos y columnas nuevas), `01-PRD` (D-a, D-b, D-c, P3). Se concilian en una pasada final cuando entregue el SQL.

## 12. Hallazgos del gate adversarial y resolución (2026-11-26)

> Tres validadores Opus atacaron el paquete y el SQL de la #3 ronda 1 (informes en `temp/traspaso-excedente/gate/`: `gate-consumidores.md`, `gate-casos.md`, `gate-seguridad.md`). **Veredicto de los tres: aprobable con ajustes.** Ningún ALTA atribuible al SQL de la #3; **un ALTA preexistente de plataforma** (SEG-H1) y otro (CAS-X1) fuera del alcance.
> «Decisión»: lo que dijo Toribio (2026-11-26) salvo donde se marca **(propuesta de Nicanor; confirmar)**. «Reflejo»: dónde quedó en el paquete (`PRD` = `01-PRD.md`, `TRD` = este archivo, `UI` = `03-UI-UX.md`, `FLU` = `04-FLUJOS.md`, `PLAN` = `06-PLAN.md`). Lo que depende de la **ronda 2 del SQL** está marcado y se sincroniza al entregarla.

### 12.1 Informe «consumidores / contratos / permisos» (CON-…)

| Id | Sev. | Hallazgo | Decisión | Reflejo |
|---|---|---|---|---|
| CON-M1 | MEDIA | La casilla P2 solo existe en el cliente: con datos viejos el excedente se registra sin que nadie lo acepte | **El excedente aceptado viaja a la BD:** 7.º parámetro `p_excedente_esperado` (la lógica vive ahí); `round(esperado,2) <> round(calculado,2)` ⇒ `EXCEDENTE_CAMBIO`; API/Zod `excedenteEsperado` (default 0); la web lo manda y ante el 409 rehace la vista previa con `reparto`. Reemplaza la «precomprobación en API» que sugería el gate. | TRD §2.4 (5), §3.2, §3.3, §3.4, §4 · PRD P2, H1.7 · UI §3.1 (8), §4.3 · FLU §1, §1b · PLAN 1.1, 2.2, 2.3, 3.2–3.3 |
| CON-M2 | MEDIA | La «ventana migración → push» no es segura | **Envoltorio de 6 parámetros** (`p_excedente_esperado := 0`; con excedente responde `EXCEDE_DESTINO`): el API/web actuales siguen funcionando; antes del push se verifica `count(*) where excedente > 0 = 0` | TRD §2.4, §8 · PRD §5 (7), H11.6 · PLAN 1.7, 5.3 |
| CON-M3 | MEDIA | La reversa de código no deja las columnas inertes si ya hay excedentes | **La reversa de BD y también la de CÓDIGO sola solo valen con 0 filas con excedente**; con excedentes, código y BD juntos tras revertirlos, o corregir hacia adelante | TRD §8 · PLAN §6 |
| CON-M4 | MEDIA | Reporte #4: columnas nuevas sin definir para filas **revertidas** y totales | «— (revertido)» en filas `revertido` (aunque la BD conserve `por_devolver`); tarjetas suman solo `aplicado` y no suman excedente; columnas a `columnaEnum`, `aplicarFiltros`, Excel/PDF y paridad (`reporte-traspasos.paridad-web.spec.ts`) | TRD §3.6, §5.2, §7.2 · UI §9, marco 8 · PRD H10.5 · PLAN 2.6, 3.5 |
| CON-M5 | MEDIA | La paridad del reparto probaba la copia equivocada (la web no tiene runner) | **`repartirDeposito` en un archivo web puro** (`reparto-deposito.ts`, solo `import type`) probado desde el Jest del API (precedente `reporte-traspasos.paridad-web.spec.ts`); ids con `<` (nunca `localeCompare`); casos de mayúsculas/minúsculas mezcladas; micro-unidades enteras; `traspasado` = aplicado | TRD §4, §5.3, §7.2 · UI §3 · PLAN 3.1 |
| CON-M6 | MEDIA | Contradicciones texto↔mockup que obligarían a PARAR al construir | **El mockup es la fuente visual**; el 03 lo describe. Lo del 03 que el mockup no tenía se **agrega al mockup** (otro Nicanor): pastilla «Aporta el excedente» y columna «Se aplica» (marco 1); filas «Contrato destino» (Marcar devuelto) y «Registró» (Deshacer) y el aviso «La plataforma no mueve dinero: solo registra que el excedente se devolvió.» (marco 5). Marco 4: manda el mockup («Contrato de origen», «Nota de devolución», «Devolución registrada por», «Deshacer devolución», orden inicial por fecha descendente). Brief actualizado por Toribio. | UI (§3–§8 reescritas contra el mockup) · PLAN 0.4 |
| CON-M7 | MEDIA | Sin mockup para los cambios en pantallas existentes | **Marco 8 nuevo** con: columnas «Excedente»/«Devolución» del reporte #4 (incl. «— (revertido)»), cabecera del Estado de cuenta con «Por devolver», los 2 eventos del Historial, texto «Ya traspasado» con excedente y aviso del modal Revertir con el excedente «por devolver» | UI §9, §0 · PLAN 0.4 |
| CON-M8 | MEDIA | La precondición 0.3 (coordinar con #4) no se cumple | **Cumplida:** #4 commiteado (v2.87.0, commit `57fb0d8`; verificado con `git log`). Aviso: quedan cambios ajenos sin commitear en `clientes`, `cxp`, `soporte-admin`, `packages/types` y `.pen` | TRD §9 · PLAN 0.3 |
| CON-B1 | BAJA | Falta `permisos-descripciones.ts` en el inventario | Tarea: descripción de la clave 26 | TRD §4, §5.3 · PLAN 3.6 |
| CON-B2 | BAJA | Plantillas de permisos: `reemplazar_todos=true` borra la 26 en silencio (7 plantillas activas sin ella); empareja por `area` | **Nota para Jereff** (asignar/ajustar plantillas es acción suya); `area` única `Devolucion` | TRD §2.9 · PRD §3 (avisos) · PLAN 1.8 |
| CON-B3 | BAJA | El asistente define el dominio Arrendatarios por `claves: [10,20,…,25,30]`: ¿agregar la 26? | **No se agrega** *(propuesta de Nicanor; confirmar)*: Contabilidad necesita la 20 para llegar a la pantalla, así que el dominio ya se activa; agregar la 26 abriría el asistente a quien tuviera solo la 26 | TRD §5.2 |
| CON-B4 | BAJA | La web ignora `bloqueoTexto` en `YA_TRASPASADO`; «por devolver» es falso si ya se devolvió | La web **usa `bloqueoTexto`** del servidor; dos variantes («por devolver» / «ya devuelto») | TRD §3.4, §4 · UI §4.1, §9 (4), §12 · PRD H10.6 · PLAN 2.2, 3.1 |
| CON-B5 | BAJA | `repartirDeposito().traspasado` sin definir | `traspasado` = **lo aplicado** (la tarjeta «Traspasado (esta operación)»); `seleccionado` = Σ disponibles | TRD §4 · UI §3 · PRD H1.6 |
| CON-B6 | BAJA | La web usa `r4`; hay un depósito real con 5 decimales | **Micro-unidades enteras**, no `r4` | TRD §4 · PLAN 3.1 |
| CON-B7 | BAJA | Orden con `fecFin` nulo | `NULLS LAST` en SQL y en la gemela (hoy 0 casos) | TRD §2.4 (2), §7.2 |
| CON-B8 | BAJA | `invalidarTraspasos` no incluye `arre-rep-traspasos` | Se agrega junto con la clave de la pestaña nueva | TRD §4 · PLAN 3.1 |
| CON-B9 | BAJA | El Historial solo muestra el último ciclo devolver/deshacer | **Se dice** (la historia completa está en `auditoria`; sin pantalla nueva) | PRD H8.4, §7 (6) · UI §9 · TRD §3.3 |
| CON-B10 | BAJA | `PARAMETRO_INVALIDO`/`ACTOR_INVALIDO` reusan textos de traspasar | Textos propios en devolución | TRD §3.4 · UI §7 · PLAN 2.2 |
| CON-B11 | BAJA | Falta la paridad del reporte nuevo | `reporte-excedentes.paridad-web.spec.ts` | TRD §3.6, §7.2 · PLAN 2.6 |
| CON-B12 | BAJA | Sin realtime para marcar/deshacer | Aceptado; anotado | TRD §3.7 |
| CON-B13 | BAJA | Los permisos se cargan al iniciar sesión | Avisar a Jereff: Contabilidad debe volver a entrar tras recibir la 26 | PRD §3 (avisos) · TRD §2.9 · PLAN 1.8 |
| CON-B14 | BAJA | «Sale del contrato más reciente elegido» es engañoso en empates | El contrato se **nombra siempre** (línea del reparto y pastilla «Aporta el excedente»); el rótulo del mockup se conserva | UI §3.1 |
| CON-B15 | BAJA | Mockup con estado imposible (devuelto el 15/12/2026 con hoy = 26/11/2026) | Cosmético: se corrige en el mockup | PLAN 0.4 |

### 12.2 Informe «casos reales, concurrencia y números» (CAS-…)

| Id | Sev. | Hallazgo | Decisión | Reflejo |
|---|---|---|---|---|
| CAS-M1 | MEDIA | R2 solo revisaba el contrato más reciente (caso real del arrendador `4BFRMc0SVdOlqpS`; N4/N5) | **R2 estricta:** `ORIGEN_SOBRANTE` si algún origen `i` cumple `Σ − disp_i ≥ N` (`sobrantes[]` todos; `sobrante` el primero en orden de consumo); el excedente es menor que cualquier origen elegido. Cambian E4, E5, E5c y T8. | TRD §2.4 (3) · PRD §4 (2), H3, tabla de laboratorio · UI §4 · FLU §1 · PLAN 1.1, 1.2 |
| CAS-M2 | MEDIA | Dos depósitos reales inflados generarían $710,000.00 y $168,900.94 «por devolver» | **Pregunta a Jereff (P5):** (a) sin tope + corregir esos 2 datos, o (b) rechazar con `EXCEDENTE_REQUIERE_REVISION` si `excedente > depósito nuevo` (recomendada). **No implementado: se espera su respuesta** | PRD P5 · TRD §2.4 (9) · PLAN G1, 1.1 |
| CAS-M3 | MEDIA | En una cadena el excedente sale de un complemento que nunca se cobró (N8) | **`COMPLEMENTO_SIN_COBRAR`** cuando el origen que cargaría el excedente tiene `recibido > 0` y su propia partida tiene complemento sin cobrar | TRD §2.4 (4), §3.4 · PRD §4 (3), tabla (N8) · UI §4.2 · FLU §1c |
| CAS-M4 | MEDIA | La reversa no tiene la guarda que su encabezado exige | `reversa-3-generada.sql` con bloque `DO` que aborta si hay excedentes aplicados; las filas revertidas con excedente se respaldan antes de borrar columnas (recomendación del gate; confirmar con 05 ronda 2) | TRD §8 · PLAN §6, 1.1 |
| CAS-M5 | MEDIA (API) | Un excedente que la persona nunca vio | Igual que CON-M1: **`p_excedente_esperado` en la BD** (no recalcular en la API; el 7.º parámetro que antes se descartó ahora se adopta con envoltorio, sin `DROP`) | TRD §2.4 (5) · PRD P2 |
| CAS-B1 | BAJA | Fracciones de centavo («por devolver» $0.005) | **Se muestra a 2 decimales; la BD no redondea**; la comparación de `EXCEDENTE_CAMBIO` es a 2 decimales | PRD §4 (9), H4 · TRD §2.4 (5), §4 · UI §1 |
| CAS-B2 | BAJA | Los documentos no coincidían con el SQL (códigos, `detalles`, orden) | **Ya conciliado** en la pasada anterior (`EXCEDENTE_DEVUELTO`, `TRASPASO_REVERTIDO`, `FECHA_INVALIDA`, `sobrante`/`sobrantes`, `CHECK` de fecha ahora sí en la tabla) | TRD §2.2–§2.6 |
| CAS-B3 | BAJA | Empates: 41 grupos y en 3 el orden `C` difiere del orden sin mayúsculas | Comparación binaria (`<`), nunca `localeCompare`; caso de Jest con ids mezclados | TRD §4, §7.2 · PLAN 3.1 |
| CAS-B4 | BAJA | Fila revertida que conserva `por_devolver` | Todo consumidor filtra `estado = 'aplicado'` **con una prueba por consumidor** (suma sin filtrar 400,000 vs filtrada 200,000) | TRD §2.2, §7.2 · PLAN 2.4–2.7 |
| CAS-B5 | BAJA | Corregir otra fila de un envío ya devuelto obliga a deshacer una devolución real | **Procedimiento en la KB** | TRD §2.5 · PRD H9.5 · PLAN 5.1 |
| CAS-B6 | BAJA | El mismo folio se puede usar en dos devoluciones | **No se valida** | PRD §4 (7) · TRD §2.1 |
| CAS-B7 | BAJA | `desaplicar_pago_arrendatario` sobre un destino «pagado por traspaso» | **Tema aparte** (seguridad), fuera de alcance; se menciona en riesgos | TRD §6 · PRD §8 · PLAN §4 |
| CAS-B8 | BAJA | `EXITO` devuelve escala 16 y `YA_APLICADO` escala 8 (mismo valor) | El cliente **no compara la respuesta como texto** | TRD §3.3 |
| CAS-X1 | ALTA preexistente | `desaplicar_pago_arrendatario` y `aplicar_pago_arrendatario` son `SECURITY DEFINER` con EXECUTE para `anon`/`authenticated` | **Tema aparte** (seguridad), **fuera de alcance de la #3**; solo se menciona en riesgos. Migración de seguridad aparte: autoriza Jereff | TRD §6 · PRD §8 · PLAN §4 |

### 12.3 Informe «seguridad e integridad de datos» (SEG-…)

| Id | Sev. | Hallazgo | Decisión | Reflejo |
|---|---|---|---|---|
| SEG-H1 | **ALTA preexistente** (plataforma) | Funciones de SQL arbitrario con EXECUTE para `anon` (`ia_consulta_sql` es DEFINER de `postgres`; también `cdg`, `consulta_dinamica`, `consulta_segura_parametrizada`, `agente_consulta_sql`): con la llave pública se pueden invocar las funciones de dinero con actor **falseado** y saltar el candado D13 (que depende de un GUC) | **Pendiente de decisión de Jereff/Toribio.** El mensaje de decisiones del 2026-11-26 solo menciona `desaplicar_pago` y X1. **Propuesta de Nicanor (confirmar):** tratarlo igual que CAS-X1: **tema de seguridad aparte, no se arregla editando el SQL de la #3**, parada de Jereff (`REVOKE EXECUTE … FROM public, anon, authenticated` en esas funciones tras auditar si alguna sigue en uso; candado D13 que no dependa de un GUC falseable; confirmar que el backend firma el JWT con el `sub` del usuario). Aplicar la #3 suma objetivos de dinero a ese hueco; **no se debe llamar «segura» mientras viva** | TRD §2.7, §6, §9 · PRD §8 · PLAN §4, §5 |
| SEG-M1 | MEDIA | El `CHECK` de «devuelto» no ancla `fecDevolucion >= fecTraspaso` | **`CHECK` en la rama «devuelto»** (ronda 2) | TRD §2.2 (3), §7.1 |
| SEG-M2 | MEDIA | Nada impide dos orígenes con excedente en el mismo envío | **Índice único parcial** `(claveIdempotencia, idArrePdpDestino) WHERE excedente > 0 AND estado = 'aplicado'` (ronda 2) | TRD §2.2 (5), §7.1 · PRD H1.3 |
| SEG-B1 | BAJA | `when others` devuelve `SQLERRM` crudo en `detalles.detalle` | La API **nunca reenvía `detalles` de `ERROR_INTERNO`**; prueba explícita | TRD §3.4, §6, §7.2 |
| SEG-B2 | BAJA | El asistente (`v2_agente_ro`, `BYPASSRLS`) lee folios y actores | **P6** a Jereff (recomendado: intencional) | PRD P6 · TRD §2.7 |

### 12.4 Preguntas abiertas que salen del gate

Para Jereff (en `01-PRD.md` §3.1, cada una con recomendación): **P1** permiso de «Devuelto» · **P2** casilla obligatoria · **P3** un solo pago o parcialidades · **P4** compensación contra adeudos *(pregunta del validador)* · **P5** tope del excedente · **P6** el asistente lee las notas de devolución · **P7** exportar con 20 o 25 · y el hallazgo de la restricción de reversa de la #1 (hueco de lógica de 3 valores; recomendado corregir en esta migración).
Para Toribio: confirmar la propuesta de SEG-H1 (tema de plataforma aparte) y CON-B3 (no agregar la 26 al dominio del asistente).
