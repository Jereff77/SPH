---
modulo: CxP (Cuentas por Pagar)
estado: parcial              # Proveedores, Bancos, Solicitudes (alta+listado), Pendientes y Pagar en v2; resto por fases
version_doc: 1.4
ultima_actualizacion: 2026-12-15
submodulos: [Proveedores, Bancos, Solicitudes, "Pagar solicitudes", Aprobación, Pago/Conciliación, Reportes, "Claves SAT"]
rutas: [/cxp/proveedores, /cxp/bancos, /cxp/solicitudes, /cxp/pendientes, /cxp/pagar, /cxp/ppd, /cxp/aprobar, /cxp/reportes, /]
claves_permiso: [400, 401, 402, 410, 420, 430, 431, 440, 441, 450, 460, 470]
tablas: [cxp, cxp_ppd, catProveedores, catBancos, catClavesProdServ, cxpComentarios, cxp_fechas_habilitadas, movbancarios, PresCategorias, v_resumenPresupuesto, SPHConfiguraciones, mail_avisos_rep, correo_cuentas]
palabras_clave: [pago, cuenta por pagar, CxP, factura, CFDI, autorizar, aprobar, solicitud de pago, pagar solicitudes, aplicar pago, comprobante, lectura de comprobante, documentos privados, URL firmada, proveedor, banco, bancos, transferencia, SPEI, conciliación, movimiento bancario, desaplicar, presupuesto, devolución, urgente, RFC, claves SAT, carga masiva, layout, plantilla, importación, Excel, retención, IVA, ISR, tiempo real, SSE, badge, círculo, contador, número de pendientes, pendientes por aprobar, aviso en el menú, notificación en el menú, solicitudes por aprobar, PPD, parcialidades, "complemento de pago", REP, dispensar, "saldo disponible", "factura diferida", "no me deja autorizar", "cfdi rechazado", "error interno del servidor", "solicitud duplicada", "pago mal conciliado", "no me deja subir la factura", "no me deja subir esta factura", "error al subir factura en la tarde", "cfdi no habilitado", "zona horaria", "hora de méxico", "fecha no habilitada", aviso, recordatorio, "correo automático", "me llegan muchos correos", "muchos correos del mismo", "me están atosigando", "correo repetido", "no me llegó el correo", "no le llegó el aviso", "avisar al proveedor", "correo al proveedor", "proveedor sin correo", "cuándo se manda el aviso", "por qué me bloquearon", "pendientes en el inicio", "pantalla de inicio", landing, "días para el bloqueo", "no aparece el cliente en devoluciones", "no me aparece en devoluciones", "solo me deja escoger inversionistas", "el cliente no está en el selector de devoluciones", "devolución a un cliente ticket", "no puedo hacer la devolución", "el cliente existe pero no lo veo en cxp", "cliente sin razón social", comisionista, comisión, "retención de ISR", "debería incluir retención de ISR", "persona física con actividad empresarial", "régimen 612", "clave 80131601", "excepción de retención", "no me deja subir la factura del comisionista", "apagar y prender la retención de ISR", "cuenta equivocada", "cambiar la cuenta de una factura PPD", "eliminar factura PPD", "ya está registrada", "volver a subir la factura", "XML inválido", "archivo inválido", ZIP]
relacionado_con: [configuraciones, inversionistas, fideicomiso]
---

# Módulo: CxP (Cuentas por Pagar)

## 1. Identificación

- **Propósito:** gestionar el pago a proveedores: registrar **solicitudes de pago** (con o sin CFDI),
  **autorizarlas**, **pagarlas** y **conciliarlas** contra movimientos bancarios. Es el módulo con más
  actividad histórica del sistema.
- **A quién sirve:** capturistas, gerentes (autorizan), tesorería (pagan/concilian).
- **Sinónimos del usuario:** "pagos", "facturas por pagar", "solicitud de pago", "CxP".

## 2. Flujo de negocio (end-to-end)

```
Captura/Solicitud  →  Autorización  →  Pago/Transferencia  →  Conciliación bancaria  →  Reportes
   (estado 1/2)        (estado 4)        (estado 6/7)            (movbancarios)
```

- **Tabla central `cxp`** con dos campos de máquina de estados:
  - `idEstado` (smallint): estado de la solicitud. **Catálogo real (confirmado en BD):** **1**=Guardado ·
    **2**=Enviado · **3**=Rechazado · **4**=Aprobado · **6**=Pagado (la mayoría) · **7**=Pago T. Bancaria ·
    **99**=Aprobado sin pago aplicado. (No hay tabla catálogo; la columna `estado` text es legacy e
    inconsistente — la fuente de verdad es `idEstado`.)
  - `tipoOperacion` (smallint): **1**=normal (factura con XML), **2**=urgente, **3**, **4**=captura
    manual, **5**=devolución, **6**=sin XML.

## 3. Pantallas, rutas y permisos

| Submódulo | Ruta v2 | Permiso | Estado v2 |
|---|---|---|---|
| Proveedores | `/cxp/proveedores` | **410** | ✅ desarrollado |
| Bancos | `/cxp/bancos` | **470** | ✅ desarrollado |
| Solicitudes de pago | `/cxp/solicitudes` | 420 | ✅ listado (4 etapas) + **alta de los 5 tipos** (Solicitud de Pago CFDI, Urgentes, Línea de Captura, Devoluciones, Sin XML) + editar/enviar/eliminar |
| **Solicitudes de Pago PPD** | `/cxp/ppd` | 420 | ✅ desarrollado (estado de cuenta por factura PPD + dosificación de pagos parciales con control de saldo) |
| **Pagar solicitudes** | `/cxp/pagar` | **400** | ✅ desarrollado (tesorería: listado + registrar pago/conciliación + tiempo real) |
| Claves SAT | `/configuraciones/parametros` (pestaña) | 210 | ✅ desarrollado |
| **Aprobar Solicitudes** | `/cxp/aprobar` | **430** | ✅ desarrollado (bandeja del aprobador: regresar/rechazar/aprobar con presupuesto) |
| Solicitudes pendientes | `/cxp/pendientes` | **450** | ✅ desarrollado |
| Dashboard CxP | (pendiente) | 440 / 441 | ⏳ |
| **Reportes** | `/cxp/reportes` | **460** | ✅ desarrollado (Estado de Cuenta: filtros server-side + Excel/PDF) |

Permisos (confirmados en `segModulos`): **400** módulo · **401** desaplicar pagos · **402** aprobados sin
pago aplicado · **410** proveedores · **420** solicitudes de pago · **430** aprobar facturas · **431**
aprobar fuera de presupuesto · **440/441** dashboard · **450** pendientes · **460** reportes · **470**
**Bancos** (NUEVO en v2). Equivalente v1: `lib/pages/web_app/i04_cx_p/`.

## 4. Submódulo: Proveedores  ✅ (desarrollado en v2)

- **Ruta:** `/cxp/proveedores` · **Permiso:** 410.
- **Tabla `catProveedores`** (PK `idProveedor` text): `razonSocial` (obl.), `rfc` (obl., 12-13),
  `nombre`, `apellidos`, `email`, `telefono`, `nombreBanco` (obl.), `tipoCuenta` (obl.), `noCuenta`,
  `personalidad` (Fisica/Moral), `claveRegimen`, `tipoIdentificacion`, `numIdentificacion`, `status`.
- **Acciones:** listar (tabla con encabezado fijo + filtros + orden), crear, editar, activar/desactivar
  (toggle). El `idProveedor` se genera en el servidor. Escrituras auditadas (con el usuario real).
- **Relación:** `cxp.idProveedor → catProveedores.idProveedor`. El nombre se **desnormaliza** en
  `cxp.nombreProveedor` (no se sincroniza solo; ver gotcha).

## 4b. Submódulo: Bancos  ✅ (NUEVO en v2)

- **Ruta:** `/cxp/bancos` · **Permiso:** **470** (`Cuentas por Pagar → Bancos`, creado en v2 siguiendo el
  patrón de decenas: 400/410/420/430/440/450/460 → **470**).
- **Tabla `catBancos`** (PK `id` autoincremental): `nombre` (obl.), `codigo` (obl.), `tipo` (opcional),
  `created_at`.
- **Acciones:** listar (tabla con encabezado fijo + filtros + orden), agregar, editar. Antes los bancos
  se daban de alta **directo en la base de datos**; ahora se gestionan desde la app. Escrituras auditadas.
- **Relación:** el banco se usa como texto (`nombreBanco`) en `catProveedores`; este catálogo permite
  estandarizar/agregar bancos disponibles.

## 4c. Submódulo: Solicitudes de pago  🟠 (listado en v2)

- **Ruta:** `/cxp/solicitudes` · **Permiso:** 420.
- **Muestra SOLO las solicitudes del usuario activo** (`uidr = uid`), filtradas por un único dropdown
  **`rangoSemana`** (texto de la BD, p. ej. "Sem 23 del 01 al 07 de jun 2026"; por defecto la más reciente).
- **4 etapas** (cada solicitud cae en una; condiciones del código v1):
  1. **Devolución o Pagos Urgentes** = `esUrgente = true`.
  2. **Guardados o Rechazados** = `idEstado ∈ {1,3}` (no urgentes).
  3. **Enviados o Aprobados** = `idEstado ∈ {2,4}`.
  4. **Reprogramados o Pagados** = `idEstado ∈ {5,6}`.
  (Los estados 7 y 99 no se listan en esta pantalla, igual que en v1.)
- **Columnas:** Editar (4 acciones), Documentos (PDF=`urlCFDI`, XML=`urlXLM`), Estatus, Folio, Proveedor
  (`nombreProveedor`), **Nombre en CFDI** (`nomCFDI`), Fecha CFDI (`fecCFDI`), Concepto.
- **Acciones (solo en estado Guardado, `idEstado=1`):**
  - **Eliminar** (`DELETE /cxp/solicitudes/:id`): borra archivos CFDI/XML del bucket, los comentarios y el
    registro. Es delete físico (igual que v1), pero queda auditado (antes/después).
  - **Enviar** (`POST /cxp/solicitudes/:id/enviar`): pasa a `idEstado=2` (Enviado) + inserta comentario
    "Se envió la solicitud a aprobación".
  - **Editar** (`PATCH /cxp/solicitudes/:id`): edita proveedor/cuenta/concepto/folio/montos/fecCFDI (NO
    re-sube CFDI). Habilitado si `idEstado=1` y `tipoOperacion<4`. Catálogos: `GET /cxp/solicitudes/catalogos`.
  - Validación server-side: la solicitud debe ser del usuario (`uidr`) y estar en estado Guardado.
- **💬 Comentarios (v2.40.2):** botón en cada fila (no depende del estado) que abre un modal con el **hilo
  completo de `cxpComentarios`** (autor + fecha/hora + texto). Sirve para que el solicitante **lea el motivo
  que el aprobador escribió al Rechazar o Regresar** su solicitud. Endpoint `GET /cxp/solicitudes/:id/comentarios`
  (valida pertenencia `uidr`, respeta "Ver como"). El icono se **resalta en ámbar con punto rojo** cuando hay
  al menos un comentario de alguien distinto al solicitante (= respuesta del aprobador); el flag
  `tieneRespuestaGerente` lo calcula el propio `listar`. En el modal, los comentarios del aprobador salen en
  ámbar con la etiqueta "Aprobador"; los del solicitante en gris (`esSolicitante`).
- ⚠️ **Gotcha de fechas:** `numSem` se calcula de `fecSolicitud`, pero `numAnio`/`numMes` de `fc`
  (creación). El `rangoSemana` (texto) es la forma fiable de filtrar por semana.

## 4d. Submódulo: Solicitudes pendientes  ✅ (dashboard de gestión)

- **Ruta:** `/cxp/pendientes` · **Permiso:** **450** (en v1 la pantalla usaba 430 por inconsistencia; en
  v2 se usa la clave dedicada 450). Muestra **TODAS** las solicitudes (no solo las del usuario).
- **Filtros:** Año, Mes, Estado, Semana, Responsable (uidGerente) + **buscador de texto** (Nombre CFDI,
  Solicitado por, Cuenta, Clasificación; sin acentos/mayúsculas; el total y el conteo se ajustan a lo
  encontrado). La tabla es **ordenable por columna** (clic en el encabezado, `useSort`/`SortableTh`).
- **Columnas:** Acciones (Devolver ↩, PDF, XML, **💬 Comentarios**) · Estado · Fecha sol. · Semana · Folio ·
  Nombre CFDI · Fecha CFDI · Concepto · **Monto** · Cuenta · Sección · Solicitado por (`uidr`→nombre) ·
  **Responsable** (dropdown editable). Total al pie (suma `total`, o `montoAplicado` si el filtro es Pagada).
- **💬 Comentarios (v2.40.2):** mismo icono/modal que en *Solicitudes de pago*, pero por endpoint propio
  `GET /cxp/pendientes/:id/comentarios` (clave **450**). **NO valida pertenencia** (es vista de gestión: el
  responsable ve solicitudes de todos), aunque igual marca `esSolicitante` comparando el autor del comentario
  contra el `uidr` de **esa** solicitud. El listado marca `tieneRespuestaGerente` por fila para resaltar el
  icono. El modal (`ComentariosSolicitudModal`) es reutilizable: cada pantalla le pasa su `fetcher`/`queryKey`.
- **Acciones por registro:**
  - **Cambiar responsable/aprobador** (solo ese registro): dropdown inline con los usuarios activos; hace
    `PATCH /cxp/pendientes/:id/responsable` → `UPDATE cxp SET uidGerente, nomGerente` (v2 actualiza el nombre
    desnormalizado; v1 solo el uid). La lista de aprobadores = `catUsers` activos (sin filtro de rol).
  - **Devolver** (`PATCH /cxp/pendientes/:id/devolver`): regresa a Guardado (`idEstado=1`); solo desde
    estados 2–4. (En v1 además insertaba en `actividad`; en v2 lo registran los triggers de auditoría.)
- Endpoints auxiliares: `GET /cxp/pendientes/anios`, `GET /cxp/pendientes/responsables`.

> Nota: la pantalla **Solicitudes de pago** muestra columnas extra (Categoría/Clasificación = cuenta/
> sección de `PresCategorias`, Justificación = primer comentario de `cxpComentarios`, Asignado a =
> responsable). Categoría y Clasificación se muestran juntas separadas por "/".

## 5. Modelo de datos (tabla central `cxp`)

PK `idCxp` (text). Campos clave: `idProveedor`, `idCategoria` (→ `PresCategorias`), `concepto`,
`subtotal`/`total` (montos), `montoAplicado`, `idEstado`, `tipoOperacion`, `esUrgente`, `pagoInmediato`,
`autorizadoFP` (fuera de presupuesto), `autorizo`/`fecAutorizacion`, `pagador`/`fecPago`, `uidGerente`,
`idMovBancarios` (conciliación), `urlXLM`/`urlCFDI`/`nomCFDI` (archivos), `folio`, `fecCFDI`,
`lineaCaptura`/`referencia`/`fechaLimite`, `moneda`. **`numSem`/`numMes`/`numAnio` son GENERADAS**
(de la fecha). Tablas relacionadas: `cxpComentarios` (historial), `cxp_fechas_habilitadas` (fechas
válidas para CFDI/autorizar), `movbancarios` (conciliación), `PresCategorias`/`v_resumenPresupuesto`
(presupuesto).

## 6. RPCs de negocio (se reutilizan en v2)

`cxp_puede_insertar()`, `cxp_puede_autorizar()`, `cxp_autorizar_solicitud_pago(idCxp, comentario, uid)`,
`cxp_aprobados_sin_pago_aplicado(mes, anio)`, validaciones `cxp_validar_*`. ⚠️ La RPC genérica
`consulta_segura_parametrizada` (insegura) que usa v1 **NO** se reutiliza; en v2 las consultas se hacen
parametrizadas desde el backend.

## 7. ⚠️ Detalles no obvios (gotchas)

1. `cxp.nombreProveedor` / `nomGerente` / `ultimoComentario` están **desnormalizados**: cambiar el
   proveedor NO actualiza solicitudes viejas.
2. `numSem/numMes/numAnio` son **columnas generadas** (de la fecha): no se escriben.
3. `tipoOperacion >= 4` (captura/devolución/sin XML) y `idEstado > 1` suelen volver la solicitud **no
   editable**.
4. La **conciliación** (asignar un `movbancarios` y marcar `aplicado=true`, pasar a estado pagado) mueve
   pagos reales: es la parte más sensible.
5. CFDI se guarda en el bucket `CFDIproveedores`; el **comprobante de pago** en el bucket `cxp`. **Ambos
   buckets son PRIVADOS (desde v2.28.0).** El backend NO devuelve URLs públicas: genera **URLs firmadas** al
   vuelo (helper `documentos.util.ts`, expiración 2 h) en cada listado/modal. Las URLs públicas históricas
   guardadas en `urlCFDI`/`urlXLM`/`imgComp` se normalizan al firmar (sin migrar datos). El acceso público
   directo a estos buckets está bloqueado (HTTP 400).
6. **`idCategoria = '-'` (sin categoría real):** un trigger fuerza la solicitud a **Guardado** al crearla
   o al intentar **enviarla** (no se puede enviar a aprobación sin categoría válida). El backend además
   bloquea el envío con mensaje claro. Los ya **Pagados** no se tocan.
7. **Al enviar**, el CFDI debe ser **del mes en curso** (misma regla que el alta): no se puede enviar a
   aprobación una factura de un mes anterior. ⚠️ Esta regla la imponía el trigger
   `cxp_validar_fecha_cfdi_estado`, **DESACTIVADO DE FORMA PERMANENTE** — ver punto 9.
8. **Movimientos para pagar:** solo `tipo='Transferencia SPEI'` sin aplicar, filtrados por proveedor
   (nombre **o** importe = total). Los **depósitos** no aparecen (son entradas).
9. **🔴 Trigger `trigger_cxp_validar_fecha_cfdi` DESACTIVADO de nuevo (incidente 2026-06-23).** ⚠️ Ya se
   había desactivado el 2026-06-09 por la misma causa, pero **fue reactivado** en algún momento posterior y
   **volvió a corromper datos** → se **re-desactivó el 2026-06-23** (`tgenabled='D'`).
   - **Qué es:** trigger `trigger_cxp_validar_fecha_cfdi` `BEFORE INSERT OR UPDATE ON cxp` → función
     **`cxp_validar_fecha_cfdi_estado()`**.
   - **Qué hacía (definición real de la función):**
     ```sql
     IF NEW."diferido" = true THEN RETURN NEW; END IF;       -- PPD/diferidos se saltan la regla
     IF NEW."fecCFDI" IS NULL  THEN RETURN NEW; END IF;
     IF DATE_TRUNC('month', NEW."fecCFDI") < DATE_TRUNC('month', NEW.fc) THEN
         NEW."idEstado" := 3;                                -- ⬅️ fuerza "Rechazado"
     END IF;
     RETURN NEW;
     ```
     Intención original: auto-rechazar una solicitud cuyo CFDI sea de un **mes anterior** al de su creación
     (`fc`). **El bug:** al ser `BEFORE … OR UPDATE` sin mirar el estado previo, aplica la regla en **CUALQUIER
     UPDATE** y degrada a `idEstado=3` incluso facturas **ya pagadas/aprobadas**; al intentar moverlas (p. ej.
     a Pagado o "Devolver a Guardado") el trigger las **regresa a 3**. Además, como el trigger `set_estado`
     (`update_estado`) corre **antes** (orden alfabético) y este solo toca `idEstado` (no `estado`), quedan
     registros con la **huella delatora `idEstado=3` + `estado='Pagado'`**.
   - **Daño 2026-06-23:** 8 solicitudes pagadas (con `montoAplicado>0` e `idMovBancarios`) habían caído a
     `idEstado=3`; el usuario las corrigió a `idEstado=6` tras la desactivación.
   - ⛔⛔ **NO REACTIVAR. NUNCA. Decisión de negocio de Jereff (2026-09-07): el trigger se queda APAGADO
     de forma PERMANENTE.** Ya no es un hotfix a la espera de arreglo — es el estado definitivo.
     Que aparezca «desactivado» en la BD **no es un pendiente**, es la decisión. Es exactamente el
     malentendido que provocó el incidente del 2026-06-23: alguien lo leyó como pendiente y lo activó.
     **Consecuencia aceptada por el negocio:** las PUE con CFDI de meses anteriores **no se auto-rechazan**.
     Si ese control importa, se hace por proceso, no por trigger.
     *(El comando `ALTER TABLE public.cxp ENABLE TRIGGER trigger_cxp_validar_fecha_cfdi;` se documenta aquí
     solo para que se reconozca si alguien lo encuentra ejecutado — no para usarlo.)*
   - ~~**📌 PENDIENTE de arreglar la función**~~ **(YA NO APLICA, 2026-09-07)**: aplicar la regla **solo en INSERT**, o en
     UPDATE únicamente cuando `OLD."idEstado" IN (1,2)` (Guardado/Enviado) — nunca degradar estados ≥3; PPD ya
     se cubre con `diferido`. Detalle del fix en `base-conocimiento/PLAN-correccion-trigger-cxp-fecha-cfdi.md`,
     **bloqueado hasta definir el manejo de PPD**. Registro de la desactivación:
     `base-conocimiento/migraciones/2026-06-23-cxp-desactivar-trigger-fecha-cfdi.sql`.
   - **Efecto colateral mientras esté off:** las PUE de meses anteriores **no** se auto-rechazan (la regla del
     backend "el CFDI debe ser del mes en curso" al **enviar** sigue vigente en código; ver gotcha 7).
10. **🔑 `cxp.folio` es ÚNICO (índice `cxp_folio_key UNIQUE(folio)`) → no caben dos filas con el mismo folio.**
    - **Implicación en el alta PPD (v2.41.1):** al registrar una factura PPD, `crearConFactura` inserta su
      primera parcialidad en `cxp` con `folio = uuid`. Si ese UUID **ya existe** en `cxp` (porque la factura se
      capturó antes como solicitud **normal/PUE** o como parcialidad de otra PPD), el INSERT viola
      `cxp_folio_key` y Postgres lanza `duplicate key value` → el front mostraba **"Error interno del servidor"**.
      **Fix:** `crearConFactura` ahora verifica el folio contra `cxp` (no solo `cxp_ppd`) y responde con un
      `BadRequestException` claro ("Esta factura … ya está registrada en CxP con estado … No puede registrarse
      de nuevo."). Incidente real: CFDI `1E9EBF45-…-48CD` de PROCESOS ECOLOGICOS GAMA ($6,032), ya **pagado** el
      17/04/2026 como solicitud normal, que se intentó re-subir como PPD (XML byte-idéntico, mismo MD5).
    - **⚠️ Bug latente (PENDIENTE):** las parcialidades reales de producción guardan en `folio` el valor
      **`uuid-sufijo`** (único por parcialidad) y el UUID puro en `idFolioDif` (así nacieron las migradas con
      prefijo `mig…`). Pero `insertarParcial` (v2) escribe `folio = uuid` **puro** en cada parcialidad, así que
      una **2ª parcialidad** creada desde v2 sobre la misma PPD **chocaría con `cxp_folio_key`**. Corregir
      `insertarParcial` para que use un `folio` único (p. ej. `uuid + '-' + sufijo de fecha`) y deje el UUID en
      `idFolioDif`. Aún no se ha observado en prod porque las PPD multi-parcialidad existentes son migradas.
    - **Saneo puntual (2026-06-23, autorizado):** la factura del incidente se incorporó a PPD creando su maestro
      `cxp_ppd` (`idCxpPPD=7f14be8ef64a4fb`, dueña Jessamyn) y ligando la fila `cxp` ya pagada
      (`idCxp=ldKdWKfUDHfkMyB`: `idCxpPPD`, `diferido=true`, `idFolioDif=uuid`), **sin tocar `idEstado`/`folio`**
      (por eso el trigger de fecha no la degrada). Queda como PPD pagada al 100% (disponible $0) con **REP
      vencido** pendiente de subir o dispensar (clave 403).
11. **🕒 Zona horaria — el trigger de fechas medía en UTC, no en hora de México (incidente 2026-07-07, RESUELTO).**
    - **Síntoma:** "Error interno del servidor" (500) al **subir cualquier factura** (PPD o solicitud normal)
      o al **autorizar**, pero **solo por la tarde/noche** (a partir de ~18:00 hora de México); en la mañana
      funcionaba. Reportado con una factura PPD de BIOS 2.0.
    - **Causa:** la regla de días habilitados (`cxp_fechas_habilitadas`) se validaba con **dos fechas
      distintas**: la app (`cxp_puede_insertar()` / `cxp_puede_autorizar()`) usa **hora de México**
      (`America/Mexico_City`), pero el trigger `cxp_trigger_validar_fecha()` usaba **`CURRENT_DATE`** (UTC del
      servidor). México es UTC-6 (sin horario de verano) → de 18:00 a 23:59 hora local el servidor ya está en
      el **día siguiente**; si ese día no está habilitado (`cfdi=false` o no existe), el trigger lanza
      `CXP_CFDI_NO_HABILITADO` y aborta el INSERT/UPDATE → el `AllExceptionsFilter` lo muestra como "Error
      interno del servidor". Confirmado en logs de Postgres (`...(2026-07-08)...` con México en 2026-07-07).
    - **Fix (2026-07-07):** alinear el trigger (y el helper huérfano `cxp_validar_fecha_habilitada`) a
      `(now() AT TIME ZONE 'America/Mexico_City')::date`, igual que la capa de app. Corrige captura **y**
      autorización vespertina; las urgentes siguen exentas. **Solo BD** (sin redeploy). Registro:
      `migraciones/2026-07-07-cxp-trigger-fecha-timezone-mexico.sql`.
    - ⚠️ **No confundir con el gotcha 9** (`trigger_cxp_validar_fecha_cfdi`, otro trigger distinto que sigue
      DESACTIVADO por otra causa).

## 8. Para el agente de soporte (diagnóstico / problemas comunes)

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| "No veo Proveedores / CxP." | Falta permiso 400/410. | Revisar permisos. |
| "No puedo crear/editar un proveedor." | Falta permiso 410 o RFC/banco incompletos. | Verificar permiso y campos obligatorios. |
| "No me deja autorizar." | `cxp_puede_autorizar()` = false o no es el gerente. | Revisar quién autoriza esa solicitud. |
| "No puedo cargar CFDI hoy." | La fecha no está habilitada (`cxp_fechas_habilitadas`). | Habilitar la fecha en Parámetros → Fechas CxP. |
| "No me deja enviar la solicitud." | `idCategoria='-'` (sin categoría) o el CFDI no es del mes en curso. | Asignar categoría válida / la factura debe ser del mes actual. |
| "Al analizar el CFDI me rechaza." | RFC receptor no autorizado, no es PUE, mes distinto, folio duplicado, proveedor no registrado, o clave SAT sin registrar. | Seguir el mensaje; registrar proveedor/clave SAT si aplica. |
| "Al pagar no aparece el movimiento del proveedor." | No hay SPEI sin aplicar que coincida (nombre truncado **y** importe ≠ total), o es otro tipo. | Verificar el comprobante; usar la opción de capturar comprobante (PDF). |
| "No me deja registrar el pago." | El importe del comprobante no coincide con el total de la solicitud. | Verificar el comprobante / monto. |
| "Un pago quedó mal conciliado." | Asignación incorrecta de `movbancarios`. | Desaplicar (permiso 401) y reasignar. |
| "Una solicitud **pagada vuelve sola a Rechazado** (`idEstado=3`) al cambiarla; el `estado` dice 'Pagado'." | Trigger `trigger_cxp_validar_fecha_cfdi` (CFDI de mes anterior a `fc`) — ver gotcha 9. | Trigger **DESACTIVADO DE FORMA PERMANENTE** (decision de negocio, 2026-09-07); corregir `idEstado` a 6 en los registros afectados. NO reactivar: no esta pendiente de arreglo, se queda asi. |
| "Error interno del servidor al aplicar pago por captura/comprobante." | **Resuelto en v2.22.1.** El INSERT a `movbancarios` enviaba columnas GENERADAS (`numAnio`/`numMes`). | Actualizar a v2.22.1+ (el backend ya no las envía). Si reaparece, revisar que ningún INSERT a `movbancarios` incluya columnas generadas. |
| "**Error interno del servidor al registrar una factura PPD**." | El folio (UUID) del CFDI **ya existe en `cxp`** (factura capturada antes como solicitud normal/PUE o como otra parcialidad) → viola `cxp_folio_key UNIQUE(folio)`. Ver gotcha 10. | **Resuelto en v2.41.1:** el backend ahora avisa que la factura ya está registrada. La factura es un **duplicado**: verificar si ya se pagó. Si debe vivir en PPD, sanear como el caso 2026-06-23 (ligar la fila existente a un maestro `cxp_ppd`). |
| "**Error interno del servidor al subir una factura o al autorizar, pero solo por la tarde/noche**." | Bug de zona horaria: el trigger de fechas medía el día en **UTC** en vez de hora de México; después de las 18:00 (México) veía el **día siguiente** (cerrado) y bloqueaba. Ver gotcha 11. | **Resuelto 2026-07-07** (trigger alineado a `America/Mexico_City`). Si reaparece: confirmar que `cxp_trigger_validar_fecha` use hora de México y que hoy exista habilitado en Parámetros → Fechas CxP. |

| "**Me llegan muchísimos correos del mismo tema**" / "me están atosigando con los complementos". | Comportamiento **anterior a v2.69.0**: el aviso salía **uno por parcialidad** (un gerente recibió 19 en un día y 81 en la ventana). | **Resuelto en v2.69.0:** ahora es **un solo correo consolidado por persona y máximo uno al día**. Si vuelve a pasar, revisar `mail_avisos_rep`: debe haber **una sola fila** por `(fecha_mx, tipo, destinatario)` — el índice único lo impide. |
| "**No me llegó el aviso**" / "¿le llegó a Fulano?". | Ya no hay que adivinar. | Consultar `mail_avisos_rep` filtrando por `destinatario` y `fecha_mx`: `estado='enviado'` (el SMTP lo aceptó), `'fallido'` (rechazado, con el motivo en `error`), `'omitido_sin_correo'`, o **sin fila** = ese día no tocaba enviar (ver el calendario). Si dice `enviado` y la persona no lo ve, es **entrega/spam**, no el sistema. |
| "**Al proveedor nunca le llega el aviso**." | El proveedor no tiene correo utilizable en `catProveedores.email`. ⚠️ Ojo con el **texto literal `"null"`** y las cadenas vacías: al 2026-08-26, **265 de 351 proveedores activos** no tienen correo usable. | Capturar el correo en la ficha del proveedor. El sistema ya lo reporta: queda `estado='omitido_sin_correo'` en `mail_avisos_rep` y sale listado en el correo del gerente. |
| "**¿Cuándo se manda el aviso?**" / "no me avisaron antes de bloquearme". | Calendario anclado al plazo del proveedor. | Proveedor y solicitante: días **1 al 5**. Gerente: **solo el día 5**. Solicitante otra vez el **día 20** (víspera de su bloqueo). Los otros 22 días del mes **no se envía nada** — es por diseño, no una falla. |
| "**Tengo un complemento vencido y ya no me avisan**." | El correo solo mira las parcialidades pagadas el **mes anterior**: las que se pasaron de esa ventana no vuelven a generar correo. | Están visibles **en el panel del landing** (pantalla de inicio), marcadas en 🔴 vencido. Ese panel sí incluye las vencidas de meses anteriores. |
| "**No veo el panel de complementos en el inicio**." | El panel solo se renderiza si **ese usuario** tiene pendientes (donde es `uidr` o `autorizo`). | No es un permiso: `GET /cxp/mis-rep` filtra por el uid del JWT. Si no aparece, esa persona no tiene complementos pendientes. |

| "**Mi urgente / línea de captura / devolución no aparece o me sale «fuera de presupuesto»**" / "**el presupuesto de la cuenta se movió mucho**". | Desde 2026-11-17 estos tipos **sí** cuentan en el presupuesto (aparta al aprobar, consume al pagar; solo en pesos). Si la cuenta ya estaba sobrepasada, la aprobación pasa por el aprobador de fuera de presupuesto. | Explicar que es el comportamiento nuevo (ver «Presupuesto: urgentes, líneas…»). No editar el subtotal a mano: el sistema lo iguala al total. Una urgente aprobada que nunca se pagó sigue apartando hasta que CxP la cierre (estado 99). |
| "**El cliente existe pero no aparece en el selector de Devoluciones**" / "solo me deja escoger inversionistas". | Hasta 2026-09-01 el selector filtraba `razonsocial IS NOT NULL`: quien no tuviera razón social quedaba **invisible** (casos *Mauricio Valdez Salgado* y *Gabriela Ruiz Ruiz*). ⛔ **NO es por la bandera Inversionista/Ticket** — ese selector nunca filtró por tipo de cliente. | **Resuelto (2026-09-01):** el selector ya no filtra por razón social y cae al nombre completo. Si el sistema aún no tiene ese cambio, el destrabe es capturar **Personalidad** en Clientes (una Física llena su razón social sola). ⛔ **No** marcar la casilla "Inversionista": no destraba nada y ensucia el tipo del cliente. |
| "**No me deja subir la factura de un comisionista: «La factura debería incluir retención de ISR y no la trae»**" / "me pide ISR a quien no le toca" / "tengo que apagar y prender la retención de ISR". | Antes de v2.87.1 la casilla «Retiene ISR» de la clave **80131601** (comisiones) era global y esa clave la usan RESICO (626, **sí** retiene 1.25 %) y personas físicas con actividad empresarial (612, **no** retiene ISR). Desde v2.87.1 el 612 + 80131601 **no exige ISR** (solo IVA). Si aun así lo rechaza: ¿el emisor es de régimen 612 (no 626)?, ¿la clave del concepto es exactamente `80131601`?, ¿ya está desplegada la v2.87.1?, ¿la casilla ISR de esa clave está **encendida** (debe estarlo)? | Ver gotcha «la retención de ISR depende de régimen y clave». **No apagar la casilla** de 80131601 (rechazaría a los RESICO). Otra clave con el mismo trato → pedir la excepción (una línea en `EXCEPCIONES_SIN_ISR`). |
| "**La factura PPD quedó en una cuenta equivocada**" / "no puedo cambiar la cuenta de un pago PPD" / "quiero borrar la factura PPD para subirla otra vez". | La cuenta se elige al subir la factura. Antes de v2.87.2 estaba bloqueada al editar. Antes de v2.87.3, borrar la solicitud no borraba la factura y al volver a subirla salía «Esta factura PPD ya está registrada». | **Camino recomendado: corregirla sin borrar.** 1) Si ya se envió o aprobó, pedir que la devuelvan en **CxP ▸ Solicitudes pendientes** (clave 450). 2) Quien la capturó la edita en **CxP ▸ Solicitudes**, corrige la **Cuenta** y la reenvía: cambia también en la factura. Si avisa que otro pago está **enviado**, primero hay que devolver ese pago; si está **aprobado o pagado**, no se puede desde la pantalla: pasar a soporte. **Otra opción (v2.87.3):** si es la única solicitud de la factura, al **eliminarla** se elimina también la factura y se puede volver a subir **cuando el periodo de captura esté abierto**. **Si la solicitud ya se borró y la factura sigue en la lista PPD** (casos anteriores a v2.87.3, o la factura la subió otra persona): en **Solicitudes de Pago PPD** usar **«Solicitar pago»** (sale con la cuenta anterior), pedir que la devuelvan y seguir el paso 2. No hace falta borrar nada en la base. |
| "**Me dice que el XML es inválido**" / «Este archivo es un ZIP, no un XML». | El proveedor mandó un ZIP con la extensión cambiada a `.xml` (caso Ouzo, 2026-12-15). Antes de v2.87.3 salía un mensaje genérico de archivo inválido. | No abrirlo ni descomprimirlo. Pedir al proveedor, por el contacto ya conocido, el XML original sin comprimir. Antes de pagar, verificar el folio fiscal en el portal del SAT. El sistema nunca descomprime archivos: los rechaza antes de guardarlos. |

**Cuándo escalar a ticket:** desaplicar/corregir pagos, inconsistencias de conciliación, solicitudes
atoradas en un estado, o cargas de CFDI bloqueadas por fechas.

## 9. Estado y pendientes

> 📋 **Los pendientes de este módulo viven en el TABLERO** (Configuraciones ▸ Pendientes, tabla
> `dev_pendientes`) desde el 2026-09-02 — regla 11 de `contexto.md` §1. Lo de abajo es **histórico**:
> su estado puede estar vencido y **no se abren pendientes nuevos aquí**. Lo que sí sigue vivo en esta
> sección es el **✅ hecho** (qué hace el módulo hoy), que es conocimiento, no trabajo pendiente.

- ✅ **Proveedores** (catálogo CRUD + status).
- ✅ **Bancos** (catálogo).
- ✅ **Claves SAT** (catálogo de retenciones, en Parámetros).
- ✅ **Solicitudes de pago**: listado en 4 etapas + **alta de Solicitud de Pago (CFDI)** con parser
  propio y validaciones fiscales + editar/enviar/eliminar (solo Guardado).
- ✅ **Solicitudes pendientes** (gestión: responsable + devolver).
- ✅ **💬 Comentarios del aprobador (v2.40.2 / v2.40.3):** icono en cada fila de *Solicitudes de pago*,
  *Solicitudes pendientes*, *Pagar solicitudes* y en el **detalle de PPD** (por parcialidad) que abre el hilo
  de `cxpComentarios` (motivos de Rechazo/Regreso del aprobador); resaltado cuando hay respuesta del aprobador.
- ✅ **🔒 Visibilidad de PPD por usuario (v2.40.3):** el estado de cuenta PPD muestra a cada usuario **solo sus**
  facturas; los de *Pagar solicitudes* (clave 400) y soporte ven todas. Incluye ver **PDF/XML** del CFDI en el
  detalle.
- ⛔ **CERRADO como decisión de negocio (2026-09-07):** la función `cxp_validar_fecha_cfdi_estado` (trigger
  `trigger_cxp_validar_fecha_cfdi`) **NO se va a corregir** y el trigger **se queda DESACTIVADO de forma
  permanente** — ver gotcha 9. Las PUE con CFDI de meses anteriores no se auto-rechazan, y el negocio lo acepta.
- ✅ **Aprobar Solicitudes** (430, bandeja del aprobador): regresar/rechazar/aprobar con validación de
  presupuesto + reasignar fuera de presupuesto + marca `autorizadoFP` + tiempo real (SSE).
- ✅ **Pagar solicitudes** (tesorería): listado con filtros estilo Excel + **tiempo real (SSE)** +
  **registrar pago en 3 vías** (asignar `movbancarios` del proveedor · comprobante PDF leído por el backend
  —parser local + fallback IA— · captura de pantalla con banco Banbajío/Actinver) + desaplicar (401) +
  batch aprobados sin pago (402). Validación de monto = total.
- ✅ **Tipos de solicitud especiales**: Urgentes, Línea de Captura, Devoluciones y Facturas sin XML
  (ver sección "Tipos de solicitud especiales" más abajo).
- ⏳ **Dashboard** (440/441), **Reportes** (460), conciliación avanzada (automática/parciales/importación
  de estado de cuenta).
- Decisiones acordadas: reutilizar RPCs de negocio seguras; **tanto el CFDI como el comprobante de pago se
  leen en el backend (sin N8N)** — el comprobante con parser determinista local + fallback de IA (edge
  `comprobante-extraer`); las escrituras quedan auditadas con el usuario real.

---

## Alta de Solicitud de Pago (CFDI con XML) — v2

> Reescritura del flujo de FlutterFlow (`linea_fac_proveedor`). En v1 la lectura
> del XML la hacía un webhook externo de N8N; en **v2 el backend NestJS parsea el
> CFDI 4.0 directamente** (sin dependencias externas) y aplica todas las
> validaciones fiscales server-side.

### Flujo
1. El usuario abre **Solicitudes de pago → "Nueva solicitud"** → menú lateral con
   los tipos (Solicitud de Pago / Urgentes / Línea de Captura / Devoluciones /
   Facturas sin XML). **Solo "Solicitud de Pago" está operativa**; el resto es fase futura.
2. Sube **PDF + XML** de la factura → "Analizar".
3. El backend (`POST /cxp/solicitudes/analizar`) lee el XML, valida y devuelve los
   datos + el proveedor detectado. No persiste nada.
4. El usuario captura **Categoría/Clasificación** (de `PresCategorias`) y una
   **justificación** (20–100 caracteres).
5. "Crear solicitud" (`POST /cxp/solicitudes`, multipart) re-valida (no confía en el
   cliente), sube los archivos al bucket `CFDIproveedores` e inserta en `cxp`
   (`idEstado=1`, `tipoOperacion=1`) + comentario inicial en `cxpComentarios`.

### Validaciones (en orden; cualquiera bloquea con mensaje claro)
1. XML es un CFDI parseable.
2. `TipoDeComprobante = I` (Ingreso).
3. **RFC del receptor** ∈ `SPHConfiguraciones.RFC_RECEPTORES_AUTORIZADOS`
   (la empresa; admite varios separados por coma; hoy `GSP17122021A`).
4. **MetodoPago = PUE** (PPD se rechaza).
5. **Fecha del CFDI del mes en curso**.
6. **UUID (folio fiscal) no duplicado** en `cxp.folio`.
7. **`cxp_puede_insertar()`** (periodo de captura abierto).
8. **Emisor (RFC) registrado** en `catProveedores` (si no → bloquea pidiendo registrarlo).
9. **Deducciones según régimen** (612, 626, 606): cada `ClaveProdServ` del XML debe
   existir en el catálogo `catClavesProdServ`; si falta → bloquea pidiendo registrarla.
   Estrategia "presencia + tasa esperada": Ret. IVA 10.6667%, Ret. ISR 612→10% ·
   626→1.25% · 606→10% (IVA trasladado 16%). Otros regímenes (ej. 601) no validan retención.
10. **Correspondencia XML↔PDF**: el UUID del XML debe aparecer en el texto del PDF
    (extraído con `pdf-parse`).

### Objetos de BD nuevos (aditivos, autorizados)
- **`catClavesProdServ`**: `idClave` (uuid PK), `claveProdServ` (único), `descripcion`,
  `retieneIVA`, `retieneISR`, `status`, `fc`, `uidr`. RLS habilitado (solo service_role)
  + trigger `trg_auditoria` (regla de oro). Se administra en **Configuraciones →
  Parámetros → pestaña "Claves SAT"** (permiso 210).
- **`SPHConfiguraciones.RFC_RECEPTORES_AUTORIZADOS`** = `GSP17122021A`.

#### Carga masiva de Claves SAT (layout Excel + importación) — v2.30.0
Para poblar el catálogo en lote (en lugar de una por una) la pestaña **Claves SAT** tiene dos botones:
- **Descargar layout**: genera `Layout_ClavesSAT_<fecha>.xlsx` (hoja "Claves SAT" con columnas
  `Clave SAT | Descripción | Retiene IVA | Retiene ISR` + listas Sí/No + hoja de instrucciones). Se crea
  en el front con `exceljs` (lazy), sin pasar por el backend.
- **Importar**: el front lee el Excel (`leerLayout`), valida/limpia, **deduplica por clave** (gana la
  última) y envía las filas al backend **en lotes de 500** (chunking, para no rebasar el límite del body).
  El endpoint `POST /cxp/claves-sat/importar` (permiso **215**) re-valida cada fila con Zod y hace
  **upsert por `claveProdServ`** con `comoActor` (auditado): las nuevas se crean, las existentes se
  **actualizan** (descripción + retenciones) y quedan **activas** (`status=true`). Devuelve `{recibidas,
  creadas, actualizadas, duplicadasEnArchivo}`; el front acumula y muestra el resumen (más las filas con
  problema detectadas al leer el Excel). Acepta `Sí/No`, `TRUE/FALSE`, `1/0`, `X`.
- ⚠️ **Gotcha clave × régimen:** `catClavesProdServ` marca la retención **por clave** (global), pero la
  retención real depende de **clave × régimen del emisor** (p. ej. la clave `90101500` la usan un **612**
  sin retención y un **626/RESICO** con 1.25% ISR). Para claves compartidas, el modelo actual puede dar
  un falso positivo en RESICO al validar. (Pendiente de diseño si se quiere afinar.)

### Archivos
- Backend: `cfdi.ts` (parser + `validarDeducciones`), `claves-sat.{schemas,service,controller}.ts`
  (incluye `importar` + `importarClavesSatSchema`),
  `solicitudes.service.ts` (`analizar`/`crear`/`validarCfdi`/`textoDePdf`), `solicitudes.controller.ts`
  (endpoints multipart con `FileFieldsInterceptor`). Dependencias: `fast-xml-parser`, `pdf-parse`.
- Frontend: `NuevaSolicitudPago.tsx` (modal de alta), `MenuTipos` (drawer en `SolicitudesPage.tsx`),
  `ClavesSatTab.tsx` + `clavesSat.api.ts` (catálogo en Parámetros) + `clavesSatLayout.ts` (descargar/leer
  el layout Excel para la carga masiva).

### ⚠️ Gotcha — el régimen NO basta para saber si hay retención (v2.70.1)

**La regla:** las tasas de `RET_ISR_POR_REGIMEN` (612 → 10 % · 626 → 1.25 % · 606 → 10 %) y la
retención de IVA (10.6667 %) son las que se le retienen a una **PERSONA FÍSICA**. Una **persona
moral emite SIN retenciones**, y eso es lo correcto.

**Por qué importa:** el régimen **626 (RESICO) del catálogo del SAT aplica a las dos
personalidades**, física y moral. Hasta v2.70.0 `validarDeducciones` miraba solo el número de
régimen, así que a un proveedor **persona moral en RESICO** le exigía la retención de persona
física y **rechazaba su factura** con *«La factura debería incluir retención de ISR y no la
trae»* (caso real reportado el 2026-09-02).

**Cómo se resuelve hoy:** `esPersonaMoral(cfdi.emisorRfc)` en `cfdi.ts` — **RFC de 12 caracteres
= persona moral**, 13 = física. Si es moral, `validarDeducciones` sale sin validar.

- ⛔ **La personalidad se toma del RFC del COMPROBANTE, no de `catProveedores`.** El catálogo
  puede tener el régimen desfasado o la personalidad sin capturar (verificado el 2026-09-02:
  1 proveedor activo sin `personalidad`, y 0 de los 41 con `claveRegimen=626` figuran como
  morales pese a que 191 de 352 lo son por RFC). En una discrepancia manda el CFDI.
- 📌 **Se sale sin validar, no se exige "que no traiga retenciones".** El objetivo del fix era
  dejar de rechazar lo correcto, no empezar a rechazar casos nuevos en una validación fiscal ya
  en producción. Si alguna vez se quiere el caso inverso, es ahí donde va.
- 612 y 606 son regímenes **exclusivos de persona física**: un emisor moral con esas claves trae
  un comprobante mal emitido, y tampoco se le aplica la regla.

### ⚠️ Gotcha — la retención de ISR depende de régimen **y** clave, no solo de la clave (v2.87.1, 2026-12-09)

**El problema:** `catClavesProdServ.retieneISR` es **una casilla global por clave**. La clave
`80131601` («Comisiones por venta/renta») la usan dos tipos de proveedor con reglas **opuestas**:

| Proveedor | Régimen | ¿Retiene ISR en esa clave? |
|---|---|---|
| RESICO persona física (ej. Julieta Novales) | 626 | **Sí**, 1.25 % (+ IVA 10.6667 %) |
| Persona física con actividad empresarial (ej. Jorge Cruz) | 612 | **No** (solo IVA) |

Con la casilla encendida se rechazaba al 612 («La factura debería incluir retención de ISR y no
la trae»); apagada, se rechazaba al 626 («trae retención de ISR que no corresponde»). El encargado
de CxP las **apagaba y prendía a mano según el proveedor**: `auditoria` muestra **12 cambios** de
esa casilla entre 2026-06-22 y 2026-11-23, cada uno a minutos de la carga de una factura de uno u
otro (ej. 23-nov 22:51 la enciende y 22:55 entra la de Julieta).

**Cómo se resuelve hoy (acordado en la reunión «SPH - CFDI Morales», 2026-12-09):** una excepción
**por régimen + clave** en `cfdi.ts`:

```ts
export const EXCEPCIONES_SIN_ISR = { '612': ['80131601'] };
```

- Se aplica **por concepto** dentro de `validarDeducciones`: un concepto con esa clave en un
  emisor 612 **no hace esperar ISR**. Los dos criterios deben cumplirse a la vez; persona moral
  sigue saliendo antes (v2.70.1), así que la regla es para **persona física con actividad
  empresarial**.
- ⛔ **La casilla «Retiene ISR» de la clave 80131601 debe quedarse ENCENDIDA.** La excepción solo
  recorta al 612; el 626 sigue exigiendo ISR. Si alguien la apaga, a un RESICO se le rechaza.
- 612 + esa clave **sin** ISR → pasa; **con** ISR → tampoco se rechaza (mismo criterio que
  v2.70.1: dejar de rechazar lo correcto, no estrenar rechazos). El **IVA** se sigue exigiendo.
- Factura con **dos conceptos** (la comisión + otra clave que sí pide ISR): sigue exigiendo ISR.
- **Todo lo demás no cambió.** Comparación antes/después sobre 512 combinaciones (regímenes
  612/626/606/601, física/moral, 4 claves, casillas del catálogo, retenciones presentes/ausentes):
  500 idénticas; solo cambian 12, todas 612 + persona física + `80131601`.
- **Pruebas:** `cfdi-deducciones.spec.ts` (15; entran en `pnpm --filter @erp/api test:unit`) con
  los dos XML reales de la reunión.

**Agregar otra excepción:** otra clave en la lista de su régimen (o un régimen nuevo como llave) +
su prueba en `cfdi-deducciones.spec.ts` + publicar (~10 min). La evolución, si las excepciones se
vuelven frecuentes, es la **opción 2 de la reunión**: reglas de retención **por proveedor**
guardadas en BD con pantalla en Claves SAT (3 a 5 días); se descartó por ahora por el cierre
anual.

**Criterio fiscal:** lo dijo el encargado de CxP (Carlos Carreón): «por ley a los comisionistas no
se les retiene ISR; el 10 % aplica a servicios como mantenimiento o instalación de software». **No
hay opinión escrita de un contador.** Con él se cerró el caso **Idalid Andrade** de la revisión del
2026-06-16 (612, comisión, «faltaban $875» de ISR): con este criterio estaba bien y ya está
pagada; no se refactura.

**Dato de paso:** el IVA de Julieta Novales viene con tasa 10.6660 % (retuvo $1,866.55; dos
terceras partes exactas serían $1,866.67). Pasa por la tolerancia de 0.5 puntos de `TOL_TASA`;
no es un error del sistema.

**Estado:** commit local (v2.87.1), **sin push** y pendiente la **prueba en vivo** de las facturas
de Jorge: además de publicar, hay que **reabrir el periodo de captura** (`cxp_puede_insertar()`
devolvía `false` el 2026-12-09 tras el último día autorizado). Tablero de pendientes **#82**.

### Pendiente / notas
- La validación XML↔PDF requiere que el PDF tenga texto (un PDF escaneado/imagen se
  rechaza con mensaje específico).
- ✅ **Tipos de solicitud Urgentes / Línea de Captura / Devoluciones / Facturas sin XML: YA IMPLEMENTADOS**
  (verificado el 2026-09-07). Los cinco tipos tienen `disponible: true` en `SolicitudesPage.tsx`, el badge
  "Próx." ya no se pinta para ninguno, y **Sin XML ya se usa en producción** (5 facturas con
  `tipoOperacion = 6`). Esta línea decía "fase futura" y estaba desactualizada.
- `cxp` no guarda desglose de impuestos (solo `subtotal`/`total`); las retenciones se
  validan pero no se almacenan desglosadas.

---

## Pagar solicitudes (tesorería) — v2  ✅

> Pantalla principal de pago: **`/cxp/pagar`** · permiso **400**. Reescribe la v1
> `solicitudes_cx_p` (que usaba SQL interpolado inseguro) con consultas tipadas.
> **La aprobación (rechazar/regresar/aprobar) NO va aquí** — la hace otra gente en el
> módulo de Aprobación (clave 430, pendiente). Aquí solo se **paga/concilia**.

### Listado y filtros
- **Por defecto muestra los Aprobados** (`idEstado = 4`) del mes/año actuales.
- Filtros **fuera de la tabla**: solo **Año** y **Mes** (+ botón ✨ "Aprobados sin pago").
- Filtros **estilo Excel en los encabezados** (icono de embudo, popover): **Estado**,
  **Proveedor**, **Categoría**, **Clasificación**. (Para ver pagados se filtra Estado→Pagado.)
- Columnas: Documentos (PDF/XML) · Fecha Sol. · Fecha Autoriz. · Semana · Estado · Folio ·
  **Proveedor** (con el botón de pago al lado) · Fecha CFDI · Monto · M. aplicado · Concepto ·
  Justificación · Categoría · Clasificación · **Solicitó/Autorizó** (`uidr`/`autorizo`→`catUsers`).
  Encabezado azul fijo + orden por columna + fila de **Totales** fija al pie.
- Endpoints: `GET /cxp/pagos` (filtros), `GET /cxp/pagos/filtros` (años/proveedores/categorías).

### Tiempo real (SSE)
- El backend **escucha Supabase Realtime** sobre `cxp` (`RealtimeService`) y reenvía los
  cambios por **SSE** (`GET /cxp/pagos/stream`); el front (`usePagosRealtime`, EventSource)
  refresca la tabla al instante. Captura también cambios hechos desde **v1**.
- El front **no habla con Supabase**: el SSE pasa por el backend. Auth del stream por
  `?token=` en la URL (EventSource no manda cabeceras) + permiso 400 (`SseAuthGuard`).
- La tabla `cxp` ya estaba en la publicación `supabase_realtime`.

### Aplicar pago — TRES opciones (botón 💵 junto al proveedor)
Solo para solicitudes **Aprobadas** (`idEstado=4`, sin pago previo). Abre un modal con:

**A) Asignar movimiento bancario** (`movbancarios` existente)
- Lista **solo los movimientos del proveedor** de esa solicitud, replicando la consulta v1
  (`arrastrar_pago`): `(beneficiario ILIKE '%nombreProveedor%' OR importe = total) AND
  aplicado=false AND tipo='Transferencia SPEI'`. El **OR por importe** cubre cuando el
  beneficiario del comprobante viene **truncado**. (Implementado server-side con 2 consultas
  unidas; excluye depósitos.) Endpoint: `GET /cxp/pagos/:idCxp/movimientos`.
- Al asignar (`POST /cxp/pagos/:idCxp/asignar`): `movbancarios.aplicado=true` + `UPDATE cxp`
  (`montoAplicado`, `idEstado=6`, `pagador`, `fecPago`, `idMovBancarios`) + comentario.

**B) Capturar desde comprobante (PDF, automático)** — lectura **integrada en el backend** (desde v2.28.0; ya **no** usa N8N)
- El usuario sube el PDF; el **backend** lo guarda (bucket `cxp`), **extrae su texto** con `pdf-parse` y lo
  pasa por una **cascada de lectura**:
  1. **Parser determinista local** (`comprobantes.parser.ts`) para los formatos conocidos (hoy **BanBajío**,
     ~80%): instantáneo, sin red, sin costo.
  2. Si el formato no se reconoce → **fallback de IA**: edge `comprobante-extraer` (proxy a OpenRouter,
     `gpt-4o-mini`, custodia `OPENROUTER_API_KEY`); recibe el **texto** (nunca el PDF ni una URL) y devuelve
     los campos.
  3. Si la IA falla → captura manual (todos los campos del modal son editables).
- Mapea los campos (FechadeOperacion, Importe, NombredelOrdenante, CuentaDestino, BancoDestino,
  NombreBeneficiario, ConceptodePago, Referencia, NoAutorizacion, ClaveRastreo) y **prellena el formulario**.
  Endpoint: `POST /cxp/pagos/:idCxp/analizar-comprobante`.
- "Registrar pago" (`POST /cxp/pagos/:idCxp`) crea el `movbancarios` y aplica el pago (usa `urlComprobante`).
- **Añadir un formato nuevo:** agregar `detecta`/`parsea` en `comprobantes.parser.ts` (registro `FORMATOS`).

**C) Captura de pantalla del pago** (manual, sin lectura automática)
- El usuario elige el **banco** (`Banbajío` / `Actinver`), captura el **monto** (= total) y sube una
  **imagen o PDF** del pago (**PDF, JPG, PNG, WEBP, GIF, HEIC**). Botón "Aplicar pago" → mismo
  `POST /cxp/pagos/:idCxp` (con el archivo como `comprobante`, sin webhook): crea el `movbancarios`
  (`bcoDestino` = banco, `manual=true`, `tipo='Transferencias'`) y aplica el pago. Útil cuando solo se
  tiene la captura del SPEI. Los bancos disponibles son una lista fija en el front (`BANCOS_CAPTURA`).

> ⚠️ **Validación de monto (B y C):** el importe del pago **debe coincidir** con el total de la
> solicitud (tolerancia 1 centavo) — bloqueado en el front (aviso + botón inhabilitado) y en el
> backend (`registrarPago`).

> 🐛 **Gotcha resuelto (v2.22.1):** en `movbancarios` las columnas **`numAnio`/`numMes`** (y también
> `idtipo`/`idUnico`) son **GENERADAS** por Postgres (`EXTRACT(year/month FROM "fecOperacion")`). El
> INSERT de `registrarPago` las pasaba explícitamente → Postgres rechazaba con *"cannot insert a
> non-DEFAULT value into column numAnio"* y el front mostraba **"Error interno del servidor"** (500)
> al aplicar pago por **captura (C)** o **comprobante (B)**. Fix: **no** enviar esas columnas en el
> INSERT (Postgres las deriva de `fecOperacion`). Regla general: al insertar en `movbancarios` desde
> v2, **nunca** incluir columnas generadas. La opción **A** no se veía afectada (hace UPDATE, no INSERT).

### Otras acciones
- **Ver pago / desaplicar** (🏦): muestra el `movbancarios` aplicado; **desaplicar**
  (`POST /cxp/pagos/:idCxp/desaplicar`, permiso **401**) revierte a Aprobado (`idEstado=4`,
  limpia `montoAplicado`/`pagador`/`fecPago`/`idMovBancarios`) + comentario.
- **Aprobados sin pago** (✨, permiso **402**): batch `cxp_aprobados_sin_pago_aplicado(mes, anio)`.
- **💬 Comentarios (v2.40.2):** botón en la columna *Documentos* de cada fila → abre el hilo de
  `cxpComentarios` (mismo modal reutilizable que en Solicitudes de pago/pendientes). Endpoint
  `GET /cxp/pagos/:idCxp/comentarios` (clave **400**, vista de tesorería: NO valida pertenencia). El listado
  marca `tieneRespuestaGerente` por fila para resaltar el icono cuando hay respuesta del aprobador.

### Archivos
- Backend: `pagos.{service,controller,schemas}.ts`, `pagos-stream.controller.ts`,
  `realtime.service.ts`, `sse-auth.guard.ts`, **`comprobantes.parser.ts`** (parser determinista de
  comprobantes) y **`documentos.util.ts`** (firma de documentos al vuelo). Edge **`comprobante-extraer`**
  (fallback IA, en `supabase/functions/`).
- Frontend: `PagarSolicitudesPage.tsx`, `pagos.api.ts`, `AplicarPagoModal.tsx` (3 opciones: banco /
  comprobante (lectura backend) / captura), `TransferenciaModal.tsx`, `usePagosRealtime.ts`;
  `components/tabla/ColumnFilter.tsx` (filtro Excel).

### Pendiente (fase futura)
- ⛔ **DESCARTADO (decisión de Jereff, 2026-09-07) — conciliación automática e importación del estado de
  cuenta bancario: NO SE VA A HACER, por imposibilidad técnica.** *«No hay compatibilidad entre el estado
  de cuenta y los datos que capturan al ingresar pagos»*: lo que entrega el banco y lo que el área captura
  al registrar un pago **no comparten un identificador ni un formato común**, así que no hay llave para
  cruzarlos. Un "match automático" solo podría adivinar por monto y fecha — y en cuentas por pagar,
  adivinar mal es dar por pagada una factura que no lo está.
  **No re-proponerlo.** Cambiaría la premisa solo si el banco entregara un layout con referencia
  rastreable, o si el sistema empezara a mandar una referencia propia en cada transferencia.
  *(Con esto caen también el drag-drop, 1 pago↔N solicitudes y los pagos parciales, que iban en el mismo
  pendiente.)*
- ⚠️ Lectura de comprobante: **solo existe UN parser determinista, el de Banbájio** (`FORMATOS` en
  `comprobantes.parser.ts` tiene un único elemento, verificado 2026-09-07). Todo lo demás cae al **fallback
  de IA**. ⚠️ No confundir: Banbájio/Actinver son las opciones de la **captura de pantalla**, no del parser.
  Para agregar un banco hace falta un comprobante real de muestra.

---

## Reportes — "Estado de Cuenta" (clave 460) — v2  ✅

> 🔽 **Filtros multi-selección (regla 7c, v2.37.0):** los filtros de catálogo de **Reportes (460)**
> (Proveedor, Tipo de proveedor, Categoría, Sección, Quién solicitó/autorizó/pagó) son de **selección
> múltiple** (`MultiSearchSelect`). La RPC `cxp_get_estado_cuenta_detalle_v2` recibe escalares: se le pasa
> el valor único si hay uno y, con varios, se filtra en memoria (igual que ya se hacía con `estados`/fechas).
> También son multi: **Pendientes (450)** → Estado, Gerente, Año, Mes (query builder `.in()`); y **Pagar
> (400)** → Año, Mes. Fechas (rango), `urgente` (toggle) y la búsqueda de texto **no** son multi.

Réplica **segura** del reporte HTML embebido de v1 (`/reportescxp`, widget Flutter
`cxp_reportes_widget.dart` → `FlutterFlowWebView`). En v1 el HTML hablaba **directo a Supabase** con la
*publishable key embebida* y filtraba en el navegador trayendo todo (riesgos: key en el bundle, sin JWT,
permiso solo en Flutter, XSS por `innerHTML`, búsqueda "rota" que reusaba el filtro de proveedor). En v2 el
front **nunca toca Supabase**: el backend sirve los datos tras `JwtAuthGuard`+`PermisoGuard` (clave **460**).

### Datos (reusa RPCs EXISTENTES de v1 — autorizado, solo lectura, sin objetos nuevos en BD)
El backend (`reportes.service.ts`) invoca con `service_role` las 3 RPCs de v1:
- `cxp_get_unique_values_v2(tipo_dato)` → combos (1=Proveedores, 2=Categorías, 3=Secciones, 5=Solicitantes,
  6=Autorizadores, 7=Pagadores).
- `cxp_get_filtros_dependientes_v2(p_proveedor,p_categoria,p_seccion)` → cascada (recalcula secciones).
- `cxp_get_estado_cuenta_detalle_v2(...)` → datos. Devuelve por fila: `idCxp, folio, proveedor, estado,
  idEstado, categoria, seccion, concepto, fecSolicitud, fecCFDI, fecPago, subtotal, total, montoAplicado,
  quienSolicito, quienAutorizo, quienPago, esUrgente, tipoProveedor, anio, mes, balance`.

> ⚠️ **Coexistencia:** estas RPCs son de v1 y **no se tocan**. v2 las **lee** con service_role (mismo
> patrón autorizado que Ventas → Reportes con `v_pdpdetalle_get_*`).

### Cambios de v2.82.3 (2026-11-17)
- **Filtro por igualdad exacta.** La RPC filtra con `ILIKE '%…%'` (contiene): elegir «Acupark II» traía también «Acupark III» (en datos reales, 40 filas de II y 31 de III). Ahora, tras la RPC, el servidor vuelve a filtrar por **igualdad** (sin mayúsculas, acentos ni espacios de más) en proveedor, categoría, sección y quién solicitó/autorizó/pagó, **también con un solo valor elegido** (`reportes-util.ts`, `coincideExacto`).
- **Columna «Tipo»** (después de «Estado»; en tabla, detalle, Excel y PDF): Factura PUE, Factura PPD (por `idCxpPPD` o `diferido`), Urgente, Línea de captura, Devolución, Sin XML, Ajuste presupuestal u Otro. La RPC **no se toca**: el servidor consulta `cxp` por lotes de 200 y agrega el tipo.
- **Filtro «Cuenta (clave)» y columna «Cuenta»** (clave `idCategoria`, p. ej. 11-607-0; antes de «Categoría»; también en el Excel, ahora de 19 columnas). El combo sale de `PresCategorias` (82 cuentas; etiqueta «clave · cuenta / sección»). **Por qué hacía falta:** 25 cuentas no tienen `descripcion` (la columna «Categoría» salía vacía y no se podían elegir, p. ej. 52-210-0, 52-090-0, 53-710-0) y 5 descripciones se repiten entre varias cuentas («Carga social» en 5 claves, «Abogados» en 2, etc.).
- **Filtro «Tipo»** (v2.82.4, multi-selección): Factura PUE, Factura PPD, Urgente, Línea de captura, Devolución, Sin XML, Ajuste presupuestal u Otro. Las opciones salen de `TIPOS_SOLICITUD` (`reportes-util.ts`, vía `GET /cxp/reportes/combos` → `tiposSolicitud`); el servidor filtra por igualdad después de agregar el tipo a cada fila.
- **Para el agente de soporte:** si alguien dice que «el reporte trae cuentas que no pedí» o «no encuentro mi cuenta en Categoría», es esto: usar el filtro **Cuenta (clave)**; el Excel trae la columna «Cuenta» con la clave.

### Correcciones vs v1
- **Búsqueda real** por folio/concepto/proveedor (v1 sobreescribía `p_proveedor`).
- **Todo el filtrado server-side**: el rango de fechas (sobre `fecSolicitud`), los estados (multi) y la
  búsqueda se aplican en el backend, no en el navegador. La RPC recibe proveedor/categoría/sección/tipo/
  urgente/quién*; el backend filtra fechas/estados/búsqueda y calcula los totales. Devuelve el dataset YA
  filtrado + `{ totalRegistros, montoTotal, montoAplicado, balance }`.

### UI (idéntica a v1)
Panel de filtros colapsable (rango de fechas con `InputFecha`, proveedor/categoría/sección con
`SearchSelect`, tipo proveedor, **8 estados** en checkboxes [Guardado, Enviado, Rechazado, Aprobado,
Reprogramado, Pagado, Pago T. Bancaria, Aprobado sin pago aplicado], urgente, quién solicitó/autorizó/pagó,
búsqueda). **4 tarjetas** (Total Registros, Monto Total, Monto Aplicado, Balance). **Tabla de 16 columnas** desde v2.82.3
(Folio, Proveedor, Estado [badge coloreado], Tipo, Cuenta, Categoría, Sección, Concepto, F. Solicitud, F. CFDI, Subtotal,
Total, Monto Aplicado, Balance, Urgente, Acciones) con encabezado fijo azul (regla 7), orden por columna y
**paginación 20/pág**. **Modal de detalle** con 17 campos. Default del rango de fechas = mes actual.

### Exportar
- **Excel** (`exceljs` lazy): 19 columnas (desde v2.82.3, con «Tipo» y «Cuenta»), hoja "CXP", archivo `Reporte_CXP_<aaaa-mm-dd>.xlsx`.
- **PDF** (`jspdf`+`jspdf-autotable`): 8 columnas (Folio, Proveedor, Estado, Tipo, F. Solicitud, Total, Monto
  Aplicado, Balance), encabezado de tabla `#2c3e50`, resumen al pie, `Reporte_CXP_<aaaa-mm-dd>.pdf`.

### Archivos
- Backend: `cxp/reportes.{service,controller,schemas}.ts` y `reportes-util.ts` (+ `reportes-util.spec.ts`) (registrados en `cxp.module.ts`).
- Frontend: `features/cxp/ReportesCxpPage.tsx` (lazy), `reportes.api.ts`, `reportes-export.ts`. Ruta
  `/cxp/reportes` en `router.tsx`; ítem "Reportes" (clave 460) en `menu.tsx`.

---

## Aprobar Solicitudes (bandeja del aprobador) — v2  ✅

> Ruta **`/cxp/aprobar`** · permiso **430**. Reescribe la v1 `solicitudes_aprobar`. Es la bandeja del
> **aprobador/gerente**. La **aprobación la hace gente distinta** de quien paga (módulo "Pagar
> solicitudes", 400). Tiempo real por SSE (`/cxp/aprobar/stream`, reutiliza `RealtimeService`).

### Listado
- **Solo las solicitudes asignadas al aprobador** (`uidGerente = actorUid`), por estado. **Por defecto
  Enviado (idEstado=2).** Filtro de **Estado** en el encabezado (estilo Excel: Enviado/Rechazado/Aprobado)
  + **buscador general** (proveedor, concepto, justificación, cuenta, solicitado por). Endpoint
  `GET /cxp/aprobar?idEstado=`.
- Columnas: Acciones (↩/🗑/✔) · Documentos (PDF/XML) · Estado (badge **"Fuera de presup."** si
  `autorizadoFP`) · Nombre · Folio · Fecha CFDI · Monto · Concepto · Justificación · Cuenta/Clasif. ·
  Solicitado por.

### Aviso en el menú — badge de "pendientes por aprobar" (v2.53.0) ✅
- En el **menú lateral**, un **círculo rojo** con el número de solicitudes que el usuario tiene **pendientes
  por aprobar** aparece en el grupo **"Cuentas por Pagar"** (visible aunque el submenú esté cerrado o el menú
  colapsado — como punto flotante sobre el icono) **y** en el ítem **"Aprobar Solicitudes"**. Replica el aviso
  que existía en v1. Si el conteo es 0 **no se muestra**; a partir de 100 muestra **"99+"**.
- **El conteo usa EXACTAMENTE el mismo filtro que el listado**: `cxp` con `status=true`,
  `uidGerente = <usuario>`, `idEstado = 2` (Enviado). Endpoint `GET /cxp/aprobar/pendientes/conteo` →
  `{ total }`, protegido con el **mismo `@RequierePermiso(430)`** del controlador (no expone el conteo a quien
  no puede aprobar; solo cuenta **sus** solicitudes, no las de todos). Backend: `AprobacionService.contarPendientes`
  (COUNT con `head:true`, respeta "Ver como" vía `uidEfectivo`).
- **Frontend:** hook `useConteoAprobacionesCxp(puedeAprobar)` (`features/cxp/useConteoAprobaciones.ts`) con
  **polling cada 60 s + refresco al reenfocar la ventana**, habilitado **solo si `tienePermiso(430)`** (evita
  llamadas 403 de ruido). El menú declara el contador con el campo `badge: 'cxpAprobaciones'` en `menu.tsx`
  (`MenuItem.badge`, extensible a futuros contadores); el `Sidebar.tsx` resuelve el número y lo pinta.
- 📌 **Nota:** el refresco es por polling (no realtime); existe el SSE `/cxp/aprobar/stream` que podría
  invalidar el conteo en vivo a futuro, pero se optó por polling por simplicidad y robustez.

### Acciones (modal con motivo; solo en estado Enviado)
- **Contenido del modal**: datos de la solicitud (proveedor, folio, concepto, cuenta, subtotal y **«Solicita»**
  = quién la pidió), la **justificación que escribió el solicitante** al enviarla (panel destacado; campo
  `justificacion` ← `cxp.ultimoComentario`, vía `aprobacion.service`), una sección **Documentos** con botones
  **Ver PDF** (`urlCFDI`) / **Ver XML** (`urlXLM`) que abren el documento firmado en pestaña nueva (o "Sin
  archivos adjuntos") y el **panel de presupuesto** de la categoría. El campo de texto inferior es el
  **comentario del aprobador** (obligatorio al Regresar/Rechazar; opcional al Aprobar). *(v2.33.1: se añadieron
  la justificación del solicitante y «Solicita». v2.50.0: se añadió la sección Documentos; las URLs ya viajaban
  firmadas del backend —`firmarDocumentos`—, solo faltaba mostrarlas.)*
- **Regresar** (`POST /:idCxp/regresar`, motivo obligatorio): `idEstado→1` (al solicitante para corregir).
- **Rechazar** (`POST /:idCxp/rechazar`, motivo obligatorio): `idEstado→3` (la factura debe refacturarse).
  - ⚠️ **Gotcha + fix (2026-06-18):** el rechazo hace `UPDATE cxp SET idEstado=3`. El trigger de BD
    `cxp_trigger_validar_fecha` (activo) valida el permiso de autorización (clave 430) contra
    **`COALESCE(NEW.autorizo, NEW.uidr)`**. Como el rechazo **no seteaba `autorizo`**, el trigger validaba al
    **solicitante** (sin clave 430) y lanzaba `CXP_ESTADO_NO_AUTORIZADO`, que el backend envolvía en un **500
    genérico** ("Error interno del servidor"). **Fix:** `rechazar()` ahora envía `autorizo: actorUid` (el
    aprobador, del JWT) → el trigger valida a la persona correcta **y** queda registrado quién rechazó.
    Verificado contra el trigger real (rollback): con `autorizo` **PASA**, sin él **FALLA**. *(Aprobar nunca
    tuvo el bug: usa la RPC `cxp_autorizar_solicitud_pago`, que ya setea `autorizo`. Sweep confirmó que es el
    ÚNICO endpoint afectado: los demás van a estados 1/2, usan RPC, o la solicitud ya trae `autorizo`.)*
  - 🆕 **Errores de trigger legibles:** helper `common/filters/cxp-error-mapper.ts` (`mapearErrorCxp`) traduce
    los `RAISE` de los triggers de `cxp` a HTTP claros: `CXP_ESTADO_NO_AUTORIZADO`→**403**;
    `CXP_AUTORIZACION_NO_HABILITADA` / `CXP_CFDI_NO_HABILITADO` / `CXP_TIPO_PROVEEDOR_REQUERIDO` /
    `CXP_ID_PROVEEDOR_REQUERIDO` / `CXP_ENTIDAD_NO_EXISTE` / `CXP_COMISIONISTA_NO_IMPLEMENTADO` /
    `CXP_TIPO_PROVEEDOR_INVALIDO`→**400** (mensaje en español), en vez del 500. Aplicado en `rechazar`/`regresar`;
    reutilizable en otras escrituras a `cxp`. El front ya muestra `e.message`, así que el usuario verá el texto claro.
    ⚠️ Nota: en un día **no habilitado para autorizar** (`cxp_fechas_habilitadas.autorizar=false`), rechazar/aprobar
    seguirá bloqueado pero ahora con mensaje claro (`CXP_AUTORIZACION_NO_HABILITADA`), no un 500.
- **Aprobar** (`POST /:idCxp/aprobar`): pre-valida `cxp_puede_autorizar()`; llama la RPC
  `cxp_autorizar_solicitud_pago(idCxp, comentario, p_autorizo = actorUid)`. La RPC valida presupuesto
  (categoría activa, `idCategoria≠'-'`, presupuestable, `total_gastado_comprometido + subtotal ≤
  presupuesto_acumulado`); si `p_autorizo` = aprobador FP, **omite** la validación. Pone `idEstado=4`,
  `autorizo`, `fecAutorizacion`. Devuelve `{ autorizado, mensaje }` (el front muestra el mensaje).
  Si `autorizado` y estaba **fuera de presupuesto**, el backend marca **`autorizadoFP=true`**.
- 🔐 **Seguridad v2**: el `p_autorizo` se toma del **JWT** (no del cliente, como hacía v1). Escrituras con `comoActor`.

### Presupuesto y "fuera de presupuesto"
- `GET /:idCxp/presupuesto` → datos de `v_resumenPresupuesto` (acumulado, consumido, comprometido, total,
  % avance) + `fuera = presupuestable && (total_gastado_comprometido + subtotal > presupuesto_acumulado)`
  + `esAprobadorFP` + `puedeReasignar`. El modal lo muestra (en **rojo** si fuera).
- El **aprobador FP** se configura en `SPHConfiguraciones.'Aprobar fuera de presupuesto'` (= un uid).
- Si una solicitud está **fuera de presupuesto** y el usuario **no** es el aprobador FP, el modal ofrece
  **"Solicitar aprobar fuera de presupuesto"** → `POST /:idCxp/fuera-presupuesto`: reasigna
  `uidGerente = aprobador_FP` (la solicitud pasa a su bandeja). El aprobador FP sí puede aprobarla
  (la RPC omite la validación cuando `p_autorizo` = aprobador FP).

### Archivos
- Backend: `aprobacion.{service,controller,schemas}.ts` (incluye `contarPendientes` + endpoint
  `GET /cxp/aprobar/pendientes/conteo`), `aprobacion-stream.controller.ts` (SSE 430),
  `sse-auth.guard.ts` (generalizado: lee la clave de `@RequierePermiso` con Reflector).
- Frontend: `AprobarSolicitudesPage.tsx`, `AprobarSolicitudModal.tsx`, `aprobar.api.ts` (+ `conteoPendientes`),
  `useConteoAprobaciones.ts` (badge del menú), `useCxpRealtime.ts` (hook SSE genérico; `usePagosRealtime` ahora
  lo envuelve). Menú/badge: `components/layout/{menu.tsx (MenuItem.badge), Sidebar.tsx (Contador)}`.

### RPCs/objetos reutilizados (sin crear nada nuevo)
`cxp_autorizar_solicitud_pago`, `cxp_puede_autorizar`, vista `v_resumenPresupuesto`, parámetro
`SPHConfiguraciones.'Aprobar fuera de presupuesto'`, permisos 430/431, campo `cxp.autorizadoFP`.

---

## Tipos de solicitud especiales (Urgentes / Línea de Captura / Devoluciones / Sin XML) — v2  ✅

> Reescritura de los flujos de FlutterFlow `linea_solicitud_urgente`, `linea_captura`,
> `linea_devolucion` y `linea_factura_sin_x_m_l`. Se abren desde **Solicitudes de pago →
> "Nueva solicitud"** (drawer con los 5 tipos). A diferencia de la **Solicitud de Pago normal**
> (CFDI con XML, `tipoOperacion=1`), estos **no parsean XML**: el **monto se captura a mano** y los
> datos vienen de los campos del formulario. El **aprobador** (`uidGerente`) lo resuelve el backend
> desde **`PresCategorias.uidResponsable`** de la clasificación elegida (no se confía en el cliente).

### Tabla comparativa (qué escribe cada tipo en `cxp`)

| Tipo | Ruta API | `tipoOperacion` | `idEstado` inicial | `tipoProveedor` | `esUrgente` | Archivo | Contraparte | Campos propios |
|---|---|---|---|---|---|---|---|---|
| **Urgentes** | `POST /cxp/solicitudes/urgente` | 2 | **2 = Enviado** (directo a aprobación) | 1 | **true** | — | Proveedor | `completada=false` |
| **Línea de Captura** | `POST /cxp/solicitudes/linea-captura` (multipart) | 4 | **2 = Enviado** | 1 | false | **PDF** | Proveedor | `lineaCaptura`, `referencia`, `fechaLimite`, `pagoInmediato` |
| **Devoluciones** | `POST /cxp/solicitudes/devolucion` (multipart) | 5 | 1 = Guardado | **2** | false | **PDF/imagen (opcional)** | **Inversionista** (`inversionista`) | `referencia` = concepto de devolución |
| **Sin XML** | `POST /cxp/solicitudes/sin-xml` (multipart) | 6 | 1 = Guardado | 1 | false | **PDF** | Proveedor | `folio` (manual), `fecCFDI`, `fechaLimite` (= fecha factura), `moneda` |

**Campos comunes a los 4:** `idCxp` (15, server), `uidr`, `fecSolicitud`=hoy, `montoAplicado`=0,
`total` (manual), `idCategoria` (la **clasificación**), `concepto`, `ultimoComentario`=justificación,
`uidGerente`=`PresCategorias.uidResponsable`, `nomCFDI`=''. Todos insertan un comentario inicial en
`cxpComentarios` (tipo 1 = la justificación). Escrituras **auditadas** (`comoActor`).

### Decisiones vs. v1 (paridad con correcciones puntuales)
- **Estado inicial**: se replica v1 — Urgentes y Línea de Captura **nacen en Enviado (2)** y van directo a
  la bandeja del aprobador asignado; Devoluciones y Sin XML nacen en **Guardado (1)**.
- **Bug corregido**: en Línea de Captura `concepto` ahora es **un campo propio** (en v1 reusaba la
  justificación). 
- **Duplicados coherentes** (el chequeo de v1 estaba roto — comparaba `lineaCaptura` contra el concepto):
  - Línea de Captura: bloquea si ya existe una solicitud **activa con la misma `lineaCaptura`**.
  - Sin XML: bloquea si ya existe **mismo proveedor + mismo `folio`**.
  - Urgentes/Devoluciones: sin chequeo (no hay clave natural fiable).
- **Periodo de captura (v2.50.0):** el alta de TODOS los tipos salvo **Urgentes** está sujeta al periodo de
  captura abierto (`cxp_fechas_habilitadas.cfdi=true` hoy). El front consulta `GET /cxp/solicitudes/puede-insertar`
  (RPC `cxp_puede_insertar`) y, si está cerrado, **deshabilita la apertura** del modal de Pago/Captura/Devolución/
  SinXML con el aviso "Hoy no está habilitado…"; solo **Urgentes** abre. La red de seguridad real es el **trigger
  de BD** `cxp_trigger_validar_fecha` (BEFORE INSERT) que lanza `CXP_CFDI_NO_HABILITADO` si `cfdi=false` — y que
  desde 2026-06-30 **exenta a `esUrgente=true`** (migración `2026-06-30-cxp-trigger-validar-fecha-exenta-urgentes.sql`),
  para que los Urgentes puedan registrarse cualquier día. *(El service de los tipos especiales no llama
  `cxp_puede_insertar` directamente; la validación efectiva la impone el trigger.)*
- **Devoluciones**: la contraparte es un **cliente de la tabla `inversionista`** (selector
  `GET /cxp/solicitudes/inversionistas`: clientes **activos** y **no en papelera**). Se guarda
  `idProveedor`=`idInversionista`, `tipoProveedor=2` y `nombreProveedor` con el nombre resuelto en el
  backend (v1 lo dejaba en null).
  - ⛔ **"Inversionista" aquí es el nombre de la TABLA, no un requisito de tipo.** El selector **NUNCA**
    ha filtrado por la bandera `inversionista`/`ticket`/`arrendatario`: **cualquier** cliente activo puede
    recibir una devolución. No pidas marcar la casilla "Inversionista" para destrabar un caso — no cambia
    nada y ensucia el tipo del cliente (dispara `trigger_calcular_tipo_cliente` y lo mete en selectores
    donde no pertenece).
  - **Documento adjunto OPCIONAL (v2.50.0):** se puede adjuntar un PDF o imagen (p. ej. la nota de crédito).
    Backend valida tipo por **allowlist de mimetype + magic bytes** (`subirDocumentoDevolucion`) y lo sube vía
    `subirArchivoCxp` al bucket `CFDIproveedores` (`{yyyy-MM}/{idInversionista}/{idCxp}.{ext}`) → `urlCFDI`. Se
    sirve firmado en el listado y en la bandeja de aprobación.
  - ✅ **Gotcha CERRADO (2026-09-01) — el cliente sin razón social ya no desaparece.** Historia, porque se
    creyó cerrado dos veces:
    1. **2026-06-18** (caso *Mauricio Valdez Salgado*): el selector filtraba **`razonsocial IS NOT NULL`**,
       así que una **física sin razón social** no aparecía. Se tapó con el trigger de BD
       `v2_trg_inversionista_razonsocial` (autocompleta la razón social de las físicas con su nombre) —
       **pero el selector NO se tocó**, y el trigger solo entraba si `personalidad` era 'Fisica'.
    2. **2026-09-01** (caso *Gabriela Ruiz Ruiz*, cliente **Ticket**): se dio de alta con **`personalidad`
       vacía** → el trigger no entró → `razonsocial` NULL → invisible en Devoluciones otra vez. Encima, aun
       seleccionándola, el alta la rechazaba con un **"El cliente/inversionista no existe" falso** (el
       backend resolvía el nombre solo por `razonsocial`).
    - **Arreglo definitivo (3 capas):** el selector **ya no filtra por razón social** y resuelve la etiqueta
      con **fallback al nombre completo** (`etiquetaCliente()`, mismo patrón que Fideicomiso/Arrendatarios/
      KVAs); `personalidad` es **obligatoria** en el alta de Clientes; y el trigger tiene una red final que
      impide que la razón social quede vacía por cualquier vía
      (`migraciones/2026-09-01-inversionista-razonsocial-nunca-vacia.sql`, ver `modulos/clientes.md` §9).
- **Archivos** (Línea de Captura, Sin XML y Devolución): al bucket **`CFDIproveedores`**, ruta
  `{yyyy-MM}/{idProveedor}/{idCxp}.{ext}` → `urlCFDI`. El helper genérico `subirArchivoCxp` centraliza el
  upload (con **sanitización del segmento** anti path-traversal); `subirComprobante` (PDF obligatorio) y
  `subirDocumentoDevolucion` (PDF/imagen opcional, allowlist + magic bytes) lo reutilizan.

### Archivos
- Backend: `solicitudes.schemas.ts` (schemas `crearUrgente`/`crearLineaCaptura`/`crearDevolucion`/
  `crearSinXml`), `solicitudes.service.ts` (métodos homónimos + `inversionistas()` + `puedeInsertar()` +
  `responsableDeCategoria()` + `subirArchivoCxp()`/`subirComprobante()`/`subirDocumentoDevolucion()`),
  `solicitudes.controller.ts` (endpoints; `devolucion` es multipart con archivo opcional; `GET puede-insertar`).
- Frontend: `NuevaSolicitudEspecial.tsx` (4 modales; `NuevaDevolucion` con `CampoDocumentoOpcional`),
  `solicitudes.api.ts` (DTOs + métodos; `crearDevolucion` con FormData + `puedeInsertar`),
  `SolicitudesPage.tsx` (drawer con los 5 tipos; bloquea apertura por periodo salvo Urgentes),
  `AprobarSolicitudModal.tsx` (sección Documentos PDF/XML).

### Pendiente / notas
- **(YA NO APLICA: el trigger se queda apagado de forma permanente, decisión de negocio 2026-09-07.)** Se
  conserva la nota por si algún día se retoma el tema — el caso **Sin XML** era:
  escribe `fecCFDI` = fecha de factura (capturada por el usuario), que podría ser de un mes anterior. El plan
  de corrección del trigger debe contemplar `tipoOperacion=6`.
- Sin objetos nuevos en BD: todo se construye sobre `cxp`/`cxpComentarios`/`PresCategorias`/`catProveedores`/
  `inversionista` existentes.

### ✅ Presupuesto: urgentes, líneas de captura, devoluciones y sin XML SÍ cuentan (resuelto 2026-11-17; tablero #80)
- **Antes (hasta 2026-11-17):** estos tipos nacían con `subtotal = 0` y la vista `v_resumenPresupuesto` (que suma **`cxp.subtotal`**, no `total`) y la RPC `cxp_autorizar_solicitud_pago` no los veían: no bajaban el disponible ni activaban el control de aprobación.
- **Ahora:** el trigger `trg_cxp_subtotal_igual_total` (BEFORE INSERT/UPDATE OF tipoOperacion, total, subtotal en `cxp`; función `cxp_subtotal_igual_total()`) deja **`subtotal = total`** así:
  - **Línea de captura (4), Devolución (5) y Sin XML (6):** siempre, en pesos.
  - **Urgente (2):** antes del pago (estados 1–4) y cuando el subtotal está vacío; ya pagada, respeta un ajuste del subtotal (previsto para la futura «comprobación del gasto»).
  - **Solo MXN:** las facturas en otra moneda **todavía no afectan el presupuesto** (decisión de Jereff; se revisan aparte, tablero #79).
- **Regla de negocio:** la urgente es un anticipo para un gasto que no alcanza el proceso normal (ej. la chapa de la puerta en sábado). Afecta el presupuesto por su **total** (con IVA): se **aparta** al aprobar (estado 4) y se **consume** al pagar (estado 6). La futura comprobación del gasto (subir facturas o notas y devolver el sobrante) ajustará el subtotal y devolverá lo que sobró al presupuesto; **hoy no existe**.
- **Aprobación en cuenta sobrepasada:** la urgente pasa por el aprobador «fuera de presupuesto» (`SPHConfiguraciones 'Aprobar fuera de presupuesto'`) igual que cualquier gasto (opción A de Jereff); la RPC no cambió.
- **Qué se corrigió ese día:** 153 filas con subtotal = total: 51 líneas, 67 devoluciones y 35 urgentes (las 5 «Sin XML» están en euros y quedaron en 0). Las 2 urgentes duplicadas de facturas ya pagadas (j0z0Vt7IWrW1i8l y 8yDZ3C0soB2ejVH) se cerraron como 99. Las 3 aprobadas sin pagar de 2026 (HDI, TRUVA, MYPSA; 630,490.80) cuentan como apartado hasta que CxP confirme. Las dos cargas del 29/sep (17.9 M en 11-607-1 y 5.6 M en 11-604-1) cuentan como gasto de 2026: esas cuentas quedaron sobrepasadas.
- **Efecto en cuentas:** 52-020-0 (IMSS Patronal) pasó a 952,591.35 contra 735,070.75 acumulado; 47-000-0 (devoluciones, no presupuestable) muestra su consumo sin límite.
- **Reversa:** ver el archivo de migración `base-conocimiento/migraciones/2026-11-17-cxp-subtotal-igual-total-tipos-4-5-6.sql` (función, trigger y corrección en el orden correcto).

## Solicitudes de Pago PPD (facturas en parcialidades) — v2  ✅

> ✅ **v2.73.0 — columna «Solicitó»**: el listado de PPD muestra el nombre de quien registró cada factura
> (`cxp_ppd.uidr` resuelto contra `catUsers`). Es **ordenable** y el buscador de arriba también busca por
> ese nombre. El dato siempre estuvo ahí — se usaba para filtrar la visibilidad por usuario —, solo no se
> mostraba.

**Qué es.** Sección dedicada (`/cxp/ppd`, **clave 420**) para facturas con **MetodoPago = PPD** (Pago en
Parcialidades o Diferido): una factura grande (p. ej. $1,000,000) se **dosifica** en varios pagos a lo largo
del tiempo, llevando el control del **saldo disponible** para que **nunca se solicite más de lo que queda**.
Las solicitudes normales (`/cxp/solicitudes`) siguen siendo **solo PUE**; el PPD se rechaza ahí y se trabaja
aquí.

### Modelo (reutiliza tablas EXISTENTES de v1, autorizado por el cliente)
- **`cxp_ppd`** = maestro de la factura PPD (una fila por CFDI). Campos clave: `idCxpPPD` (PK), `folio`
  (UUID del CFDI), `total`/`subtotal` (de la factura), `montoAplicado` (Σ pagado, se sincroniza al pagar),
  `numPagos` (nº de parcialidades), `urlXLM`/`urlCFDI`, `idProveedor`, `idCategoria`. Tiene `trg_auditoria`.
- **`cxp`** = cada **solicitud parcial** (un abono), ligada al maestro por **`idCxpPPD`** (FK
  `cxp_idCxpPPD_fkey`) y por **`idFolioDif`** = UUID del CFDI. Marca **`diferido=true`**, `total` = monto del
  abono, `tipoOperacion=1`. **Nace en `idEstado=2` (Enviado)** → entra directo a la bandeja del aprobador
  (igual que las Urgentes). Al ser filas `cxp` normales, **fluyen por Aprobar (430) y Pagar (400)** sin cambios.

### Control de saldo (la regla central)
`Disponible = cxp_ppd.total − Σ(cxp.total de las parciales NO rechazadas)`. Es decir, se descuenta **todo lo
comprometido** (Guardado/Enviado/Aprobado/Pagado), no solo lo pagado, para no sobre-comprometer. Si una parcial
se **rechaza** (`idEstado=3`), su monto **vuelve** a estar disponible. El cálculo es **server-side y
parametrizado** (`PpdService.saldoDe`), sin el SQL crudo inseguro de v1.

### Flujo
1. **Nueva factura PPD** (`NuevaFacturaPpd`): sube XML+PDF → "Analizar" (valida PPD, receptor, proveedor,
   retenciones; **se relaja la regla de "mes en curso"** porque las PPD se abonan en meses posteriores) →
   captura el **monto del primer pago** (≤ total) + categoría + justificación → crea el maestro `cxp_ppd` + la
   **primera parcial**. Si la factura ya estaba registrada, avisa para usar "Solicitar otro pago".
2. **Solicitar otro pago** (`NuevaParcialPpd`): sobre una factura existente, **sin re-subir XML**; captura
   monto (validado ≤ disponible) + categoría + justificación → nueva parcial Enviada.
3. **Estado de cuenta** (`PpdPage`): tabla con Total / Solicitado / Pagado / **Disponible** / % avance por
   factura + detalle con las parcialidades y su estatus.

### 💰 Presupuesto de una factura PPD (v2.82.5, 2026-11-17)
- **Regla (Jereff):** todos los registros de `cxp` llevan subtotal **excepto las parcialidades PPD**. Una parcialidad PPD **no tiene subtotal mientras no esté pagada** (estados 1, 2, 3, 4…); al **pagarse (estado 6)** lleva su parte **proporcional** de la base de la factura (`cxp_ppd.subtotal`), y el pago que **liquida** la factura cierra con el remanente exacto. Al **desaplicar** un pago vuelve a quedar sin subtotal. Lo hace el trigger `trg_cxp_ppd_subtotal` (función `cxp_ppd_subtotal_al_pagar`, bloqueo por factura, solo MXN).
- **Apartado de la factura:** desde la **primera** parcialidad aprobada/pagada, la vista `v_resumenPresupuesto` (y su copia `v_resumenpresupuesto`) cuentan el **saldo** de la factura (base − subtotal ya pagado) como comprometido, en la cuenta, año y mes de esa primera aprobación. Pagado = consumido; saldo = apartado. Facturas con alguna parcialidad en otra moneda no cuentan todavía (#79).
- **Aprobación:** `cxp_autorizar_solicitud_pago` — la **primera** aprobación de una factura PPD valida la **base completa** contra el presupuesto de la cuenta (el aprobador de fuera de presupuesto la omite, como siempre); las **siguientes no revalidan** (la base ya está apartada). El modal de aprobación (API `incrementoPresupuestal`) muestra esa base en la primera aprobación.
- **Cuenta:** se pide **una sola vez, al subir la factura**; «Solicitar otro pago» la muestra de solo lectura (el API ignora la cuenta enviada y usa la de la factura).
- **Corregir la cuenta (v2.87.2, 2026-12-15):** al **editar** un pago PPD en **Guardado** (por ejemplo, devuelto desde Solicitudes pendientes) se pueden cambiar la **cuenta** y el concepto; monto, folio, proveedor y moneda siguen bloqueados. Sigue habiendo **una cuenta por factura**: el cambio se aplica a la factura (`cxp_ppd`) y a todos sus pagos en Guardado; los rechazados conservan la suya. La BD reasigna el aprobador con `trigger_cxp_actualizar_gerente`.
  - **Se rechaza (400)** si otro pago de la factura está enviado (2), porque ya está con el aprobador de la cuenta actual, o en 4, 5, 6, 7 o 99, porque el presupuesto ya está apartado en ella.
  - **Orden y concurrencia** (`SolicitudesService.cambiarCuentaPpd`): primero la factura y luego los pagos, para que volver a guardar repare un corte a la mitad; después relee los pagos y, si alguno quedó en la cuenta anterior, revierte cuenta y aprobador y responde 409. `PpdService.nuevaParcial` relee la cuenta después de insertar y deshace su pago (409) si la corrigieron mientras tanto.
- **Eliminar la única solicitud elimina también la factura (v2.87.3, 2026-12-15):** al eliminar una solicitud PPD en Guardado, si a la factura **no le queda ningún pago** (ni rechazado ni dado de baja), **la subió quien elimina** y **no tiene monto aplicado**, también se borra de `cxp_ppd` y se puede volver a subir. En cualquier otro caso solo se borra la solicitud; si la factura queda registrada sin pagos, la pantalla lo avisa e indica usar «Solicitar pago» (`facturaConservada` en la respuesta). Volver a subirla pasa por todas las validaciones del alta, incluido el periodo de captura. El XML y el PDF se conservan en storage (la nueva carga los reemplaza) y `auditoria` guarda el registro completo.
  - **Concurrencia** (`SolicitudesService.eliminarFacturaPpdSinPagos`): la FK de `cxp` borra en cascada, por eso el contador `numPagos` se pone en 0 antes de contar los pagos y el borrado exige que siga en 0; `PpdService.nuevaParcial` sube el contador **antes** de su verificación posterior y deshace su pago (409) si la factura ya no existe o si el contador sigue en 0. No invertir ese orden. Queda una ventana mínima (dos eliminaciones y un alta simultáneas sobre la misma factura) que solo cerraría cambiar la FK a `NO ACTION` (migración).
  - **Eliminar exige Guardado al momento de borrar** (409 si se envió mientras tanto). **Aprobar, rechazar o regresar exigen «Enviado»** (400): una pantalla vieja del aprobador ya no puede actuar sobre una solicitud devuelta.
  - **Factura sin pagos que sigue en la lista:** se usa «Solicitar pago», se devuelve y se corrige la cuenta al editar.
- **Datos corregidos al aplicar:** pagos PPD en pesos pagados sin subtotal recibieron su parte; los no pagados con subtotal quedaron vacíos. Quedan 3 parcialidades de 2 facturas **migradas de la v1 con base 0** (`mig56035e79540a`, `mig57c4d5806bd0`) que el trigger no toca por diseño.
- **Índice nuevo:** `cxp_idcxpppd_idx` (parcial, `idCxpPPD IS NOT NULL`). Guarda en `cxp_subtotal_igual_total`: no toca filas PPD.
- **Archivos:** SQL aplicado y reversas en `version2/docs/ppd-presupuesto/` (`aplicar.sql`, `reversa-datos.sql`, `reversa-vistas.sql`, `reversa-funcion-aprobacion.sql`, prueba en seco). Código: `ppd.service.ts`, `ppd-subtotal.ts`, `solicitudes.service.ts`, `aprobacion.service.ts`; web `AprobarSolicitudModal.tsx`, `EditarSolicitudModal.tsx`, `aprobar.api.ts`.
- **Pendientes de esta línea:** regla contable cuando la factura cruza de año (tablero #77, antes del 2027-01-01); otras monedas (#79); estados 7 y 99; Looker/estado de cuenta muestran subtotal vacío en parcialidades PPD no pagadas.
- **Para el agente de soporte:** si alguien pregunta «¿por qué la parcialidad PPD no trae subtotal?», es normal: solo lo lleva cuando se paga; el presupuesto ya lo apartó la factura desde la primera aprobación. Si dice «me rechaza la primera aprobación de una PPD por presupuesto», la validación es contra la **base completa de la factura**, no contra el monto del pago; solo quien aprueba fuera de presupuesto puede omitirla. Si pregunta por cambiar la cuenta de un pago PPD: se puede mientras esté en Guardado y ningún otro pago de la factura esté enviado, aprobado o pagado (si ya se envió, primero se devuelve desde Solicitudes pendientes). Si borra la única solicitud de la factura, se borra también la factura y puede volver a subirla (v2.87.3). Si la factura quedó en la lista sin pagos: «Solicitar pago», pedir que la devuelvan y corregir la cuenta.

### Visibilidad, documentos y comentarios (v2.40.3)
- **🔒 Visibilidad por usuario (server-side):** cada usuario ve **solo sus** facturas PPD
  (`cxp_ppd.uidr = uid`). **Excepción:** quien tiene acceso a **Pagar solicitudes (clave 400)** o es
  **soporte** ve **TODAS**. La regla se aplica en `PpdService.puedeVerTodas(uid)` (misma lógica RBAC que
  `PermisoGuard`: `catUsers.isSupport` o `segModulosUsuarios` clave 400 con acceso) y cubre **`listar`**
  (filtra), **`detalle`** (403 si es ajena) y **`nuevaParcial`** (403: no se puede abonar a una factura
  ajena por API). Antes el estado de cuenta mostraba las facturas de **todos** los usuarios.
- **📄 Ver PDF/XML del CFDI en el detalle:** el modal "Estado de cuenta de la factura" muestra botones
  **PDF**/**XML** (URLs firmadas del maestro, `urlCFDI`/`urlXLM`, bucket privado `CFDIproveedores`).
- **💬 Comentarios por parcialidad:** icono en cada fila del detalle → abre el hilo de `cxpComentarios`
  (mismo modal reutilizable). Endpoint `GET /cxp/ppd/parcial/:idCxp/comentarios` con la **misma regla de
  visibilidad** (dueño o clave 400/soporte). El `detalle` marca `tieneRespuestaGerente` por parcialidad
  para resaltar el icono cuando el aprobador dejó un motivo de rechazo/regreso.

### Sincronización de saldo al pagar
`pagos.service.ts` (`registrarPago`, `asignarMovimiento`, `desaplicarPago`): tras actualizar `cxp`, si la fila
tiene `idCxpPPD` llama a `sincronizarMaestroPpd()` que recalcula `cxp_ppd.montoAplicado` = Σ pagado de las
parciales (idEstado 6/7). El estado de cuenta de v2 se calcula on-the-fly; esto mantiene el maestro coherente
con v1.

### Detalle no obvio (clave para entender por qué funciona)
`cxp.numAnio`/`numMes` son **columnas GENERADAS desde `fc`** (= `now()` al crear), y `numSem`/`rangoSemana` los
pone el trigger `update_week_info` desde **`fecSolicitud`** (= hoy). Por eso, aunque el CFDI PPD sea de un mes
anterior, **cada parcial aparece en el periodo ACTUAL** en "Pagar". Ambos triggers de validación de fecha
(`trigger_cxp_validar_fecha_cfdi`, `trigger_cxp_validar_fecha_insert`) están **DISABLED**, así que la relajación
de "mes en curso" en el backend no choca con la BD.

### Validación CFDI reutilizada
`SolicitudesService.validarCfdi(xml, pdf, opts)` se parametrizó: para PPD se invoca con
`{ metodoPago:'PPD', exigirMesActual:false, verificarDuplicado:false }` (el control de duplicado del maestro lo
hace `PpdService` contra `cxp_ppd.folio`). El resto de validaciones (tipo Ingreso, receptor autorizado, UUID,
proveedor registrado, retenciones, XML↔PDF) se mantienen iguales.

### Archivos
- Backend: `apps/api/src/modules/cxp/ppd.service.ts`, `ppd.controller.ts`, `ppd.schemas.ts` (registrados en
  `cxp.module.ts`); cambios en `solicitudes.service.ts` (validarCfdi parametrizable + helpers públicos) y
  `pagos.service.ts` (sincronización del maestro).
- Frontend: `apps/web/src/features/cxp/ppd.api.ts`, `PpdPage.tsx`, `NuevaFacturaPpd.tsx`, `NuevaParcialPpd.tsx`;
  ruta en `routes/router.tsx`; ítem de menú en `components/layout/menu.tsx`.

### Endpoints
- `GET /api/cxp/ppd` — estado de cuenta (facturas PPD con saldos).
- `GET /api/cxp/ppd/:idCxpPPD` — detalle + parcialidades.
- `POST /api/cxp/ppd/analizar` — analiza el CFDI PPD (multipart xml+pdf).
- `POST /api/cxp/ppd` — crea factura + primera parcial (multipart).
- `POST /api/cxp/ppd/:idCxpPPD/parcial` — nueva solicitud parcial (JSON).
- `POST /api/cxp/ppd/parcial/:idCxp/complemento` — sube el Complemento de Pago (REP) de una parcialidad
  pagada (multipart xml + pdf opcional).

### Complemento de Pago (REP) + candado escalonado  ✅ (v2.15+)
Cada pago de una parcialidad PPD obliga al proveedor a emitir un **Complemento de Pago (REP)**: un CFDI
**tipo `P`** (`Pagos 2.0`) que referencia la factura por su UUID (`DoctoRelacionado.IdDocumento`) y el importe
(`ImpPagado`). v2 lo captura y controla.

- **Almacenamiento (objetos autorizados):** 4 columnas NULLABLE nuevas en `cxp` —
  `urlComplementoXml`, `urlComplementoPdf` (rutas en el bucket), `uuidComplemento` (UUID del REP, anti-duplicado)
  y `fecComplemento` — + bucket **privado `complementospago`**. El detalle PPD entrega **URLs firmadas** (1 h)
  para ver/descargar los archivos. `cxp` ya tiene `trg_auditoria` → todo auditado.
- **Parser/validación** (`cfdi.ts`): `parsearComplementoPago` (limpia **BOM**; `Pago`/`DoctoRelacionado` como
  arrays) + `validarRepContra`. Al subir (`PpdService.subirComplemento`) se exige: tipo `P`; receptor ∈
  `RFC_RECEPTORES_AUTORIZADOS`; emisor == RFC del proveedor de la factura; un `DoctoRelacionado.IdDocumento` =
  `cxp_ppd.folio`; `ImpPagado` == monto de la parcialidad (±0.01); UUID del REP no repetido. Solo sobre
  parcialidades **pagadas** (idEstado 6/7) y sin REP previo.
- **Candado escalonado por FECHAS DE CALENDARIO** (`bloqueo.service.ts` + `rep-fechas.ts`, derivado de datos —
  se levanta solo al subir/dispensar el REP; `isSupport` exento). Desde **v2.51.0** el plazo NO se mide en
  "días desde el pago" sino con **fechas ancladas al MES del pago** (alineado al SAT, que da hasta el día 5
  natural del mes siguiente para emitir el REP), calculadas en **hora de México (UTC-6 fijo)**. Se verifica al
  inicio de **las 7 altas** (`crear`, urgente, línea de captura, devolución, sin XML, `crearConFactura`,
  `nuevaParcial`):
  - **Nivel 1 — proveedor (día 6 del mes siguiente al pago):** una vez vencido, **se bloquea cualquier tipo**
    de solicitud de pago de ese proveedor (403). Antes de esa fecha hay **ventana de gracia** (en ≤v2.50 era
    inmediato). Query: `fecPago < boundVencidoISO(diaBloqueoProveedor, hoy)`.
  - **Nivel 2 — usuario (día 21 del mes siguiente al pago, = día 6 + 15):** una vez vencido, el usuario
    (`uidr`) no puede crear **ninguna** solicitud (de cualquier proveedor) hasta subirlo (403). Query:
    `fecPago < boundVencidoISO(diaBloqueoUsuario, hoy)`.
  - **Configurable:** `SPHConfiguraciones.PPD_REP_DIA_BLOQUEO_PROVEEDOR` (6), `PPD_REP_DIA_BLOQUEO_USUARIO`
    (21), `PPD_REP_DIA_AVISO` (16). `leerRepConfig` valida rango 1–28 y cae a defaults; el código opera con los
    defaults aunque las filas no existan. ⚠️ El nivel "peor" por factura/parcialidad sale del backend como
    `repNivel` (`ninguno`/`pendiente`/`vencido_proveedor`/`vencido_usuario`); el front solo pinta (ver más abajo).
- **Avisos por correo — CONSOLIDADOS (v2.69.0, reescritura completa).** ⚠️ Lo que sigue **sustituye** el
  comportamiento anterior (un correo por parcialidad, días 16-20, solo interno).
  - **Por qué cambió:** el 16-ago-2026 un gerente (`autorizo`) recibió **19 correos en un día** —de solo
    **6 proveedores**— y **81 en la ventana completa** (16→20 ago: 29/29/29/19/15 envíos totales). El
    scheduler mandaba un correo **por cada parcialidad**. Medido en `v2_cron_ejecuciones` y reconstruido
    con `auditoria`.
  - **⛔ Reglas de negocio (Jereff, 2026-08-26), inviolables para este flujo:**
    1. **Máximo UN correo al día** por persona sobre este tema.
    2. Cada correo lleva **la lista completa** de lo pendiente de esa persona (nunca uno por factura).
    3. El calendario se ancla al **plazo del proveedor** (`diaBloqueoProveedor`, día 6): el SAT le da
       hasta el día 5 del mes siguiente para emitir el REP.
  - **Calendario** (`tareasDelDia()` en `rep-fechas.ts`; todo derivado de `RepConfig`, **nada hardcodeado**):

    | Destinatario | Días | Máx./mes | Contenido |
    |---|---|---|---|
    | **Proveedor** (externo) | 1 al 5 (`diaBloqueoProveedor−5 … −1`) | 5 | Sus folios, montos y fechas de pago |
    | **Solicitante** (`uidr`) | 1 al 5, **+ día 20** (`diaBloqueoUsuario−1`) | 6 | Todos sus proveedores pendientes |
    | **Gerente** (`autorizo`) | solo día 5 (víspera del corte) | **1** | Todo lo que autorizó + proveedores sin correo |

    Fuera de esos días el job sale sin enviar nada (22 días del mes en silencio). Verificado simulando el
    mes completo. **Efecto medido: el gerente pasa de 81 correos a 1.**
  - **⛔ Máximo uno al día = índice único en BD, no un flag en memoria.** El aviso se **reserva** en
    `mail_avisos_rep` (estado `en_curso`) **antes** de enviarse; el índice
    `ux_mail_avisos_rep_dia (fecha_mx, tipo, destinatario)` rebota el segundo intento (23505 → se omite el
    envío). Es lo que protege contra las **dos instancias del API** que se observaron corriendo el cron a
    horas distintas (07:00 y 13:00 MX hasta el 15-ago-2026): un `this.corriendo` no cruza procesos.
  - **Bitácora `mail_avisos_rep`:** cada envío y cada NO envío queda registrado (`en_curso`/`enviado`/
    `fallido`/`omitido_sin_correo`) con asunto, HTML y el `detalle` de las parcialidades incluidas. Antes
    solo existían los contadores de `v2_cron_ejecuciones` y era imposible responder "¿le llegó a X?".
  - **Aviso al PROVEEDOR (nuevo).** ⛔ El correo lleva **solo información suya** (razón social, folios,
    montos, fechas, fecha límite) — **nunca** nombres de empleados ni otros proveedores. Lleva `Reply-To`
    a la cuenta remitente para que responda con el XML/PDF del REP.
    - **Validación de correo (`correoUtilizable`)**: descarta vacíos, `n/a`, `-` y el **texto literal
      `"null"`** — verificado en producción: `catProveedores.email` de *Obras Civiles e Hidráulicas*
      contenía la cadena `"null"`, que pasa cualquier chequeo de "no vacío". 📌 **Dato al 2026-08-26: 265
      de 351 proveedores activos (75%) no tienen correo utilizable.**
    - Al que no se le puede avisar se registra como `omitido_sin_correo` **y se le reporta al gerente**
      dentro de su correo ("No se pudo avisar a N proveedor(es)…"). Nunca falla en silencio.
  - **Remitente fijo:** parámetro `SPHConfiguraciones.PPD_REP_CUENTA_REMITENTE`. Antes se tomaba
    `cuentasActivas[0]` **sin `ORDER BY`** habiendo **2 cuentas activas** (`agente@` y
    `soporteaclientes@portal.gruposph.mx`) → el remitente podía cambiar solo entre días. Si el parámetro
    no coincide con una cuenta activa, cae a la **primera ordenada por `id`** (determinista).
  - **Archivos:** `complementos.scheduler.ts` (reescrito), `rep-pendientes.service.ts` (**fuente única**
    de las parcialidades pendientes, compartida con el panel del landing y con el **mismo predicado que
    `BloqueoService`** a propósito), `rep-fechas.ts` (+`tareasDelDia`, `fechaCorteISO`, `diasHasta`,
    `correoUtilizable`).
- **Panel «Complementos de pago (REP) pendientes» en el landing (v2.69.0).** `GET /cxp/mis-rep`
  (`mis-rep.controller.ts`, **`JwtAuthGuard` SIN `@RequierePermiso`**) + `RepPendientesPanel.tsx` montado en
  `routes/Home.tsx`. **El filtro sale del `uid` del JWT**, nunca de un parámetro: devuelve solo donde el
  usuario es `uidr` **o** `autorizo`, así que nadie puede pedir la lista de otro. No amplía la superficie de
  datos (esas parcialidades ya se veían en `/cxp/ppd`). No va en `PpdController` porque esa clase exige la
  clave **420** y el panel debe verlo también un gerente que solo autoriza.
  - **Incluye las vencidas**, a diferencia del correo: el aviso solo mira el **mes anterior**, así que una
    parcialidad que se pasó de la ventana **no vuelve a generar correo jamás** (al 2026-08-26 había 14 de
    julio en ese estado). En el landing se siguen viendo, con semáforo 🟡 por vencer / 🟠 vence mañana /
    🔴 vencido. Si el usuario no tiene pendientes, el panel **no se renderiza** y el landing queda igual.
- **🛑 Timeouts del SMTP (v2.69.0):** `SmtpService` creaba sus transports **sin** `connectionTimeout`/
  `greetingTimeout`/`socketTimeout` (`InvitacionesMailer` sí los tenía). Un servidor que no respondiera dejaba
  la promesa colgada **para siempre**; con el cron recorriendo destinatarios en serie, eso es el job entero
  bloqueado. Corregido en los **dos** transports del servicio (10s/10s/20s).
- **🐛 Rechazo parcial invisible (corregido en v2.69.0):** `enviarNotificacion` hacía **un solo** `sendMail`
  con varios destinatarios en `to:` y devolvía `true` si no lanzaba — pero `sendMail` **resuelve** cuando el
  servidor acepta a unos y **rechaza a otros**. Un aviso que nunca llegó se contaba como enviado. Ahora existe
  `enviarNotificacionDetalle` (devuelve `aceptados`/`rechazados`) y **cada persona recibe su propio envío**
  (antes solicitante y gerente iban juntos en el mismo `to:`, viéndose entre sí).
- **Dispensa por excepción (plan B, permiso `403` «Dispensar complemento PPD»):** salida para cuando el REP
  **nunca llegará** (p. ej. **proveedor de única vez**) y, sin ella, el usuario quedaría bloqueado de forma
  permanente. Un usuario con el permiso 403 marca **esa parcialidad** como **exenta** con un **motivo
  obligatorio** (`PpdService.dispensarComplemento`, `POST /cxp/ppd/parcial/:idCxp/dispensar-complemento`). Es
  **granular** (solo esa parcialidad; las demás siguen exigiéndose), no anula el pago (que es real y conciliado)
  y queda **auditado** (motivo + `complementoExentoPor` + fecha + comentario). Las dispensadas se **excluyen**
  del candado y de los avisos → el bloqueo se levanta solo. El endpoint usa `@RequierePermiso(403)` a nivel de
  método (sobrescribe el 420 de la clase). Front: botón **Dispensar** junto a Subir (`DispensarComplementoModal`,
  solo si `tienePermiso(403)`); la parcialidad muestra **"Dispensado (excepción)"** con tooltip (motivo + quién).
- **Front:** en el detalle PPD, columna **Complemento (REP)** por parcialidad pagada: "✓ REP subido" (link
  firmado) / "Pendiente (n d)" en ámbar/rojo (+ botones **Subir** y **Dispensar**) / **"Dispensado (excepción)"**.
  El candado se refleja con el mensaje 403 del backend en el modal de alta.
- **Resaltado en el listado PPD (v2.34.0; semáforo de 3 estados desde v2.51.0):** `PpdService.listar()` devuelve
  por factura el campo **`repNivel`** (el nivel "peor" de sus parcialidades, vía `nivelRepPendiente` +
  `SEVERIDAD_REP`); el detalle lo devuelve por parcialidad. En `PpdPage` la fila/etiqueta se pinta según el
  nivel: **ámbar (`bg-amber-50`)** = `pendiente` (pagada sin REP, **desde el pago**, aún en plazo); **rojo tenue
  (`bg-rose-100`)** = `vencido_proveedor` (día 6 → proveedor bloqueado); **rojo fuerte (`bg-red-200`)** =
  `vencido_usuario` (día 21 → usuario bloqueado). Se levanta solo al subir el complemento o dispensarlo. Tipo
  `RepNivel` compartido en `ppd.api.ts`. Además, la columna **Proveedor** se acota (máx. 500px; el concepto hace
  *wrap* hacia abajo en vez de ensanchar la tabla) y **Folio** muestra el folio fiscal completo.

### Regla de negocio del PPD (confirmada 2026-06-17)
Una factura puede ser **PPD aunque se pague en una sola exhibición**: el proveedor emite el CFDI al **iniciar**
el trabajo (método de pago PPD) y se paga al **terminarlo**, semanas o meses después. Por eso existen facturas
PPD pagadas de una vez que **sí requieren** Complemento de Pago (REP). Si el REP no llegará, se **dispensa** por
excepción (permiso 403); no se "quita el diferido".

### Migración de facturas diferidas previas a la sección PPD (2026-06-17)
Antes de existir `/cxp/ppd`, varias facturas PPD se subieron como solicitudes normales marcándolas
`diferido=true` (atajo para tramitarlas con fecha de mes anterior). Quedaron con `cxp.diferido=true` pero **sin
maestro `cxp_ppd` ni `idCxpPPD`** → disparaban el candado del REP pero **no aparecían** en la sección PPD (ni se
les podía subir/dispensar el complemento). Se **regularizaron** creando el maestro `cxp_ppd` por factura
(`folio = idFolioDif`, UUID limpio) y ligando sus parcialidades (`cxp.idCxpPPD`):
- **Alcance:** todas las diferidas **activas** (idEstado ≠ 3) sin maestro, agrupadas por **folio**. Se crearon
  **25 maestros** y se ligaron **27 parcialidades**. Los `idCxpPPD` llevan prefijo `mig…` → **reversible**.
- **Total del maestro:** suma de las parcialidades no rechazadas del folio (evita disponible negativo; **no** se
  leyó el XML porque el desbloqueo es por dispensa, no por el monto exacto).
- **Desbloqueo:** las **11** parcialidades pagadas sin REP quedaron listas para que un usuario con permiso
  **403** las **dispense** desde `/cxp/ppd` (motivo obligatorio, auditado). Afectaba a Mónica (8), Jessamyn (2)
  y Carlos Carreón (1, JAZA); hoy **solo Carlos Carreón** tiene el 403 → él dispensa por todas (el listado PPD
  muestra todas las facturas, no solo las propias).
- ⚠️ La inserción se hizo vía **service_role** (MCP), por lo que la auditoría del alta de maestros no lleva
  actor JWT (la dispensa posterior sí). **Revertir:** `UPDATE cxp SET "idCxpPPD"=NULL WHERE "idCxpPPD" LIKE
  'mig%'; DELETE FROM cxp_ppd WHERE "idCxpPPD" LIKE 'mig%';`.

### Pendiente / notas
- **Supuesto:** el PPD se trabaja **solo desde v2** de aquí en adelante (no en paralelo desde Flutter), para no
  duplicar maestros `cxp_ppd`.
- Objetos de BD del complemento (autorizados): columnas `cxp.{urlComplementoXml,urlComplementoPdf,uuidComplemento,
  fecComplemento,complementoExento,complementoExentoMotivo,complementoExentoPor,fecComplementoExento}` + bucket
  `complementospago` + permiso `403` en `segModulos`. El resto reutiliza `cxp` + `cxp_ppd` (con `trg_auditoria`).
- El job de avisos requiere **al menos una cuenta de correo activa** en `correo_cuentas` (la del buzón de
  facturas) y `EMAIL_ENCRYPTION_KEY` configurada para descifrar su contraseña.

## Presupuesto por año, «solo anual» y Ajuste Presupuestal — ⏳ EN DISEÑO (actualizado 2026-11-17)

> ⛔ **Para el agente de soporte: nada de esto existe todavía en la plataforma** (salvo lo marcado ✅). No le digas a nadie que puede marcar una cuenta «solo anual», capturar un «Ajuste presupuestal» ni ver otro año en Cuentas. El paquete de diseño está pendiente del visto bueno de Jereff.

- **Paquete:** `version2/docs/presupuesto-anual-y-ajustes/` (00 brief … 07 verificación, `migraciones-borrador.sql`, `presupuesto-ajustes.pen`, `mockups/`). Decisiones A9 (urgentes/líneas consumen) y **A10** (2026-11-17: líneas, devoluciones y sin XML con `subtotal = total` por trigger, sin código; F0 queda solo para urgentes).
- **Tres piezas diseñadas, sin construir:** «solo anual» por cuenta (`PresCategorias.soloAnual`, clave 213); concepto 98 «Ajuste Presupuestal» (permiso 432); selector de año con la función `cxp_resumen_presupuesto_por_anio`.
- ✅ **Ya aplicado el 2026-11-17 en producción:** el trigger de subtotal (líneas, devoluciones, sin XML y urgentes, solo pesos) — ver «Presupuesto: urgentes, líneas…» más arriba. Con eso F0 en su forma original (campo «Subtotal» en formularios, M10, M11) **ya no hace falta**.
- ✅ **PPD y presupuesto — aplicado el 2026-11-17 (v2.82.5):** la **factura** aparta su base completa (`cxp_ppd.subtotal`, sin IVA) desde la **primera parcialidad aprobada o pagada** (cuenta, año y mes de esa aprobación); lo ya pagado cuenta como consumido y el resto como comprometido. Detalle en «💰 Presupuesto de una factura PPD» (sección PPD).
- ✅ **La cuenta de una factura PPD se pide una sola vez, al subirla** (v2.82.0): «Solicitar otro pago» la muestra de solo lectura; desde v2.87.2 se corrige al editar un pago en Guardado. Las 3 facturas con cuenta distinta a la de su pago se alinearon el 2026-11-17 (cuenta del pago).
- **Pendientes de diseño con Jereff:** reporte de aprobaciones fuera de presupuesto con motivo obligatorio (`docs/aprobaciones-fuera-de-presupuesto/`), reporte de consumos por cuenta con desglose de facturas (`docs/reporte-consumos-por-cuenta/`), seguridad P0/RLS (`docs/remediacion-p0-seguridad/`), regla contable del cambio de año para PPD (tablero #77).
- **Riesgos abiertos:** RLS abierta P0 #2/#3 (plan en `docs/remediacion-p0-seguridad/`); Looker usa roles propios `looker_reader` y `lkr_cxp` por conexión directa (no se afectan por esos cambios); un script Python en Hostinger usa `service_role` y debe seguir operando.
