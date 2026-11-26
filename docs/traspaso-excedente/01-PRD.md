# 01 — PRD: Devolución de excedente del traspaso de depósito (pendiente 9)

> Anclado a `00-brief-conceptual.md` (se cita como «00 §3 R1»; **su bloque «ACTUALIZACIÓN» de arriba manda** si choca). Extiende el paquete `docs/traspaso-deposito/` (v2.81.0 + migración #2 v2.86.0).
> Estado: **BORRADOR para el visto bueno de Jereff (2026-11-26), incorporadas las decisiones tras el gate adversarial de 3 Opus** (`02-TRD.md` §11 y §12). El SQL de la ronda 1 está en `05-BACKEND.md` (sha256 `a9bce4c6…7bf4f`); **la ronda 2 del SQL** (R2 estricta, `COMPLEMENTO_SIN_COBRAR`, 7.º parámetro, `CHECK` e índice nuevos) la entrega otro Nicanor y **se sincroniza después**.
> Nada se construye ni se aplica hasta que Jereff apruebe el texto **y** el mockup y autorice el SQL exacto.
> Redactó: Nicanor (Sonnet) para Toribio, 2026-11-26.

## 1. Qué se construye

Hoy el traspaso de depósito **bloquea** cuando los depósitos viejos suman más que el nuevo (error `EXCEDE_DESTINO`): lo que sobra se resuelve «fuera» del sistema y no queda rastro.
Con esta mejora el sistema **traspasa lo que hace falta, cubre el depósito nuevo y deja constancia de lo que sobra como «por devolver» al arrendatario**. Cuando Contabilidad paga ese
dinero (fuera de la plataforma), alguien con permiso lo marca **«Devuelto»**, con fecha y nota.

La plataforma **no mueve dinero**: no crea movimientos bancarios ni pagos (opción «solo constancia», decisión de Jereff, 2026-11-25/26).

## 2. El problema con números

| Dato | Importe |
|---|---|
| Depósito del contrato nuevo (destino) | $500,000.00 MXN |
| Depósitos de los contratos viejos elegidos | $600,000.00 MXN |
| **Hoy** | El sistema rechaza el traspaso. Los $100,000.00 «viven» en un correo o un Excel. |
| **Con esta mejora** | Se aplican $500,000.00, el contrato nuevo queda **en $0.00 por cobrar** (pagado por traspaso) y **$100,000.00 quedan «por devolver»** al arrendatario, visibles en una pantalla para Contabilidad. |

## 3. Para quién y con qué permiso

| Quién | Qué hace | Permiso (clave de `segModulos`) |
|---|---|---|
| **Mónica Echeverry y el equipo de arrendatarios** | Traspasan (con o sin excedente) y revierten; ven los excedentes. | **25** (botón manual); en *Renovar*, **23 y 25**; ver reportes: **20** |
| **Contabilidad** | Paga la devolución fuera de la plataforma y la **marca «Devuelto»** (o la deshace). | **Clave 26** (nueva; **P1**, ver abajo). Para llegar a la pantalla necesita además la **20** (menú *Reportes*). |
| **Jereff (cliente)** | Define alcance, decide lo abierto y **acepta** el producto; **asigna** los permisos. | — |
| **Soporte de la plataforma** | Ve y opera lo mismo que el equipo (regla global); sus acciones quedan **a su nombre**, con auditoría. | `isSupport` (pasa siempre) |

Permisos de la pantalla nueva (**resueltos por Toribio**, `02-TRD.md` §11 #5 y #6):
- **Ver** la pestaña «Excedentes por devolver»: clave **20** (la misma de las demás pestañas de Reportes).
- **Marcar devuelto / Deshacer devolución**: clave **26**.
- **Exportar Excel/PDF**: clave **20 o 25** (la misma excepción que el reporte de «Traspasos de depósito», acuerdo del 2026-11-25; la regla global pide un permiso `<modulo>.exportar`, así que Jereff la confirma: **P7**).
- Quien solo tiene la **25** y trata de revertir un traspaso cuyo excedente ya se devolvió ve el aviso «Pide a Contabilidad que deshaga la devolución»; **no** se le ofrece el botón.

Cifras de hoy (SELECT de producción, 2026-11-26): 14 personas tienen la clave 20 y 8 la 25; **la clave 26 no existe todavía** en `segModulos` (existen 20–25 y 30–36).

Avisos operativos para Jereff al asignar la clave 26:
- Los permisos de una persona se cargan al **iniciar sesión**: Contabilidad debe volver a entrar (o recargar) tras recibir la 26.
- Las **plantillas de permisos** (hay 7 activas, ninguna con la 26): al aplicar una plantilla a una persona con la opción «reemplazar todos», **la 26 se borra en silencio**. Hay que asignar o ajustar plantillas a mano; es acción de Jereff.

### 3.1 Decisiones pendientes de Jereff

*Cada una cambia lo que él ve o lo que paga; decide Jereff. Entre paréntesis, la recomendación de Toribio.*

| # | Pregunta | Ejemplo no técnico | Recomendación |
|---|---|---|---|
| **P1** | ¿Quién marca «Devuelto»? | Mónica registra el traspaso y Contabilidad paga. ¿Un permiso nuevo («Marcar devolución de excedente», **clave 26**) para que quien traspasa no sea quien confirma que el dinero salió, o se reusa el permiso de editar planes (**25**) y cualquiera que traspasa también puede marcar «Devuelto»? | **Clave 26.** Requiere agregar una fila a `segModulos` (acción aparte, con autorización de Jereff) y que Jereff la reparta. Si decide la 25, cambiar es cambiar un número (constante `PERMISO_DEVOLUCION_EXCEDENTE`). |
| **P2** | ¿La casilla «Entiendo que $X quedan por devolver al arrendatario» es obligatoria? | Al traspasar $600,000 contra un depósito nuevo de $500,000, la persona debe marcar que entiende que $100,000 quedan por devolver. | **Obligatoria.** Además ahora **viaja al servidor**: la cifra que aceptó se compara con la que calcula la base; si cambió mientras revisaba, no se aplica («El reparto cambió mientras lo revisabas. Revisa de nuevo»). |
| **P3** | ¿La devolución es en **un solo pago** o a veces en **parcialidades**? | Contabilidad devuelve $100,000 en una transferencia, o en dos de $50,000. | **Un solo pago** (la nota cita el folio). Si hacen parcialidades, es otro diseño (importe devuelto y movimientos). |
| **P4** | ¿El excedente a veces se **compensa contra otros adeudos** del arrendatario (renta vencida) en vez de devolverse? | Sobran $30,000 pero el arrendatario debe $20,000 de renta: ¿se le devuelven $30,000 o se descuentan y se le devuelven $10,000? | **Preguntar.** Hoy solo existe «Devuelto» (con una nota); si hay compensaciones es un tercer desenlace y se diseña aparte. |
| **P5** | ¿**Tope** al excedente? Dos depósitos reales de producción parecen error de captura y hoy la #2 los rechaza, pero la #3 los aceptaría. | `PDP_251229221212_760816fb` tiene **$788,874.90** contra un destino de $78,874.90 ⇒ excedente **$710,000.00** (un «8» de más); `PDP_260701155730_194e7562` tiene $198,857.84 contra $29,956.90 ⇒ **$168,900.94** (22 veces la renta). Otro caso real deja $3.00. | **(b) Rechazar con `EXCEDENTE_REQUIERE_REVISION` si el excedente es mayor que el depósito nuevo**: se paran los dos casos reales y el de $3.00 pasa. Opción (a): sin tope y corregir esos dos datos (corregir datos es decisión de Jereff). **El tope NO está implementado: se espera su respuesta antes de aplicar.** |
| **P6** | El **asistente de soporte** puede leer la nota de la devolución (folios bancarios) y quién la registró. ¿Es intencional? | Un agente de soporte pregunta «¿cuándo se devolvió el excedente de Deumex?» y el asistente responde con el folio. | **Sí, intencional.** |
| **P7** | Exportar la pestaña «Excedentes por devolver» con la clave **20 o 25**, igual que el reporte de traspasos. | Quien puede ver reportes (20) o editar planes (25) descarga el Excel o el PDF. | **Sí** (misma excepción de la regla `<modulo>.exportar` acordada el 2026-11-25). |
| *(sin número)* | **Hallazgo:** la restricción de reversa de la migración #1 deja pasar una fila «revertida» **sin motivo** (hueco de lógica de 3 valores; las funciones siempre lo llenan, sin daño hoy). ¿Se corrige en esta migración? | Revertir un traspaso siempre pide motivo; la tabla no lo exige por sí sola. | **Sí:** la tabla está en 0 filas, riesgo nulo. |

### 3.2 Resuelto por Toribio (informativo; Jereff lo verá en el mockup)

- **¿De qué contrato «sale» el excedente cuando dos contratos empatan en fecha de inicio?** Los orígenes se aplican del más antiguo al más reciente: por **fecha de inicio**, luego por **fecha de fin**, luego por el **identificador del contrato** (esto último solo da determinismo). El formulario **nombra** el contrato que aporta el excedente antes de confirmar. Caso real: en Deumex, nave A 2025 y nave B 2025 empiezan **y terminan** el mismo día (2025-10-17 / 2026-10-16), así que el excedente cae en el de identificador mayor (nave B 2025).
- **Ver la pestaña = 20; marcar/deshacer = 26; exportar = 20 o 25.** El permiso 26 requiere la 20 para llegar a la pantalla.
- **Rechazo «estricto» de contratos que no hacen falta** (R2): ver §4.
- **Cadena de traspasos:** no se puede cargar un excedente a un contrato cuyo **complemento aún no se cobró** (§4 regla 3).

## 4. Reglas de negocio (resumen en lenguaje llano; detalle en 00 §3 y 02-TRD §2)

1. **Se eligen contratos, nunca se teclean montos** (igual que hoy). Los contratos viejos se aplican **del más antiguo al más reciente** (fecha de inicio, luego fecha de fin, luego identificador); cada uno aporta su disponible **completo**, salvo el último que haga falta.
2. **Nada sobrante (estricto):** si quitando **cualquiera** de los contratos elegidos el depósito nuevo igual queda cubierto, el sistema **rechaza** y nombra el primero (en orden de aplicación) que no hace falta; si hay varios, todos sobran. Así **el excedente siempre es menor que cualquier contrato elegido** y nunca queda un contrato con $0 aplicado ni cargado con un excedente evitable.
3. **Cadena:** si el contrato que cargaría el excedente **recibió un traspaso** y su propio **complemento todavía no se cobró** (queda pendiente en *Aplicar pago*), el sistema **rechaza**: «El contrato {X} recibió un traspaso y su complemento todavía no está cobrado. Cóbralo con Aplicar pago antes de traspasar su excedente.» (evita «devolver» dinero que nunca entró).
4. El excedente es **lo que sobra del contrato más reciente que hizo falta**. Ese contrato queda con disponible $0 (su excedente ya está «por devolver» y no se puede volver a traspasar).
5. El depósito nuevo con excedente **siempre queda en $0** y se marca «Pagado por traspaso» (sin pago bancario).
6. **El excedente que la persona acepta viaja a la base:** si entre su vista previa y el envío el reparto cambió (otra persona traspasó al mismo destino, p. ej.), **no se aplica** y se le pide revisar de nuevo.
7. **Ciclo del excedente:** `Por devolver` → `Devuelto` (fecha no futura y no anterior al traspaso, nota de 10 a 400 caracteres —p. ej. folio de la transferencia—, quién y cuándo). Se puede **deshacer** (motivo de 5 a 400 caracteres; queda registrado el **último** motivo, quién y cuándo; la historia completa queda en la auditoría). Nada se borra. El mismo folio puede repetirse (no se valida).
8. **Revertir el traspaso:** con el excedente «por devolver», se revierte completo (el excedente desaparece del reporte y el contrato de origen recupera su depósito entero). Con el excedente «devuelto», **se bloquea** («El excedente de este traspaso ya se devolvió: primero deshaz la devolución.»).
9. **Centavos:** el excedente se **muestra a 2 decimales** (p. ej. un excedente guardado como 24,005.787 se ve «$24,005.79»); la base **no redondea**. Los montos traspasados siguen mostrándose con hasta 4 decimales.
10. Es dinero real ya recibido por SPH: devolverlo es una salida **fuera** del sistema. Por eso «Devuelto» exige permiso propio y deja rastro (auditoría + historial del contrato).

## 5. Alcance

**Entra:**
1. Traspasar con excedente desde el botón manual **y** dentro de *Renovar* (vista previa del excedente, desglose por contrato, casilla de enterado, errores «contrato que ya no hace falta», «complemento sin cobrar» y «el reparto cambió»).
2. Franja «Depósito de garantía» del contrato con chip «Por devolver» / «Devuelto».
3. **Pestaña «Excedentes por devolver»** en *Arrendatarios › Reportes*: tarjetas, tabla con filtros por columna, exportación Excel/PDF armada por el servidor y acciones «Marcar devuelto» / «Deshacer devolución».
4. Modal «Marcar devuelto» y modal «Deshacer devolución».
5. Revertir con las dos ramas (con y sin devolución registrada).
6. Que *Aplicar pago*, el dashboard de cobranza, el *Estado de cuenta*, el *Historial* del contrato, el reporte de traspasos (pendiente 4, **ya commiteado en v2.87.0**, commit `57fb0d8`: columnas «Excedente» y «Devolución») y el asistente de soporte **conozcan** el excedente.
7. Compatibilidad: si la migración se aplica **antes** del push, la API y la web actuales **siguen funcionando** (cuando habría excedente, la base responde el rechazo de siempre, `EXCEDE_DESTINO`).

**No entra** (00 §7): movimientos bancarios o conciliación del pago real · devolución del depósito completo al terminar un contrato **sin** traspaso (otro flujo) · excedente con monedas distintas (ya imposible: los candidatos exigen la misma moneda) · devolución en parcialidades (P3) · compensación contra adeudos (P4) · el cierre de seguridad de la plataforma (`02-TRD.md` §6 y §12, tema aparte).

## 6. Historias y criterios de aceptación verificables

Cifras base: **A** = depósito nuevo $500,000.00 y viejos $600,000.00 (las del brief; se derivan de las reglas) · **B** = «tipo Deumex» con 3 decimales: depósito nuevo ficticio de **$450,000.123** con los dos depósitos reales de $237,002.955 (el destino real de $500,645.02 **no** genera excedente con ellos).

La #3 se probó en un Postgres desechable (informe `temp/traspaso-deposito/migracion-3/resultados.md`, **ronda 1**: **224 ✔ nuevas, 0 ✘**; regresión 394 ✔ con las mismas 8 fallas viejas de la #2). Con la **ronda 2** (R2 estricta) cambian por diseño las expectativas de los casos marcados «cambia»; los demás **no cambian** (derivado de la regla; se confirma con el informe de la ronda 2).

| Caso de laboratorio | Cifras (destino · orígenes) | Resultado (ronda 1) | Con R2 estricta |
|---|---|---|---|
| E3 / E3b (arreglo invertido) | 500,000 · 400,000 (antiguo) + 300,000 (reciente) | antiguo `400,000 / 0`; reciente **monto 100,000 · excedente 200,000**; destino en 0 | no cambia |
| E4 | 500,000 · 200,000 + 250,000 + 300,000 | aceptado con excedente 250,000 | **cambia: `ORIGEN_SOBRANTE`** (250,000 + 300,000 ya cubren sin el de 200,000) |
| E5 | 500,000 · 400,000 + 200,000 + 100,000 | sobrante = el tercero | **cambia:** sobrante = el 2.º; `sobrantes` = el 2.º y el 3.º |
| E5b (frontera) | 500,000 · 500,000 + 100,000 | `ORIGEN_SOBRANTE` (el reciente) | no cambia |
| E5c | 100,000 · 300,000 × 3 | sobrante = el 2.º; sobrantes = 2.º y 3.º | **cambia:** sobrante = el 1.º; sobrantes = los tres |
| T8 | 500,000 · 400,000 × 3 | sobrante = el 3.º | **cambia:** sobrante = el 1.º; sobrantes = los tres |
| T8c | 500,000 · segundo origen de 400,000 contra un remanente de 100,000 | `monto 100,000 · excedente 300,000` | no cambia |
| E6 | 450,000.123 · 237,002.955 + 237,002.955 (mismo inicio y fin) | A 2025 completo; B 2025 **monto 212,997.168 · excedente 24,005.787** | no cambia |
| E6b | 100,000.12345678 · 60,000.12345678 + 60,000.00000001 | `60,000.12345678/0` y `40,000/20,000.00000001` | no cambia |
| N4 *(caso real, validador)* | 80,197.45 · 40,197.45 + 80,197.45 (arrendador `4BFRMc0SVdOlqpS`) | aceptado con excedente 40,197.45 cargado al contrato equivocado | **`ORIGEN_SOBRANTE`**: sobra el de 40,197.45 |
| N5 *(validador)* | 400,000 · 50,000 (antiguo) + 500,000 (reciente) | aceptado: `50,000/0` y `350,000/150,000` | **`ORIGEN_SOBRANTE`**: sobra el antiguo de 50,000 |
| N8 *(validador; cadena)* | A (100,000) → B (depósito 150,000, complemento 50,000 sin cobrar) → C (120,000) | B→C aceptado con excedente 30,000 | **`COMPLEMENTO_SIN_COBRAR`** |

### H1 — Traspasar con excedente (botón manual)
*Como Mónica, quiero traspasar un depósito viejo mayor al nuevo y que el sistema deje constancia de lo que sobra.*
1. **A1 — un origen de $600,000.00:** se aplican **$500,000.00**; **excedente $100,000.00**; el destino queda en **$0.00** con `fecPago` = fecha del traspaso y etiqueta «Pagado por traspaso»; el origen queda con **disponible $0.00**.
2. **A2 — dos orígenes de $300,000.00 (uno más antiguo, otro más reciente):** el antiguo aplica **$300,000.00 completos**; el reciente aplica **$200,000.00** y su excedente es **$100,000.00**; suma aplicada = $500,000.00 exacta; destino en $0.00.
3. Se crean **tantas filas como orígenes** (A1: 1; A2: 2); **solo** la fila del contrato más reciente lleva excedente y estado `por_devolver`, y es la **última del envío** (la que deja el destino en 0); en un envío hay **a lo sumo una** fila con excedente.
4. El orden de aplicación es **del más antiguo al más reciente aunque la persona los marque al revés** (lab E3b).
5. Sin la nota (≥ 10 caracteres), la fecha, la casilla «Confirmo que el depósito del contrato anterior fue recibido» y (si P2 = obligatoria) la casilla de enterado del excedente, **no se puede confirmar**.
6. La respuesta de la operación dice: lo **traspasado** (suma de lo aplicado), el **excedente** y lo que queda **por cobrar** ($0.00 con excedente). La tarjeta «Traspasado (esta operación)» muestra **lo aplicado** ($500,000.00 en A), no la suma de los disponibles.
7. **El reparto cambió (P2 atada a la base):** si entre la vista previa y el envío otra persona cambió el destino o un origen, la operación **no se aplica**: «El reparto cambió mientras lo revisabas. Revisa de nuevo.» con [Recargar], y la vista previa se rehace con el reparto nuevo. Un envío con la cifra distinta **nunca** crea un excedente que nadie aceptó.

### H2 — Traspasar con excedente al renovar
*Como Mónica, al renovar con un depósito nuevo menor al anterior, quiero que el excedente se registre en el mismo paso.*
1. En *Renovar*, con depósito nuevo $500,000.00 y el contrato renovado ($600,000.00) preseleccionado, el formulario muestra **«Sobran $100,000.00 MXN»** antes de registrar.
2. Tras registrar, el modal dice «Renovación registrada», el depósito traspasado ($500,000.00), **«Por cobrar $0.00»** y **«quedan $100,000.00 por devolver al arrendatario»**.
3. Si el traspaso falla después de crear el plan, el plan **queda creado** y se ofrece **Reintentar** con la misma clave (no se duplica; no se vuelve a crear el plan; un reintento ya aplicado devuelve lo mismo, con su excedente). Si el motivo es «contrato que ya no hace falta» o «el reparto cambió», **no** se ofrece Reintentar (volvería a fallar): se indica usar el botón «Traspasar depósito» del contrato.

### H3 — Rechazo cuando un contrato ya no hace falta (R2 estricta)
1. **A3:** depósito nuevo $500,000.00; orígenes $500,000.00 (más antiguo) y $100,000.00 (más reciente) → se **rechaza** nombrando el que sobra (aquí, el reciente): «ya no hace falta: el depósito nuevo se cubre sin él. Quítalo». **No se escribe nada** (lab E5b).
2. **Un antiguo que no hace falta (N5):** depósito nuevo $400,000.00; orígenes $50,000.00 (antiguo) y $500,000.00 (reciente) → se rechaza nombrando al de **$50,000.00** (el reciente solo ya cubre); no se acepta cargar al reciente un excedente de $150,000.00 evitable.
3. **Caso real de producción (N4):** un arrendador con contratos de $80,197.45 y $40,197.45 que terminan el mismo día, contra un destino de $80,197.45: elegir ambos se rechaza (sobra el de $40,197.45).
4. Si sobran varios (E5c), se nombra el primero y la pantalla resalta **todos**; basta quitarlos.
5. En pantalla ese contrato sale resaltado y el botón de confirmar queda **deshabilitado** antes de enviar; si aun así llega al servidor, el servidor lo rechaza con el mismo texto.

### H4 — Caso «tipo Deumex» con 3 decimales
1. **B (lab E6):** destino $450,000.123; orígenes A 2025 ($237,002.955) y B 2025 ($237,002.955), ambos del 17/10/2025 al 16/10/2026. Por el desempate de identificador, **B 2025 es «el más reciente»** (`PDP_260313184109_26812019`).
2. Fila A 2025: monto **$237,002.955**, excedente 0. Fila B 2025: monto **$212,997.168**, excedente **24,005.787 guardado** (se muestra **«$24,005.79»**: 2 decimales). Suma de montos = **$450,000.123** exacta (237,002.955 + 212,997.168); el destino pasa 450,000.123 → 212,997.168 → 0.
3. Los **montos** traspasados se ven cuadrados (hasta 4 decimales); la **base no redondea** el excedente.

### H5 — Sin excedente: todo igual que hoy
1. Con orígenes que **no** superan el depósito nuevo (Deumex real: $474,005.91 contra $500,645.02) el resultado es el de siempre: **por cobrar $26,639.11**, excedente 0, sin chip ni casilla extra, sin cambio de textos.
2. Si la suma es **igual** al depósito nuevo, el destino queda en $0.00 «Pagado por traspaso» y **no** hay excedente (lab E2).
3. Un traspaso sin excedente se comporta idéntico en API, BD y pantallas (pruebas de no regresión; regresión de BD 394 ✔).

### H6 — Ver los excedentes por devolver
*Como Contabilidad, quiero una pantalla con todo lo que debo devolver.*
1. Pestaña **«Excedentes por devolver»** en *Arrendatarios › Reportes* con 4 tarjetas «Por devolver · MXN», «Por devolver · USD», «Devueltos · MXN», «Devueltos · USD» (MXN y USD **nunca se suman**).
2. Tabla con **filtros por columna** estilo Excel, orden y buscador; **no** muestra traspasos revertidos (aunque la fila revertida conserve su excedente en la base). Orden inicial: fecha del traspaso, la más reciente primero.
3. Exportación **Excel y PDF** que respeta e imprime los filtros activos; **la arma el servidor** (el cliente solo manda los criterios); lo que se ve en pantalla coincide con lo que sale en el archivo (prueba de paridad).
4. Estado de carga animado, estado vacío («Aún no hay excedentes por devolver») y de error.

### H7 — Marcar devuelto
1. Con el permiso de P1, en una fila «Por devolver» aparece **«Marcar devuelto»**; sin el permiso la columna «Acción» **no se muestra** y el servidor responde 403.
2. El modal pide fecha (dd/mm/aaaa; no futura; no anterior a la fecha del traspaso), nota o folio (≥ 10 caracteres) y la casilla «Confirmo que se devolvieron $100,000.00 MXN a <arrendatario>».
3. Al confirmar, la fila pasa a **«Devuelto»** con fecha, nota, **quién** y **cuándo**; aparece en el Historial del contrato; el chip del contrato pasa a verde «Devuelto el dd/mm/aaaa».
4. Si dos personas lo marcan a la vez o hay doble clic, **solo una** lo registra; la otra recibe «Este excedente ya fue marcado como devuelto» y **no** se sobrescribe la fecha ni la nota de la primera (lab casos de concurrencia X6).

### H8 — Deshacer devolución
1. En una fila «Devuelto» aparece **«Deshacer devolución»** (mismo permiso). Pide **motivo** de 5 a 400 caracteres.
2. La fila vuelve a **«Por devolver»**; la fecha, nota y actor de la devolución se limpian, y quedan registrados el **motivo, quién y cuándo** del «deshacer» (el último; la historia completa queda en la auditoría).
3. Deshacer una devolución que no está registrada responde «no hay nada que deshacer» (sin cambios). Volver a marcar «Devuelto» **no** borra el rastro del último «deshacer».
4. El *Historial* del contrato muestra **solo el último ciclo** devolver/deshacer; la historia completa vive en la auditoría (no hay pantalla nueva).

### H9 — Revertir un traspaso con excedente
1. **Excedente «por devolver»:** *Revertir* funciona; el destino recupera exactamente el monto aplicado de esa fila (A1: vuelve a $500,000.00 por cobrar), el excedente **desaparece** de la pestaña (la fila queda `revertido`) y el origen recupera su disponible **completo** ($600,000.00 en el caso A; lab R6a, con otras cifras, mismo resultado).
2. **Excedente «devuelto»:** *Revertir* se **bloquea** con «El excedente de este traspaso ya se devolvió: primero deshaz la devolución.» y, si la persona tiene la clave 26, ofrece la acción **«Deshacer devolución»**; si no, dice «Pide a Contabilidad que deshaga la devolución».
3. Las demás reglas de reversa (orden inverso, pago aplicado, etc.) **no cambian**: en A2 hay que revertir primero la fila del contrato más reciente.
4. Nada se borra: la fila queda `revertido` con motivo, quién y cuándo.
5. *Corregir una fila antigua ya devuelta* obliga a deshacer una devolución que sí ocurrió (queda auditado); se documenta como procedimiento en la KB.

### H10 — El resto de la plataforma conoce el excedente
1. *Aplicar pago* y el dashboard de cobranza **no ofrecen cobrar** el depósito de un origen con excedente (queda en $0 por cobrar).
2. *Estado de cuenta* del origen: el renglón 0 **no suma al pendiente** y dice «Traspasado → … · Por devolver $100,000.00» (o «Devuelto»); la cabecera muestra «Traspasado» = **lo aplicado** y «Por devolver».
3. *Historial* del contrato: «Depósito traspasado» incluye el excedente; hay renglones «Excedente devuelto» y «Devolución deshecha» con quién, cuándo y por qué.
4. El **asistente de soporte** puede explicar por qué un contrato muestra «por devolver» (conoce `excedente` y `estadoExcedente`, y que solo cuentan las filas `aplicado`).
5. El **reporte de traspasos** (pendiente 4) suma las columnas «Excedente» y «Devolución»; en un traspaso **revertido** ambas dicen «— (revertido)» (nunca un «Por devolver» fantasma) y las tarjetas suman **solo** los aplicados.
6. Un origen con excedente sale en la lista de candidatos de otro traspaso **bloqueado**: «Su depósito ya se aplicó a otro contrato (incluye $100,000.00 por devolver al arrendatario).»; si el excedente ya se devolvió, el texto dice «devuelto», no «por devolver».

### H11 — Dinero y seguridad
1. **La plataforma no mueve dinero:** antes y después de cualquier traspaso con excedente o devolución, los conteos de `movbancarios` y `arre_pagos` **no cambian**.
2. Toda acción queda auditada con el **actor del JWT** (nunca suplantando); soporte opera a su nombre.
3. El cliente **nunca** envía montos: manda el **excedente que aceptó** (para compararlo), y el servidor calcula y decide.
4. Ningún mensaje de error filtra texto de la BD, tablas ni columnas (ni los detalles de un error interno).
5. El candado de la BD que protege el depósito traspasado **sigue igual** (editar el importe del origen con excedente, marcar su pago o borrar su partida se rechaza; lab p22).
6. **Compatibilidad:** con la migración aplicada y el código viejo todavía desplegado, un traspaso que produciría excedente responde el rechazo de siempre (`EXCEDE_DESTINO`) y los demás se comportan igual.

## 7. Métricas de éxito

1. Mónica registra un traspaso con excedente **sin salir del sistema** y sin editar la BD (caso A y caso B).
2. Contabilidad ve en **una pantalla** todo lo pendiente de devolver, por divisa, y puede exportarlo.
3. **Cero diferencias** entre la suma de excedentes del reporte y lo registrado en los traspasos aplicados.
4. **Cero** movimientos bancarios o pagos creados por estas funciones.
5. **Cero regresiones** en traspasos sin excedente (mismas respuestas y textos que hoy).
6. Jereff puede responder «¿quién marcó esto como devuelto y cuándo?» con la pantalla (último ciclo) y, para la historia completa («¿quién lo deshizo y por qué, antes?»), con la auditoría.

## 8. Limitaciones y decisiones abiertas

- **Abiertas para Jereff:** **P1** a **P7** y el hallazgo de la restricción de reversa (§3.1). **El tope de P5 no está implementado**; se decide antes de aplicar.
- La tabla de traspasos tiene **0 filas** en producción (verificado 2026-11-26): no hay datos que migrar; esta mejora es aditiva.
- En producción **no se pueden probar traspasos con datos demo y «limpiarlos»**: la tabla no admite `DELETE` (por diseño); una prueba real quedaría para siempre como fila `revertido` y bloquearía borrar sus contratos. La verificación posterior se hace **solo de lectura** y con bloques de prueba con *rollback* (ver `06-PLAN.md`).
- **Riesgo de plataforma, tema aparte (no es de esta mejora):** existen funciones heredadas de SQL arbitrario y de «desaplicar pago» abiertas a la llave pública en producción; el gate adversarial las reportó como ALTA preexistente. Aplicar la #3 **suma objetivos** de dinero a ese hueco pero no lo causa; el cierre lo decide Jereff por separado (`02-TRD.md` §12).
- Sin verificar: el nombre final de la clave 26 en `segModulos` (propuesta: módulo «Arrendatarios», sección «Planes de Renta», área **`Devolucion`**, única en esa sección) y la forma exacta del SQL de la ronda 2.
