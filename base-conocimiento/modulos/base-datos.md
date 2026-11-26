---
modulo: Base de datos
estado: desarrollado
version_doc: 1.0
ultima_actualizacion: 2026-11-26
rutas_v2: []
rutas_v1: []
claves_permiso: []
tablas: []
palabras_clave: [base de datos, esquema de la base de datos, estructura de la base de datos, diagrama de la base de datos, diagrama ER, modelo de datos, mapa de datos, "qué tablas hay", "qué tablas tiene", "cuántas tablas", "en qué tabla se guarda", "en qué tabla está", "qué tabla guarda", "de qué tabla sale", "dónde vive el dato", "para qué sirve la tabla", "qué hace la tabla", "qué es la tabla", "relación entre tablas", "cómo se relacionan las tablas", "llave foránea", "clave foránea", "llave primaria", "clave primaria", "foreign key", "qué vistas hay", "de dónde sale la vista", "de qué tablas sale la vista", "tabla duplicada", "tablas duplicadas", "tabla vieja", "tabla obsoleta", "tablas de v1", "tablas heredadas", "legado v1", "vista duplicada", "mayúsculas en el nombre de la tabla", "nombre de la tabla con mayúsculas", camelCase, RLS, "políticas RLS", "seguridad a nivel de fila", "trg_auditoria", fn_auditoria, "COMMENT ON", "comentario de la tabla", DBML, "esquema.dbml", "regenerar el diagrama", "diagrama actualizado"]
relacionado_con: [soporte-ia, auditoria-y-ver-como]
---

# Módulo: Base de datos (esquema vivo)

Mapa de la base de datos del ERP (Postgres en Supabase, esquema `public`): qué tablas y vistas hay,
cómo se agrupan por módulo de negocio y cómo se relacionan. **El bloque de estructura de abajo y todos
los diagramas se GENERAN desde el catálogo real de Postgres** (no se escriben a mano): si la BD cambia,
se regenera. Este documento sirve para ubicar «dónde vive un dato»; **las columnas exactas** se piden
con la herramienta `describir_tablas`, y **el contenido** (filas) con `consultar_datos`.

## Qué hay y dónde está

| Qué | Dónde |
|---|---|
| Esquema completo (tablas, columnas, tipos, PK/FK, índices, enums, RLS) | `bd/esquema.dbml` |
| Un `.dbml` por grupo de módulo (con las tablas vecinas como referencia) | `bd/por-grupo/<grupo>.dbml` |
| Diagramas (SVG) global y por grupo | `bd/diagramas/_global.svg` y `bd/diagramas/<grupo>.svg` |
| Catálogo crudo extraído de la BD (entrada del generador) | `bd/catalogo/*.json` |
| Generador y mapa tabla→grupo | `scripts/gen-dbml.mjs` y `scripts/dbml-grupos.config.json` |
| Diagrama manual de KVAs (anterior a este, aparte) | `bd/kvas.dbml` y `bd/kvas.svg` |

Para ver el `.dbml` de forma interactiva en VS Code: extensión **DBML Previewer**. El esquema NO se sube
a servicios externos (dbdiagram/dbdocs): es la anatomía completa de la plataforma.

## Convenciones verificadas

- **Nombres mezclados.** Las tablas más antiguas (v1) están en **camelCase** (`arrePdp`, `catUsers`,
  `inversionista`, `kvasAsignados`, `SPHConfiguraciones`); las nuevas en **snake_case** (`arre_pagos`,
  `cxp_ppd`, `correo_cuentas`, `dev_pendientes`). Postgres distingue mayúsculas cuando el nombre va
  entre comillas: en SQL escrito a mano los camelCase **llevan comillas dobles** (`"arrePdp"`).
- **Prefijos con significado:** `cat*` catálogos y padrones (`catUsers`, `catProveedores`) · `seg*`
  permisos · `arre*` arrendamiento · `fide*` fideicomiso · `kva*` KVAs · `crm_*` CRM de v1 · `cxp*` cuentas
  por pagar · `correo_*` buzón de facturas · `incidentes*` soporte a inquilinos · `mail_*` bitácoras de
  correos enviados · `v2_*` objetos nuevos de v2 (los usa el backend) · `dev_*` tablero de
  pendientes · `v_*`, `zv_*`, `n8n_*`, `lkr_*` vistas (la mayoría heredadas de v1).
- **Columnas comunes:** `status` (activo/inactivo; el filtrado típico excluye inactivos), `fc` (fecha de
  creación), `fum`/`fumUser` (última modificación y quién), `idUser` (usuario). La auditoría detallada
  (antes/después) vive en `auditoria`.
- **El «qué es» de cada objeto** sale de `COMMENT ON` de la BD. Hoy solo algunas tablas tienen comentario
  (las demás muestran «—» en el bloque); los comentarios nuevos entran **por migración**: toda migración
  que cree o modifique tablas debe traer sus `COMMENT ON TABLE/COLUMN`, y al regenerar fluyen aquí solos.

## Seguridad de los datos (al 2026-11-26)

- **RLS habilitado en todas las tablas base.** La mayoría tiene políticas; **26 tablas tienen RLS y
  ninguna política** (denegado por defecto para el rol del navegador): solo las lee el backend con la llave
  `service_role` (que no pasa por RLS). Son, entre otras, `v2_changelog`, `v2_cron_ejecuciones`,
  `v2_invitaciones`, `v2_soporte_*`, `correo_*`, `incidentes*`, `kvaPlantillas`, `kvaPlantillaVersiones`,
  `notasEntidad`, `dev_pendientes`, `mail_*`, `arre_incrementos`, `arre_traspasos_deposito` y
  `parque_responsables`. El frontend nunca habla con la BD: todo pasa por el backend.
- **Auditoría por trigger:** el trigger `trg_auditoria` (función `fn_auditoria`, AFTER de INSERT/UPDATE/
  DELETE por fila) está activo en **131 de las 139 tablas** y escribe en `auditoria` el diff
  antes/después con el actor del JWT verificado. **Sin trigger** (8): `auditoria`, `actividad`,
  `activity_history`, `agenda`, `conciliacion`, `correo_adjuntos`, `mail_recordatorios_aprobacion` y
  `v2_cron_ejecuciones`.

## Cómo se mantiene al día (regeneración)

1. Re-extraer el catálogo con SELECT sobre el catálogo de Postgres (las consultas están en la skill
   `diagrama-bd` §3 y la de dependencias de vistas en la cabecera de `scripts/gen-dbml.mjs`) y guardarlo en
   `bd/catalogo/`.
2. Desde `version2/`: `node scripts/gen-dbml.mjs --svg` (regenera `.dbml`, SVG y el bloque de abajo).
3. Si aparece una tabla/prefijo nuevo, agregarlo antes a `scripts/dbml-grupos.config.json`; si no, cae en
   el grupo «Otros» (la señal de que falta clasificarla). Mover una tabla de grupo = editar una línea.
4. Se hace dentro del cierre «documenta todo» de toda sesión que aplicó migraciones de esquema.

## Para el agente de soporte (reglas de datos / diagnóstico)

- **«¿En qué tabla se guarda X?» / «¿qué tablas hay de <módulo>?»** → ubica el grupo en el bloque de abajo
  y responde con el nombre de la tabla y **qué es en lenguaje de negocio**. Si el grupo es «Legado v1» o
  «Duplicados y respaldos», dilo: son tablas heredadas/copias, no las usa la app nueva.
- **«¿Qué columnas tiene la tabla X?» / «¿de qué tablas sale la vista Y?»** → las columnas **no están en
  este documento**: usa `describir_tablas` (solo ve las tablas de los módulos a los que el usuario tiene
  clave). Las vistas indican de qué leen en la columna «lee de». **No inventes columnas.**
- **«No existe esa tabla»** → si no está en el bloque, no existe en `public` (revisa mayúsculas: los
  camelCase son sensibles). Si es muy nueva, este documento puede ir un paso atrás de la BD: dilo.
- **Confusiones frecuentes (verificadas en la KB):**
  - El **arrendatario** es un registro de `inversionista` (`idArrendador = idInversionista`); no hay tabla
    «arrendatarios».
  - **`pagos`** son los pagos del módulo Ventas (planes de venta y tickets). Los pagos de rentas viven en
    **`arre_pagos`** (cada uno ligado a un depósito de `movbancarios`) y los de proveedores en **`cxp`**.
  - **`actividad`** es la bitácora vieja de v1; **`auditoria`** es la vigente (con diff y actor del JWT).
  - **«Ticket»** son cuatro cosas distintas: la tabla `tickets` (legado, vacía), un ticket de Ventas
    (`propiedades` con `esTicket=true`), el ticket de escalación del asistente (`v2_soporte_tickets`) y el
    incidente de un inquilino (`incidentes`).
  - **`emails`/`email_attachments`** NO son el módulo Correo (`correo_cuentas`, `correo_mensajes`,
    `correo_adjuntos`): son otro sistema (vía N8N).
  - **Vistas con nombre casi igual** (`v_resumenPresupuesto` vs `v_resumenpresupuesto`, `v_pagosTotalAnual`
    vs `v_pagostotalanual`, `v_rentasCombinadas` vs `v_rentascombinadas`): duplicados por mayúsculas, aún
    sin unificar. La vista `v_propiedades` la evita v2 (calcula desde tablas base); `v_pdpdetalle` sí se usa.
  - La **nave visible** se busca por `naves.numNaveNAME` + parque, nunca por `numNave` (consecutivo interno).
  - `arrePdpDetalle.cantidad` e `inpcTotal` son **columnas generadas**: no se escriben (ver
    `modulos/arrendatarios.md`).
- **«¿Por qué no puedo leer esa tabla directamente?»** → tiene RLS sin políticas (solo backend) o el
  usuario no tiene la clave del módulo. Los datos se consultan con las herramientas del asistente, no
  directo contra la BD.
- **Cambios de estructura** (crear/borrar tablas o columnas, tocar RLS) **no los hace el asistente**: se
  hacen por migración autorizada; levanta ticket si el usuario lo pide.
- Este documento describe **estructura**, no contenido: para cifras o filas usa `consultar_datos` y la
  KB del módulo dueño de la tabla (enlazada en `INDICE.md`, «Mapa inverso: tabla → módulo»).

## Estructura por grupo (generado)

<!-- BD:GENERADO:INICIO — no editar dentro de este bloque; lo escribe scripts/gen-dbml.mjs -->

**Resumen**: 139 tablas + 52 vistas en `public`, 135 claves foráneas distintas (136 en el catálogo; 1 duplicada/s idéntica/s), 6 enums, 23 grupos. RLS habilitado en 139/139 tablas base. Detalle completo (columnas, tipos, índices): `bd/esquema.dbml` y `bd/por-grupo/<slug>.dbml`; SVG en `bd/diagramas/`. Las columnas exactas de una tabla se piden con la herramienta `describir_tablas`. Formato de cada fila: **Tabla** · PK · FKs (`columna→tabla`) · qué es (COMMENT de la BD; «—» = sin comentario). En las vistas, «lee de» son las tablas/vistas de las que sale.

### Clientes (padrón) (`clientes` — 5 tablas, 1 vista)

Padrón único de personas y empresas: la tabla inversionista es la base de propietarios, arrendatarios, tickets y usuarios finales (se distinguen por banderas). Incluye sus documentos, razones sociales (catEmpresas), inmobiliarias y asesores.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `catAsesoresInm` | id | idInmobiliaria→catInmobiliarias, uidr→catUsers | — |
| `catEmpresas` | idEmpresa | regimen→catRegimenFiscal, usoCFDI→catUsoCFDI | catalogo de empresas |
| `catInmobiliarias` | idInmobiliaria | uidRC→catUsers, uidr→catUsers | — |
| `inversionista` | idInversionista | idUser→catUsers | — |
| `inversionista_docs` | idDocumento | idInversionista→inversionista | — |
| `v_detClientes` *(vista)* | — | lee: catEmpresas, inversionista | — |

### Arrendatarios (rentas y cobranza) (`arrendatarios` — 10 tablas, 9 vistas)

Arrendamiento de naves: propiedades arrendadas (arrenPropiedades), planes de renta (arrePdp) con su corrida mensual (arrePdpDetalle), conceptos, pagos aplicados (arre_pagos), traspasos de depósito de garantía, bitácora de incrementos por INPC y responsables de parque. movbancarios guarda los depósitos bancarios que se aplican a las rentas (CxP también lo usa para conciliar).

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `arreConceptos` | idArreConcepto | idArrePdp→arrePdp | — |
| `arrePdp` | idArrePdp | idArrendador→inversionista, idContratoDoc→inversionista_docs, idNavArrend→arrenPropiedades, uid→catUsers | Plan de pagos del arrendamiento de la nave |
| `arrePdpDetalle` | idArrePdpDet | idArrePdp→arrePdp, tipoOperacion→catTipoOperacion, uidc→catUsers | — |
| `arre_ContratosDosMeses` *(vista)* | — | lee: arrePdp, arrePdpDetalle, arrenPropiedades, naves, parques | — |
| `arre_incrementos` | id | — | Bitácora de incrementos de renta por INPC (Arrendatarios). Una fila por plan+año incrementado; detalle = snap… |
| `arre_ordenante` | id | — | Mapeo aprendido ordenante↔arrendatario: qué ordenantes (nombre normalizado) han pagado a cada arrendatario; s… |
| `arre_pagos` | id | — | Pagos de arrendamiento: una fila por partida (arrePdpDetalle) pagada con un depósito (movbancarios). Fuente d… |
| `arre_traspasos_deposito` | id | idArrendador→inversionista, idArrePdpDestino→arrePdp, idArrePdpOrigen→arrePdp, idDetDestino→arrePdpDetalle, idDetOrigen→arrePdpDetalle, revertidoPor→catUsers, uid→catUsers | Traspaso en papel de depósito de garantía entre planes del mismo arrendatario (una fila por par origen→destin… |
| `arrenPropiedades` | idNavArrend | idArrendador→inversionista, idNave→naves, idParque→parques | Propiedades arrendadas |
| `movbancarios` | idmov | — | — |
| `parque_responsables` | id | — | Responsables de parque (N por parque) para notificaciones de incrementos INPC de Arrendatarios. uid = catUser… |
| `v_ContratosTresMeses` *(vista)* | — | lee: arrePdp, arrePdpDetalle, arrenPropiedades, naves, parques | — |
| `v_arreContratosUnMes` *(vista)* | — | lee: arrePdp, arrePdpDetalle, arrenPropiedades, naves, parques | — |
| `v_arreNavConPdp` *(vista)* | — | lee: arrePdp, arrenPropiedades | — |
| `v_arrecontratosproximos` *(vista)* | — | lee: arrePdp, arrePdpDetalle, arrenPropiedades, naves, parques | — |
| `v_arrenPdpMes` *(vista)* | — | lee: arrePdp, arrePdpDetalle, arrenPropiedades, inversionista, naves, parques | — |
| `v_arrenPdpMesTotales` *(vista)* | — | lee: arrePdp, arrePdpDetalle, arrenPropiedades, inversionista, naves, parques | — |
| `v_arrendadasNaves` *(vista)* | — | lee: arrePdpDetalle, arrenPropiedades, naves, parques | — |
| `v_arrepdpdet_totales` *(vista)* | — | lee: arrePdpDetalle | — |

### Notas (chat reutilizable) (`notas` — 1 tabla)

Notas y chat por entidad reutilizables en cualquier pantalla; la primera pantalla que las usa es Planes de renta (panel Notas del plan). Incluye los avisos automáticos de MontseAI.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `notasEntidad` | id | — | Notas/chat por entidad (reutilizable). Se ubica por modulo+pantalla+entidadTipo+entidadId. tipo=usuario (pers… |

### Inversionistas / Propietarios (Ventas) (`ventas` — 11 tablas, 23 vistas)

Venta de naves: propiedades (vínculo nave-inversionista dueño), plan de pagos de compra (pdp, pdpDetalle) y pagos reales (pagos), más las rentas garantizadas (rg*) y administradas (ra*) y los comentarios de los planes. Concentra casi todas las vistas de estado de cuenta, totales y rentas.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `comentarios` | idComents | — | Comentarios de los planes de pagos de ventas, RG y RA |
| `pagos` | idPago | idPdpDet→pdpDetalle, idPdp→pdp, idPropiedad→propiedades | — |
| `pdp` | idPdp | idPropiedad→propiedades | — |
| `pdpDetalle` | idPdpDet | idPdp→pdp, idPropiedad→propiedades | — |
| `propiedades` | idPropiedad | idInversionista→inversionista | — |
| `raConceptos` | idRaConceptos | — | — |
| `raPdp` | idRtaA | idPropiedad→propiedades | — |
| `raPdpDetalle` | idRAdet | idRtaA→raPdp | — |
| `rgConceptos` | idRgConceptos | — | — |
| `rgPdp` | idRtaG | estadoRenta→catEstadosRG, idPropiedad→propiedades | — |
| `rgPdpDetalle` | idRGdet | idRtaG→rgPdp | — |
| `v_ResumenPagos` *(vista)* | — | lee: pagos, pdpDetalle, propiedades | — |
| `v_Totales_Anual_Mes` *(vista)* | — | lee: inversionista, pagos, pdpDetalle, propiedades | — |
| `v_box_cumpl_pdp` *(vista)* | — | lee: pagos, pdpDetalle, propiedades | — |
| `v_comentarios` *(vista)* | — | lee: catUsers, comentarios | — |
| `v_configPdpDet` *(vista)* | — | lee: pagos, pdp, pdpDetalle | — |
| `v_montoTotalAnual` *(vista)* | — | lee: pdpDetalle, propiedades | — |
| `v_pagos` *(vista)* | — | lee: inversionista, pagos, parques, pdp, pdpDetalle, propiedades | — |
| `v_pagosTotalAnual` *(vista)* | — | lee: pagos | — |
| `v_pagostotalanual` *(vista)* | — | lee: pagos | — |
| `v_pdpdetalle` *(vista)* | — | lee: inversionista, pagos, parques, pdp, pdpDetalle, propiedades | — |
| `v_propiedades` *(vista)* | — | lee: arrePdp, arrenPropiedades, inversionista, naves, pagos, parques, pdp, propiedades | — |
| `v_rentasAdministradas` *(vista)* | — | lee: catUsers, inversionista, naves, propiedades, raPdp, raPdpDetalle | — |
| `v_rentasCombinadas` *(vista)* | — | lee: raPdpDetalle, rgPdpDetalle, v_rentasAdministradas, v_rentasGarantizadas | — |
| `v_rentasGarantizadas` *(vista)* | — | lee: catUsers, inversionista, naves, propiedades, rgPdp, rgPdpDetalle | — |
| `v_rentascombinadas` *(vista)* | — | lee: rgPdpDetalle, v_rentasGarantizadas | — |
| `v_sumMontosTotalesPagos` *(vista)* | — | lee: pagos | — |
| `v_sumMontosTotalesPdpDet` *(vista)* | — | lee: inversionista, pdp, pdpDetalle, propiedades | — |
| `v_totalanual` *(vista)* | — | lee: pagos | — |
| `v_totales` *(vista)* | — | lee: v_sumMontosTotalesPagos, v_sumMontosTotalesPdpDet | — |
| `zv_pagosSumAñoMesMonto` *(vista)* | — | lee: pagos, propiedades | — |
| `zv_pagosSumAñoMesMonto_Diario` *(vista)* | — | lee: pagos, propiedades | — |
| `zv_pdpDetalleSumAñoMesMonto` *(vista)* | — | lee: pdpDetalle, propiedades | — |
| `zv_pdpDetalleSumAñoMesMonto_Diario` *(vista)* | — | lee: inversionista, pdpDetalle, propiedades | — |

### Montse AI (asistente de Ventas) (`montse-ai` — 2 tablas)

Asistente conversacional sobre los datos del ERP (Ventas > Reportes): sesiones (iaSesiones) y mensajes (iaConversaciones). Distinto del Agente de IA de Soporte (v2_soporte_*).

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `iaConversaciones` | uuid | session_id→iaSesiones | — |
| `iaSesiones` | uuid | — | — |

### Parques y naves (`parques` — 2 tablas, 2 vistas)

Catálogo físico: parques (con sus KVAs de media y baja tensión) y naves (situación, etiqueta visible numNaveNAME), más las vistas v_naves y v_disponibilidad que cruzan al dueño y al ocupante vigentes.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `naves` | idNave | idParque→parques | — |
| `parques` | idParque | idAcometida→kvaAcometidas | — |
| `v_disponibilidad` *(vista)* | — | lee: inversionista, naves, parques, propiedades | — |
| `v_naves` *(vista)* | — | lee: arrenPropiedades, inversionista, naves, parques, propiedades | — |

### KVAs (energía eléctrica) (`kvas` — 6 tablas)

Administración de KVA por nave: acometidas CFE, asignaciones (vendidos/rentados), devoluciones con documento, expediente de documentos por nave y plantillas versionadas de documentos.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `kvaAcometidas` | idAcometida | — | Acometida electrica: la fuente fisica contratada con CFE (capacidad en media y baja tension). Alimenta a uno… |
| `kvaDevoluciones` | idDevolucion | idKvas→kvasAsignados | Acredita con documento que unos KVA VENDIDOS regresaron al parque. Mientras no exista, la nave no se puede li… |
| `kvaNaveDocs` | idDoc | idNave→naves | Expediente de documentos de KVA de una nave (contratos, cartas de compra de KVA, actas de devolucion). Baja l… |
| `kvaPlantillaVersiones` | idPlantilla+version | idPlantilla→kvaPlantillas | Versiones INMUTABLES de una plantilla (una fila por guardado). Trigger prohibe UPDATE y DELETE. |
| `kvaPlantillas` | idPlantilla | — | Cabecera de las plantillas de documentos de KVA (machotes). El texto vive en kvaPlantillaVersiones (inmutable… |
| `kvasAsignados` | idKvas | idNave→naves, idParque→parques, uidr→catUsers | — |

### Fideicomiso (`fideicomiso` — 10 tablas, 2 vistas)

Fideicomiso de inversión: cabecera (fideicomiso), condiciones de adhesión por propiedad (fideCondiciones), dispersiones planeadas (fidePdpDispersion) y calculadas (fideDispersiones), periodos, y la contabilidad (conceptos, historial y saldos de banco). Las aportaciones y los pagos salen de pagos/pdpDetalle (Ventas).

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `fideCondiciones` | idfideCond | idFide→fideicomiso, idPropiedad→propiedades, uid→catUsers | — |
| `fideContaConceptos` | id | — | — |
| `fideContaHistorial` | id | registro_id→fideContabilidad | — |
| `fideContabilidad` | id | — | — |
| `fideDispersiones` | id | — | — |
| `fideMesDispersion` | idfideMesDisp | idFide→fideicomiso, uidr→catUsers | — |
| `fidePdpDispersion` | idFidePdpD | idFideCond→fideCondiciones | — |
| `fideSaldosBanco` | id | — | — |
| `fide_periodos_dispersion` | id | — | — |
| `fideicomiso` | idFide | uidr→catUsers | — |
| `v_fideicomiso` *(vista)* | — | lee: fideCondiciones, inversionista, pdp, pdpDetalle, propiedades | — |
| `v_propiedadesfide` *(vista)* | — | lee: inversionista, naves, pagos, parques, pdp, propiedades | — |

### Cuentas por pagar (CxP) (`cxp` — 19 tablas, 6 vistas)

Solicitudes de pago a proveedores (cxp, cxp_ppd con pagos diferidos), comentarios, autorizaciones, proveedores y sus documentos, bancos, claves SAT, facturas, cuentas contables con presupuesto, fechas habilitadas y bitácoras de correos (avisos REP y recordatorios de aprobación).

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `PresCategorias` | idCategoria | UAP→catUsers, uidResponsable→catUsers | — |
| `PresDetalle` | id | idCategoria→PresCategorias, idPresupuesto→Presupuestos, uidc→catUsers, uidm→catUsers | — |
| `Presupuestos` | idPresupuesto | uidr→catUsers | Creacion de Presupuestos |
| `autorizaciones` | idAutorizaciones | — | Lista de las autorizaciones al crear rentas |
| `catBancos` | id | — | — |
| `catClavesProdServ` | idClave | — | — |
| `catFacturas` | idFactura | — | — |
| `catFacturasDocs` | idFacturasDocs | — | — |
| `catProveedores` | idProveedor | claveRegimen→catRegimenFiscal | — |
| `catProveedores_docs` | idDocumento | idProveedor→catProveedores | — |
| `comprobantesPago` | idComprobante | idCxp→cxp | — |
| `cxp` | idCxp | autorizo→catUsers, idCxpPPD→cxp_ppd, uidr→catUsers | — |
| `cxpComentarios` | idCxpComentarios | idCxP→cxp | — |
| `cxp_fechas_habilitadas` | fecha | — | — |
| `cxp_ppd` | idCxpPPD | idProveedor→catProveedores, uidr→catUsers | Facturas con pagos diferidos |
| `facturasProveedor` | idFacturaProveedor | — | — |
| `lkr_cxp` *(vista)* | — | lee: PresCategorias, cxp | — |
| `mail_avisos_rep` | id | — | Bitácora de los avisos de Complemento de Pago (REP) enviados por el cron cxp-aviso-complementos. Objeto nuevo… |
| `mail_recordatorios_aprobacion` | id | — | Bitacora de correos de recordatorio de aprobacion CxP (telemetria, append-only, solo backend). |
| `n8n_cxp_resumen` *(vista)* | — | lee: catUsers, cxp | — |
| `n8n_cxp_x_autorizar` *(vista)* | — | lee: catUsers, cxp | — |
| `proveedoresDocsCFDI` | idArchivo | idCxp→cxp | — |
| `v_autorizaciones` *(vista)* | — | lee: autorizaciones, catUsers | — |
| `v_resumenPresupuesto` *(vista)* | — | lee: PresCategorias, PresDetalle, cxp, cxp_ppd | — |
| `v_resumenpresupuesto` *(vista)* | — | lee: v_resumenPresupuesto | — |

### Correo (buzón de facturas) (`correo` — 3 tablas)

Buzón IMAP/SMTP del ERP: cuentas, mensajes y adjuntos. Lo usan CxP (facturas) y Soporte a Inquilinos (cuenta designada).

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `correo_adjuntos` | id | idMensaje→correo_mensajes | — |
| `correo_cuentas` | id | — | — |
| `correo_mensajes` | id | idCuenta→correo_cuentas | — |

### Soporte a Inquilinos (`soporte-inquilinos` — 3 tablas)

Incidentes que reportan los inquilinos por correo: un incidente por hilo, mapeo aprendido remitente a inquilino/nave y árbol de seguimientos (eventos automáticos y notas internas).

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `incidentes` | id | idCuenta→correo_cuentas | Soporte a Inquilinos (v2): un incidente por hilo de correo de la cuenta de inquilinos. Objeto nuevo v2; solo… |
| `incidentes_remitentes` | id | — | Mapeo aprendido remitente(email)->inquilino/nave/parque para auto-vincular incidentes futuros (patrón arre_or… |
| `incidentes_seguimientos` | id | idIncidente→incidentes | Árbol de seguimientos de Soporte a Inquilinos: eventos automáticos + notas internas por incidente. Objeto nue… |

### Agente de IA de Soporte (`soporte-ia` — 3 tablas)

Asistente flotante de soporte: sesiones, mensajes (con los módulos de la KB usados) y tickets de escalación creados solo tras confirmación del usuario.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `v2_soporte_mensajes` | uuid | session_id→v2_soporte_sesiones | Mensajes del Agente de IA de Soporte v2 (pregunta/respuesta). modulos_detectados = documentos de la KB usados… |
| `v2_soporte_sesiones` | uuid | — | Sesiones (hilos) del Agente de IA de Soporte v2. Objeto nuevo v2; solo lo lee/escribe el backend (service_rol… |
| `v2_soporte_tickets` | uuid | session_id→v2_soporte_sesiones | Tickets de escalación del Agente de IA de Soporte v2. Se crean SOLO tras confirmación explícita del usuario.… |

### Usuarios y permisos (`usuarios-permisos` — 8 tablas)

Usuarios de la app (catUsers, con su perfil), claves de permiso (segModulos), permisos por usuario (segModulosUsuarios), plantillas de permisos e invitaciones de registro. crm_responsableComercial es el responsable comercial que se asigna a un usuario.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `catUsers` | uid | idPerfil→perfil | — |
| `crm_responsableComercial` | uid | uid→catUsers | — |
| `perfil` | nivel | — | — |
| `segDetallesPlantilla` | idDetalle | idPlantilla→segPlantillasPermisos | — |
| `segModulos` | idsegModulos | — | Modulos de la plataforma |
| `segModulosUsuarios` | idsegModulos | uid→catUsers | Permisos por usuario |
| `segPlantillasPermisos` | idPlantilla | uidCreador→catUsers, uidModificador→catUsers | — |
| `v2_invitaciones` | id | — | Invitaciones de registro de usuarios del ERP v2 (objeto nuevo). Solo lo lee/escribe el backend (service_role)… |

### Configuración y parámetros (`configuracion` — 3 tablas)

Configuración clave-valor de la plataforma (SPHConfiguraciones), parámetros de negocio (catParametros) y el índice INPC mensual (inpc) que alimenta los incrementos de renta y el landing.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `SPHConfiguraciones` | idConfig | — | Configuraciones internas de la plataforma |
| `catParametros` | id | — | Parametros para SPH |
| `inpc` | id | — | Guarda de manera mensula el inpc |

### Catálogos de referencia (`catalogos` — 6 tablas)

Catálogos pequeños de referencia (régimen fiscal, uso de CFDI, giros comerciales, tipos de movimiento y de operación, estados RG) que el agente de consulta puede leer sin clave de módulo.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `catEstadosRG` | id | — | — |
| `catGirosComerciales` | id | — | — |
| `catRegimenFiscal` | clave | — | — |
| `catTipoMovimientos` | id | — | — |
| `catTipoOperacion` | id | — | — |
| `catUsoCFDI` | clave | — | — |

### Auditoría (`auditoria` — 2 tablas)

Bitácora de cambios con diff antes/después y actor tomado del JWT (auditoria, llenada por triggers) y la bitácora vieja de v1 (actividad), conservada mientras v1 viva.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `actividad` | id | — | — |
| `auditoria` | id | — | Bitácora de auditoría v2 (trazabilidad antes/después). Se llena por triggers (fn_auditoria). No confundir con… |

### Changelog / Novedades (`changelog` — 1 tabla)

Versiones del ERP v2 (SemVer) y sus notas de cambios; solo la lee el backend.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `v2_changelog` | id | — | Changelog / versiones del ERP v2 (SemVer). Objeto nuevo v2; solo lo lee el backend (service_role). El fronten… |

### Cron / Tareas programadas (`cron` — 1 tabla)

Historial de ejecuciones de las tareas programadas del backend (pantalla solo para soporte).

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `v2_cron_ejecuciones` | id | — | — |

### Pendientes (tablero del proyecto) (`pendientes` — 1 tabla)

Tablero de pendientes del proyecto: destino único de la deuda técnica, bugs conocidos y mejoras (pantalla solo para soporte).

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `dev_pendientes` | id | — | Tablero de pendientes del proyecto: destino UNICO de todo trabajo pendiente (deuda tecnica, bug conocido, mej… |

### CRM / Leads (stub en v2) (`crm` — 21 tablas, 3 vistas)

CRM de v1: leads y leads por aprobar, etapas, orígenes, campañas, tipos de cliente/operación/venta, historial de etapas, actividades, agenda y tareas. En v2 el módulo es stub (sin pantallas): las tablas se conservan y el agente puede consultarlas.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `activity_history` | id | lead_id→leads, uidr→catUsers | — |
| `agenda` | — | user_ref→catUsers | — |
| `clasificaciones` | idClasificacion | — | — |
| `crm_Agenda` *(vista)* | — | lee: activity_history, leads | — |
| `crm_Encuestas` | id | — | — |
| `crm_Etapas` | id | uidr→catUsers | etapas del cliente |
| `crm_Origen` | id | — | — |
| `crm_Recepcion` | id | — | Medios de Recepcion |
| `crm_campania` | id | uidc→catUsers | Campaña o anuncio |
| `crm_config` | id | — | — |
| `crm_historial_etapas` | id | idEtapaAnt→crm_Etapas, idEtapaNva→crm_Etapas, idLead→leads, uidr→catUsers | — |
| `crm_incidencias` | id | — | — |
| `crm_lead_naves` | id | idLead→leads, uidr→catUsers | — |
| `crm_tipoActividad` | id | — | — |
| `crm_tipoCliente` | id | — | — |
| `crm_tipoOperaciones` | id | — | — |
| `crm_tipoVenta` | id | idTipoOperacion→crm_tipoOperaciones | — |
| `leads` | id | idAsesorInm→catAsesoresInm, idCampania→crm_campania, idEtapa→crm_Etapas, idInmobiliaria→catInmobiliarias, idOrigen→crm_Origen, idTipoCliente→crm_tipoCliente, idTipoOperacion→crm_tipoOperaciones (+3) | — |
| `leads_porAprobar` | id | idAsesorInm→catAsesoresInm, idEtapa→crm_Etapas, idInmobiliaria→catInmobiliarias, idOrigen→crm_Origen, idTipoCliente→crm_tipoCliente, idTipoOperacion→crm_tipoOperaciones, idTipoVenta→crm_tipoVenta (+2) | Esta tabla guarda temporalmente los leads que se capturan por el link y estan pendientes de aprobación |
| `seguimientoComentarios` | idComentario | — | — |
| `tareas` | id | — | — |
| `tareas_Notas` | id | idTarea→tareas | — |
| `v_actividades_completo` *(vista mat.)* | — | lee: activity_history, v_leads_completo | — |
| `v_leads_completo` *(vista mat.)* | — | lee: leads | — |

### Report Studio (CRM) (`report-studio` — 3 tablas)

Constructor de reportes/dashboards del sistema Report Studio: reportes, widgets posicionados en el canvas y permisos de acceso a reportes restringidos.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `crm_reporte_permisos` | id | reporte_id→crm_reports, usuario_id→catUsers | Permisos de acceso a reportes restringidos |
| `crm_reports` | id | creado_por→catUsers | Reportes/dashboards del sistema Report Studio |
| `crm_widgets` | id | reporte_id→crm_reports | Widgets posicionados en el canvas de Report Studio |

### Legado v1 (sin consulta desde v2) (`legado-v1` — 13 tablas)

Tablas heredadas de v1 (FlutterFlow, apagado el 2026-06-21) que el backend de v2 no consulta por nombre (verificado en apps/api; solo conciliacion figura en el universo del agente de consulta, bajo CxP). Se conservan: nada se elimina sin autorización caso por caso (OBSOLESCENCIA-BD.md). emails y email_attachments son un sistema de correo/tickets vía N8N distinto del módulo Correo.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `catReportes` | id | — | — |
| `conciliacion` | — | — | — |
| `email_attachments` | id | email_id→emails | — |
| `emails` | id | — | — |
| `manuales` | idManual | — | — |
| `messages` | id | — | — |
| `parametros` | id | — | — |
| `reporte_html_parts` | id | — | — |
| `soporte_imagenes` | id | — | — |
| `soporte_seguimiento` | id | incidencia→soportes, uidc→catUsers | — |
| `soportes` | id | — | — |
| `tickets` | id | — | — |
| `versiones` | id | — | — |

### Duplicados y respaldos (`duplicados-respaldos` — 5 tablas, 6 vistas)

Copias y respaldos de desarrollo: las tablas cuyo COMMENT dice «This is a duplicate of …» y las vistas old/respaldo/backup/versión paralela que OBSOLESCENCIA-BD.md (§2) lista como candidatas a limpieza. Confirmar que nadie las lee antes de eliminarlas.

| Objeto | PK | FKs / lee de | Qué es |
|---|---|---|---|
| `arrePdp_duplicate` | idArrePdp | idArrendador→inversionista, idNavArrend→arrenPropiedades, uid→catUsers | This is a duplicate of arrePdp |
| `catCategorias_duplicate` | idCategoria | — | This is a duplicate of catCategorias |
| `catFacturas_05112025` | idFactura | — | This is a duplicate of catFacturas |
| `catFacturas_NoCargadas` | idFactura | — | This is a duplicate of catFacturas |
| `leads_duplicate` | id | idAsesorInm→catAsesoresInm, idEtapa→crm_Etapas, idInmobiliaria→catInmobiliarias, idOrigen→crm_Origen, idTipoCliente→crm_tipoCliente, idTipoOperacion→crm_tipoOperaciones, idTipoVenta→crm_tipoVenta (+2) | This is a duplicate of leads |
| `v_pdpdetalle2` *(vista)* | — | lee: inversionista, pagos, parques, pdp, pdpDetalle, propiedades | — |
| `v_pdpdetalle_old` *(vista)* | — | lee: zv_pagosSumAñoMesMonto_Diario, zv_pdpDetalleSumAñoMesMonto_Diario | — |
| `v_pdpdetalletotales_2` *(vista)* | — | lee: pagos, pdpDetalle | — |
| `v_rentascombinadas_respaldo` *(vista)* | — | lee: v_rentasAdministradas, v_rentasGarantizadas | — |
| `v_resumenPresupuesto_backup_20250820` *(vista)* | — | lee: PresDetalle, cxp | — |
| `vista_pdpdetalle` *(vista)* | — | lee: inversionista, pdpDetalle, propiedades | — |

### Relaciones entre grupos (nº de FKs)

| De → Hacia | FKs |
|---|---|
| CRM / Leads (stub en v2) → Usuarios y permisos | 10 |
| Cuentas por pagar (CxP) → Usuarios y permisos | 8 |
| Duplicados y respaldos → CRM / Leads (stub en v2) | 5 |
| Arrendatarios (rentas y cobranza) → Clientes (padrón) | 4 |
| Arrendatarios (rentas y cobranza) → Usuarios y permisos | 4 |
| Clientes (padrón) → Usuarios y permisos | 4 |
| CRM / Leads (stub en v2) → Clientes (padrón) | 4 |
| Duplicados y respaldos → Clientes (padrón) | 3 |
| Duplicados y respaldos → Usuarios y permisos | 3 |
| Fideicomiso → Usuarios y permisos | 3 |
| KVAs (energía eléctrica) → Parques y naves | 3 |
| Arrendatarios (rentas y cobranza) → Parques y naves | 2 |
| Clientes (padrón) → Catálogos de referencia | 2 |
| Report Studio (CRM) → Usuarios y permisos | 2 |
| Arrendatarios (rentas y cobranza) → Catálogos de referencia | 1 |
| Duplicados y respaldos → Arrendatarios (rentas y cobranza) | 1 |
| Cuentas por pagar (CxP) → Catálogos de referencia | 1 |
| Fideicomiso → Inversionistas / Propietarios (Ventas) | 1 |
| Soporte a Inquilinos → Correo (buzón de facturas) | 1 |
| KVAs (energía eléctrica) → Usuarios y permisos | 1 |
| Parques y naves → KVAs (energía eléctrica) | 1 |
| Inversionistas / Propietarios (Ventas) → Clientes (padrón) | 1 |
| Inversionistas / Propietarios (Ventas) → Catálogos de referencia | 1 |
| Legado v1 (sin consulta desde v2) → Usuarios y permisos | 1 |

<!-- BD:GENERADO:FIN -->
