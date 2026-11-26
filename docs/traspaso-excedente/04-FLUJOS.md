# 04 — Flujos: Devolución de excedente del traspaso de depósito

> Anclado a `00-brief-conceptual.md` (R1–R7; **su bloque «ACTUALIZACIÓN» manda**), **conciliado con el SQL de la #3 ronda 1 (`05-BACKEND.md`), con `02-TRD.md` §11 y con las decisiones tras el gate adversarial (`02-TRD.md` §12)**: R2 estricta, `COMPLEMENTO_SIN_COBRAR`, 7.º parámetro `p_excedente_esperado` (`EXCEDENTE_CAMBIO`) con envoltorio de 6. Lo que depende de la **ronda 2 del SQL** va marcado y se sincroniza al entregarla. Cifras: **A** = depósito nuevo $500,000.00 / viejos $600,000.00; **B** = «tipo Deumex» con 3 decimales (caso E6 del laboratorio: destino sintético de $450,000.123; A 2025 y B 2025 de $237,002.955). Deumex real: `Tok8tXCiPfo0S8d3whWs`.
> Convención: **P** = persona de arrendatarios (Mónica y equipo; permiso 25, en *Renovar* 23 y 25) · **C** = Contabilidad (permiso de **P1**, clave 26 recomendada) · **S** = sistema. Códigos de error entre `código`; textos exactos en `02-TRD.md` §3.4 y `03-UI-UX.md`.
> Estado: **BORRADOR para el gate (2026-11-26).** Redactó: Nicanor (Sonnet) para Toribio.

## 0. Máquina de estados del excedente

```mermaid
stateDiagram-v2
  [*] --> SinExcedente: traspaso con Σ ≤ N (excedente = 0)
  [*] --> por_devolver: traspaso con Σ > N (excedente > 0)
  por_devolver --> devuelto: C · Marcar devuelto (fecha, nota)
  devuelto --> por_devolver: C · Deshacer devolución (motivo)
  por_devolver --> Revertido: P · Revertir traspaso (la fila queda revertido; el excedente desaparece)
  devuelto --> devuelto: Revertir ⇒ EXCEDENTE_DEVUELTO (bloqueado)
  SinExcedente --> Revertido: P · Revertir traspaso (como hoy)
```

## 1. Traspasar con excedente — botón manual (caso A2)

Estado inicial: destino `PDP-NUEVO` con depósito **$500,000.00** por cobrar. Candidatos válidos: **C1** (contrato más antiguo, disponible $300,000.00) y **C2** (más reciente, disponible $300,000.00).

1. **P** abre *Arrendatarios · Planes de Renta* → arrendatario → nave → contrato nuevo → **⇄ Traspasar depósito** (solo si tiene la 25 y el depósito está por cobrar).
2. **S** pide `GET planes/:id/deposito` y `GET planes/:id/traspaso-origenes` y muestra la lista de candidatos.
3. **P** marca C2 y luego C1 (el orden en que los marca **no importa**). **S** calcula en vivo (`repartirDeposito`): Σ = $600,000.00 > $500,000.00; quitando **cualquiera** de los dos quedan $300,000.00 < $500,000.00 ⇒ ninguno sobra (R2 estricta). Muestra la **franja ámbar «Sobran $100,000.00 MXN…»**, el reparto («Se aplican $300,000.00 de $300,000.00» en C1 y «Se aplican $200,000.00 de $300,000.00 · Sobran $100,000.00» en C2), **Por cobrar $0.00** y **Por devolver $100,000.00**.
4. **P** escribe la nota (≥ 10), deja la fecha (no futura) y marca **las dos casillas** (recibido + enterado del excedente, si P2 = obligatoria). **S** habilita **Traspasar depósito**; el envío lleva **`excedenteEsperado = 100,000`** (la cifra que la persona aceptó).
5. **S** (API): valida forma (Zod, `excedenteEsperado ≥ 0`), permiso 25, `comoActor(uid)` → `arre_traspasar_deposito(destino, [C2, C1], fecha, nota, true, clave, p_excedente_esperado = 100,000)` (la firma de **7** parámetros).
6. **S** (BD, todo o nada): actor válido (`SIN_ACTOR`/`ACTOR_INVALIDO`), parámetros y fecha (`PARAMETRO_INVALIDO`, `NOTA_INVALIDA`, `FECHA_INVALIDA`, `CONFIRMACION_REQUERIDA`), idempotencia (`YA_APLICADO`/`CLAVE_REVERTIDA`), destino y partida (`DESTINO_NO_ENCONTRADO`, `DEPOSITO_DESTINO_INVALIDO`, `MONEDA_INVALIDA`, `DEPOSITO_NO_ESTANDAR`, `DESTINO_PAGADO`, `DESTINO_SIN_SALDO`), candados `FOR UPDATE` por `idArrePdpDet` (`OCUPADO` a los 3 s), candidatos (`ORIGEN_NO_VALIDO`, `ORIGEN_BLOQUEADO`), **R2 estricta** (`ORIGEN_SOBRANTE`), **cadena** (`COMPLEMENTO_SIN_COBRAR`) y **cifra aceptada** (`EXCEDENTE_CAMBIO`: `round(esperado,2) ≠ round(calculado,2)`). *(Orden fino de estas tres: sin verificar, 05 ronda 2.)*
7. **S** ordena **C1 (más antiguo) → C2 (más reciente)** por `fecInicio`, luego `fecFin`, luego `idArrePdp` (orden binario), ignorando el orden del arreglo. C1 aporta 300,000 (faltan 200,000) y C2 aporta lo que falta; el excedente `Σ − N = 100,000` es menor que cualquier disponible elegido ⇒ procede. La cifra calculada (100,000) **coincide** con `excedenteEsperado` ⇒ se aplica.
   - Fila 1 (C1): `monto 300,000`, `excedente 0`; `pm2` destino 500,000 → **200,000**.
   - Fila 2 (C2): `monto 200,000`, **`excedente 100,000`**, `estadoExcedente = por_devolver`, `marcoPagada = true`; `pm2` destino 200,000 → **0**, `fecPago = fecTraspaso`, `cantidadAplicada = 0`. Sin `arre_pagos`, sin `movbancarios`.
8. **Respuesta de la BD:** `total 500,000` (Σ `monto` aplicado), `excedente 100,000`, `cantidadRestante 0`, `pagadaPorTraspaso true`, `traspasos: [{id, idArrePdpOrigen: C1, monto 300,000, excedente 0}, {id, idArrePdpOrigen: C2, monto 200,000, excedente 100,000}]`.
9. **Resultado visible:** modal «Depósito traspasado $500,000.00 · Por cobrar $0.00 MXN» + aviso «Quedan $100,000.00 MXN por devolver al arrendatario…» + «pagado por traspaso». Franja del destino («Pagado por traspaso» + chip **«Por devolver $100,000.00 MXN»**); franja de **C2** («traspasado a otro contrato $200,000.00» + el mismo chip), la de **C1** («traspasado a otro contrato $300,000.00»); **una fila nueva** en *Reportes › Excedentes por devolver*; *Historial* de los tres contratos; *Aplicar pago* y el dashboard **ya no ofrecen** el depósito de C1 ni de C2 (su `emitido` = su `disponible`).

```mermaid
flowchart TD
  A[Orígenes elegidos] --> B[Ordenar: fecInicio asc · fecFin asc · idArrePdp asc binario]
  B --> C{¿Algún origen i cumple Σ − disponible_i ≥ N?}
  C -- sí --> F[ORIGEN_SOBRANTE · sobrante = el primero en orden de consumo · sobrantes = todos · no se escribe nada]
  C -- no --> E{Σ ≤ N ?}
  E -- sí --> G[Aplicar completo cada origen · excedente = 0]
  E -- no --> K{¿El origen que carga el excedente recibió un traspaso y su complemento no está cobrado?}
  K -- sí --> L[COMPLEMENTO_SIN_COBRAR · no se escribe nada]
  K -- no --> M{¿Excedente esperado = excedente calculado, a 2 decimales?}
  M -- no --> N[EXCEDENTE_CAMBIO · detalles con el reparto · no se escribe nada]
  M -- sí --> H[Anteriores completos · el último aplica lo que falta · excedente = Σ − N · destino en 0]
```

**Variante A1 (un solo origen de $600,000.00):** una fila: `monto 500,000`, `excedente 100,000`, `marcoPagada`; el origen queda con disponible 0.

**Variante A3 (`ORIGEN_SOBRANTE`):** orígenes **$500,000.00** (antiguo) y **$100,000.00** (reciente) contra $500,000.00 (frontera exacta; lab E5b): `Σ − 100,000 = 500,000 ≥ N`. En pantalla el reciente sale resaltado y el botón queda deshabilitado (`03` marco 2). Si llegara al servidor: **409 `ORIGEN_SOBRANTE`** con `detalles = {sobrante: <reciente>, sobrantes: [<reciente>], total: 600,000, cantidadDestino: 500,000}`; **cero escrituras**.

**R2 estricta — un contrato ANTIGUO que no hace falta (gate N5):** destino $400,000.00; orígenes $50,000.00 (antiguo) y $500,000.00 (reciente): `Σ − 50,000 = 500,000 ≥ 400,000` ⇒ **sobra el antiguo** (el reciente solo ya cubre). La ronda 1 lo aceptaba cargando $150,000.00 «por devolver» al reciente. **Caso real de producción (gate N4):** arrendador `4BFRMc0SVdOlqpS`, destino de $80,197.45, orígenes de $40,197.45 y $80,197.45 que terminan el mismo día ⇒ sobra el de $40,197.45. Con **varios** que sobran, `sobrante` es el **primero en orden de consumo** y `sobrantes` los lista todos (E5: 400,000 + 200,000 + 100,000 contra 500,000 ⇒ sobrante = el de 200,000; sobrantes = el de 200,000 y el de 100,000; E5c: destino 100,000 y tres de 300,000 ⇒ los tres). *(Resultados de la ronda 1 que cambian con R2 estricta: E4, E5, E5c, T8; se reconfirman con el informe de la ronda 2.)*

**Caso B (3 decimales; lab E6):** destino $450,000.123, orígenes A 2025 y B 2025 (mismo inicio 2025-10-17 y mismo fin 2026-10-16; por desempate de identificador el «más reciente» es **B 2025**, `PDP_260313184109_26812019`). Fila A: `monto 237,002.955`, excedente 0, `pm2` 450,000.123 → 212,997.168. Fila B: `monto 212,997.168`, **`excedente 24,005.787`** (se **muestra «$24,005.79»**; la base guarda 24,005.787 y la cifra aceptada se compara a 2 decimales), `pm2` → 0. Σ `monto` = **450,000.123** (monto + excedente = disponible, exacto). Variante E6b: 8 decimales exactos (`60,000.12345678/0` y `40,000/20,000.00000001` contra 100,000.12345678).

### 1b. El reparto cambió mientras la persona revisaba (`EXCEDENTE_CAMBIO`)

1. **P** revisó A2 (excedente 100,000) pero, antes de confirmar, otra persona traspasó $100,000.00 al mismo destino (ahora `N = 400,000`).
2. **S** (BD): con `Σ = 600,000` y `N = 400,000` el excedente calculado sería 200,000 ≠ `excedenteEsperado` 100,000 ⇒ **409 `EXCEDENTE_CAMBIO`** con `detalles = {excedenteEsperado: 100,000, excedenteCalculado: 200,000, reparto: [...]}`; **no se escribe nada**. (Si en cambio el destino ya quedó pagado: `DESTINO_PAGADO`.)
3. **S** (API → web): el cuerpo del 409 lleva solo números e ids (`excedenteEsperado`, `excedenteCalculado`, `reparto`).
4. **P** ve «**El reparto cambió mientras lo revisabas. Revisa de nuevo.**» y pulsa **[Recargar]**: la web vuelve a pedir candidatos y depósito, **rehace la vista previa con el `reparto`** del servidor y **desmarca** la casilla de enterado; **P** debe aceptar la cifra nueva (200,000) antes de volver a enviar (con **clave nueva**: el rechazo es definitivo).
5. Un cliente que no manda `excedenteEsperado` (o manda 0) **nunca** puede crear un excedente: recibe `EXCEDENTE_CAMBIO`. El **código viejo** (firma de 6 parámetros, envoltorio con 0) recibe `EXCEDE_DESTINO`, que ya sabía mostrar.

### 1c. Cadena: el complemento de un contrato intermedio no está cobrado (`COMPLEMENTO_SIN_COBRAR`, gate N8)

1. Hoy A (2023, $100,000.00) traspasó a B (2025, depósito $150,000.00): B quedó con un **complemento de $50,000.00 sin cobrar** (`recibido > 0`, partida con saldo y sin pago).
2. **P** intenta traspasar B → C (2026, depósito $120,000.00): `Σ = 150,000`, `N = 120,000`, excedente 30,000 cargado a B.
3. **S** (BD): el origen que cargaría el excedente tiene `recibido > 0` y complemento sin cobrar ⇒ **409 `COMPLEMENTO_SIN_COBRAR`**; no se escribe nada. La ronda 1 aceptaba y dejaba a SPH «debiendo» $30,000.00 cuando en realidad el arrendatario debía $20,000.00 (diferencia de $50,000.00).
4. **P** ve «El contrato {Nave X · periodo} recibió un traspaso y su complemento todavía no está cobrado. Cóbralo con Aplicar pago antes de traspasar su excedente.»; cobra el complemento (*Aplicar pago*) y repite.
5. Sin `recibido` (contratos heredados) el chequeo no aplica.

## 2. Traspasar con excedente al renovar (D1, D12)

1. **P** (permisos 23 y 25) abre *Renovar*; el contrato renovado sale **preseleccionado** (disponible $600,000.00) y escribe el **depósito nuevo $500,000.00**. **S** muestra la franja «Sobran $100,000.00 MXN…», «Se aplican $500,000.00 de $600,000.00», **Por cobrar $0.00**, **Por devolver $100,000.00**; las naves hermanas siguen sin marcar («Posible adicional»; la sugerencia 💡 solo propone las que caben sin excedente).
2. **P** completa nota, fecha y casillas → **Registrar renovación**.
3. **S** (API): `exigirPermiso(25)` **antes** de crear nada → `v2_arrepdp_renovar` (sin cambios) → `traspasarTrasRenovar` (`arre_traspasar_deposito` de 7 parámetros, con el `excedenteEsperado` que mandó la web). Responde **200** con `traspaso.estado` (y, si falló, su `codigo`).
4. **Resultado ✓/✓:** «Renovación registrada · **Depósito traspasado $500,000.00** desde 1 contrato · **Por cobrar $0.00 MXN** · el depósito del nuevo contrato quedó pagado por traspaso. **Quedan $100,000.00 MXN por devolver al arrendatario.**»
5. **Resultado ✓/✗:** el plan **queda creado**. «**El traspaso no se aplicó.** {motivo}».
   - `OCUPADO`, `PARTIDA_CAMBIO`, origen cambió, etc. ⇒ **[Reintentar traspaso]** con la **misma clave** (`POST planes/{idNuevo}/traspasos`; no vuelve a `/renovar`, así que no hay `YA_RENOVADO`). Si el primer intento sí se había aplicado, `YA_APLICADO` devuelve lo aplicado **con su excedente**: no se duplica.
   - **`ORIGEN_SOBRANTE`**, **`COMPLEMENTO_SIN_COBRAR`** o **`EXCEDENTE_CAMBIO`** ⇒ **sin** [Reintentar] (fallaría igual con el mismo cuerpo): se indica usar «⇄ Traspasar depósito» del contrato nuevo (§1, §1b, §1c).

## 3. Marcar devuelto (Contabilidad)

Precondición: C pagó el excedente **fuera** de la plataforma (p. ej. SPEI 0123456 del 02/12/2026).

1. **C** (permiso 20 + P1) entra a *Arrendatarios › Reportes › Excedentes por devolver*. **S** muestra las 4 tarjetas y la tabla (la fecha del traspaso más reciente primero; los estados van mezclados).
2. **C** filtra/busca al arrendatario y pulsa **Marcar devuelto** en la columna «Acción» (solo se muestra con la clave 26).
3. **S** abre el modal «Marcar devuelto» con arrendatario, contrato de origen, contrato destino e importe a devolver **{$100,000.00} MXN**, y el aviso «La plataforma no mueve dinero: solo registra que el excedente se devolvió.» **C** captura **fecha** (`InputFecha`; hoy por defecto), **nota o folio** (≥ 10) y marca «Confirmo que se devolvieron $100,000.00 MXN a {arrendatario}».
4. **S** (API): `@RequierePermiso(P1)`, UUID del traspaso, Zod (`confirmado` literal, nota 10–400, fecha real) → `comoActor` → `arre_registrar_devolucion_excedente(id, fecha, nota)`.
5. **S** (BD): actor (`SIN_ACTOR`, `ACTOR_INVALIDO`) → id no nulo → **bloquea la fila** → `TRASPASO_NO_ENCONTRADO` → `TRASPASO_REVERTIDO` → `SIN_EXCEDENTE` → `DEVOLUCION_YA_REGISTRADA` → **`FECHA_INVALIDA`** (nula, futura en hora de México o anterior a `fecTraspaso`) → `NOTA_INVALIDA` (10–400) → escribe `devuelto`, `fecDevolucion`, `notaDevolucion`, `devueltoPor = auth.uid()`, `fecRegDevolucion = now()`. Con un estado imposible **no se valida la nota**. **No toca** `arrePdpDetalle`, `arre_pagos` ni `movbancarios`, ni borra el rastro del último «deshacer».
6. **Resultado visible:** la fila pasa a **«Devuelto»** (pastilla verde, fecha, nota, «{Nombre} · dd/mm/aaaa HH:mm»); aviso verde en la pestaña; la tarjeta «Por devolver» baja y «Devueltos» sube; el chip del contrato que aportó pasa a **«Devuelto el 02/12/2026»**; *Historial* (renglón «Excedente devuelto»); `actividad` y `auditoria` con el actor.

```mermaid
sequenceDiagram
  participant C as Contabilidad (web)
  participant API as API (Nest)
  participant BD as BD (función)
  C->>API: POST traspasos/:id/devolucion {fecDevolucion, nota, confirmado}
  API->>API: Permiso P1 · UUID · Zod
  API->>BD: arre_registrar_devolucion_excedente (comoActor)
  BD->>BD: actor · nota · fecha · FOR UPDATE de la fila
  alt estado válido (aplicado, excedente>0, por_devolver)
    BD-->>API: {exito:true, EXITO}
    API->>API: registrarActividad
    API-->>C: 200 {ok, estadoExcedente:'devuelto'}
  else conflicto (TRASPASO_REVERTIDO · SIN_EXCEDENTE · DEVOLUCION_YA_REGISTRADA)
    BD-->>API: {exito:false, codigo}
    API-->>C: 409 con texto propio (nunca el mensaje de la BD)
  end
```

## 4. Deshacer devolución

1. **C** (P1) pulsa **Deshacer** en una fila «Devuelto» (o, desde el modal de *Revertir*, **Deshacer devolución**, §5).
2. **S** abre el modal con importe, fecha, nota y quién la registró; **C** escribe el **motivo** (5–400).
3. **S** → `POST traspasos/:id/devolucion/deshacer` → `arre_deshacer_devolucion_excedente(id, motivo)`: actor → id no nulo → **bloqueo de la fila** → `TRASPASO_NO_ENCONTRADO` → `TRASPASO_REVERTIDO` → `SIN_EXCEDENTE` → `DEVOLUCION_NO_REGISTRADA` → `MOTIVO_INVALIDO` (5–400) → vuelve a `por_devolver` (fecha, nota, actor y hora de la devolución en `NULL`; el valor anterior queda en `auditoria`) y se sellan `motivoDeshacerDevolucion`, `deshechaPor` y `fecDeshacerDevolucion` (el **último** «deshacer»; un nuevo «Marcar devuelto» no los borra).
4. **Resultado:** la fila vuelve a «Por devolver»; el chip vuelve a ámbar; *Historial* («Devolución deshecha» con motivo, quién y cuándo); aviso «Devolución deshecha: el excedente vuelve a «Por devolver».»
5. **Si falla:** `DEVOLUCION_NO_REGISTRADA` (otra persona ya lo deshizo) o `TRASPASO_REVERTIDO` ⇒ [Recargar].

## 5. Revertir un traspaso con excedente (R6, D8)

| Estado de la fila a revertir | Resultado | Códigos |
|---|---|---|
| Sin excedente | Igual que hoy | los de D8 |
| `por_devolver` | Se revierte: `pm2 += monto` (solo lo aplicado); fila `revertido` (motivo, quién, cuándo); el excedente **desaparece** del reporte; el origen recupera su disponible **completo** | los de D8 |
| `devuelto` | **Bloqueado** | **`EXCEDENTE_DEVUELTO`** (409) |

Pasos:
1. **P** (permiso 25) pulsa **[Revertir]** en la fila «Recibido de…» del destino. **S** abre el modal. Si la fila ya trae `estadoExcedente = devuelto`, **muestra de inmediato** la vista bloqueada (`03` marco 6); si es `por_devolver`, agrega el aviso «…el excedente desaparece y el depósito completo del contrato de origen queda disponible de nuevo».
2. **P** escribe el motivo (≥ 5) → `POST traspasos/:id/revertir`.
3. **S** (BD): actor → motivo → fila y partidas bloqueadas → re-lee la fila **ya bloqueada** → `YA_REVERTIDO` → **`EXCEDENTE_DEVUELTO`** (sin `detalles`) → `DESTINO_YA_EMITIO` → `REVERTIR_ANTES_OTRO` → `ESTADO_INCONSISTENTE` / `PAGO_APLICADO` → revierte (`pm2 += monto`; las columnas de excedente **no se tocan**; `detalles.excedente` informa cuánto era).
4. **Si `EXCEDENTE_DEVUELTO`:** el modal dice «**No se puede revertir todavía.** El excedente de este traspaso ya se devolvió: primero deshaz la devolución.» Con la clave 26 (P1) → **[Deshacer devolución]** (§4) y luego se reintenta; sin ella (p. ej. solo la 25) → «Pide a Contabilidad que deshaga la devolución.» y no se le ofrece el botón.
5. **Orden en un envío de varias filas (A2):** la fila que lleva el excedente es **siempre la última** (la que dejó el destino en 0). Para revertir la antigua primero hay que revertir la reciente: de lo contrario `REVERTIR_ANTES_OTRO`. Revertir la reciente **suelta** el excedente (si estaba `por_devolver`) o exige deshacer la devolución (si estaba `devuelto`); luego se revierte la antigua. `pm2` del destino vuelve a **500,000.00** exacto.

## 6. Reintento, idempotencia y concurrencia

| Operación | Mecanismo | Si se repite |
|---|---|---|
| Traspasar | `claveIdempotencia` (UUID por envío; índice único `(clave, origen)`) | **200 `YA_APLICADO`** con **la misma forma que `EXITO`**: `total`, `excedente`, `cantidadRestante` (= `pm2` del destino al terminar el envío **original**, no el de hoy), `pagadaPorTraspaso`, `traspasos[{id, idArrePdpOrigen, monto, excedente}]`; no duplica (lab E7/E7b comparan los dos `detalles` con igualdad de jsonb). Una clave con alguna fila revertida ⇒ `CLAVE_REVERTIDA` (se abre el formulario de nuevo). |
| Marcar devuelto | El propio estado (`devuelto`); no hay dinero que se pueda «sumar dos veces» | **409 `DEVOLUCION_YA_REGISTRADA`** (solo el doble registro); la web lo trata como «ya estaba registrado» y refresca; **no** se sobrescribe la fecha ni la nota de la primera. |
| Deshacer | Estado (`por_devolver`) | **409 `DEVOLUCION_NO_REGISTRADA`**. |
| Revertir | Estado `revertido` | **409 `YA_REVERTIDO`** (en *registrar*/*deshacer* el mismo hecho se llama **`TRASPASO_REVERTIDO`**). |

| Carrera | Qué pasa |
|---|---|
| Registrar ‖ registrar (doble clic o dos personas) | Serializan por la fila; gana una; la otra recibe `DEVOLUCION_YA_REGISTRADA`. |
| Registrar ‖ revertir | Serializan por la fila: si gana *registrar*, *revertir* ve `devuelto` ⇒ `EXCEDENTE_DEVUELTO`; si gana *revertir*, *registrar* ve `revertido` ⇒ `TRASPASO_REVERTIDO`. Nunca «revertido y devuelto». Sin interbloqueo: *registrar* solo toma la fila (lab X7/X8). |
| Deshacer ‖ revertir | Igual: el segundo ve el estado del primero. Registrar ‖ deshacer en ambos órdenes (lab X9/X10): sin interbloqueo ni estado mezclado. |
| Traspasar ‖ traspasar (mismo destino) | La segunda ve el destino ya en 0 / `fecPago` ⇒ `DESTINO_PAGADO`; si aún quedaba saldo con otros orígenes, el excedente calculado cambia y su `excedenteEsperado` ya no coincide ⇒ **`EXCEDENTE_CAMBIO`** (la persona revisa de nuevo); **nunca doble excedente ni destino negativo** (el índice único parcial lo respalda: a lo sumo una fila con excedente por envío); misma clave ⇒ `YA_APLICADO` (lab X1–X3). Mismo origen con excedente a dos destinos ⇒ `ORIGEN_BLOQUEADO` (X4). |
| Traspasar ‖ *Aplicar pago* | La función atómica de pago aborta con `PARTIDA_CAMBIO` / `DEPOSITO_TRASPASADO`; el saldo bancario no se consume. |
| Bloqueo > 3 s | `OCUPADO` (409): «Otro usuario está modificando este depósito. Recarga e inténtalo de nuevo.» |

## 7. Permisos

| Acción | Permiso | Sin permiso |
|---|---|---|
| Ver la pestaña «Excedentes por devolver» | **20** (resuelto, TRD §11 #5) | No llega a *Reportes* (menú) · 403 en el endpoint |
| Exportar Excel/PDF | **20 o 25** (misma excepción que el reporte de traspasos; se confirma con Jereff) | Botones **no se renderizan** · 403 |
| Traspasar (con o sin excedente), revertir | **25** (en *Renovar* **23 y 25**) | Sin botón · 403 antes de crear el plan |
| **Marcar devuelto / Deshacer devolución** | **26** (P1: recomendada; 25 solo si Jereff decide reusar) | Sin botón · 403 «Acceso denegado (permiso 26).» |
| Revertir un traspaso `devuelto` con **solo la 25** | — | Ve `EXCEDENTE_DEVUELTO` y «Pide a Contabilidad que deshaga la devolución.»; **no** se le ofrece el botón |
| Soporte de la plataforma | `isSupport` pasa siempre; **a su nombre**, con auditoría | — |
| Persona sin ficha en `catUsers` | — | `ACTOR_INVALIDO` (409): «Tu cuenta no tiene ficha de usuario en el sistema. Pide que te den de alta…» |

**Contabilidad necesita 20 + 26** (la 20 abre *Reportes*). Hoy nadie tiene la 26 (no existe en `segModulos`): requiere el `INSERT` (**acción aparte, con autorización explícita de Jereff**) y que **Jereff** la reparta; los permisos de cada persona se sincronizan al abrir su ficha, con `acceso = false`. Los permisos viven **solo en la API**: el SQL no los conoce.

## 8. Casos borde

| Caso | Comportamiento |
|---|---|
| **Σ = N exacta** | Sin excedente: destino en $0, «Pagado por traspaso», `estadoExcedente NULL`. |
| **Σ < N** | Como hoy (Deumex real: $474,005.91 contra $500,645.02 ⇒ por cobrar **$26,639.11**). |
| **Un solo origen mayor que N** | Una fila con `monto = N`, `excedente = disponible − N` (A1). |
| **Empate de fechas entre contratos** (Deumex A 2025 y B 2025: mismo inicio 2025-10-17 y mismo fin 2026-10-16) | Desempata `fecInicio` → `fecFin` → `idArrePdp` ascendente (orden binario; la vista previa de la web compara cadenas con `<`). Con mismo inicio y distinto fin va primero el de fin menor aunque su id sea mayor (lab E3d). El formulario **nombra** al contrato que aporta el excedente antes de confirmar. |
| **3 o 4 decimales** | Aritmética `numeric(15,8)` en BD y micro-unidades en la API; `montoExacto` muestra 2–4 decimales; Σ `monto` = N **exacta**. |
| **Origen que antes recibió un traspaso (cadena)** | `disponible = cantidad + recibido − emitido`; al emitir con excedente, `emitido = monto + excedente = disponible` ⇒ queda en 0. D5 intacto. |
| **Destino que ya recibió otro traspaso** | `N` = `cantidad` **actual** (ya rebajada); R1/R2 se calculan contra ese `N`. |
| **Origen con excedente en otro traspaso futuro** | Sale en la lista, **bloqueado** («Ya traspasado», con el aviso del excedente por devolver); no se puede reutilizar. |
| ***Aplicar pago* / dashboard** | El depósito del origen con excedente **no se ofrece** (`emitido` incluye el excedente ⇒ queda en 0). |
| ***Desaplicar pago* del depósito de un origen** | Sigue bloqueado mientras tenga traspaso aplicado (`exigirDepositosSinEmision`, `TRASPASO_APLICADO`). |
| **Editar a mano el depósito, cambiar moneda, eliminar concepto o plan** | Guardas D13 **sin cambio** (cuentan filas aplicadas/revertidas, no importes): `TRASPASO_APLICADO` / `PLAN_CON_TRASPASOS`. |
| **Cancelación anticipada** | No toca la partida 0: sin cambio. |
| **Moneda USD** | `excedente` en la misma divisa del traspaso; tarjetas y totales **por divisa**, nunca sumadas. |
| **Fecha de devolución** | No futura (hora de México), `≥ fecTraspaso` (el mismo día vale), dd/mm/aaaa. |
| **Devolución en parcialidades** | **No existe**: el estado es binario (un solo pago). Se marca «Devuelto» cuando salió el último pago y la nota puede citar los folios. *(Pregunta abierta P3 para Jereff, PRD §3.)* |
| **Revertir un traspaso `por_devolver` con el reporte abierto** | La fila desaparece al refrescar (el reporte filtra `estado = 'aplicado'`; la fila revertida conserva su excedente intacto); si alguien intenta «Marcar devuelto» antes: `TRASPASO_REVERTIDO`. |
| **Fracciones de centavo** (p. ej. un excedente de 0.005) | La base lo guarda exacto; la pantalla lo muestra a **2 decimales**; `EXCEDENTE_CAMBIO` compara a 2 decimales. |
| **Mismo folio en dos devoluciones** | No se valida (decisión de Toribio). |
| **Historial tras registrar → deshacer → registrar** | Muestra **solo el último ciclo** (las columnas guardan lo último); la historia completa está en `auditoria`. |
| **Traspaso revertido en el reporte de traspasos (#4)** | Columnas «Excedente» y «Devolución» dicen «— (revertido)» aunque la fila conserve `por_devolver`; las tarjetas suman solo `aplicado`. |
| **Ventana entre aplicar la migración y hacer el push** | El API/web actuales llaman a la firma de 6 parámetros (envoltorio con 0): con excedente reciben `EXCEDE_DESTINO`; sin excedente, todo igual. Antes del push se verifica `count(*) where excedente > 0 = 0`. |
| **Reversa de código o de BD** | Solo con 0 filas con excedente; con excedentes, primero revertir esos traspasos (código y BD juntos). |
| **Excedente absurdo por un dedazo** (788,874.90 contra 78,874.90 ⇒ 710,000.00) | **Pendiente P5**: hoy la #3 lo aceptaría; si Jereff elige el tope (b), `EXCEDENTE_REQUIERE_REVISION`. |
| **Excedente compensado contra otros adeudos** | **Pendiente P4**: hoy solo existe «Devuelto» (con una nota). |
| **Sin ficha / sin JWT** | `ACTOR_INVALIDO` / `SIN_ACTOR` (500 genérico, detalle al log). |
| **Tabla sin filas** | La pestaña muestra el vacío y no hay nada que migrar. |

## 9. Códigos de error por rama (resumen)

| Rama | Códigos posibles |
|---|---|
| Traspasar (nuevos) | `ORIGEN_SOBRANTE` (409; `detalles = {sobrante, sobrantes[], total, cantidadDestino}`) · **`COMPLEMENTO_SIN_COBRAR`** (409) · **`EXCEDENTE_CAMBIO`** (409; `{excedenteEsperado, excedenteCalculado, reparto[]}`) · *(P5, si se adopta)* `EXCEDENTE_REQUIERE_REVISION` (409) |
| Traspasar (siguen) | `CONFIRMACION_REQUERIDA`, `NOTA_INVALIDA`, `FECHA_INVALIDA`, `PARAMETRO_INVALIDO`, `ORIGEN_ES_DESTINO`, `ORIGEN_NO_VALIDO` (400) · `ORIGEN_BLOQUEADO`, `DESTINO_PAGADO`, `DESTINO_SIN_SALDO`, `DEPOSITO_NO_ESTANDAR`, `DEPOSITO_DESTINO_INVALIDO`, `MONEDA_INVALIDA`, `FECHAS_INVALIDAS`, `CLAVE_REVERTIDA`, `ACTOR_INVALIDO`, `OCUPADO` (409) · `DESTINO_NO_ENCONTRADO` (404) · `YA_APLICADO` (200) · `SIN_ACTOR`, `ERROR_INTERNO` (500 genérico; **sin `detalles`**). **`EXCEDE_DESTINO`:** ya no lo emite la firma de 7 parámetros; solo el **envoltorio de 6** (código viejo) cuando habría excedente. |
| Marcar devuelto | `NOTA_INVALIDA`, `FECHA_INVALIDA`, `PARAMETRO_INVALIDO`, `DATOS_INVALIDOS` (Zod) (400) · `TRASPASO_REVERTIDO`, `SIN_EXCEDENTE`, `DEVOLUCION_YA_REGISTRADA`, `ACTOR_INVALIDO`, `OCUPADO` (409) · `TRASPASO_NO_ENCONTRADO` (404) · 403 (permiso) · `SIN_ACTOR`, `ERROR_INTERNO` (500) |
| Deshacer devolución | `MOTIVO_INVALIDO`, `PARAMETRO_INVALIDO`, `DATOS_INVALIDOS` (400) · `TRASPASO_REVERTIDO`, `SIN_EXCEDENTE`, `DEVOLUCION_NO_REGISTRADA`, `ACTOR_INVALIDO`, `OCUPADO` (409) · `TRASPASO_NO_ENCONTRADO` (404) · 403 · 500 genérico |
| Revertir | `MOTIVO_INVALIDO` (400) · **`EXCEDENTE_DEVUELTO`**, `YA_REVERTIDO`, `DESTINO_YA_EMITIO`, `REVERTIR_ANTES_OTRO`, `PAGO_APLICADO`, `ESTADO_INCONSISTENTE`, `ACTOR_INVALIDO`, `OCUPADO` (409) · `TRASPASO_NO_ENCONTRADO` (404) |
| Reporte / exportación | `DATOS_INVALIDOS` (query), 400 por más de 5,000 filas, 403 (permiso), 500 genérico |
