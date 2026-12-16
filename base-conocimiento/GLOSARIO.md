---
documento: Glosario transversal
estado: vivo
ultima_actualizacion: 2026-10-13
palabras_clave: [inversionista, arrendatario, propietario, propiedad, nave, parque, PDP, KVA, INPC, situacion, status, esTicket, auditoria, ver como, saldo vencido, días de atraso, cartera vencida, tipo de pago, escrituración, Montse AI, asistente, pruebas, papelera, sin clasificar, baja lógica, motivoBaja, historial de la nave, trazabilidad de la nave, desvincular nave, liberar nave, ticket, tickets]
---

# Glosario — entidades y términos transversales

> Para el agente: aquí están los conceptos que **cruzan varios módulos**. Si un término aparece en la
> consulta y está aquí, esta es la definición canónica. Los documentos de módulo enlazan a este
> glosario para no repetir (ni contradecir) estas definiciones.

## Interfaz transversal

- **Filtros de tabla (multi-selección)** — En todas las pantallas con tabla, los **encabezados de
  columna** tienen un **embudo** (▼) que abre un filtro con **buscador + casillas**: se pueden elegir
  **una o varias** opciones (p. ej. varios estatus, proveedores, parques). Sin nada marcado = se ven
  todas las filas; entre columnas distintas el filtro es "Y", dentro de una columna es "O". Los
  **totales del pie se recalculan** según lo filtrado. Es **regla de diseño 7c** (ver `HANDOFF.md` §1);
  el componente compartido es `apps/web/src/components/tabla/FiltroColumnaOpciones.tsx` (y
  `MultiSearchSelect.tsx` para selectores de formulario con varias opciones, p. ej. el **Mes** de
  Gestión de Cobranza, que admite varios meses o todo el año). Los **selectores que cargan datos del
  servidor** (Año, Inversionista, Periodo) NO son filtros de tabla y siguen siendo de una sola opción
  (salvo donde se habilitó multi explícitamente, como el Mes de Cobranza).
  **Comportamiento del menú (v2.82.1):** el popover del filtro se dibuja en un **portal sobre `body`**
  con posición fija, así que nunca queda recortado por el contenedor de la tabla (antes, con 1 o 2
  filas, el menú quedaba atrapado y casi inutilizable). Su alto máximo es el que queda de pantalla
  hasta el borde inferior y la lista de opciones se desplaza por dentro. Se cierra con clic fuera,
  `Esc`, redimensionar o hacer scroll de la tabla; el scroll de su propia lista no lo cierra.

## Entidades de negocio

- **Inversionista** (`inversionista`, PK `idInversionista`): persona/empresa que es **dueña** de una
  propiedad (nave). Su nombre comercial es `razonsocial`. ⚠️ **También funge como arrendatario**: ver
  "Arrendatario".
- **Arrendatario** (a veces "arrendador" en la UI vieja, "inquilino" para el usuario): quien **renta**
  una nave. ⚠️ **Clave:** `idArrendador = idInversionista`. Es decir, el arrendatario es un registro de
  la tabla `inversionista`; el vínculo nave↔arrendatario vive en `arrenPropiedades.idArrendador`, y su
  nombre se obtiene de `inversionista.razonsocial`. (El término correcto de negocio es **arrendatario**;
  en pantallas viejas aparecía "Arrendador" por error.)
- **Propietario:** rol/uso del inversionista cuando es dueño de una propiedad. El módulo "Propietarios"
  gestiona la asignación inversionista → nave (que vuelve la nave `Vendida`).
- **Propiedad** (`propiedades`, PK `idPropiedad`): vínculo entre una **nave** y su **inversionista**
  dueño. Una nave vendida tiene una propiedad.
- **Parque** y **Nave:** ver `modulos/parques.md`. Una nave es la unidad rentable/vendible dentro de un
  parque. Su etiqueta visible (`numNaveNAME`) es personalizable (p. ej. "GYM", "Coworking").
  ⚠️⚠️ **Gotcha crítico — `numNave` ≠ `numNaveNAME`:** `numNave` es un **consecutivo interno** del
  parque; `numNaveNAME` (texto) es el **número oficial que ve el usuario** en pantalla y en contratos.
  En varios parques difieren (verificado en prod: la nave visible "112" de **Spartek II** es
  `numNave=51`; la de **Acupark III** es `numNave=36`). Cuando un usuario menciona "la nave N",
  buscarla SIEMPRE por `numNaveNAME = 'N'` + parque, NUNCA por `numNave` — se diagnosticaría sobre
  la nave equivocada (incidente real del Agente de Soporte, 2026-08-05).

## Conceptos financieros / operativos

- **PDP (Plan de Pagos):** calendario de pagos. Hay PDP de compra (inversionista) y de **renta**
  (`arrePdp`, para arrendamientos). Campos como `tienePdp`, `pdpActivo` indican si una propiedad/nave
  ya tiene plan y si está activo.
- **KVA:** unidad de capacidad eléctrica, en dos niveles **independientes**: **Media (MT)** y
  **Baja (BT)**. En `parques`: `kvasMt`/`kvasBt` (total), `*Disponibles` (libre, **puede ser
  negativo** = sobregiro real) y `*Utilizados` (**columna generada** = total − disponibles).
  ⚠️ **Hasta v2.59.0 las columnas se llamaban `kvasAlta`/`kvasMedia`**: la BD nombraba "Alta/Media"
  lo que el negocio llama "Media/Baja" (el nombre corría un escalón). Renombradas en **v2.60.0**.
  El detalle **por nave** (vendidos/rentados, etapa del trámite, devoluciones) vive en
  `modulos/kvas.md`.
- **Acometida:** la fuente eléctrica contratada con CFE (`kvaAcometidas`), con su tensión en kV y su
  folio. **Alimenta a uno o varios parques** — Spartek I y II comparten una de 34.5 kV.
- **Devolución de KVA:** los KVA **vendidos** se van con la nave y solo regresan al parque cuando se
  acredita con documento (`kvaDevoluciones`). Mientras falte, **la nave no se puede liberar**. Los
  **rentados** regresan solos al cerrar el vínculo.
- **INPC:** Índice Nacional de Precios al Consumidor (tabla `inpc`). Se usa para actualizar rentas y
  como indicador en el landing. Lo gestiona Configuraciones → Parámetros. En la **corrida de renta** el
  INPC se captura por partida/concepto (`arrePdpDetalle.INPC` + `ptsINPC`) y al editarlo manualmente el
  `pm2` del año se recalcula `pm2[N] = pm2[N−1] × (1 + (INPC+ptsINPC)/100)`. Si "actualizar el INPC manual
  no funciona", ver el gotcha del **desfase del `anio` por concepto** en `modulos/arrendatarios.md`.
- **Tipo de cambio (USD/MXN):** indicador del landing; se obtiene de **Banxico** (serie SF43718, FIX)
  a través del backend (el token nunca se expone al frontend).
- **Tipo de pago** (`pdpDetalle.tipoPago`): clasifica cada parcialidad de un plan de pagos de venta.
  Valores: **Anticipo**, **Parcialidad**, **Escrituración** (en BD `Escrituracion`). Editable desde Ventas →
  Planes (doble clic). ⚠️ La pantalla **Escrituras** (Ventas) **ya no usa este tipo** desde v2.75.0, y desde **v2.88.0** su estatus
  y fecha viven en la **nave** (`naves.escriturada` / `naves.fechaEscrituracion`), no en el plan: **`pdp.escriturada` y
  `pdp.fechaEscrituracion` están OBSOLETAS** (congeladas el 2026-12-16; no se leen ni se escriben).
- **«Sin plan» (Ventas ▸ Escrituras):** chip gris junto al número de una nave **sin plan de pagos activo**. Es solo informativo: la
  escrituración se captura igual (interruptor y fecha) porque vive en la nave, y **cuenta** como escriturada o pendiente en las
  tarjetas. Crear el plan después no cambia su estatus. Ver `modulos/inversionistas.md` §3b.
- **Saldo vencido / Cartera vencida:** monto de una parcialidad **ya vencida** (su `fecha` < hoy) que **no
  ha sido cubierta** por pagos (`monto − Σ pagos > 0`). Los **días de atraso** se cuentan desde la fecha de
  vencimiento de la parcialidad más antigua sin cubrir. Se usa en Ventas → **Dashboard** (naves con atrasos)
  y → **Reportes → Vencidos**.
- **Moneda efectiva (Arrendatarios):** la moneda de una partida de renta (`arrePdpDetalle.moneda`) si es `MXN`/`USD`; si viene vacía o
  como el texto `'null'` (datos heredados), la moneda de su plan (`arrePdp.Moneda`). Un plan puede **mezclar** monedas por concepto;
  los reportes agrupan por moneda y nunca suman MXN con USD. Se edita por concepto desde Planes de Renta (v2.79.0). Ver `modulos/arrendatarios.md`.
- **Renovación programada (Arrendatarios):** plan de renovación ya registrado cuyo inicio es posterior al fin del plan vigente de la
  nave; se activa solo (cron diario) cuando el vigente vence. En Planes de Renta se ve como chip «Renovación programada».

- **Depósito de garantía (Arrendatarios):** partida `numPartida = 0` («Deposito Garantia») de cada plan de renta; el monto vive en `pm2`. No es el
  *depósito bancario* (`movbancarios`, dinero que entró al banco), que es el «saldo del depósito» de Aplicar pago.
- **Traspaso de depósito (Arrendatarios, v2.81.0):** mover, en papel, el depósito de garantía ya recibido de contratos anteriores al contrato nuevo del
  mismo arrendatario. No entra dinero al banco. Se guarda en `arre_traspasos_deposito`; se hace al renovar o con el botón «Traspasar depósito».
- **Complemento (del depósito):** lo que sí falta cobrar en efectivo del depósito del contrato nuevo = depósito nuevo − lo traspasado.
- **Disponible (de un depósito):** lo que un contrato puede traspasar hoy = su depósito + lo recibido por traspaso − lo ya traspasado a otros.
- **Candado del depósito (Arrendatarios, v2.86.0):** protección de la base de datos que impide cambiar, borrar o (en el contrato de origen) cambiar el pago
  de un depósito de garantía que participa en un traspaso aplicado. Para editarlo hay que **revertir el traspaso** primero. Error: `TRASPASO_APLICADO`.

## Campos y banderas comunes

- **`situacion`** (en `naves`): estado comercial de una nave. Valores: `Disponible`, `Apartado`,
  `Bloqueado`, `Vendida`. ⚠️ `Vendida` solo se asigna desde **Propietarios**, no desde el editor de naves.
- **`status`** (booleano, muchas tablas): registro activo (true) / inactivo (false). El filtrado típico
  excluye inactivos.
- **Baja lógica de un vínculo nave↔cliente (v2.56.0).** Desvincular una nave (de **venta** desde
  Propietarios, o de **renta** desde Arrendatarios) **NO borra** el vínculo: lo marca `status=false`
  conservando todo el histórico (planes/pagos). Aplica a `propiedades` (venta) y `arrenPropiedades` (renta);
  la nave vuelve a `Disponible`. El "por qué" se guarda en **`motivoBaja`** (columna de ambas tablas); el
  actor/fecha los pone la auditoría. Alimenta el **Historial de la nave** (Parques → editar nave → pestaña
  Historial). ⚠️ Las vistas `v_naves`/`v_disponibilidad` filtran `status=true` para **no** mostrar vínculos
  dados de baja (si no, saldría un "dueño/ocupante fantasma"). Guarda: no se puede desvincular si hay un plan
  **activo** (`pdpActivo`, o RG/RA con `rentaActiva=true`).
- **`esTicket`** (booleano): marca registros que son contenedores de tickets, no datos reales de negocio
  (se filtran).
- **Tickets (contenedor `A3 (Tickets)`) — gotchas.** Un "ticket" es una `propiedades` con `esTicket=true`.
  ⚠️ (a) La **etiqueta** "A3 · N" **no identifica una nave única**: hay varias naves físicas (`idNave`
  distintos) con la misma etiqueta, y un inversionista puede tener varios tickets. (b) Los **pagos de tickets
  viven en la tabla `pagos`** (ligados por `idPdp` con prefijo `tkt-…`), **no** en la tabla `tickets`
  (legado/vacío). (c) Dar de baja un ticket es baja lógica: la **nave física sigue viva**, solo el vínculo
  `propiedades` queda `status=false`.
- **`fc`, `fum`, `fumUser`, `idUser`:** metadatos de auditoría básica (fecha de creación, última
  modificación y usuario). La auditoría detallada (antes/después) vive en la tabla `auditoria`.
- **`anio` (en `arrePdpDetalle`, corrida de renta):** año del contrato de cada partida (0 = depósito,
  1 = primer año, 2 = segundo…). ⚠️ **Gotcha:** los crons diarios `actualizar_anios_planes_nuevos()` /
  `actualizar_ciclo_plan_pago()` lo recalculan **por días/365.25** desde el inicio del plan; como cada
  concepto tiene la `fecha` con un día distinto (Renta día 1, Admin/Mtto/Vig día 2), en el **mes de
  aniversario** un concepto puede quedar con `anio` **una unidad por debajo** del resto de su partida. Eso
  rompe la **actualización manual del INPC** (la RPC filtra `WHERE anio >= …` y solo recalcula si `anio ≥
  2`). Diagnóstico y corrección detallados en `modulos/arrendatarios.md` → "Gotcha crítico — desfase del
  `anio` por concepto".
- **`cantidad` / `inpcTotal` (en `arrePdpDetalle`):** **columnas GENERADAS** (`cantidad = pm2 × constM2`,
  `inpcTotal = INPC + ptsINPC`). No se escriben directamente: cambian solas al cambiar `pm2`/`constM2` o
  `INPC`/`ptsINPC`. Por eso editar el INPC no mueve el monto salvo que se recalcule el `pm2`.
- **`pruebas` (en `inversionista`) ⟺ "Papelera".** Marca un registro de **prueba/descarte**, no un
  cliente real vigente. `pruebas=true` es el estado **"Papelera"** del módulo **Clientes**.
- **Cliente "Sin clasificar" (DISTINTO de "Papelera").** Registro de `inversionista` **activo**
  (`status=true`) y **NO de prueba** (`pruebas=false`) que **no tiene ninguna bandera de tipo** marcada
  (`inversionista=false AND arrendatario=false AND ticket=false AND usuarioFinal=false`). Existe y es un
  cliente real; simplemente no se le asignó ningún tipo (o se le quitaron todos). Por no tener bandera de
  tipo, **no aparece en ningún selector de negocio** (Arrendatarios, Ventas/Planes…), que filtran
  siempre por esas banderas. Detalle, caso real y regla completa en `modulos/clientes.md` §10.

## Seguridad, identidad y soporte

- **Permisos / claves (`segModulos`, `segModulosUsuarios`):** cada acción/pantalla tiene una **clave**
  numérica. El acceso se valida **en el servidor** (backend), no solo en la UI. Ejemplos Parques: 700
  (módulo), 701 (agregar parque), 702 (agregar nave), 710 (disponibilidad).
- **Usuario de soporte (`isSupport`):** super-administrador; el backend le concede acceso total y puede
  usar **"Ver como"**.
- **"Ver como":** función de soporte para **observar la app como otro usuario** (solo lectura; no puede
  ejecutar acciones). Se activa con long-press en el logo del sidebar. No cambia la sesión real.
- **Auditoría / bitácora (`auditoria`):** registra cada cambio (crear/editar/eliminar) con su **diff
  antes/después** y **quién** lo hizo (actor tomado del **JWT verificado**, no falsificable), tanto de v1
  como de v2. La tabla vieja `actividad` (v1) se conserva; su histórico se copió a `auditoria` como
  registros `LEGACY`. Además de auditar, **alimenta el "Historial de la nave"** (Parques): esa línea de
  tiempo se **reconstruye** consultando `auditoria` — no hay una bitácora paralela por nave.

## Asistente IA

- **Montse AI:** asistente conversacional (chat) sobre los datos del ERP, dentro de **Ventas → Reportes**
  (pestaña). Responde en lenguaje natural consultando la BD (genera SQL de solo lectura) y puede adjuntar
  **gráficos** (bar/pie/line) y tablas. En v2 el frontend NO habla con Supabase: el backend hace de **proxy**
  de la **edge function `ia-chat`** (que usa OpenRouter con su secret), reenviando el JWT del usuario.
  Sesiones en `iaSesiones`, mensajes en `iaConversaciones`, cuota de uso por RPC `ia_tokens_disponibles`.

## Convenciones de la app nueva (v2)

- El **frontend nunca habla con la base de datos**; todo pasa por el backend (única vía a Supabase).
- Las **tablas** de la UI tienen encabezado fijo azul, filtros y orden por columnas (convención de diseño).
- Coexistencia: la app nueva (v2) y la vieja (v1, FlutterFlow) **conviven**; no se modifica nada de la
  base de datos sin autorización.
