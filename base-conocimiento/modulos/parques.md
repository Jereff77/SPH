---
modulo: Parques
estado: desarrollado          # desarrollado | parcial | stub (pendiente)
version_doc: 1.4
ultima_actualizacion: 2026-12-16
submodulos: [Parques, Disponibilidad, Historial de la nave]
rutas: [/parques, /parques/disponibilidad]
claves_permiso: [700, 701, 702, 710, 720]
tablas: [parques, naves, v_naves, v_disponibilidad, propiedades, arrenPropiedades, arrePdp, pdp, raPdp, rgPdp, auditoria, catUsers, inversionista, kvasAsignados]
palabras_clave: [parque, parque industrial, nave, bodega, local, lote, manzana, mza, KVA, kva, energia, disponibilidad, terreno, construccion, GYM, coworking, cafeteria, inquilino, arrendatario, dueño, inversionista, historial de la nave, trazabilidad de la nave, "línea de tiempo de la nave", "quién desvinculó la nave", "por qué se desvinculó", "motivo de la baja", "vida de la nave", "por dónde ha pasado la nave", "no veo el botón para crear un parque", "no me deja poner la nave como vendida", "el arrendatario aparece vacío", "la cantidad de naves no coincide", "la nave aparece duplicada", "aparece un arrendatario que ya se fue", "arrendatario fantasma", "sale dos veces la misma nave", "aparece un dueño que ya no es", "propietario fantasma", "metraje", "no me deja guardar la nave", "no me deja editar el terreno", "no me deja cambiar la construccion", "nave vendida no guarda", "bitácora de la nave", "quién cambió la escrituración de la nave", "evento Escrituración"]
relacionado_con: [kvas, propietarios, arrendatarios, fideicomiso, auditoria-y-ver-como, configuraciones]
---

# Módulo: Parques

> Cómo leer este documento (para el agente): primero la sección **Identificación** para confirmar
> que el tema corresponde a este módulo; luego **Modelo de datos** y **Detalles no obvios** para
> responder con precisión; y **Diagnóstico** cuando el usuario reporta un problema.

## 1. Identificación

- **Propósito:** administrar el catálogo de **parques industriales** y sus **naves** (las unidades
  rentables/vendibles dentro de un parque). Es la base sobre la que operan Propietarios,
  Arrendatarios y CxP.
- **A quién sirve:** personal de operaciones/comercial que da de alta parques, genera naves y
  consulta su disponibilidad.
- **Sinónimos del usuario:** a una **nave** el usuario puede llamarla "bodega", "local", "lote" o
  por su etiqueta personalizada (p. ej. "GYM", "Coworking", "Cafetería"). A un **parque** lo puede
  llamar "parque industrial" o por su nombre (Actitek, Acupark, Norponiente, Spartek…).

## 2. Pantallas y rutas

| Pantalla | Ruta v2 | Permiso | Qué hace |
|---|---|---|---|
| Parques | `/parques` | 700 (ver) | Lista de parques + tarjetas de KVA's + tarjetas de naves del parque seleccionado. |
| Disponibilidad | `/parques/disponibilidad` | 710 | Tablero de naves por parque con su situación y ocupante. |
| Editar nave (modal) | dentro de `/parques` | 700 | Editor de la nave con pestañas **Datos** e **Historial** (la trazabilidad/línea de tiempo de la nave — ver §4b). |

Equivalente en v1 (FlutterFlow): `lib/pages/web_app/i03_parques/` (`parques`, `disponibilidad`).

## 3. Permisos (claves de `segModulos`)

| Clave | Área | Habilita |
|---|---|---|
| **700** | Módulo Parques | Acceder/ver el módulo Parques (lectura). |
| **701** | Agregar Parques | Botón/endpoint para **crear un parque nuevo**. |
| **702** | Agregar Naves | Botón/endpoint para **agregar naves** a un parque existente. |
| **710** | Disponibilidad | Acceder al submenú Disponibilidad. |

> La autorización es **server-side** (el backend valida la clave con el JWT). La edición de una nave
> es parte del módulo (700). Los botones de la UI se ocultan según el permiso, pero la barrera real
> está en el backend (responde 403 si falta el permiso).

## 4. Modelo de datos

### Tabla `parques`
PK `idParque` (texto, generado en el servidor). Un registro por parque.

| Columna | Tipo | Significado / notas |
|---|---|---|
| `idParque` | text | PK. Identificador del parque. |
| `nomParque` | text | Nombre del parque. |
| `direccion` | text | Domicilio. |
| `naves` | bigint | Cantidad de naves del parque (ver gotcha #1). |
| `kvasMt` | numeric(12,2) | Capacidad eléctrica en **MEDIA** tensión (KVA). Antes `kvasAlta`. |
| `kvasBt` | numeric(12,2) | Capacidad eléctrica en **BAJA** tensión. Antes `kvasMedia`. |
| `kvasMtDisponibles` | numeric(12,2) | KVA de media sin asignar. **Puede ser NEGATIVO** (sobregiro real). Lo recalcula la BD. |
| `kvasBtDisponibles` | numeric(12,2) | KVA de baja sin asignar. Mismo criterio. |
| `kvasMtUtilizados` | numeric(12,2) | **GENERADA** = `kvasMt − kvasMtDisponibles`. No se escribe. |
| `kvasBtUtilizados` | numeric(12,2) | **GENERADA** = `kvasBt − kvasBtDisponibles`. No se escribe. |
| `idAcometida` | uuid | Acometida de la que cuelga el parque (ver [kvas.md](kvas.md)). |
| `status` | bool | Activo (true). |
| `esTicket` | bool | Marca registros que son "contenedor de tickets", no parques reales. |
| `idUser`, `fc` | text/ts | Auditoría básica de creación. |

Filtro habitual: `status = true AND esTicket = false`.

### Tabla `naves`
PK `idNave` (texto, generado en el servidor). Un registro por nave; pertenece a un parque (`idParque`).

| Columna | Tipo | Significado / notas |
|---|---|---|
| `idNave` | text | PK. |
| `idParque` | text | Parque al que pertenece. |
| `numNave` | int | **Consecutivo** numérico dentro del parque (1..N). |
| `numNaveNAME` | text | **Etiqueta visible** de la nave. Por defecto es el consecutivo, pero es **personalizable** (p. ej. "GYM"). |
| `situacion` | text | Estado comercial: `Disponible`, `Apartado`, `Bloqueado`, `Vendida`. |
| `mza` | int | Manzana. Default 0. |
| `lote` | int | Lote. Default 0. |
| `terreno` | double | m² de terreno. Default 0. |
| `construccion` | double | m² de construcción. Default 0. |
| `precio` | double | Precio. Default 0. |
| `fecEntrega` | date | Fecha estimada de entrega (puede ser null). |
| `Arrendada` | bool | Marca si la nave está bajo arrendamiento. Default false. |
| `status` | bool | Activo. Default true. |
| `fum`, `fumUser` | ts/text | Última modificación (fecha y usuario). |

### Vista `v_naves` (lectura del detalle de naves)
Une `naves` + `propiedades` (dueño) + `inversionista` (razón social del dueño) + `arrenPropiedades`
(arrendatario). Campos clave: `razonsocial` = **nombre del dueño/inversionista**, `idArrendador` =
id del **arrendatario** (ver gotcha #2), `nomDescriptivo`, `tienePdp`, `pdpActivo`.

### Vista `v_disponibilidad` (tablero comercial)
Por nave: `situacion`, `nombre` (ocupante), `idPropiedad`, `idInversionista`, datos físicos. Se filtra
por `idParque`.

## 4b. Historial / trazabilidad de la nave (v2.56.0)

En **Parques → editar una nave → pestaña "Historial"** se ve la **línea de tiempo de la nave**: por dónde
ha pasado a lo largo de su vida, con **quién hizo cada cosa, cuándo y con qué motivo**. Cubre las dos
dimensiones de la nave (venta y renta).

### De dónde sale (clave)
- **NO existe una bitácora aparte de la nave.** El historial se **RECONSTRUYE desde la tabla `auditoria`**
  (la bitácora general del sistema, llenada por los triggers `trg_auditoria`). Endpoint
  `GET /parques/naves/:idNave/historial` (clave 700). Ventaja: el **actor** de cada evento se toma del
  **JWT verificado** (no falsificable), así que el "quién" es confiable.
- El backend **traduce** cada registro crudo de auditoría a un evento legible; **no** expone el jsonb
  técnico al usuario. Solo alcanza lo que la auditoría v2 capturó (desde ~junio 2026); los movimientos
  anteriores (v1/Flutter, o cambios directos en BD) aparecen como "Sistema (v1)" / "Cambio directo en BD",
  o no aparecen. Es el límite honesto del historial.

### Qué eventos muestra
| Dimensión | Eventos |
|---|---|
| **Venta** | Vinculada a venta (con inversionista) · Desvinculada de venta (+ motivo) · Plan de pagos creado · Renta Administrada/Garantizada creada · **Escrituración** (v2.88.0: cambio de estatus Escriturada/Pendiente y/o de la fecha de escrituración, «Pendiente → Escriturada · Fecha de escrituración: — → 07/03/2026»; vive en `naves.escriturada`/`fechaEscrituracion`, se captura en Ventas ▸ Escrituras; los cambios anteriores al 16/12/2026 salen igual, venían de la auditoría de `pdp`) |
| **Renta** | Vinculada a renta (con arrendatario) · Liberada de renta (+ motivo) · Plan de renta creado / renovado / cancelado (+ motivo) / finalizado |
| **Nave** | Nave creada · Cambio de situación · Datos de la nave actualizados (terreno, construcción, precio, manzana, lote, etiqueta, fecha de entrega — detalle campo por campo, antes → después) |

### El "por qué": columna `motivoBaja`
Al **desvincular** una nave de venta (Propietarios) o **liberar** una de renta (Arrendatarios) se **pide un
motivo**, que se guarda en `propiedades.motivoBaja` (venta) o `arrenPropiedades.motivoBaja` (renta) y queda
auditado. El actor y la fecha viven en `auditoria` (no se duplican). Ese motivo es el que aparece en la línea
de tiempo. Ambas operaciones son **baja lógica** (`status=false`): NO borran el vínculo (ver gotcha #8).

## 5. Reglas de negocio y validaciones

- Al **crear un parque** se generan automáticamente sus naves (cantidad indicada), todas en
  situación `Disponible`, numeradas 1..N. Operación atómica: si falla la generación de naves, se
  deshace el parque (no quedan parques a medias).
- Al **agregar naves** a un parque existente, el consecutivo **continúa** desde la última nave
  (`max(numNave) + 1`).
- La situación **`Vendida` NO se asigna desde el editor de naves**; solo desde el módulo
  **Propietarios** (al asignar un inversionista). El editor solo permite `Disponible`, `Apartado`,
  `Bloqueado` (ver gotcha #3).
- La **etiqueta** (`numNaveNAME`) es obligatoria y personalizable.
- Límite de naves a generar de una vez: 300.

## 6. Flujos paso a paso

- **Crear un parque:** Parques → botón "+" (requiere permiso 701) → nombre, domicilio, nº de naves,
  KVA's Alta/Media → "Crear parque". Se generan las naves automáticamente.
- **Agregar naves a un parque:** seleccionar el parque → "+ Agregar naves" (requiere 702) → indicar
  cuántas → se crean Disponibles continuando el consecutivo.
- **Renombrar una nave (GYM, Coworking…):** editar la nave (✎) → campo "Etiqueta de la nave".
- **Cambiar datos físicos / situación:** editar la nave → manzana, lote, terreno, construcción,
  precio, fecha; situación entre Disponible/Apartado/Bloqueado.
- **Ver disponibilidad:** Disponibilidad → elegir parque → tabla con situación y ocupante; filtros y
  orden disponibles.

## 7. ⚠️ Detalles no obvios (gotchas)

1. **`parques.naves` vs. conteo real:** en v1 este campo guardaba por error las KVA's Alta. En v2 se
   corrigió (guarda la cantidad real) y, además, la lista muestra el **conteo real** de naves
   (`COUNT` sobre `naves`), no el campo.
2. **`idArrendador = idInversionista`:** el **arrendatario** de una nave es también un registro de la
   tabla `inversionista`. Por eso `v_naves` solo trae `idArrendador` (un id) y el **nombre** del
   arrendatario se resuelve consultando `inversionista.razonsocial` con ese id. (Mismo patrón que usa
   la vista `v_propiedades` con su columna `arrendador`.)
3. **`Vendida` es especial:** intentar ponerla desde el editor de naves se rechaza. La venta se
   registra en **Propietarios**.
4. **`kvasUtilizados` es columna generada:** `kvasMtUtilizados`/`kvasBtUtilizados` = total −
   disponibles. No se pueden escribir directamente. ⚠️ **Rename 2026-08-03**: `kvasAlta`→`kvasMt`
   (media) y `kvasMedia`→`kvasBt` (baja); la BD llamaba "Alta/Media" a lo que el negocio llama
   "Media/Baja". Los disponibles **pueden ser negativos** (sobregiro real, se pinta en rojo).
5. ✅ **KVA's por nave: YA desarrollado (v2.60.0).** Vive en su propio módulo,
   **[kvas.md](kvas.md)** (`/parques/kvas`, claves 720/721/722): asignación por nave con nivel
   (media/baja), figura (vendido/rentado) y etapa del trámite, más la **devolución documentada** que
   destraba la liberación de la nave.
6. **`esTicket = true`** excluye parques/naves que en realidad son contenedores de tickets; no son
   parques reales y se filtran.
7. **🐛 (CORREGIDO 2026-07-04, v2.55.1) `v_naves` mostraba arrendatarios ya desvinculados y duplicaba
   naves.** La vista unía `arrenPropiedades` **sin filtrar `status=true`**: cualquier vínculo de renta ya
   cerrado (histórico) seguía apareciendo como si la nave estuviera ocupada, y si una nave tenía **más de
   un vínculo** en `arrenPropiedades` (activo o no), la nave salía **duplicada** en la pantalla (una fila
   por vínculo). Diagnosticado en "Prueba Parque" (6 de 10 naves con arrendatario fantasma) y reproducido
   en vivo por el usuario. Fix: `LEFT JOIN "arrenPropiedades" arren ON arren."idNave"=n."idNave" AND
   arren.status=true`. De paso se corrigió que `nomParque` se unía por `prop."idParque"` (el parque de la
   propiedad) en vez de `n."idParque"` (el parque real de la nave) — salía vacío en naves sin propiedad.
   Ver `migraciones/2026-07-04-v-naves-fix-arrendador-inactivo-y-parque.sql`. Sin impacto en consumidores
   (nadie esperaba filas duplicadas); el Agente de Soporte también consulta esta vista (rol
   `v2_agente_ro`) y se benefició del fix.
   - **Continuación (v2.56.0):** el mismo hueco existía para la dimensión de **VENTA**. `v_naves` y
     `v_disponibilidad` unían `propiedades` **sin `status=true`**, así que una propiedad dada de baja
     (baja lógica) mostraba a su **inversionista/ocupante como fantasma** (síntoma: "aparece un dueño que ya
     no es"; visto en el contenedor de Tickets `A3`). Fix: `AND prop.status = true` en el LEFT JOIN a
     `propiedades` de ambas vistas. Ahora **ninguna de las dos muestra vínculos ya dados de baja** (venta o
     renta). Ver `migraciones/2026-07-05-vistas-prop-status.sql`.
9. **🐛 (CORREGIDO 2026-09-24, v2.74.2) Editar una nave "Vendida" no dejaba guardar NADA, ni
    siquiera terreno/construcción/precio — y quedaba a un paso de "regresarla" a Disponible sin
    querer.** Dos bugs juntos en `EditarNaveModal.tsx`:
    - El botón **Guardar** se deshabilitaba por completo si `situacion === 'Vendida'`
      (`disabled={guardar.isPending || esVendida}`), sin distinguir qué campo se estaba cambiando.
      El aviso amarillo ("su situación solo se cambia desde Propietarios") daba a entender que solo
      la situación estaba bloqueada; en realidad bloqueaba el formulario entero.
    - El `<select>` de Situación **mostraba** "Vendida", pero como 'Vendida' no está en
      `SITUACIONES` (las editables: Disponible/Apartado/Bloqueado), el `useState` interno caía al
      *default* `'Disponible'`. Si alguien hubiera quitado solo el candado del botón sin corregir
      esto, el payload habría mandado `situacion: 'Disponible'` — una nave vendida y pagada
      volviendo a aparecer como disponible para vender.
    - Fix: el estado inicial respeta `'Vendida'` cuando corresponde; el backend
      (`editarNave()`) deja de confiar en lo que manda el cliente y compara contra la **situación
      real en BD** — solo rechaza la transición *hacia* "Vendida" desde otro estado, y si ya está
      vendida fuerza `situacion: 'Vendida'` en el UPDATE sin importar el body. El schema
      (`editarNaveSchema`) ahora acepta `'Vendida'` como valor a **mantener** (nunca a asignar).
      Etiqueta y demás campos dejan de deshabilitarse por estar vendida; solo el selector de
      Situación sigue fijo.
    - De paso, el Historial (§4b) descartaba como "ruido" (`return null`) cualquier `UPDATE` de
      `naves` que no fuera de `situacion` — así que ni antes ni después del fix de arriba, un
      cambio de terreno/construcción quedaba visible en la línea de tiempo. Ahora genera el evento
      "Datos de la nave actualizados" con cada campo cambiado.
10. **Desvincular una nave es BAJA LÓGICA, no borrado (v2.56.0).** Tanto desvincular de **venta**
   (Propietarios) como liberar de **renta** (Arrendatarios) marcan el vínculo con `status=false`, regresan
   la nave a `Disponible` y **conservan todo el histórico** (planes, pagos) — que alimenta el Historial de la
   nave (§4b). **NO se borra la fila.**
   - Guarda de negocio: impide desvincular si hay un plan **activo** (venta: `pdpActivo`; RG/RA: se consulta
     la **tabla real** por `rentaActiva=true`, porque las banderas `raPdpActivo`/`rgPdpActivo` pueden estar
     desincronizadas). Los planes **saldados/históricos NO bloquean**.
   - Antes de v2.56.0 el desvincular de venta hacía un **DELETE físico** que rompía por FK cuando la propiedad
     tenía plan/pagos (se veía como "Error interno del servidor"), y si se borraba `propiedades` directo en BD
     la nave quedaba "Vendida" sin dueño. Con la baja lógica esto ya no ocurre. (Saneo histórico de tickets
     huérfanos: 2026-07-04/05.)

## 8. Relaciones con otros módulos

- **Propietarios / Inversionistas:** asignan un inversionista (dueño) a una nave → la nave pasa a
  `Vendida`. El dueño se ve como `razonsocial` en `v_naves`. Tablas: `propiedades`, `inversionista`.
- **Arrendatarios:** el arrendamiento de una nave vive en `arrenPropiedades` (+ `arrePdp` para el
  plan de pagos de renta). El arrendatario es un `inversionista` (gotcha #2).
- **CxP:** los pagos/presupuestos pueden referenciar naves/propiedades.

## 9. Para el agente de soporte (🩺 diagnóstico / problemas comunes)

| Síntoma que reporta el usuario | Causa probable | Qué hacer |
|---|---|---|
| "No veo el botón para crear un parque." | No tiene el permiso **701**. | Verificar permisos del usuario (Configuraciones → Permisos). |
| "No veo el botón de agregar naves." | Falta permiso **702** o no hay un parque seleccionado. | Verificar 702 y que haya un parque elegido. |
| "No me deja poner la nave como Vendida." | Es por diseño: `Vendida` se asigna en **Propietarios**. | Indicar el flujo correcto (asignar inversionista). |
| "El arrendatario aparece vacío (—)." | La nave no tiene arrendamiento activo en `arrenPropiedades`. | Normal si no está rentada; si debería estarlo → revisar Arrendatarios. |
| "La cantidad de naves no coincide." | Confusión con el campo `parques.naves` (histórico) vs. conteo real. | El conteo real es el que muestra la lista (cuenta `naves`). |
| "Guardé un cambio en la nave pero no se aplicó." / "Dice solo lectura." | Está en modo **"Ver como"** (soporte). | Salir del modo "Ver como" para poder editar. |
| "Cambié el terreno/construcción de una nave vendida y no me deja guardar." | **Corregido en v2.74.2** (ver gotcha #9). Antes de esa versión, el botón Guardar se deshabilitaba completo en naves "Vendida". | Confirmar que corre v2.74.2+; si persiste, escalar. |
| Error 403 al crear/editar. | Falta el permiso correspondiente (700/701/702). | Escalar a soporte si el usuario debería tenerlo. |

**Cuándo levantar ticket a soporte:** asignación incorrecta de permisos, datos inconsistentes entre
`naves`/`propiedades`/`arrenPropiedades` (p. ej. una nave marcada arrendada sin registro en
`arrenPropiedades`), o KVA's que no cuadran. Estos requieren intervención del área de soporte/datos.

## 10. Estado y pendientes

> 📋 **Los pendientes de este módulo viven en el TABLERO** (Configuraciones ▸ Pendientes, tabla
> `dev_pendientes`) desde el 2026-09-02 — regla 11 de `contexto.md` §1. Lo de abajo es **histórico**:
> su estado puede estar vencido y **no se abren pendientes nuevos aquí**. Lo que sí sigue vivo en esta
> sección es el **✅ hecho** (qué hace el módulo hoy), que es conocimiento, no trabajo pendiente.

- ✅ Parques, Disponibilidad, crear/editar parque, agregar naves, editar nave, etiqueta personalizable,
  filtros y orden, permisos 700/701/702/710.
- ✅ (2026-07-04, v2.55.1) `v_naves` corregida: ya no muestra arrendatarios desvinculados ni duplica naves.
- ✅ (2026-07-05, v2.56.0) **Historial de la nave** (pestaña en el editor, reconstruido de `auditoria`);
  **desvincular = baja lógica** en venta y renta (ya no borra) con **motivo**; `v_naves` y `v_disponibilidad`
  filtran también `prop.status=true` (ya no muestran propiedades dadas de baja como fantasma).
- ✅ **KVA's por nave** — **entregado** en v2.64.0–v2.67.0 (ficha de la nave con pestañas KVA | Documentos,
  asignar/editar/cancelar/devolver, dotación por nave, tope contra el disponible). Ver `modulos/kvas.md`.
  ⚠️ *Esta línea decía «sección no desarrollada» hasta el 2026-09-02: llevaba un mes describiendo como
  pendiente algo ya entregado. Corregido durante la migración al tablero.*
- ✅ (2026-09-24, v2.74.2) **Editar nave "Vendida":** ya se puede guardar terreno/construcción/precio/
  manzana/lote/etiqueta/fecha sin tocar la situación (antes el botón Guardar se deshabilitaba entero);
  el Historial ahora también muestra estos cambios como "Datos de la nave actualizados" (antes solo
  mostraba cambios de situación). Ver gotcha #9.
- ⏳ Disponibilidad podría migrarse al formato de tarjetas (hoy es tabla).
- ⏳ **Backlog:** naves-ticket dadas de baja (`propiedades.status=false`) dentro del contenedor de Tickets
  (`A3 (Tickets)`, `esTicket=true`) — las **vistas ya no las muestran** (filtro `prop.status=true`), pero las
  filas `status=false` permanecen; limpieza opcional si se trabaja ese módulo. **Gotcha de tickets:** una
  nave-ticket "A3 · N" puede tener **varios inversionistas históricos en naves físicas distintas** con la
  misma etiqueta, y sus pagos viven en la tabla `pagos` (por `idPdp` con prefijo `tkt-…`), no en `tickets`.
