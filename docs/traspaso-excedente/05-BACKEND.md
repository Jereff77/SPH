# 05 · Backend — Devolución de excedente del traspaso de depósito (migración #3)

> **Estado:** SQL escrito y **probado en laboratorio** (Postgres 15 desechable), ya con las decisiones tras el **gate adversarial** (2 validadores Opus). **No aplicado en producción**; se aplica solo con la autorización de Jereff del SQL exacto (huella en §0).
> Extiende `docs/traspaso-deposito/05-BACKEND.md` (§9 resume la #2). Reglas de negocio R1–R7: `00-brief-conceptual.md`.

## 0. El SQL y su huella

| | |
|---|---|
| Archivo | `temp/traspaso-deposito/migracion-3/2026-11-26-traspaso-deposito-3-excedente.sql` (902 líneas, **LF**) |
| sha256 | `996077da53f20f0122f8b7e9421e7513ac1d5d110d1906edee4365861b0a8f82` |
| Informe de pruebas | `temp/traspaso-deposito/migracion-3/resultados.md` |
| Reversa probada | `temp/traspaso-deposito/migracion-3/reversa-3-generada.sql` (con guarda; ver §7) |
| Se copiará a | `base-conocimiento/migraciones/2026-11-26-traspaso-deposito-3-excedente.sql` al aplicarse (con la línea de «APLICADA» en el encabezado, como la #2) |
| Formato | prólogo `set local lock_timeout='3s'; set local statement_timeout='30s'`, sin `begin/commit`, verificación (solo lectura) y reversa comentadas |

Verificado contra producción (solo SELECT, 2026-11-26): la tabla `arre_traspasos_deposito` tiene **0 filas**; PostgreSQL 15.14; `fn_auditoria` audita las columnas nuevas sin tocar el trigger; **no hay vistas, políticas ni cron** que lean la tabla (solo las funciones del traspaso y el candado D13).

## 1. Qué cambia, en una frase

La tabla de traspasos gana **9 columnas**, **4 restricciones** y **1 índice único parcial**; **la función `arre_traspaso_candidatos` y `arre_revertir_traspaso` se reemplazan**; **`arre_traspasar_deposito` pasa a tener 7 parámetros** (la de 6 queda como envoltura de compatibilidad); y hay **2 funciones nuevas** (registrar y deshacer la devolución del excedente). **No cambian** el candado D13, el pago atómico ni ningún dato existente.

## 2. La tabla `arre_traspasos_deposito`

Columnas nuevas (la tabla está vacía en producción: agregarlas es solo metadatos):

| Columna | Para qué |
|---|---|
| `excedente numeric(15,8) not null default 0` | lo que sobra de **esa fila** y queda por devolver (solo la fila del contrato más reciente) |
| `estadoExcedente text` | `NULL` sin excedente; `'por_devolver'` o `'devuelto'` |
| `fecDevolucion date`, `notaDevolucion text`, `devueltoPor uuid → catUsers`, `fecRegDevolucion timestamptz` | la constancia de la devolución (fecha, folio/nota, quién, cuándo se registró) |
| `motivoDeshacerDevolucion text`, `deshechaPor uuid → catUsers`, `fecDeshacerDevolucion timestamptz` | rastro del **último** «deshacer» (la historia completa queda en `auditoria`) |

Restricciones (todas probadas con UPDATE/INSERT directos que las violan):

- `arre_traspasos_excedente_nonneg`: `excedente >= 0`.
- `arre_traspasos_excedente_marco`: `excedente = 0 OR marcoPagada` — la fila con excedente es la que deja el destino en 0 y, por R1, la del contrato más reciente (en cada envío, la **última por `seq`**).
- `arre_traspasos_excedente_estado`: sin excedente → todo NULL; `por_devolver` → sin datos de devolución (en fila aplicada **o** revertida); `devuelto` → solo en fila aplicada, con **`fecDevolucion >= fecTraspaso`**, nota de 10–400, actor y hora.
- `arre_traspasos_excedente_deshacer`: el rastro del deshacer son las 3 columnas juntas (motivo 5–400, quién, cuándo) o ninguna, y solo con excedente.
- Índice único parcial `arre_traspasos_un_excedente_por_envio_uk` sobre `(claveIdempotencia, idArrePdpDestino) WHERE excedente > 0 AND estado = 'aplicado'`: **a lo sumo una fila con excedente por envío**.

**Fila revertida con excedente:** al revertir un traspaso con `por_devolver`, las columnas de excedente quedan **intactas** en la fila `revertido` (no hay 4.º estado). **Todo consumidor debe filtrar `estado = 'aplicado'`** (reportes, tarjetas, exportaciones, asistente de soporte).

## 3. Función por función

Todas: `SECURITY INVOKER`, `search_path = public, pg_temp`, `lock_timeout = 3s`, actor = `auth.uid()` (`SIN_ACTOR` / `ACTOR_INVALIDO` si falta o no tiene ficha en `catUsers`), errores con `errcode 'SPH01'`, respuesta `{exito, codigo, mensaje, detalles}`, `lock_not_available`/`deadlock_detected` → `OCUPADO`, cualquier otra falla → `ERROR_INTERNO`. `REVOKE` a `public/anon/authenticated`; `EXECUTE` solo `service_role` (en **todas** las firmas).

### 3.1 `arre_traspaso_candidatos` (solo lectura) — misma firma y columnas de salida
Único cambio: `emitido` = Σ(`monto` + `excedente`) de las filas aplicadas. Con eso el contrato que aportó un excedente queda con `disponible = 0` y bloqueo `YA_TRASPASADO`. `recibido` sigue siendo Σ `monto` (el excedente nunca entró al destino), así que en una cadena el destino que recibió su depósito completo puede emitirlo después.

### 3.2 `arre_traspasar_deposito` — firma de **7 parámetros** (la lógica real)
`(p_id_destino, p_origenes, p_fec_traspaso, p_nota, p_confirmado, p_clave_idempotencia, p_excedente_esperado numeric)`. `p_excedente_esperado` es el excedente que la persona **vio** en pantalla (0 si no había); `NULL` o negativo → `PARAMETRO_INVALIDO`.

Orden de los controles (todo **antes** de escribir nada):

1. **R1 — orden de consumo:** los orígenes elegidos se ordenan del más antiguo al más reciente por `fecInicio`, luego `fecFin`, luego `idArrePdp` (comparación binaria, `collate "C"`, igual que el `<` de cadenas de JS). El orden del arreglo recibido da igual.
2. **Excedente esperado = calculado (M5):** el excedente calculado es `max(Σ disponible − cantidad del destino, 0)`. Si `round(p_excedente_esperado, 2) <> round(calculado, 2)` → `exito=false`, **`EXCEDENTE_CAMBIO`** con `detalles {excedenteEsperado, excedenteCalculado, reparto:[{idArrePdpOrigen, monto, excedente}], total, cantidadDestino}`. Se compara **a centavos** (24,005.787 ↔ 24005.79); la BD guarda el excedente exacto.
3. **R2 estricta (conjunto mínimo):** si existe algún origen `i` con `Σ − disponible_i ≥ N` (N = cantidad del destino), ese origen no hace falta → **`ORIGEN_SOBRANTE`** con `detalles {sobrante, sobrantes[], total, cantidadDestino}`: `sobrantes[]` = todos los que cumplen; `sobrante` = el primero en el orden de consumo. Caso real de producción: [80,197.45 que cuadra solo + 40,197.45] contra 80,197.45 → se rechaza nombrando el de 40,197.45. Así el excedente siempre es **menor que cualquier depósito elegido**.
4. **`COMPLEMENTO_SIN_COBRAR` (cadena, M3):** si el origen que cargaría el excedente (el último en el orden) **recibió** un traspaso (`recibido > 0`) y su propia partida aún tiene complemento por cobrar (`cantidad > 0`, sin `fecPago`, sin `arre_pagos` aplicado) → rechaza: el excedente saldría de dinero que nunca se cobró. `detalles {idArrePdp}`; mensaje: «El contrato X recibió un traspaso y su complemento todavía no está cobrado. Cóbralo con Aplicar pago antes de traspasar su excedente.» Sin excedente la regla no aplica (conducta de la #2).
5. **Aplicar (R3):** cada origen aporta su disponible completo salvo el último necesario, que aporta solo lo que falta; lo que sobra es su `excedente` (`por_devolver`, `monto = disponible − excedente`, `marcoPagada = true`). Con excedente el destino termina en 0 y se marca pagado por traspaso. Sin `arre_pagos`.
6. **Punto reservado (pendiente de Jereff, NO activo):** el SQL deja comentado, en un solo lugar entre los controles y la escritura, el sitio donde iría un tope del excedente con código `EXCEDENTE_REQUIERE_REVISION`.

`EXCEDE_DESTINO` **no existe** en esta firma. Se conservan: idempotencia por clave (`YA_APLICADO`; va **antes** de comparar el esperado), `CLAVE_REVERTIDA`, `ACTOR_INVALIDO`, validaciones de nota/fecha/moneda/constM2, el bloqueo determinista de partidas y el bypass del candado D13 (`set_config('sph.traspaso_fn', 'on'/'off', true)`).

**Respuesta** (`EXITO` y `YA_APLICADO`, misma forma): `detalles = {idDestino, total (Σ monto aplicado, sin el excedente), excedente (Σ excedente; 0 si no hay), cantidadRestante (pm2 final del destino; 0 con excedente), pagadaPorTraspaso, traspasos:[{id, idArrePdpOrigen, monto, excedente}]}`. En `YA_APLICADO`, `cantidadRestante` es el pm2 al terminar el envío original.

### 3.3 `arre_traspasar_deposito` — firma **vieja de 6 parámetros** = envoltura de compatibilidad
El API/web actuales (que no conocen el excedente) siguen funcionando contra la BD nueva **aunque la migración se aplique antes del push**. La envoltura llama a la de 7 con esperado `0`:
- sin excedente: igual que hoy (la respuesta solo gana claves nuevas, p. ej. `excedente: 0`);
- si el reparto trae excedente `> 0` (incluida una fracción de centavo que la comparación a centavos dejaría pasar): **deshace** lo que la de 7 hubiera escrito y responde **`EXCEDE_DESTINO`** con `{total, cantidadDestino}`, exactamente el código y la conducta de la #2 (las suites antiguas, incluida p02 T8/T8c, pasan **sin cambios**);
- todo lo demás (`YA_APLICADO`, `ORIGEN_BLOQUEADO`, `DESTINO_PAGADO`, errores de parámetros y de actor) pasa tal cual.

### 3.4 `arre_revertir_traspaso` (misma firma)
- Nuevo bloqueo **`EXCEDENTE_DEVUELTO`** («El excedente de este traspaso ya se devolvió: primero deshaz la devolución.») si `estadoExcedente = 'devuelto'`; se evalúa bajo candado (relee la fila, así ve una devolución recién registrada). Distinto de `DEVOLUCION_YA_REGISTRADA` (doble registro).
- Con `por_devolver` revierte como siempre (`pm2 += monto`; el excedente nunca bajó el destino), el origen recupera su disponible completo y la fila revertida conserva sus columnas de excedente. La respuesta agrega `detalles.excedente`.
- Todas las reglas de D8 siguen igual.

### 3.5 `arre_registrar_devolucion_excedente(p_id_traspaso uuid, p_fec_devolucion date, p_nota text)` — nueva
Bloquea la fila (`FOR UPDATE`) y pasa de `por_devolver` a `devuelto`, guardando fecha, nota (recortada), `devueltoPor = auth.uid()` y la hora. Idempotencia **por estado**. Errores: `SIN_ACTOR`, `ACTOR_INVALIDO`, `PARAMETRO_INVALIDO` (id nulo), `TRASPASO_NO_ENCONTRADO`, `TRASPASO_REVERTIDO`, `SIN_EXCEDENTE`, `DEVOLUCION_YA_REGISTRADA`, `FECHA_INVALIDA` (nula, futura —hora de México— o anterior a `fecTraspaso`), `NOTA_INVALIDA` (10–400), `OCUPADO`. No pide `confirmado` (lo exige la API con Zod). **No escribe `arrePdpDetalle`** (el candado D13 no interviene). No borra el rastro del último deshacer.

### 3.6 `arre_deshacer_devolucion_excedente(p_id_traspaso uuid, p_motivo text)` — nueva
De `devuelto` regresa a `por_devolver`, limpia fecha/nota/actor/hora de la devolución y guarda `motivoDeshacerDevolucion` (5–400), `deshechaPor` y `fecDeshacerDevolucion`. Errores: los comunes + `TRASPASO_NO_ENCONTRADO`, `TRASPASO_REVERTIDO`, `SIN_EXCEDENTE`, `DEVOLUCION_NO_REGISTRADA`, `MOTIVO_INVALIDO`, `OCUPADO`. Tampoco escribe `arrePdpDetalle`.

## 4. Seguridad y concurrencia (lo probado)

- **Permisos por clave** (20 ver, 25 traspasar, la nueva clave para marcar/deshacer devolución) viven **solo en la API**; el SQL no los conoce. `anon` y `authenticated` reciben `42501` al invocar cualquiera de las 6 firmas; `service_role` sí.
- **Candado D13 sin cambio** (md5 idéntico a producción): sigue protegiendo el destino y el origen con excedente; `arre_aplicar_pago_atomico` responde `DEPOSITO_TRASPASADO`.
- **Auditoría:** cada cambio de estado deja un UPDATE en `auditoria` con la transición, el actor del JWT y el registro anterior.
- **Concurrencia real con 2 sesiones** (psql en paralelo; 52 comprobaciones): dos traspasar al mismo destino (uno gana; el otro `DESTINO_PAGADO` o, con orígenes distintos, genera solo el excedente restante; **nunca doble excedente ni destino negativo**), mismo origen a dos destinos (`ORIGEN_BLOQUEADO`), bloqueos cruzados sin deadlock, **dos formularios con el mismo esperado y el segundo ya obsoleto → `EXCEDENTE_CAMBIO`** (y `EXCEDE_DESTINO` si el segundo es un cliente de 6 parámetros), dos «registrar» (uno gana, el otro `DEVOLUCION_YA_REGISTRADA`), registrar contra revertir en ambos órdenes, registrar contra deshacer, y `OCUPADO` a los 3 s.
- **Fuera de alcance de la #3 (reportado por el gate; decide Jereff aparte):** funciones de «SQL dinámico» (`ia_consulta_sql` y afines) y `desaplicar_pago_arrendatario`/`aplicar_pago_arrendatario` con `EXECUTE` para `anon`/`authenticated` en producción. No las causa ni las arregla la #3, pero son una puerta alternativa a las funciones de dinero con actor falseable; conviene un `REVOKE` en una migración de seguridad aparte.

## 5. Lo que la API/web deben ajustar (no es SQL; no se tocó)

1. **Enviar `p_excedente_esperado`** = el excedente que la pantalla mostró (a 2 decimales; 0 si no hay) y mapear los códigos nuevos: `EXCEDENTE_CAMBIO` (volver a mostrar `detalles.reparto`), `COMPLEMENTO_SIN_COBRAR` (`detalles.idArrePdp`), `ORIGEN_SOBRANTE` (`sobrante`, `sobrantes[]`), `EXCEDENTE_DEVUELTO`, `DEVOLUCION_YA_REGISTRADA`, `DEVOLUCION_NO_REGISTRADA`, `SIN_EXCEDENTE`, `TRASPASO_REVERTIDO`. Mientras no se despliegue, la firma de 6 seguirá respondiendo `EXCEDE_DESTINO`.
2. **`emitido` = `monto + excedente`** en `deposito.util.ts` (`TraspasoRow`, `sumarTraspasos`), `traspasos-deposito.service.ts` (columnas del `select`, `normalizar`, `traspasosPorPartida()` → `CobranzaService.pagos()`, `resumen`, mapeo de `traspasar`), `reportes-arre.service.ts` (estado de cuenta), `historial-plan.service.ts` (eventos de devolución/deshacer) y `soporte/consultas.service.ts` (prompt del asistente), más los tipos de `apps/web`. **Filtrar siempre `estado='aplicado'`.**
3. La vista previa del reparto debe ordenar igual que el SQL (`fecInicio`, `fecFin`, `idArrePdp` con comparación **binaria**, nunca `localeCompare`; en producción hay ids heredados que mezclan mayúsculas y minúsculas).
4. No reenviar `detalles` cuando `codigo = 'ERROR_INTERNO'` (trae el mensaje interno solo para el log).

### Notas que no cambian el SQL (decididas)
- **Fracciones de centavo:** el excedente se muestra a 2 decimales y **la BD no redondea lo que guarda**. Un depósito de 3 decimales contra un destino de 2 puede dejar, p. ej., 0.005 «por devolver»: el cliente nuevo con esperado 0.00 lo acepta (comparación a centavos); la envoltura de 6 parámetros nunca crea excedente, ni siquiera de una fracción.
- **Empate de orden:** `collate "C"` (ver §3.2).
- **Folio repetido:** el mismo folio puede usarse en dos devoluciones distintas; no se valida (aviso, en su caso, en la API).
- **Fila revertida:** conserva `por_devolver`; los consumidores filtran `estado='aplicado'`.
- **Tope del excedente (pendiente de Jereff):** sin activar; ver §3.2, punto 6.

## 6. Resultado de las pruebas de laboratorio

Todo se re-corrió completo en BDs nuevas tras incorporar las decisiones del gate.

| Bloque | Resultado |
|---|---|
| Regresión: suites existentes (p01–p15c) | **395 ✔** (= las 394 de la #2 + 1 prueba nueva de la envoltura); las mismas 8 ✘ ya viejas (p04 ×5, p05 `relacl exacta`, p09-sucesor ×2). **p02 (incluidos T8/T8c, `EXCEDE_DESTINO`) pasa sin cambios** por la firma de 6. Cambian solo 2 expectativas de catálogo de p05 (12 comentarios; 4 FK de actor) y p14 (dos firmas de traspasar) |
| Regresión: concurrencia previa (C1a–C10) | **72 ✔ / 0 ✘** |
| Nuevas: traspasar con excedente (p20) | 70 ✔ |
| Nuevas: devolución y reversa (p21) | 51 ✔ |
| Nuevas: seguridad, CHECKs, índice, 6 firmas (p22) | 48 ✔ |
| Nuevas: gate — R2 estricta, `COMPLEMENTO_SIN_COBRAR`, 7.º parámetro y envoltura (p23) | 52 ✔ |
| Nuevas: concurrencia real con 2 sesiones (13 casos) | 52 ✔ |
| Nuevas: aplicar la #3 sobre BD con filas, `lock_timeout`, re-aplicar, reversa con y sin guarda (U1–U5) | 23 ✔ |
| **Total nuevo** | **296 ✔, 0 ✘** |

md5(prosrc) en el laboratorio (texto LF): `arre_traspaso_candidatos` `4d832e2c72a7a992f5eee21939d88d68` · `arre_traspasar_deposito` (6, envoltura) `b987387cfe6cebac6774da6ba7efb7e6` · `arre_traspasar_deposito` (7) `d5cbba0b378ce3395a5994bceec1ed66` · `arre_revertir_traspaso` `9d36b650032c2b04633c213f86a0d048` · `arre_registrar_devolucion_excedente` `6e91fe3707f23cb657fe4978c2475436` · `arre_deshacer_devolucion_excedente` `91cc06f1cf097ddfd2a5a563226cf608`; `arre_aplicar_pago_atomico` y el candado D13 **sin cambio**. Detalle, tablas y dudas: `temp/traspaso-deposito/migracion-3/resultados.md`.

## 7. Orden de despliegue, verificación y reversa

1. Autorización de Jereff del SQL exacto (huella de §0). 2. Aplicar la migración (primero; antes del push: la envoltura mantiene vivo al API actual). 3. Verificación posterior **solo de lectura** (bloque al final del SQL): 9 columnas, 4 restricciones, el índice, md5 de las funciones (deben ser los del informe), ACL `{postgres=X/postgres,service_role=X/postgres}` en las **6** firmas, `has_function_privilege` false/false/true, y `arre_aplicar_pago_atomico` y el candado sin cambio; opcional el «humo» con `rollback`. 4. Push del código de la API/web (paso aparte y explícito).

**Reversa** (`reversa-3-generada.sql`, una sola transacción): su **primera sentencia aborta** (`RAISE EXCEPTION 'REVERSA_BLOQUEADA…'`) si existe alguna fila con `excedente > 0 AND estado = 'aplicado'` — con un excedente vivo, reinstalar las funciones de la #2 lo volvería a ofrecer como depósito disponible (dinero contado dos veces); en ese caso **no cambia nada**. Sin esas filas: elimina la firma de 7, las 2 funciones nuevas, el índice, las restricciones y las columnas, y reinstala las funciones de la #2/#1 con el cuerpo **exacto de producción** (md5 idénticos). Las filas **revertidas** con excedente pierden sus columnas (su historia queda en `auditoria`).
