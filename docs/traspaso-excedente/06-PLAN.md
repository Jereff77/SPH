# 06 — Plan de construcción: Devolución de excedente del traspaso de depósito (pendiente 9)

> Anclado a `00-brief-conceptual.md` (su bloque «ACTUALIZACIÓN» manda), `01-PRD`, `02-TRD` (§11 y §12 mandan), `03-UI-UX`, `04-FLUJOS` y `05-BACKEND`. Rutas relativas a `version2/`. **Nada de esto se ejecuta** hasta cumplir las puertas del §1.
> Estado: **BORRADOR para el gate (2026-11-26), con las decisiones tras el gate adversarial de 3 Opus** (§12 del TRD). Riesgo: **alto** (dinero + migración + funciones de producción).
> Modelos (regla «el más barato que cumpla»): **Nicanor (Sonnet)** implementa con encargo cerrado; **Opus** hace los gates y el validador final (seguridad/dinero/migraciones); **Toribio** decide, integra y verifica.

## 0. El SQL de la #3 (la huella que se autorizará)

**Ronda 1 (probada, ya entregada):**

| | |
|---|---|
| Archivo (laboratorio) | `temp/traspaso-deposito/migracion-3/2026-11-26-traspaso-deposito-3-excedente.sql` (786 líneas, **solo LF**) |
| **sha256 (ronda 1)** | `a9bce4c64a147761b7ebcfd27bc38f3dab97b45cd794fdeb1ad7edf11cd7bf4f` |
| Informe del laboratorio | `temp/traspaso-deposito/migracion-3/resultados.md` — **224 ✔ nuevas, 0 ✘**; regresión **394 ✔** con las mismas **8 fallas viejas conocidas de la #2** |
| md5 de las 5 funciones (ronda 1, LF) | `arre_traspaso_candidatos` `4d832e2c72a7a992f5eee21939d88d68` · `arre_traspasar_deposito` `914f4e1e7a4a5bcc0d1112400a093cd6` · `arre_revertir_traspaso` `9d36b650032c2b04633c213f86a0d048` · `arre_registrar_devolucion_excedente` `6e91fe3707f23cb657fe4978c2475436` · `arre_deshacer_devolucion_excedente` `91cc06f1cf097ddfd2a5a563226cf608` |
| Sin cambio (deben seguir iguales) | `arre_aplicar_pago_atomico` `000ea034fb90deb82d3894ff86761303` · `arre_guardia_deposito_traspasado` `0661a4964962de382ea886b484a07bde` |
| Hoy en producción (antes) | candidatos `2bb9bd1fe4fa566d45fe48331722a521` · traspasar `9816d370819b616b45dddc4352c10806` · revertir `82334a63c68b34c95a59852c1cf187b8` |

**Ronda 2 (la implementa otro Nicanor; *no existe aún*): su sha256 y sus md5 sustituyen a los de la ronda 1 y se anotan aquí al entregarla.** Cambios respecto de la ronda 1 (decisiones de Toribio tras el gate): **R2 estricta**; **`COMPLEMENTO_SIN_COBRAR`**; **`arre_traspasar_deposito` con 7.º parámetro `p_excedente_esperado`** y la firma de 6 como **envoltorio** (responde `EXCEDE_DESTINO` si habría excedente) → `EXCEDENTE_CAMBIO`; `CHECK fecDevolucion >= fecTraspaso`; **índice único parcial** «una fila con excedente por envío»; **reversa con guarda**. Sin implementar (esperan a Jereff): **P5** (tope; `EXCEDENTE_REQUIERE_REVISION`) y la corrección del `CHECK` de reversa de la #1.

⚠️ El md5 depende de aplicar el texto con **LF**; verificar al final con la tabla. La migración **no es idempotente a propósito** (`ADD COLUMN` sin `IF NOT EXISTS`): re-aplicarla falla completa y no cambia nada. Con la sobrecarga de `arre_traspasar_deposito`, las huellas se identifican por `pg_get_function_identity_arguments`.

## 1. Puertas previas (en orden; ninguna se salta)

| # | Puerta | Quién | Estado |
|---|---|---|---|
| G1 | **Visto bueno de Jereff al texto (`00`–`06`) y al mockup** (`excedente-traspaso.skydraw.json`, marcos 1–8, con las adiciones del `03` §14) — un plan escrito aprobado **no** autoriza construir si el visual sigue pendiente. Incluye las **7 preguntas** del PRD §3.1: **P1** (permiso de «Devuelto»; recomendación: clave 26), **P2** (casilla obligatoria; sí), **P3** (un solo pago; sí), **P4** (¿el excedente se compensa contra adeudos?), **P5** (**tope** del excedente; recomendación: rechazar si excedente > depósito nuevo), **P6** (el asistente lee las notas; sí), **P7** (exportar con 20 o 25; sí) y el hallazgo de la restricción de reversa de la #1 (corregir; sí). | Jereff | ⚪ |
| G2 | **Objeciones de redacción** (16): resueltas por Toribio (`02-TRD.md` §11 ✅). **Hallazgos del gate** (3 informes, `02-TRD.md` §12) incorporados al paquete ✅; falta que Toribio confirme **SEG-H1** (riesgo de plataforma, tema aparte) y **CON-B3** (no agregar la 26 al asistente). | Toribio | ✅ / ⚪ |
| G3 | **SQL final + `05-BACKEND.md`**: ronda 1 ✅ entregada; **ronda 2 (+ tope si P5 = b)** otro Nicanor ⚪ en curso. | Nicanor | 🟡 |
| G4 | **SQL probado en Postgres desechable** (Docker, esquema real + datos sintéticos + concurrencia con 2 sesiones, aplicación sobre una BD con filas, reversa con guarda y md5 idéntico a producción). Ronda 1 ✅ (**224 ✔ / 0 ✘**; regresión 394 ✔). **Ronda 2: se repite completa** con los casos nuevos del TRD §7.1. | Nicanor | ⚪ (ronda 2) |
| G5 | **Gate adversarial de varios Opus** (3 lentes). Sobre el paquete y la ronda 1: ✅ hecho (aprobable con ajustes; sin ALTA atribuible a la #3; ALTA preexistente de plataforma fuera de alcance). **Sobre el SQL exacto de la ronda 2** (mismo sha256): ⚪ → `07-VERIFICACION-ADVERSARIAL.md`. Hallazgo ALTA = no se construye/aplica. | Opus ×3 | ✅ / ⚪ |
| G6 | **Autorización explícita de Jereff con el SQL exacto** (se le entrega el sha256 vigente; vale solo para ese archivo). El `INSERT` de la clave 26 en `segModulos` y el reparto del permiso son **acciones aparte**, con su propia autorización. | Jereff | ⚪ |
| G7 | **Validador final Opus** (código api + web contra el paquete aprobado) antes del commit. | Opus | ⚪ |
| G8 | **Push**: paso aparte, explícito, nunca automático (redespliega api + web). **La migración se aplica y verifica ANTES del push, y justo antes se comprueba `count(*) where excedente > 0 = 0`.** | Jereff | ⚪ |

⛔ Si al construir hace falta apartarse de lo aprobado (texto o visual), **se PARA y se pregunta**; no se decide en el código.
⚠️ **Se presenta a Jereff junto con el SQL, sin ser puerta de esta mejora:** el gate halló funciones de SQL arbitrario y de «desaplicar pago» abiertas a la llave pública (ALTA preexistente, `02-TRD.md` §6/§12: SEG-H1, CAS-X1). Aplicar la #3 **suma objetivos** de dinero a ese hueco; su cierre es una **migración de seguridad aparte** que autoriza Jereff.

## 2. Olas y tareas

> Dependencias: `→` «necesita». La **Ola 1** (BD) y la **Ola 2** (API) pueden construirse en paralelo porque la API trabaja contra el contrato del TRD con Supabase simulado (`supabase-falso.testing-spec.ts`); pero **nada de API/web se despliega** antes de la verificación posterior de la BD (1.7).

### Ola 0 — Preparación (Toribio)

| ID | Tarea | Criterio de aceptación |
|---|---|---|
| 0.1 | Presentar el paquete a Jereff: texto + mockup + las 7 preguntas y el hallazgo (G1); registrar sus decisiones. | Decisiones escritas; la de P1 fija la constante `PERMISO_DEVOLUCION_EXCEDENTE`; la de P5 decide si el SQL lleva el tope. |
| 0.2 | Reservar versión en `.sessions/version-en-curso.md` (máximo de todas las fuentes: archivo de versión, CHANGELOG, `version-en-curso.md`; hoy lo último es **v2.87.0**); declarar el plan en Skywrap (`docs/traspaso-excedente/plan.json` + `avance plan`) y abrir el cronómetro en `temp/traspaso-excedente/` con `Get-Date`. | Número reservado; plan visible en `http://127.0.0.1:5610`. |
| 0.3 | **Coordinación con el pendiente 4 — CUMPLIDA.** #4 está **commiteado** (v2.87.0, commit `57fb0d8`, 2026-11-26; verificado con `git log`): `reporte-traspasos.*`, `TraspasosDepositoReporteTab.tsx`, `traspasos-reporte.util.ts`, `Cargando.tsx`, `reporte-traspasos.paridad-web.spec.ts`. ⚠️ Siguen **sin commitear y ajenos a esta obra**: `clientes`, `cxp`, `soporte-admin`, `packages/types/src/database.types.ts` y `.pen` varios → commit **selectivo**, nunca `git add .`. | `git status` sin cambios propios de #4; el commit de esta obra solo lleva sus archivos. |
| 0.4 | **Actualizar el mockup** (otro Nicanor), según `03-UI-UX.md` §14: **marco 8 nuevo**; en el marco 1 columna «Se aplica» y pastilla «Aporta el excedente»; en el marco 2 la nota de R2 estricta, el nombre «Nave 15 · periodo» (no `PDP-…`) y las variantes `COMPLEMENTO_SIN_COBRAR` / `EXCEDENTE_CAMBIO`; en el marco 5 «Contrato destino» (Marcar devuelto), «Registró» (Deshacer) y el aviso «La plataforma no mueve dinero: solo registra que el excedente se devolvió.»; fechas de ejemplo ≤ hoy. | El visual describe lo mismo que el 03 y Jereff lo aprueba (G1). |
| 0.5 | Gate adversarial sobre el SQL exacto de la ronda 2 (G5) y lectura de sus hallazgos; correcciones al paquete. | Informe sin ALTA abierta. |

### Ola 1 — BD (no muta producción hasta G6)

| ID | Tarea | Quién | Necesita | Criterio de aceptación |
|---|---|---|---|---|
| 1.1 | **SQL ronda 2 y `05-BACKEND.md`** (otro Nicanor): R2 estricta; `COMPLEMENTO_SIN_COBRAR`; 7.º parámetro y envoltorio; `EXCEDENTE_CAMBIO`; `CHECK` de fecha en la rama «devuelto»; índice único parcial; reversa con guarda `DO`; (+ tope si P5 = b; + `CHECK` de reversa corregido si Jereff dice sí). Sincronizar el TRD/UI/FLU con su forma exacta (nombres de `detalles`, orden de validaciones, huellas). | Otro Nicanor / Nicanor | G1 | Cumple `02-TRD.md` §2; sha256 y md5 anotados en el §0. |
| 1.2 | Ensayo en desechable: **ronda 1 + casos nuevos** (TRD §7.1: R2 estricta N4/N5 y E4/E5/E5c/T8 nuevos; N8; `EXCEDENTE_CAMBIO`; envoltorio; `CHECK`; índice; reversa con y sin filas; ids mixtos; A1–A3; fracciones de centavo) y concurrencia. | Nicanor | 1.1 | Todo verde; informe en `temp/traspaso-excedente/`; el SQL probado es **idéntico** (sha256) al que se autorizará. |
| 1.3 | Validador Opus del SQL exacto (G5). | Opus | 1.2 | Sin hallazgo ALTA. |
| 1.4 | Preparar `base-conocimiento/migraciones/2026-11-26-traspaso-deposito-3-excedente.sql` (nombre/fecha ajustables) **solo al aplicarse**, con la línea de «APLICADA» y su huella. | Nicanor | 1.3 | sha256 del texto aplicado = el autorizado. |
| 1.5 | **Autorización de Jereff** del SQL exacto (G6): se le muestra el sha256, el resumen de `05-BACKEND.md` §1 y el aviso de seguridad de plataforma (§1). | Jereff | 1.3 | Visto bueno por escrito en la sesión. |
| 1.6 | Aplicar la migración **dentro de una transacción** (el prólogo usa `set local`), con **LF**. Si la tabla cambió desde el ensayo (ya no tiene 0 filas) o algo la bloquea, aborta en 3 s sin dejar nada a medias. | Toribio | 1.5 | Sin errores; tabla en **0 filas**. |
| 1.7 | **Verificación posterior** (solo lectura; bloque del final del SQL): 9 columnas (`excedente numeric(15,8) not null default 0`), restricciones validadas, 2 FK nuevas, índice único parcial, **md5 de las funciones = tabla del §0** (las 2 sin cambio **idénticas**; ambas firmas de `arre_traspasar_deposito`), ACL `{postgres=X/postgres,service_role=X/postgres}`, `has_function_privilege` false/false/true, `has_column_privilege('v2_agente_ro', …, 'excedente', 'select')`, trigger `trg_arre_guardia_deposito` presente, conteos de `movbancarios` y `arre_pagos` intactos; **`select count(*) from arre_traspasos_deposito where excedente > 0` = 0** (también se repite justo antes del push); opcional el «humo» en `begin … rollback`. | Toribio | 1.6 | Todo coincide con el TRD §2.8 y el §0. |
| 1.8 | *(Si P1 = A; **autorización aparte**)* `INSERT` de la clave 26 en `segModulos` (módulo «Arrendatarios», sección «Planes de Renta», área `Devolucion`); **Jereff reparte** el permiso (20 + 26) a Contabilidad. **Avisos para Jereff:** (a) `seg_aplicar_plantilla_a_usuario(…, reemplazar_todos = true)` **borra la 26 en silencio** (7 plantillas activas sin ella; empareja por `area`): asignar o ajustar plantillas es acción suya; (b) Contabilidad debe **volver a iniciar sesión** (los permisos se cargan al entrar). | Toribio / Jereff | 1.7 | `select clave from "segModulos" where clave = 26` devuelve 1 fila; usuarios asignados por Jereff. |

### Ola 2 — API (`apps/api/src/modules/arrendatarios/`)

| ID | Tarea | Archivos | Necesita | Criterio de aceptación |
|---|---|---|---|---|
| 2.1 | `TraspasoRow` con las 9 columnas; `sumarTraspasos` (suma `monto + excedente` en `emitido`; devuelve `emitidoAplicado`, `excedentePorDevolver`, `excedenteDevuelto`; solo filas `aplicado`); `calcularDeposito` sin cambio de firma. *(`repartirDeposito` ya **no** vive aquí: es el archivo web puro de 3.1.)* | `deposito.util.ts` + spec | G1 | Casos A y B del PRD; con 0 excedente los resultados son idénticos a hoy. |
| 2.2 | `COLS_TRASPASO`/`normalizar`; `traspasosPorPartida` (`emitido` = monto + excedente; `recibido` = monto); `estadoPlan`/DTO; `intentarTraspaso` (pasa `p_excedente_esperado`; `YA_APLICADO` usa los `detalles` de la BD; **nunca reenvía `detalles` de `ERROR_INTERNO`**); `respuestaDeCodigo` (`ORIGEN_SOBRANTE` con `sobrante`/`sobrantes`, `COMPLEMENTO_SIN_COBRAR`, `EXCEDENTE_CAMBIO` con cuerpo numérico, `EXCEDENTE_DEVUELTO`; **`EXCEDE_DESTINO` se conserva**); `rechazo` asíncrono; **`registrarDevolucion`/`deshacerDevolucion`** (RPC con `comoActor`, mapa de errores propio con `TRASPASO_REVERTIDO`/`FECHA_INVALIDA`/`NOTA_INVALIDA`/`PARAMETRO_INVALIDO`/`ACTOR_INVALIDO` con texto propio, `registrarActividad`); `bloqueoTexto` de `YA_TRASPASADO` con excedente (2 variantes). | `traspasos-deposito.service.ts`, `deposito.util.ts` (`excepcionConCodigo` con campos extra) + spec | 2.1 | Mapa código→HTTP completo (`YA_REVERTIDO` en revertir y `TRASPASO_REVERTIDO` en las nuevas); **nunca** se reenvía `mensaje`/`detalle`/`detalles` de error interno; UUID inválido → 400. |
| 2.3 | `traspasarDepositoSchema` + **`excedenteEsperado`** (`number ≥ 0`, default 0); `registrarDevolucionSchema`, `deshacerDevolucionSchema`; 2 rutas `POST` con `@RequierePermiso(PERMISO_DEVOLUCION_EXCEDENTE)`; `@HttpCode(200)`; casos nuevos en el spec de permisos. | `arrendatarios.schemas.ts`, `arrendatarios.controller.ts`, `…controller.permisos.spec.ts` | 2.2 | `permisoDe('registrarDevolucion')` = `[26]` (o `[25]` si B); Zod rechaza nota < 10, `confirmado` falso, motivo < 5, `excedenteEsperado` negativo. |
| 2.4 | Estado de cuenta (`depositoTraspasado` = aplicado, `depositoPorDevolver`, nota del renglón 0); Historial (detalle con excedente, eventos `devolucion_excedente`/`devolucion_deshecha` **del último ciclo**; filtrando `estado='aplicado'`). | `reportes-arre.service.ts`, `historial-plan.service.ts` + specs | 2.1 | Con 0 excedente las respuestas son **iguales** que hoy (no regresión); una prueba con una fila revertida que conserva `por_devolver`. |
| 2.5 | `cobranza.service.ts`: **sin cambio de código** (solo el comentario de `ocultarTraspasado`); prueba de que un origen con excedente se omite en `pagos()` y que `aplicarPago` lo rechaza. | `cobranza.service.ts` (comentario), `cobranza.service.spec.ts` | 2.2 | Origen con excedente omitido; sin excedente, idéntico. |
| 2.6 | **Reporte «Excedentes por devolver»** (lectura, solo `estado='aplicado'` con `excedente > 0`, filtros por columna, totales por divisa, exportación Excel/PDF armada por el servidor, rastro en `actividad`) con **ver = 20 y exportar = 20 o 25** + **`reporte-excedentes.paridad-web.spec.ts`**; **columnas «Excedente»/«Devolución» en el reporte de traspasos** (`COLUMNAS_TRASPASO`, `columnaEnum`, `aplicarFiltros`, `describirFiltros`, Excel/PDF; **«— (revertido)»** en filas revertidas; tarjetas solo `aplicado`) y ampliar `reporte-traspasos.paridad-web.spec.ts`. | `reporte-excedentes.service.ts`/`.filtros.ts`/`.export.ts` (nuevos), `reporte-traspasos.*`, `arrendatarios.controller.ts` (2 rutas `GET`), `arrendatarios.module.ts` + specs | 2.2 | No incluye revertidas; MXN y USD nunca se suman; lista blanca de columnas; >5,000 filas → 400; permisos `[20]` y `[20,25]`; paridad pantalla↔archivo en ambos reportes. |
| 2.7 | Prompt del asistente de soporte con `excedente`/`estadoExcedente` (y «solo filas `aplicado`»). **No** se toca la lista de claves del dominio Arrendatarios (CON-B3). | `soporte/consultas.service.ts` + spec | 2.2 | El texto aparece solo con el permiso de Arrendatarios (spec existente). |
| 2.8 | Verificación de la ola. | — | 2.1–2.7 | `pnpm --filter @erp/api typecheck && lint && test` verdes. |

### Ola 3 — Web (`apps/web/src/features/arrendatarios/`)

| ID | Tarea | Archivos | Necesita | Criterio de aceptación |
|---|---|---|---|---|
| 3.1 | **`reparto-deposito.ts` (archivo web PURO**, solo `import type`, sin `@/lib/api`): `repartirDeposito` (`traspasado` = aplicado; orden `fecInicio` → `fecFin` (nulos al final) → `idArrePdp` con `<`, nunca `localeCompare`; micro-unidades enteras, no `r4`; R2 estricta) **+ `reparto-deposito.paridad-web.spec.ts` en el Jest del API** (mismas tablas de casos que el laboratorio, ids de mayúsculas/minúsculas mezcladas, depósito de 5 decimales). Tipos y métodos de API (`excedenteEsperado`, `reparto` del 409); `traspasoValido`; `CODIGOS_*`; **`motivoBloqueo('YA_TRASPASADO')` usa `bloqueoTexto`**; **`invalidarTraspasos` incluye `arre-rep-traspasos` y la clave de la pestaña nueva**; constante de permiso. | `reparto-deposito.ts`, `arrendatarios.api.ts`, `traspaso-deposito.util.ts` | 2.2, G1 | Compila; el Jest del API importa el archivo web y todas las tablas pasan. |
| 3.2 | Formulario con franja ámbar, bloque «Cómo se reparte el depósito nuevo», «Se aplica», «Aporta el excedente», resultado de 2 cifras, casilla P2 y errores (contratos que sobran resaltados; `COMPLEMENTO_SIN_COBRAR`; `EXCEDENTE_CAMBIO`); manda `excedenteEsperado`; excedente a 2 decimales (marcos 1–2). | `TraspasoDepositoForm.tsx` | 3.1 | Sin excedente se ve **idéntico**; con excedente, textos exactos de `03` §3–4. |
| 3.3 | Modal de traspaso y Renovar: tarjetas («Traspasado» = aplicado), resultados con «Por devolver», tooltips y errores nuevos; **[Recargar] ante `EXCEDENTE_CAMBIO` que rehace la vista previa con `reparto` y desmarca la casilla**; sin «Reintentar» ante `ORIGEN_SOBRANTE`/`COMPLEMENTO_SIN_COBRAR`/`EXCEDENTE_CAMBIO`. | `TraspasarDepositoModal.tsx`, `RenovarPlanModal.tsx` | 3.2 | Textos de `03` §3.2–§3.4 y §4. |
| 3.4 | Franja con chip en destino y origen, aviso/acción en «Revertir» (`EXCEDENTE_DEVUELTO`; «Pide a Contabilidad que deshaga la devolución» sin la 26) (marcos 3 y 6, y 8); tooltip del chip de la partida 0. | `ResumenDeposito.tsx`, `ArrendatariosPage.tsx` | 3.1 | «Traspasado a otro contrato» muestra lo **aplicado**; vista bloqueada al abrir con `devuelto`; «por devolver» no se muestra si ya se devolvió. |
| 3.5 | Pestaña «Excedentes por devolver» (columnas y acciones del mockup) + modales «Marcar devuelto»/«Deshacer devolución» (marcos 4, 5 y 7), reutilizando `Cargando`, `Badge`, `Tooltip`, `FiltroColumnaOpciones`, `useSort`; columnas nuevas en la pestaña «Traspasos de depósito» (con «— (revertido)»). | `ExcedentesPorDevolverTab.tsx`, `DevolucionExcedenteModal.tsx`, `ReportesArrePage.tsx` (TABS), `TraspasosDepositoReporteTab.tsx`, `traspasos-reporte.util.ts` | 2.6, 3.1 | Filtros Excel en portal; «Limpiar filtros» fuera de la tabla; exportar solo con 20 o 25; columna «Acción» solo con 26; estados vacío/cargando/error. |
| 3.6 | Estado de cuenta («Por devolver» solo si > 0), tipos/estilos del Historial (2 eventos) y **descripción de la clave 26 en `permisos-descripciones.ts`**. | `ReportesArrePage.tsx`, `components/notas/notas.api.ts`, `PanelNotas.tsx`, `features/permisos/permisos-descripciones.ts` | 2.4 | `Record<TipoEventoHistorial, …>` completo; la pantalla de permisos describe la 26 (no «—»). |
| 3.7 | Verificación de la ola. | — | 3.1–3.6 | `pnpm --filter @erp/web typecheck && lint && build` verdes; cotejo visual contra el mockup aprobado (8 marcos). |

### Ola 4 — Pruebas y validación

| ID | Tarea | Quién | Necesita | Criterio de aceptación |
|---|---|---|---|---|
| 4.1 | Suite completa api + web; no regresión con 0 excedente. | Nicanor | 2.8, 3.7 | Todo verde. |
| 4.2 | **Verificación en producción de solo lectura** (bloque final del SQL) y, **solo con autorización de Jereff**, pruebas SQL con bloque `DO` + `RAISE EXCEPTION 'ROLLBACK_PRUEBA'` (nada persiste; toma candados breves); si no la da, se omiten (el desechable ya las cubrió). | Toribio | 1.7 | Resultados idénticos al desechable; tabla sigue en 0 filas. |
| 4.3 | Recorrido con Playwright y la cuenta de Toribio (**lectura**: pestaña vacía/cargando/error, permisos, botones ocultos). | Nicanor | 3.7, 1.8 | Capturas de los estados; **sin** mutar producción. |
| 4.4 | `/code-review` y **validador final Opus** (OWASP/JWT/RBAC/Zod, errores que no filtran, RLS y *grants*, reutilización, escalabilidad con `revision-escalabilidad`). | Opus | 4.1 | **Hallazgo ALTA = no se cierra.** |

### Ola 5 — Cierre

| ID | Tarea | Criterio de aceptación |
|---|---|---|
| 5.1 | «Documenta todo»: KB `base-conocimiento/modulos/arrendatarios.md` (siempre), `GLOSARIO.md` (Excedente, Por devolver, Devuelto), `INDICE.md`, diagrama de BD (skill `diagrama-bd`), bitácora (agentes y modelos usados, desempeño), changelog y versión, copia del SQL aplicado a `base-conocimiento/migraciones/`, **procedimiento «corregir una fila ya devuelta» (deshacer → revertir)**, y **marcar resuelto el pendiente 9** en su destino único. | Archivos de `.sessions/base-conocimiento/` en el stage. |
| 5.2 | Commit **selectivo** (nunca `git add .`), con `git diff --cached --name-only` mostrando al menos un archivo de `.sessions/base-conocimiento/`. | Commit hecho; el **push NO**. |
| 5.3 | **Push** a la rama de despliegue (paso aparte; autorizado por Jereff), **después** de 1.7 y de repetir `count(*) where excedente > 0 = 0`. | G8. |
| 5.4 | **Verificación posterior en producción** (solo lectura): versión visible, pestaña carga y muestra «Aún no hay excedentes por devolver», `GET planes/:id/deposito` con los campos nuevos, un traspaso **sin** excedente ya existente se ve idéntico, `md5` de funciones como en el §0. **No se crean traspasos de prueba en producción** (la tabla no admite `DELETE`: quedarían para siempre). | Todo coincide. |

## 3. Archivos exactos

**BD (nuevo):** `base-conocimiento/migraciones/2026-11-26-traspaso-deposito-3-excedente.sql` (al aplicar); `docs/traspaso-excedente/05-BACKEND.md` (ronda 1 entregada; **ronda 2 en curso**); `07-VERIFICACION-ADVERSARIAL.md`.

**API (`apps/api/src/modules/arrendatarios/`):** `deposito.util.ts`, `traspasos-deposito.service.ts`, `arrendatarios.schemas.ts`, `arrendatarios.controller.ts`, `arrendatarios.module.ts`, `arrendatarios.controller.permisos.spec.ts`, `cobranza.service.ts` (solo comentario), `reportes-arre.service.ts`, `historial-plan.service.ts`, `reporte-traspasos.service.ts`/`.filtros.ts`/`.export.ts`/`.paridad-web.spec.ts`, **nuevos** `reporte-excedentes.service.ts`/`.filtros.ts`/`.export.ts`/`.paridad-web.spec.ts` y `reparto-deposito.paridad-web.spec.ts`, specs afectados (`traspasos-deposito`, `cobranza`, `historial-plan`, `reportes-arre`, `planes-arre`, `reporte-traspasos.*`, `supabase-falso.testing-spec.ts`); `soporte/consultas.service.ts` + `.spec.ts`.

**Web (`apps/web/src/`):** `features/arrendatarios/` → **nuevos** `reparto-deposito.ts`, `ExcedentesPorDevolverTab.tsx`, `DevolucionExcedenteModal.tsx`; **modifica** `arrendatarios.api.ts`, `traspaso-deposito.util.ts`, `TraspasoDepositoForm.tsx`, `TraspasarDepositoModal.tsx`, `RenovarPlanModal.tsx`, `ResumenDeposito.tsx`, `ArrendatariosPage.tsx`, `ReportesArrePage.tsx`, `TraspasosDepositoReporteTab.tsx`, `traspasos-reporte.util.ts`; `components/notas/notas.api.ts`, `PanelNotas.tsx`; `features/permisos/permisos-descripciones.ts`. **Reutiliza** (ya existe) `components/ui/Cargando.tsx`. **No toca:** `AplicarPagoModal.tsx`, `reportes-arre-export.ts`, `menu.tsx`.

**Docs/KB (5.1):** `base-conocimiento/modulos/arrendatarios.md` + `INDICE.md` + `GLOSARIO.md`; diagrama BD; bitácora; changelog/versión.

## 4. Riesgos

| Riesgo | Mitigación |
|---|---|
| **Dinero:** mostrar o aplicar mal el excedente. | R1/R2 en SQL (autoridad); una sola copia de presentación (`reparto-deposito.ts`) con las **mismas tablas de casos**; la **cifra aceptada viaja a la base** (`EXCEDENTE_CAMBIO`); el resultado muestra lo que aplicó la BD; la casilla P2. |
| **Excedente que sale de un complemento sin cobrar** (cadena). | `COMPLEMENTO_SIN_COBRAR` (SQL ronda 2). |
| **Datos de captura sospechosos** (dos depósitos reales generarían $710,000.00 y $168,900.94 «por devolver»). | **P5** pendiente de Jereff (tope recomendado). Hasta decidir, la #3 los aceptaría: **no aplicar sin su respuesta**. |
| **`ResumenDeposito`/chip muestran de más** (usan `d.emitido`/`t.monto`). | Usar `emitidoAplicado`; prueba visual del marco 3 con A1. |
| **`emitido` ya no es «lo traspasado»** y lo leen varios consumidores. | Inventario del TRD §5 revisado por los 3 validadores; pruebas de no regresión con 0 excedente. |
| **Filas revertidas conservan `por_devolver`.** | Todo consumidor filtra `estado='aplicado'` **con una prueba por consumidor**; el reporte #4 las muestra como «— (revertido)». |
| **Vista previa de la web diverge del SQL** (orden, mayúsculas/minúsculas de ids, decimales). | Un solo archivo puro probado desde el Jest del API; `<` binario, micro-unidades, ids mixtos; y la BD compara la cifra aceptada. |
| **Migración antes del push (ventana).** | **Envoltorio de 6 parámetros**: el código viejo recibe `EXCEDE_DESTINO`; `count(*) where excedente > 0 = 0` antes del push. |
| **API desplegada antes que la BD** (columnas y RPC de 7 parámetros inexistentes ⇒ 500). | Orden **migración → verificación → push**; 1.7 es puerta de 5.3. |
| **SQL aplicado con CRLF** (cambia el md5). | Aplicar con LF; verificar md5 en 1.7. |
| **Reversa de BD o de código con excedentes vivos.** | **Solo con 0 filas con excedente** (TRD §8); la reversa de BD lleva guarda `DO`; con excedentes, revertirlos primero (código y BD juntos). |
| **Riesgo de plataforma preexistente (SEG-H1, CAS-X1):** SQL arbitrario y `desaplicar/aplicar_pago` abiertos a `anon`; actor falseable y candado D13 saltable. | **Fuera de esta mejora; migración de seguridad aparte que autoriza Jereff.** Se le avisa al pedir G6: aplicar la #3 suma objetivos a ese hueco. |
| **Asistente de soporte lee folios y actores** (`v2_agente_ro`, `BYPASSRLS`). | **P6** (recomendado: intencional). |
| **Permiso nuevo sin asignar** o borrado por una plantilla. | 1.8: Jereff asigna 20 + 26 **antes** del push y revisa plantillas; Contabilidad vuelve a entrar. Mientras tanto solo soporte (`isSupport`) puede. |
| **Sin ejecutor de pruebas en la web.** | Paridad desde el API (Jest); cotejo visual contra el mockup; `typecheck`/`lint`/`build`. |
| **Datos de prueba en producción no se pueden limpiar.** | Prohibido crear traspasos demo en producción; solo lectura y bloques `DO` con rollback (4.2). |
| **Commit mezclado** (cambios ajenos sin commitear: `clientes`, `cxp`, `soporte-admin`, `packages/types`). | Commit selectivo; revisar `git status` antes. |
| **Cuenta de Toribio:** validar solo desde la IP de la máquina de Jereff; si falla por IP, parar y avisar. | Regla global; no se depura como bug. |

## 5. Requiere autorización explícita de Jereff (cada una por separado)

1. **Aprobar texto y mockup** y decidir **P1–P7** y el hallazgo de la restricción de reversa (G1) — en especial **P5 (tope)**, que debe resolverse **antes** de congelar el SQL.
2. **Aplicar la migración con el SQL exacto** (sha256 vigente de la ronda 2) (G6).
3. **El `INSERT` de la clave 26 en `segModulos`** (tabla compartida; el SQL de la #3 no lo incluye) y **el reparto del permiso / ajuste de plantillas** (lo hace Jereff), si P1 = A.
4. **Pruebas SQL en producción** con *rollback* (4.2) — o prescindir de ellas.
5. **Versión y changelog** (lo pre-autoriza «documenta todo»; el número se reserva antes).
6. **Push** (G8): redespliega api + web.
7. Cualquier traspaso o devolución **real** (la ejecuta el equipo de Mónica y Contabilidad con la herramienta, no Toribio).
8. *(Aparte, no bloquea esta mejora)* La **migración de seguridad de plataforma** (SEG-H1/CAS-X1): `REVOKE` de las funciones de SQL arbitrario y de `aplicar/desaplicar_pago_arrendatario`, y candado D13 sin GUC falseable.

## 6. Orden de despliegue y reversa

**Migración (con LF) → verificación posterior (1.7, incluida `count(*) where excedente > 0 = 0`) → (clave 26, reparto y plantillas, 1.8) → commit con KB → repetir el conteo → push (api + web juntos) → verificación posterior (5.4).**
**Ventana migración → push: segura** (envoltorio de 6 parámetros).
Reversa de **código**: revertir el commit y redesplegar **solo con 0 filas con excedente**; con excedentes, código y BD juntos tras revertir esos traspasos, o corregir hacia adelante (con el código viejo `traspasosPorPartida` suma solo `monto`, `EXCEDENTE_DEVUELTO` no estaría mapeado y no habría pantalla de devoluciones). Reversa de **BD**: ver `02-TRD.md` §8 — **solo con 0 filas con excedente aplicado** (`reversa-3-generada.sql` aborta si las hay); reinstalar las funciones de la #2/#1 (script probado, devuelve exactamente el md5 de producción de hoy), `DROP` de las nuevas (incluida la de 7 parámetros), restricciones, índice y columnas; respaldar antes las filas revertidas con excedente; borrar la fila 26 y sus filas sincronizadas en `segModulosUsuarios`. Con traspasos que ya tienen excedente: **NO** borrar columnas; revertir primero esos traspasos (deshacer la devolución y revertir).

## 7. Avance (plantilla que llena Toribio con el reloj real, `Get-Date`)

| Fase | Avance | Tiempos (inicio · fin · usado) | Status |
|---|---|---|---|
| Ola 0 — Preparación y gate de diseño | Gate adversarial ronda 1 hecho (3 informes, sin ALTA atribuible); paquete conciliado; mockup, SQL ronda 2 y respuestas de Jereff pendientes | — | 🟡 |
| Ola 1 — BD (SQL ronda 2, ensayo, autorización, aplicación, verificación) | Ronda 1: 224 ✔ en laboratorio | — | 🟡 |
| Ola 2 — API | — | — | ⚪ |
| Ola 3 — Web | — | — | ⚪ |
| Ola 4 — Pruebas y validación | — | — | ⚪ |
| Ola 5 — Cierre (documenta todo, commit, push, verificación) | — | — | ⚪ |

*(⚪ no iniciada · 🟡 en curso · ✅ hecha. El tiempo es de reloj de pared e incluye las esperas por decisiones de Jereff; el avance de una fase cerrada va con cifras —pruebas, casos, fallas corregidas—. Los tiempos los llena Toribio con su cronómetro; aquí no se inventan.)*
