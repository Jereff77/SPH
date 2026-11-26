---
modulo: Arrendatarios
estado: desarrollado
version_doc: 2.9
ultima_actualizacion: 2026-11-26
rutas_v2: [/arrendatarios, /arrendatarios/planes, /arrendatarios/reportes]
rutas_v1: [i02_arrendatarios]
claves_permiso: [10, 20, 21, 22, 23, 24, 25]
tablas: [inversionista, arrenPropiedades, arrePdp, arrePdpDetalle, arreConceptos, inversionista_docs, naves, parques, inpc, movbancarios, v_arrendadasNaves, catUsers, segModulos, auditoria, notasEntidad, arre_traspasos_deposito, arre_pagos]
rpcs: [arrepdp_crear_plan_simple_rpc, arrepdp_generar_corrida_desde_plan_simple, arrepdpdetalle_aplicar_meses_gracia, arrepdpdetalle_obtener_resumen_por_plan, arrepdpdetalle_actualizar_campo_manual, arrepdpdetalle_calcular_anio_por_plan, arrepdpdetalle_recalcular_anos_contrato, actualizar_anios_planes_nuevos, actualizar_ciclo_plan_pago, actualizar_inpc_por_ciclo, arrepdp_agregar_concepto_financiado, arrepdp_eliminar_plan_con_restricciones, aplicar_pago_arrendatario, pagos_arrendatarios, contratos_por_vencer, contratos_vencidos_sin_renovacion, movbancarios_sin_aplicar, v2_arrepdp_renovar, v2_arrepdp_activar_renovaciones, v2_arrepdp_cancelar_anticipado, v2_arrepdpdetalle_cambiar_moneda, arre_traspaso_candidatos, arre_traspasar_deposito, arre_revertir_traspaso, arre_aplicar_pago_atomico]
palabras_clave: [arrendatario, inquilino, renta, arrendamiento, contrato, arrePdp, plan de renta, corrida, vigencia, meses de gracia, cortesía, concepto financiado, KVA, INPC, actualizar INPC manual, INPC manual no funciona, no cambia el monto, lo modifica desde el año 1, desfase del año, anio desalineado, año por concepto, cobranza, aplicar pago, depósito, contrato por vencer, contrato vencido, liberar nave, renovación, renovar plan, fecha fin, fecFin, cancelación anticipada, cancelar contrato, motivo cancelación, reportes, exportar, permisos por botón, importar estado de cuenta, SPEI recibido, movbancarios, BanBajío, conciliación, depósito no aparece, estado de cuenta excel, rastreo, arrendatario no aparece, no aparece en arrendatarios, no aparece en el selector, nave no disponible, nave disponible para rentar, sin clasificar, plan de renta huérfano, arrePdp huérfano, el plan no tiene parcialidades, con plan pero vacío, no me aparece el plan, no puedo liberar la nave, no puedo desvincular la nave, motivo de la desvinculación, motivo de baja, motivoBaja, por qué se liberó la nave, historial de la nave, papelera, cliente en papelera no sale, no aparece un arrendatario en el selector, contrato firmado, contratoFirmado, idContratoDoc, switch contrato, ya tenemos el contrato, subir el contrato, documento del contrato, contrato no firmado, file too large, archivo muy grande, no me deja subir el contrato, tope de tamaño, 50 MB, notas del plan, chat del plan, MontseAI, nota, comentario del plan, avisos automáticos, panel de notas, borrar una nota, "moneda null", "moneda vacía", "sin moneda", "cambiar la moneda", "cambiar moneda de un concepto", "moneda editable", "Datos de entrada inválidos al renovar", "no me deja renovar", "error al renovar el plan", "renovación programada", "no veo la renovación", "ya renové y no aparece", "renovación registrada", "no aparece el botón renovar", "no sale el botón renovar", "falta el botón Renovar", "quién renovó", "cuándo se renovó", "estado de cuenta por moneda", "plan en dólares y pesos", "mezcla de monedas", "Mtto BQ", "no se puede cambiar la moneda", "pago aplicado moneda", "el depósito es USD", "sin tipo de cambio", traspaso de depósito, traspasar depósito, depósito de garantía, depósito en garantía, complemento del depósito, revertir traspaso, traspasado, nave hermana, depósito por cobrar, el depósito bajó, Deumex, "cargo fuera del contrato", "el cargo se saldría del contrato", "se duplicaron los meses", "cargos después de terminado el contrato", "cargos en meses que no existen", "mes inicio 4", FUERA_DEL_PLAZO, "este depósito participa en un traspaso", TRASPASO_APLICADO, "no me deja editar el depósito", "no me deja borrar el depósito", ACTOR_INVALIDO, "tu cuenta no tiene ficha de usuario", CLAVE_REVERTIDA, "el envío ya fue revertido", "cuánto se traspasó", "uidPago", "candado del depósito", "reporte de traspasos", "pestaña Traspasos de depósito", "exportar traspasos", "Excel de traspasos", "control de traspasos", "quién hizo el traspaso", EXCEDE_DESTINO, "lo traspasable supera el depósito", "excedente del depósito", "sobra depósito", "devolver depósito"]
relacionado_con: [parques, clientes, inversionistas, cxp, notas]
---

# Módulo: Arrendatarios

Administra el **arrendamiento de naves**: planes de pago de renta (contratos), su
corrida mensual con ajuste por **INPC**, meses de gracia, conceptos financiados
(KVAs) y la **cobranza** (aplicación de depósitos bancarios a las rentas).

> ⚠️ **Gotcha clave — `idArrendador = idInversionista`.** El arrendatario es un
> registro de la tabla `inversionista` (con `arrendatario = true` o
> `usuarioFinal = true`); su nombre se obtiene de `inversionista.razonsocial`. En
> la UI vieja la columna se llamaba "Arrendador", pero el término correcto es
> **arrendatario** (inquilino que paga renta).

## Pantallas (v2)

| Ruta | Clave | Qué hace |
|---|---|---|
| `/arrendatarios/planes` | 20 | Selector arrendatario → propiedad → historial de planes (`arrePdp`) → **corrida** (tabla con expandible por partida y edición de campos por doble clic). Botones de acción **gateados por permiso**: **Configuración** (⚙, clave **25**), **Renovar** (clave **23**), **Cancelación anticipada** (clave **22**), **Liberar nave** (clave **24**). **Consulta INPC** (sin gating). Recuadro **Estado del Contrato** (🟢 Vigente / 🟡 Por Vencer / ⚪ No Vigente) según el **plan seleccionado**, no el contrato global (v2.27.3). |
| `/arrendatarios/reportes` | 20 | **Reportes** del módulo (visible para quien tenga acceso al módulo). Primer reporte: **Cancelaciones Anticipadas** (tabla ordenable con filtros año/parque/búsqueda + export **CSV/PDF**). Estructurado con pestañas para sumar más reportes. |
| `/arrendatarios` | 10 | **Dashboard de cobranza** (réplica del de v1): barra de stats (Naves / Naves pendientes / Monto pendiente MXN / Cobrado MXN), toggle **Todos/Pendientes/Pagados**, filtro de **divisa** (Ambos/MXN/USD) y periodo (Mes con "Todos" / Año). **Tabla agrupada por nave+parque+razón social** con columnas Pendiente MXN, USD (pend/cob), Cobrado MXN; **filtros por columna** (nave/parque/razón social/concepto), **orden** por clic, **tooltip de desglose por concepto** al pasar el cursor sobre los montos, filas en rojo (todo pendiente)/verde (todo pagado) y **fila de totales** al pie. Botón **💲** por arrendatario con pendientes → modal. **Sidebar de vencimientos colapsable**: Vencidos (con días) + Próximos a 1/2/3 meses (calculados por `fec_fin`). **Aplicar pago** (modal por razón social: depósitos `movbancarios_sin_aplicar` + naves pendientes con checkbox, validación Exacto/Sobrante/Insuficiente). En vivo por SSE. **Export CSV** (botón ⬇ en el encabezado): exporta lo que se ve (respeta filtros), 1 fila por nave+divisa con columnas Nave/Parque/Razón Social/Divisa/Pago(pendiente)/Cobrado + desglose Renta/Vig/Admin/Mtto/Otros Conceptos + Nota (detalle textual de "otros"). |

> **🔐 Permisos por botón (Planes de Renta).** Claves existentes en `segModulos`: 20 (acceso al módulo/sección),
> 21 (reCalcular), 22 (Cancelacion), 23 (Renovar), 24 (Liberar — **nueva**), 25 (Configuracion — **nueva**). El
> backend exige la clave por endpoint (`@RequierePermiso`) y el frontend oculta el botón con `tienePermiso(clave)`.
> Los usuarios `isSupport` ven/pueden todo. La sección **Reportes** usa la clave **20**.

**Configuración (⚙)** — 4 sub-pestañas: **Datos Generales** (solo lectura; el
alta/edición del padrón vive en **Clientes**), **Documentos** (bucket `Documentos`; **tope 50 MB por
archivo** desde v2.74.1 — antes 15 MB, y un contrato escaneado de 43 MB devolvía «File too large»;
el resto de módulos siguen en 15 MB. Si un archivo pasa de 50 MB, el siguiente tope es el global del
proyecto Supabase —Settings ▸ Storage—, no el código),
**Propiedades** (vincular naves), **Plan de Pagos** (réplica del PDP de v1).

La tab **Plan de Pagos** tiene **layout de 2 columnas** (modal ampliado):
- **Izquierda** — si la propiedad **no** tiene plan: formulario **Generales** (fecha inicio,
  plazo, m² construcción, INPC+, depósito, moneda + 4 conceptos Renta/Administración/
  Mantenimiento/Vigilancia con **$ x m² · SubTotal en vivo (=$xm²·m²) · meses de gracia** y
  **Total Mes** en vivo) y botón **Crear** (orquesta las 3 RPCs). Si **sí** tiene plan:
  acciones (Activar/Desactivar/Eliminar), **Cargos** (concepto Adecuaciones/Otros servicios/
  Otro libre, Monto, Dividir, Mes inicio, Periodo → `arrepdp_agregar_concepto_financiado`; **solo
  dentro del plazo del contrato**, ver «Cargos dentro del plazo») y
  lista de **Conceptos** (eliminar solo los cargos KVA; los base Renta/Admin/Mtto/Vig/Depósito
  y sus "(Cortesia)" no se eliminan).
- **Derecha** — **Previsualización** de la corrida (lee el **detalle**, sirve para el plan recién
  creado aún **inactivo**): #, Año, Concepto, Fecha, **Param** ($m²/m² apilados), Monto; resalta
  meses de gracia. Se refresca al crear, agregar/eliminar cargo o activar.

## Cómo funciona el cálculo (importante)

El **motor de cálculo de la corrida** (INPC, ciclos, cortesías, conceptos
financiados) **vive en RPCs de la base de datos** (`arrepdp_*`). v2 **no las
re-implementa**: el backend las invoca con `service_role` (con la identidad del
actor para auditoría). Crear un plan orquesta **3 RPCs en secuencia**:
1. `arrepdp_crear_plan_simple_rpc` → cabecera (`arrePdp`).
2. `arrepdp_generar_corrida_desde_plan_simple` → detalle/corrida (`arrePdpDetalle`).
3. `arrepdpdetalle_aplicar_meses_gracia` → marca los meses de gracia.

> 📌 **El monto NO se almacena, se calcula.** En `arrePdpDetalle`, **`cantidad = pm2 × constM2`** e
> **`inpcTotal = INPC + ptsINPC`** son **columnas generadas**. Por eso editar el `INPC` de una partida
> **no cambia el monto por sí solo**: el monto solo se mueve si cambia el `pm2`. El INPC incrementa el
> `pm2` del año **N** respecto al año **N−1** con la fórmula
> `pm2[N] = pm2[N−1] × (1 + (INPC[N] + ptsINPC[N]) / 100)`. Ese recálculo del `pm2` lo hace la RPC
> `arrepdpdetalle_actualizar_campo_manual` **solo cuando el año editado es ≥ 2** (el año 1 es la base, no
> se incrementa).

## IVA en la corrida (v2 — 2026-06-16)

> 📌 **Los conceptos de la corrida son SIN IVA**, pero las **transferencias bancarias** que paga el
> arrendatario llegan **con IVA del 16% incluido** (MXN y USD por igual). Por eso la cobranza muestra y
> valida **monto + IVA**.

- **Tasa:** sale de **`catParametros`** (`idCorto='iva'`, `valor=0.16`). *(No está en `SPHConfiguraciones`.)*
- **Regla de negocio:** el 16% aplica a **todos los conceptos EXCEPTO "Deposito Garantia"** (garantía, no
  contraprestación → IVA 0).
- **Columna persistida:** **`arrePdpDetalle.iva` `numeric NOT NULL DEFAULT 0`** = monto del IVA de la
  partida. Como `cantidad` es **generada**, el IVA lo mantiene un **trigger** (no es columna generada
  porque la tasa vive en `catParametros`, no en el DDL):
  - Función **`v2_arrepdpdetalle_calc_iva()`**: `iva = round(pm2 × constM2 × tasa, 2)`; `0` para Depósito
    Garantía. Usa `pm2 × constM2` (no `cantidad`) porque las **columnas generadas no existen en triggers
    BEFORE**.
  - Triggers **`trg_v2_iva_ins`** (BEFORE INSERT, siempre) y **`trg_v2_iva_upd`** (BEFORE UPDATE **OF**
    `pm2`,`constM2`,`concepto`). Así los crons diarios de v1 que tocan `anio`/`ciclo`/`fecPago` **no** lo
    disparan; quien cambia `pm2` (el flujo de **Incrementos INPC** —`modulos/incrementos-inpc.md`— o la
    edición manual) sí → recalcula el IVA, que es lo correcto. ⚠️ Corrección 2026-07-02: **NO existe
    ningún cron de INPC** (verificado en `cron.job`); antes del módulo de incrementos todo era manual.
  - SQL en `base-conocimiento/migraciones/2026-06-16-arrepdpdetalle-iva.sql` (incluye el backfill de las
    30,409 filas, hecho sin auditar con DISABLE/ENABLE de `trg_auditoria`).
- **Backend (`cobranza.service.ts`):** `pagos()` devuelve `monto = cantidad + iva` (+ `base` e `iva`
  sueltos); `aplicarPago()` valida el depósito contra `cantidad + iva` → así la transferencia con IVA da
  **"Exacto"**. El helper **`ivaDePartida(cantidad, concepto, tasa)`** replica EXACTAMENTE la regla del
  trigger (mantener ambos en sincronía); la tasa se lee de `catParametros` y se cachea 5 min.
- **Frontend:** el backend devuelve por fila `monto` (con IVA), `base` (sin IVA) e `iva`. El tablero tiene
  un **toggle "Con IVA / Sin IVA"** (junto al filtro de divisa) que cambia la fuente del monto en tabla,
  totales, tooltip y export CSV (`base` vs `base+iva`); la nota del encabezado refleja el modo. ⚠️ El
  **modal de aplicar pago siempre usa CON IVA** (es lo que cobra la transferencia y lo que valida el
  backend), independientemente del toggle — lleva la aclaración "(con IVA)".
- ⚠️ **Pendiente (no incluido aquí):** los **Reportes** de arrendatarios (Estado de Cuenta) y otros
  módulos que lean `cantidad` siguen mostrando importes **sin IVA**; si se requiere IVA ahí, usar la
  columna `arrePdpDetalle.iva` ya persistida.

## Importar estado de cuenta (BanBajío → `movbancarios`) — v2

> 📌 Botón **📥 "Importar estado de cuenta"** en **Gestión de Pagos** (`/arrendatarios`, clave **10**),
> junto al export. Sube el **.xlsx de BanBajío** ("ConsultaMovimientos") y registra automáticamente los
> **SPEI Recibido** que falten en `movbancarios`, para luego **aplicarlos** con el flujo existente (💲).

- **Por qué existe:** los depósitos entrantes se registran en `movbancarios` a partir de las
  **notificaciones por correo** del banco (asunto `'Instrucción de depósito a tu cuenta'`,
  `tipo='Depósito'`, `idtipo=2`). Si un correo no llegó/parseó, ese SPEI **no quedó registrado** y no se
  puede aplicar. El estado de cuenta (Excel) es el respaldo: esta función reconcilia lo faltante.
- **Qué carga:** solo los renglones cuya **Descripción empieza con "SPEI Recibido"** (los **abonos**).
  Ignora SPEI enviados, comisiones, compras POS, retiros, traspasos, etc.
- **Anti-duplicado (garantizado por la BD):** `movbancarios` tiene **`UNIQUE(rastreo)`**. La inserción usa
  `upsert(..., { onConflict: 'rastreo', ignoreDuplicates: true })` → `INSERT ... ON CONFLICT DO NOTHING`;
  el `.select()` devuelve **solo las filas nuevas**. El parser además deduplica por rastreo dentro del
  propio archivo. **Imposible duplicar** un movimiento ya registrado.
- **Mapeo (Descripción parseada → columnas):** `bancoEmisor`←"Institucion contraparte", `ordenante`←"Ordenante"
  (normalizado: sin comas/puntos, MAYÚSCULAS), `cancepto`←"Concepto del Pago" (MAYÚSCULAS),
  `referencia`←"Referencia", `rastreo`←"Clave de Rastreo", `horaOperacion`←"Hora", `fecOperacion`/`importe`
  de las columnas Fecha/Abonos. Constantes: `asunto='SPEI Recibido'` (marca el origen Excel — distinto del
  flujo por correo), `tipo='Depósito'`, `manual=true`, `aplicado=false`, `moneda='MXN'`,
  `ctaDestino='********8480-CUENTA CONECTA BANBAJÍO-1'`, `Operacion='Transferencia Interbancaria SPEI'`,
  `idmov`=UUID. La Cuenta Ordenante, el RFC Ordenante y el Recibo# del SPEI **no se persisten** (no hay
  columna; decisión de negocio).
- ⚠️ **Columnas GENERADAS de `movbancarios` (NO se insertan):** `numAnio`/`numMes` (`EXTRACT` de
  `fecOperacion`), **`idtipo`** (`CASE` sobre `tipo` → 'Depósito'=2), **`idUnico`**
  (`referencia-autorizacion-rastreo`). Insertarlas da error "cannot insert into generated column".
- **Arquitectura:** el **.xlsx se parsea en el BACKEND** (frontera de confianza); el front solo sube el
  archivo. Backend: `apps/api/.../arrendatarios/estado-cuenta.parser.ts` (**exceljs**) + método
  `CobranzaService.importarEstadoCuenta(buffer, actorUid)` (escribe vía `comoActor` → auditado por
  `trg_auditoria`). Endpoint `POST /arrendatarios/cobranza/importar-estado-cuenta` (`@RequierePermiso(10)`,
  `FileInterceptor('archivo')`, valida mimetype/ext xlsx, límite 15 MB). Front:
  `arrendatariosApi.importarEstadoCuenta(File)` (postForm) + `DashboardCobranzaPage` (botón icono+tooltip)
  + `ImportarEstadoCuentaModal` (resumen: leídos/nuevos/ya existían/monto + tabla de nuevos). Tras importar
  invalida `['arre-depositos']` para que los nuevos aparezcan en **Aplicar pago**.
- **Validación de formato:** si el archivo no tiene las columnas Fecha/Descripción/Abonos del estado de
  cuenta BanBajío, responde 400 con mensaje claro. Devuelve `{leidos, totalSpei, nuevos, yaExistian,
  montoNuevos, filas[]}`.
- **Gotcha del parseo:** la columna **Descripción** trae todo el SPEI como un solo texto con separadores
  `|`. Las claves de rastreo de **KAPITAL** (`136-28/05/2026/28-…`) y **BANREGIO** (`058-…`) contienen
  guiones/barras: el rastreo se captura **completo** hasta "Concepto del Pago:" (no cortar en el primer `-`).
- **Verificado:** el parser extrae 178 SPEI ($24,571,262.93) del estado de cuenta de mayo 2026; de esos,
  165 ya estaban y **13 faltaban** ($954,749.21) al momento del desarrollo.

## Aplicar pago — selección del depósito + sugerencias que aprenden (v2)

> 📌 El modal **Aplicar pago** (botón 💲) muestra **TODOS los depósitos recibidos sin aplicar**, no solo
> los que coinciden con el nombre del arrendatario: el **ordenante casi nunca coincide** con la razón
> social. Se eligen con **buscador** (ordenante **o** concepto) + **filtro de mes/año** (ajustable en el modal).

- **Problema que resolvía:** antes el modal precargaba la búsqueda con la **razón social** y filtraba por el
  **mes/año del dashboard**; como el ordenante del SPEI no coincide con el arrendatario (y el depósito puede
  ser de otro mes), mostraba "Sin depósitos sin aplicar". Ahora el backend `CobranzaService.depositosSinAplicar()`
  lee **directo** de `movbancarios` (ya **no** usa la RPC de v1 `movbancarios_sin_aplicar`, que quedó intacta),
  acota a **`idtipo=2`** ("Instrucción de depósito a tu cuenta" + "SPEI Recibido"), `aplicado=false`, búsqueda
  opcional, mes/año opcionales, orden por fecha, tope 1000. El modal añade selector de mes/año (con "Todos") y
  muestra el **concepto** de cada depósito.
- **Sugerencias que aprenden (`arre_ordenante`):** el modal separa en **⭐ Sugeridos** y **Todos los demás**.
  Un depósito es "sugerido" si su **ordenante** (nombre normalizado: mayúsculas, sin puntuación) ya pagó antes
  a ese arrendatario. El mapeo vive en **`arre_ordenante`** (`idArrendador, ordenante, veces, ultimoImporte,
  primeraVez, ultimaVez`; `UNIQUE(idArrendador, ordenante)`; auditada por `trg_auditoria('id')`) y se aprende
  **al aplicar pagos** (`CobranzaService.aprenderOrdenante`): cada aplicación incrementa el contador del par
  (arrendatario ↔ ordenante del depósito). **Aprende solo a futuro** — el histórico no guardaba el vínculo
  `idmov↔partida`, así que arranca vacío. Clave = **nombre del ordenante** (única clave común a los depósitos
  por correo y por Excel; el RFC/cuenta no se guardan).
  - Endpoint `GET cobranza/depositos-sin-aplicar?…&idArrePdp=` → si va `idArrePdp`, el backend resuelve el
    `idArrendador` del plan y marca `sugerido` por fila. El front pasa el `id_arrepdp` de las partidas
    pendientes del arrendatario.

## Modelo de pagos: `arre_pagos`, **saldo a favor por depósito**, conceptos, desaplicar y registro (v2)

> 📌 Tabla **`arre_pagos`** = fuente de verdad de las **aplicaciones** (una fila por **partida pagada**) +
> historial (aplicado/desaplicado). Botón **📋 Registro de movimientos**. Desde **v2.38.0** la aplicación dejó
> de ser "exacta": ahora maneja **saldo a favor por depósito**, **multi-mes**, **tolerancia de centavos**, deja
> **agregar conceptos** (penalización/interés) y el registro filtra por mes/año y exporta a Excel.

### Aplicación con SALDO A FAVOR por depósito (v2.38.0 — casos 1 y 2)
- Antes era **solo exacta** (sin sobrante ni faltante). Ahora un depósito se aplica a las **facturas (partidas
  completas) que elijas, de cualquier mes** del arrendatario; lo que sobra queda como **saldo a favor del mismo
  depósito**, disponible para aplicarlo después a otras facturas.
- **Saldo disponible** del depósito = `importe − Σ arre_pagos(idmov, estado='aplicado')`. Mientras > 0 sigue
  apareciendo con su remanente; `movbancarios.aplicado` solo pasa a `true` al agotarse.
- **SIN tocar BD:** reutiliza la RPC **`aplicar_pago_arrendatario`** (marca `arrePdpDetalle` + `aplicado=true`)
  y, si queda remanente, el backend **vuelve a poner `aplicado=false`** para dejar el depósito disponible.
- **Tolerancia configurable** (`SPHConfiguraciones.ARRE_TOLERANCIA_PAGO`, default **0.05**): el total puede
  exceder el saldo hasta ese margen (absorbe redondeos de centavos). Backend `toleranciaPago()` (caché 5 min) +
  `GET cobranza/tolerancia-pago`. Si la diferencia cae dentro del margen, el depósito se da por **agotado**.
- **Modal** (`AplicarPagoModal`): trae **TODAS las partidas pendientes del arrendatario**, cualquier mes
  (`GET cobranza/partidas-pendientes?arrendatario=`), agrupadas por **mes → nave** (conceptos **comprimidos**,
  se despliegan con ▸), con etiqueta Atrasado/Mes actual/Adelantado y **selector de año** (default año en curso).
  El depósito seleccionado se **deriva de la lista** (no se copia el objeto) para que su saldo se refresque tras
  aplicar/desaplicar. Selección por mes, nave o concepto.

### Agregar concepto libre (v2.38.0 — caso 3: penalización/interés)
- En el desglose de una nave-mes, botón **"+ Agregar concepto"** (concepto libre + monto). Crea una partida
  nueva en `arrePdpDetalle` (misma nave/mes de referencia), pendiente y seleccionable. `POST cobranza/agregar-concepto`.
- ⚠️ **`cantidad` es columna GENERADA** (`= pm2 × constM2`) y el trigger `v2_arrepdpdetalle_calc_iva` calcula
  `iva = pm2 × constM2 × tasa`. Por eso **NO se inserta `cantidad` directo** (Postgres lo rechaza): el backend
  **reparte el monto** → `pm2 = monto/(1+tasa)`, `constM2 = 1`, de modo que **`cantidad + iva` = el monto
  capturado exacto** (IVA incluido, igual que el resto). `uidc` (FK a `catUsers`) = quién lo crea. Auditado.

### Tabla `arre_pagos` + desaplicar + sugerencias
- **`arre_pagos`** (`trg_auditoria`, sin prefijo `v2_`): `id`, `idArrePdpDet`, `idArrePdp`, `idArrendador`,
  `idmov`, `uidPago` (agrupa la aplicación), `monto` (con IVA), `fecPago`, `uid`, `estado`, `aplicadoEn`,
  `desaplicadoPor/En`, `motivoDesaplicacion`. Índice único parcial `WHERE estado='aplicado'` por `idArrePdpDet`.
  Sin FKs estrictas a v1.
- **Dual-write (Fase 1):** la RPC actualiza `arrePdpDetalle` + se insertan filas en `arre_pagos`. Lectores
  (dashboard `pagos_arrendatarios`/Estado de Cuenta) siguen en `arrePdpDetalle`.
- **Desaplicar:** RPC `desaplicar_pago_arrendatario` (revierte partidas + `aplicado=false`) + marca `arre_pagos`
  `desaplicado` (quién/cuándo/motivo). Al desaplicar, **el depósito recupera su saldo**. `POST cobranza/desaplicar-pago`.
- **Quitar sugerencia (⭐):** click en la estrella de un depósito sugerido → `POST cobranza/quitar-sugerencia`
  borra la fila `arre_ordenante` (ordenante↔arrendatario). Útil si se aplicó a un arrendatario equivocado; se
  vuelve a aprender al aplicar de nuevo.

### Registro de movimientos (📋) — v2.38.0
- `GET cobranza/historial-pagos?anio=&mes=&limite=` agrupa por `uidPago` y **filtra por periodo aplicado**
  (mes/año de las partidas) para no crecer sin límite; default los del tablero. Cada entrada trae los
  **`periodos`** (yyyy-MM) de sus partidas.
- `RegistroMovimientosModal`: encabezado **azul** (regla 7), **selectores Año/Mes**, **filtros por columna**
  (regla 7c: Ordenante/Arrendatario/Mes/Año/Estado), **export a Excel (CSV)**, columnas **"Fecha de depósito"**
  + **Mes/Año aplicado**, fila **expandible** (▸ → `GET cobranza/aplicacion-detalle?uidPago=`: a qué
  naves/conceptos/meses se aplicó) y **Desaplicar**.
- **Plan de migración:** Fase 2 (migrar lectores a `arre_pagos` + históricos) y Fase 3 (eliminar las 4 columnas
  de pago de `arrePdpDetalle`) siguen **pendientes**.
- 📌 **Pendiente:** mostrar el **nombre** (catUsers) de quién aplicó/desaplicó; botón para **eliminar** un
  concepto agregado por error.

## ⚠️ Gotcha crítico — desfase del `anio` por concepto (diagnóstico de "actualizar el INPC manual no funciona")

> **Para el agente de soporte: esto NO es un bug del código de v2 ni de la RPC de edición; es un problema
> de DATOS.** El mismo síntoma aparece igual en v1 (Flutter) y en v2, porque ambos invocan la misma RPC
> con los mismos parámetros.

**Síntoma que reporta el usuario:** "al actualizar manualmente el INPC de un concepto **en el año 2** (o
posterior), el cambio se aplica **desde el año 1** y/o **el monto no cambia**". Se nota sobre todo en
**Renta** (la tabla principal de la corrida muestra los valores de la Renta), pero **puede ocurrir en
CUALQUIER concepto**: Administración, Mantenimiento, Vigilancia y también conceptos financiados / KVA
(p. ej. **Adecuaciones**, **Otros servicios inmobiliarios**).

**Causa raíz.** Dentro de una **misma partida (mes)**, la fila de un concepto puede quedar con un `anio`
**distinto (un número menor)** que el del resto de conceptos de esa misma partida. Cómo se produce:

1. Al generar la corrida (`arrepdp_generar_corrida_desde_plan_simple`), la **Renta** se inserta con
   `fecha` = **día 1** del mes y **Admin/Mtto/Vig** con `fecha` = **día 2** (`+1 día`); los conceptos
   financiados llevan sus propias fechas.
2. Dos crons diarios (07:00) recalculan `anio`/`ciclo` **por tiempo transcurrido**:
   `actualizar-anios-planes-diario` → **`actualizar_anios_planes_nuevos()`** y
   `actualizar-ciclo-planes-diario` → `actualizar_ciclo_plan_pago()`. La fórmula es
   `FLOOR( (fecha − fecha_inicio_plan) / 365.25 días ) + 1`, con `fecha_inicio_plan = MIN(fecha)` del plan.
3. En el **mes de aniversario**, el concepto cuya `fecha` cae **exactamente** en el aniversario (p. ej. la
   Renta de 1/5/2026 = **365 días** desde 1/5/2025 → `365 / 365.25 < 1`) queda en el **año anterior**,
   mientras que los conceptos con `+1 día` (2/5/2026 = **366 días** → `≥ 1`) quedan en el **año correcto**.
   → ese concepto queda con `anio` **una unidad por debajo** del resto de su partida.

**Por qué rompe la edición manual del INPC.** La RPC
`arrepdpdetalle_actualizar_campo_manual(idArrePdp, anio, concepto, campo, valor)` aplica el cambio con
`WHERE concepto = … AND anio >= anio_de_la_fila` y **solo recalcula `pm2` si `anio >= 2`**. Si la fila del
concepto en el mes de aniversario quedó con `anio = 1`:
- el `UPDATE … WHERE anio >= 1` **machaca el INPC de TODO el primer año** ("lo modifica desde el año 1"), y
- como `anio < 2`, **no recalcula el `pm2`** → **el monto no cambia**.

**Cómo diagnosticarlo (consultas de SOLO LECTURA).**

```sql
-- (A) Todas las filas con anio desalineado respecto al resto de su partida (todo el sistema)
with f as (
  select "idArrePdp", "numPartida", concepto, anio,
         max(anio) over (partition by "idArrePdp","numPartida") as anio_part
  from public."arrePdpDetalle"
  where status = true and "numPartida" > 0
)
select "idArrePdp", "numPartida", concepto, anio, anio_part
from f where anio <> anio_part
order by "idArrePdp", "numPartida";

-- (B) Para un plan concreto, comparar el anio por concepto en la partida sospechosa:
select "numPartida", concepto, fecha::date, anio, "INPC", "ptsINPC", pm2, cantidad
from public."arrePdpDetalle"
where "idArrePdp" = '<idArrePdp>' and "numPartida" = <n> and status = true
order by concepto;
```

Señal inequívoca: dentro de una misma `numPartida`, un concepto tiene `anio` **menor** que los demás
(normalmente con `fecha` en el **día 1** mientras los otros están en el **día 2**).

**Corrección (es de DATOS; requiere autorización — `arrePdpDetalle` es tabla compartida con v1):**
realinear el `anio` de las filas desfasadas **por número de partida** (`((numPartida−1)/12)+1`, depósito
= año 0), igual que ya hace la RPC `arrepdpdetalle_recalcular_anos_contrato`. Para que **no se repita**, la
causa de fondo está en el cálculo por días/365.25 de `actualizar_anios_planes_nuevos()` /
`actualizar_ciclo_plan_pago()` (crons de v1): deberían calcular por número de partida o por meses con
`date_trunc('month', …)`. Tras realinear el `anio`, si ese mes de aniversario debía llevar el incremento de
INPC y quedó sin él, se aplica el INPC del año correspondiente (ya con el `anio` correcto, la RPC manual
recalcula bien).

## Reglas de negocio

- **Vigencia (`arrePdpVigente`):** `Si` (vigente, editable) → `3 Meses` → `2 Meses`
  → `1 Mes` → `No` (vencido, **no editable**). El orden del enum ya refleja esta
  prioridad. Las partidas solo se editan si el plan **no** está en `No`.
- **Activar un plan (`pdpActivo`)**: congela renta base y periodo. La corrida solo
  se muestra si el plan está activo.
- **Liberar la nave**: en Planes de Renta, cuando **todos** los planes de la nave están
  vencidos (`arrePdpVigente='No'`) y ninguno está activo (`pdpActivo=false`), aparece el botón
  **🔓 Liberar nave**. Hace baja lógica del vínculo (`arrenPropiedades.status=false`) y marca
  `naves.Arrendada=false`, dejando la nave **disponible para rentar de nuevo**; los planes y
  pagos **se conservan** como histórico. El backend revalida la condición (no se confía en la UI).
  No existía en v1.
  - 📌 **Motivo de la desvinculación (v2.56.0):** el método `liberarNave` (`PlanesArreService.liberarNave`,
    `planes-arre.service.ts`, endpoint `POST /arrendatarios/propiedades/:idNavArrend/liberar`, clave **24**)
    ahora recibe un **`motivo` opcional** y lo guarda en la columna nueva **`arrenPropiedades.motivoBaja`**
    (`text`). Sigue siendo **baja lógica** (`status=false`; se conserva el histórico de planes/pagos): el
    `motivoBaja` guarda solo el **"por qué"** — el actor y la fecha ya los captura la auditoría
    (`trg_auditoria`, uid del JWT), no se duplican. El front (`ConfigArrendatarioModal`) pide el motivo con
    un `prompt` al desvincular.
  - Ese motivo alimenta el nuevo **"Historial de la nave"** (pestaña **Historial** en **Parques → editar
    nave**), que reconstruye la trayectoria de la nave (altas, arrendatarios, bajas y su motivo) leyendo la
    tabla `auditoria`. Ver el módulo **Parques** para el detalle de esa pestaña.
- **Renovación de plan** (no existía en v1): cuando al plan le faltan **≤3 meses** o ya venció,
  aparece el botón **🔄 Renovar** en Planes de Renta. Abre un modal **precargado con los datos del
  último mes** del plan anterior (la renta ya incrementada por INPC); la **fecha de inicio es fija =
  fin del vigente + 1 día** (no se superpone). Al registrar, se crea el plan de renovación **sin tocar
  el vigente** (RPC `v2_arrepdp_renovar`). Reglas: solo renovable a ≤3 meses/vencido, sin segunda
  renovación, sin solape.
  - **Activación (v2.27.3)**: al registrar la renovación, la RPC `v2_arrepdp_renovar` ramifica:
    - **Si hay un contrato vigente activo corriendo** → la renovación queda **programada**: el job pg_cron
      diario (`v2-arrepdp-activar-renovaciones`, 02:00, `v2_arrepdp_activar_renovaciones()`) la activa cuando
      el vigente vence (apunta `arrenPropiedades` a ella, `pdpActivo=true`), antes del job de desvinculación
      (07:30), así la nave no se libera.
    - **Si NO hay contrato vigente** (el plan anterior ya venció / la nave sin plan activo) → la RPC **la
      vincula y activa en el acto** (mismo UPDATE que el cron), para que se muestre de inmediato.
    - ⚠️ **Antes de v2.27.3** la RPC **solo insertaba** el plan y dependía 100% del cron; una renovación hecha
      cuando ya no había vigente quedaba **creada pero invisible** (no era el plan activo, y el cron exige un
      plan vencido vinculado para actuar). Ver `migraciones/2026-06-15-arrepdp-renovar-activacion-inmediata.sql`.

- **Cancelación anticipada** (no existía en v1; botón 🛑, clave **22**): termina un contrato **antes**
  de su `fecFin`. Solo aparece en el **plan activo y vigente** (`pdpActivo=true`, `arrePdpVigente≠'No'`).
  El usuario elige **a partir de qué partida (mes)** dejar de cobrar y captura un **motivo** (texto libre
  obligatorio). Efectos (RPC transaccional `v2_arrepdp_cancelar_anticipado`):
  - **Baja lógica** de las partidas desde el corte (`arrePdpDetalle.status=false`, `numPartida ≥ corte`);
    los meses anteriores se conservan. La RPC de corrida ya filtra `status=true`, así que esos meses
    desaparecen de la corrida/cobranza.
  - **No se cancelan meses ya pagados**: el corte debe ser posterior al último mes con `fecPago` (se valida
    server-side; la precarga indica la primera partida cancelable).
  - **No se toca `plazo`/`fecFin`** (la decisión de negocio fue conservar el fin contractual original). El
    fin efectivo se guarda en la **columna nueva `arrePdp.fecCancelacion`** (= fecha de la partida de corte).
    Se marca también `canceladoAnticipado=true`, `canceladoPor` (uid) y `motivoCancelacion`.
  - **`arrePdp.vigente=false`** (saca el contrato del sidebar "por vencer", que usa `vigente`). ⚠️ El cron
    `arrepdp-actualizar-vigencia` (01:00) recalcula `arrePdpVigente` **solo desde `fecFin`**, así que el
    enum puede volver a "vigente"; es **irrelevante** porque la nave queda liberada (no se muestra) y la
    verdad del estado la da `canceladoAnticipado`.
  - **Libera la nave** (igual que "Liberar nave": `arrenPropiedades.status=false/pdpActivo=false`,
    `naves.Arrendada=false`); el plan/pagos se conservan como histórico (no navegable una vez liberada).

- **Fecha fin del plan (`fecFin`)**: es una **columna generada** en `arrePdp` =
  `fecInicio + plazo meses − 1 día` (el contrato termina el día anterior al "mismo día" N meses
  después; ej. inicio 1-jun-2023, plazo 36 → fin 31-may-2026). **No se captura ni se edita**, se
  calcula sola. (Hasta jun-2026 la fórmula no restaba el día; se corrigió.)

## Cómo se traducen las cláusulas de incremento del contrato al plan (2026-10-07)

> 📌 Caso que lo originó: contrato A3N130 (Acupark III, nave 130, DIQMA WORK SAFE; inicio 15/08/2026, 61 meses,
> plan `PDP_260825182358_37ada293`). El plan estaba bien en el año 1 pero **sin INPC+3 desde el año 2 en las
> cuotas y desde el año 3 en la renta**. Se corrigió el 07/10/2026 (ver bitácora).

- **Dónde vive cada cosa:** el monto de una partida es `pm2 × constM2` (columna generada). El incremento NO se
  teclea como monto: se fijan `INPC` y `ptsINPC` del año y el motor recalcula
  `pm2[N] = pm2[N−1] × (1 + (INPC[N] + ptsINPC[N]) / 100)`.
- **Qué hace la RPC `arrepdpdetalle_actualizar_campo_manual(plan, anio_desde, concepto, campo, valor)`:**
  pone el campo en TODAS las filas del concepto con `anio >= anio_desde` y, si `anio_desde >= 2` y el campo es
  `INPC`/`ptsINPC`, deja el **mismo** `pm2` (año N−1 × factor del año `anio_desde`) en todos esos años. **No compone
  año a año**: para que el piso quede compuesto hay que llamarla en orden ascendente (`anio_desde` = 2, 3, 4…),
  **una llamada a la vez** (varias en una misma sentencia SQL no garantizan el orden). Con INPC en 0 los montos son
  un **piso provisional** que se reemplaza al capturar el INPC real cada aniversario.
- **Lectura de cláusulas típicas (criterio de Jereff, 2026-10-07):**
  - Renta del año 2 **pactada en $/m²** (p. ej. $95): fija, sin INPC (`ptsINPC=0` solo en la renta del año 2).
  - Cuotas de mantenimiento, vigilancia y administración: «monto del año 1 más INPC + 3 puntos» **desde el año 2**.
  - «A partir del tercer año»: **todos** los conceptos (renta incluida) con INPC + 3 puntos.
  - Los `ptsINPC=3` que trae el **año 1** (por `INPCPlus`) son informativos: el `pm2` del año 1 es la base.
- ⚠️ **Poner los puntos en 0 «para fijar la renta del año 2» NO debe extenderse a las cuotas ni a los años 3+.** Es el
  error que tenía la nave 130 (edición del 11/09/2026). Antes de tocar un plan, leer qué dice su contrato.
- ⛔ **Editar por SQL directo a la RPC no deja rastro:** `arre_incrementos` solo lo llena el backend
  (`incrementos.service.registrarManual`). Si se corrige por SQL, queda sin actor/fecha, y las filas manuales
  `aplicado` previas de un año pueden bloquear el INPC automático de ese año (**por verificar**, tablero #75).
  Las correcciones de datos de dinero se hacen **con visto bueno explícito de Jereff**.
- Pendientes relacionados en el tablero: #75 (rastro/bloqueo en nave 130), #76 (barrido de otros planes), #18 (desfase
  de `anio` por crons: la renta del día de aniversario puede quedar con `anio−1`).

## Contrato firmado por versión de plan (v2.74.0)

> 📌 **Un contrato es una VERSIÓN del plan (`arrePdp`)**: cada alta nueva y cada renovación es su
> propio `idArrePdp`, así que cada una tiene su propio estado de "contrato firmado" y su propio
> documento — no se comparte entre versiones del mismo arrendatario.

- **Tarjeta "Contrato firmado"** en `/arrendatarios/planes`, junto a "Estado del contrato" (visible
  con el plan/versión seleccionado). Interruptor + selector de documento, gateados por el permiso de
  **Configuración (clave 25)** — igual que el resto de acciones administrativas del plan.
- **Al encender el switch** hay que elegir el documento del contrato de una lista: **cualquier
  documento ya subido** en ⚙ Configuración → Documentos del **mismo arrendatario** (no hay una
  categoría "Contrato" separada; `inversionista_docs` no distingue tipo de documento — decisión de
  Jereff, 2026-09-10: se mezclan con el resto de documentos del arrendatario).
- **Al apagar el switch se limpia el documento vinculado** (decisión de Jereff): si se vuelve a
  encender, hay que elegir el documento otra vez (no se recuerda el anterior).
- **Columnas nuevas en `arrePdp`** (tabla compartida, autorizadas): `contratoFirmado` (boolean,
  default `false`) e `idContratoDoc` (text, FK a `inversionista_docs.idDocumento`). Candado
  `CHECK` en BD (`arrePdp_contrato_check`): `contratoFirmado=true` exige `idContratoDoc` no nulo, y
  viceversa — además de la validación en el backend.
- **Backend** (`PlanesArreService.marcarContratoFirmado`, endpoint
  `PATCH /arrendatarios/planes/:idArrePdp/contrato`, clave 25): valida que el documento elegido
  **pertenezca al mismo arrendatario del plan** y esté activo (`status=true`) antes de guardar —
  nunca se puede colgar el documento de otro arrendatario. `eliminarDoc` (borrar un documento) ahora
  **desvincula** automáticamente cualquier plan que lo tuviera como contrato firmado (si no, quedaría
  `contratoFirmado=true` apuntando a un documento ya borrado).
- Migraciones: `2026-09-10-arrepdp-contrato-firmado.sql` (columnas) +
  `2026-09-10-arrepdp-contrato-firmado-check.sql` (candado). Validado por gate adversarial (Opus,
  0 ALTA); 3 hallazgos MEDIA corregidos en la misma sesión (query de documentos gateada por permiso
  para no generar 403 de fondo; el selector ya no "miente" cuando el documento no está disponible;
  borrar un documento desvincula el contrato que lo usaba).
- 📌 **v1 fue eliminado por completo** (confirmado por Jereff, 2026-09-10): el riesgo de que un
  cliente v1 hiciera `UPDATE` directo saltándose la validación del backend v2 ya no aplica en la
  práctica (la RLS de `arrePdp` para `authenticated` sigue siendo permisiva —heredada—, pero solo el
  backend v2 llega a Supabase; el frontend nunca tiene una key propia).

## Reportes (clave 20)

> 🔽 **Filtros multi-selección (regla 7c, v2.37.0):** en *Vencimientos* (Estado, Parque) y *Cancelaciones*
> (Año, Parque) se puede elegir **uno o varios** valores (`MultiSearchSelect`; filtran en cliente). En
> **Gestión de Pagos** (Dashboard de Cobranza) el **Año** y el **Mes** también son multi: la RPC
> `pagos_arrendatarios` se llama una vez por año (con `p_mes=null`) y los meses se filtran en memoria.
> Los selectores Arrendatario→Nave→Plan (cascada que carga datos) **siguen siendo de selección única**.

- **`/arrendatarios/reportes`** (`ReportesArrePage.tsx`, lazy). Calca el patrón de **Ventas → Reportes**
  (`Tabs` + filtros + tabla `useSort`/`SortableTh` + export). El CSV vive en `csv-export.ts` (ligero, sin
  jsPDF, para que el Dashboard no arrastre jsPDF al bundle principal); el PDF en `reportes-arre-export.ts`
  (`exportarPDF` simple y `exportarPDFConEncabezado` con logo).
- **Estado de Cuenta** (tab): estado de cuenta **por nave y plan**. Se elige **Parque → Nave → Plan**
  (vigente o terminado); muestra la **cabecera del plan** (`arrePdp`: arrendatario, fechas, plazo, moneda,
  depósito, $×m², const m², INPC adic.) y la **corrida completa** (`arrePdpDetalle`) **desglosada por
  partida**: una fila por mes con **INPC total**, el monto separado en **Renta/Admin/Mtto/Vig** + **Otros
  Servicios** (suma del resto) + **Nota** (detalle), **Total**, **Pagado** (cantidadAplicada), **Fecha de
  pago** y **Estado** (Pagado/Pendiente), con **totales** al pie. Export **CSV** (incluye Nave/Parque/Razón
  Social/Divisa por fila; montos a 2 decimales) y **PDF con encabezado (logo SPH + datos del plan; montos con
  formato de moneda a 2 decimales)**. Backend `reportes-arre.service.ts`:
  `estadoCuentaOpciones()` (naves arrendadas con plan, excluye Tickets) y `estadoCuentaCorrida(idArrePdp)`
  (cabecera + corrida pivotada por concepto). Endpoints `GET /arrendatarios/reportes/estado-cuenta/opciones`
  y `GET /arrendatarios/reportes/estado-cuenta/:idArrePdp`.
- **Cancelaciones Anticipadas** (tab): lista los `arrePdp` con `canceladoAnticipado=true`,
  enriquecidos **en memoria sin vistas** (backend `reportes-arre.service.ts` → `cancelaciones()`): arrendatario
  (`inversionista`), parque/nave (`arrenPropiedades`+`naves`+`parques`, **excluye Tickets**), quién canceló
  (`catUsers.nomCompleto`). Columnas: Arrendatario · Parque · Nave · Inicio · Fin contractual · Fecha
  cancelación · Motivo · Canceló · Moneda. Filtros año/parque/búsqueda + export CSV/PDF.
- Endpoint `GET /arrendatarios/reportes/cancelaciones` (`@RequierePermiso(20)`).
- **Vencimientos** (tab, v2.29.0 — **pestaña por defecto**): dos grupos (excluye Tickets y cancelados):
  - **Por vencer** (`'1 Mes'`/`'2 Meses'`/`'3 Meses'`): el **contrato activo** de la nave (vínculo
    `arrenPropiedades.status=true`), que sigue corriendo.
  - **Vencidos** (`'No'`): planes con **`fecFin` < hoy** que **siguen vinculados** a su nave
    (`arrenPropiedades.status=true`) y cuya **nave física (`idNave`) no tiene contrato vigente** — misma
    regla que el sidebar del dashboard (`contratos_vencidos_sin_renovacion`). Excluye datos de prueba.
  - ⚠️ **Regla vigente (2026-07-02, v2.52.1) — REEMPLAZA el gotcha de 2026-06-17**: si la nave se
    **desvincula** (`status=false`: el cliente se fue o se re-rentó a otro, incl. botón 🔓 Liberar nave), el
    contrato **SALE** de "sin renovación" (la nave queda disponible). Antes (2026-06-17) se listaban los
    vencidos aunque el vínculo estuviera inactivo → dejaba clientes que ya no tenían la nave (caso real
    **DON CACAHUATO**, naves 37/38 Spartek; la 37 re-rentada a otro). Además la deduplicación pasó de
    `idNavArrend` a **`idNave`** (nave física) para descontar re-rentas a otro arrendatario. En prod la lista
    bajó de **22 → 14** (salen desvinculados, re-rentados y datos de prueba; quedan los pendientes reales con
    vínculo activo, p. ej. SEMINUEVOS 113/110).
  - ⚠️ **Próximos por vencer (`contratos_por_vencer`)**: verificado que NO arrastra el bug (0 vínculos
    cerrados, 0 re-rentas) — solo se cuelan **2 filas de prueba**. El fix (excluir `pruebas`) quedó
    **PENDIENTE de OK** (ver `migraciones/2026-07-02-arrepdp-vencimientos-vinculo-activo.sql`, Parte 2).
  - ⚠️ **Regla vigente (2026-10-07) — un solo contrato por nave**: por **nave física (`idNave`)** solo
    se lista el contrato de **mayor `fecFin`**. Antes, una nave con contrato viejo + renovado (ambos ya
    vencidos) salía **dos veces** (caso real: Acupark II 43/44/45 y Sitapark C). Aplica igual al panel
    del sidebar (RPC `contratos_vencidos_sin_renovacion` y `contratos_por_vencer`) y a este reporte
    (`vencimientos()`, filtro `esUltimoDeSuNave`). Prod: sidebar «sin renovación» 8 → 4, por vencer
    (365 d) 54 → 52. SQL en `migraciones/2026-10-07-arre-vencimientos-ultimo-contrato-por-nave.sql`.
    Supera el «PENDIENTE de OK» de `contratos_por_vencer` de arriba solo en lo de nave repetida; el
    filtro `pruebas` de esa RPC sigue sin aplicarse.
  - Backend `reportes-arre.service.ts` → `vencimientos()` (enriquece en memoria, sin vistas; "hoy" en zona
    México; ordena por urgencia Vencido→1→2→3). Columnas: Arrendatario · Parque · Nave · Inicio · Fin ·
    **Estado** (badge) · **Días** ("Vence en N d"/"Venció hace N d", front con `hoyMexico()`) · Renta base
    (`rtaBase`) · Moneda. **Tarjetas-resumen** clicables por estado, filtros estado/parque/búsqueda, export CSV/PDF.
- Endpoint `GET /arrendatarios/reportes/vencimientos` (`@RequierePermiso(20)`).

## Objetos nuevos en BD (v2_, autorizados)
- RPC `v2_arrepdp_renovar(...)` — registra la renovación (inserta `arrePdp` + corrida vía RPCs
  existentes), sin tocar el plan vigente.
- RPC `v2_arrepdp_activar_renovaciones()` — transición automática al vencer.
- Job pg_cron `v2-arrepdp-activar-renovaciones` (diario 02:00).
- RPC `v2_arrepdp_cancelar_anticipado(p_id_arre_pdp, p_uid, p_num_partida_corte, p_motivo)` — cancelación
  anticipada transaccional (baja lógica de partidas + marca de cancelación + `vigente=false` + libera nave).
  `SECURITY DEFINER`, `EXECUTE` solo a `service_role`; se invoca con `comoActor` (auditoría).
- **Columnas nuevas en `arrePdp`** (tabla compartida, autorizadas): `canceladoAnticipado` (bool),
  `fecCancelacion` (date), `canceladoPor` (uuid), `motivoCancelacion` (text). Auditadas por `trg_auditoria`.
- **Permisos nuevos en `segModulos`**: clave **24** ('Liberar') y **25** ('Configuracion') — Planes de Renta.
- **Tabla `arre_ordenante`** (mapeo aprendido ordenante↔arrendatario para sugerir depósitos al aplicar pagos;
  ver "Aplicar pago — sugerencias"). ⚠️ **SIN prefijo `v2_`**: desde 2026-06-19 los objetos nuevos **ya no
  llevan el prefijo `v2_`** (decisión del usuario — v1 ya no la usa ningún usuario, solo existe para validación).
  Auditada por `trg_auditoria('id')`. Se agregó su tipo a `database.types.ts` (Tables: `arre_ordenante`).
- **Tabla `arre_pagos`** + **RPC `desaplicar_pago_arrendatario(p_idmov, p_ids_detalle)`** (modelo de pagos:
  fuente de verdad + historial + desaplicar; ver "Modelo de pagos"). Sin prefijo `v2_`; `trg_auditoria('id')`;
  tipos agregados a `database.types.ts`. La eliminación de las columnas de pago de `arrePdpDetalle` es la
  Fase 3 (pendiente, NO hecha).
- SQL en `base-conocimiento/migraciones/2026-06-10-cancelacion-anticipada.sql`. **Tras aplicar el ALTER,
  regenerar `database.types.ts`** (el código usa casts localizados hasta entonces).
- **Modificado del sistema viejo (autorizado)**: la columna generada `arrePdp."fecFin"` se redefinió
  para restar 1 día (`fecInicio + plazo − 1 día`).
- **Meses de gracia (`tieneMesGratis` = `Si`/`Medio`/`No`)**: las partidas con
  cortesía se **resaltan en amarillo** y no se cobran (o medio mes).
- **Divisas (MXN/USD)**: la cobranza agrupa y totaliza **por divisa por separado**;
  nunca se suman MXN + USD (tarjetas y fila de totales al pie de la tabla, una por divisa).
- **Parques de Tickets excluidos**: en **todo** el módulo (selectores de parque/nave,
  propiedades arrendadas, tabla de cobranza y vencimientos) se ocultan los parques con
  `esTicket = true` (p. ej. "A3 (Tickets)") — los tickets se gestionan en Ventas, no aquí.
- **Aplicar pago**: se valida server-side **importe del depósito ≥ suma de las
  partidas** → `Insuficiente` (se rechaza), `Exacto` o `Sobrante` (permitido). Solo
  se aplican partidas de la **misma divisa** que el depósito; un depósito ya
  `aplicado` no se reaplica. La operación es transaccional (`aplicar_pago_arrendatario`).

## Datos / tablas

- `inversionista` — el arrendatario (gotcha arriba).
- `arrenPropiedades` — vínculo nave↔arrendatario (PK `idNavArrend`, `idArrendador`,
  `idParque`, `idNave`, `tienePdp`, `pdpActivo`).
- `arrePdp` — cabecera del plan (`idArrePdp`, fechas, plazo, depósito, precios m²,
  INPC/INPCPlus, `Moneda`, `arrePdpVigente`).
- `arrePdpDetalle` — corrida/partidas (`numPartida`, `anio`, `concepto`, `pm2`,
  `constM2`, `INPC`, `ptsINPC`, `cantidad`, **`iva`** (v2; monto de IVA, ver "IVA en la
  corrida"), `tieneMesGratis`, `fecPago`, `comprobantePago`).
- `catParametros` — parámetros de negocio (`idCorto`, `valor`). Incluye **`idCorto='iva'`**
  (tasa de IVA = 0.16) usado por el trigger de IVA y la cobranza.
- `arreConceptos` — conceptos financiados (KVAs/adecuaciones).
- `inversionista_docs` — documentos (bucket público `Documentos`).
- `naves` (`Arrendada`), `parques`, `inpc`, `movbancarios` (depósitos `idtipo=2`).
- `v_arrendadasNaves` — naves arrendadas de un arrendatario.

## Seguridad (vs. v1)

- v1 tenía un **dashboard WebView con `@supabase/supabase-js` por CDN y la anon key
  hardcodeada**, y armaba SQL en el cliente (RPC `cdg`). **v2 lo elimina**: el
  frontend solo habla con `/api/arrendatarios/*` (JWT); ninguna key de Supabase
  llega al navegador.
- Toda escritura se audita server-side (`comoActor` + triggers de BD) y, en crear/
  eliminar plan y aplicar pago, se registra además en `actividad`.

## Notas del plan, Historial y avisos de MontseAI (v2.77.0 / v2.78.0, 2026-10-07)

Cada plan de renta (`arrePdp`) tiene su propio **panel de notas**, a la derecha de la corrida, a la misma altura. Es el componente
compartido `PanelNotas` (módulo `notas`, ver `modulos/notas.md`) con `modulo=arrendatarios · pantalla=planes-renta ·
entidadTipo=arrePdp · entidadId=idArrePdp`. Tiene **dos pestañas**:

- **Notas** — solo lo que escriben las **personas**. Ve y escribe quien tenga la **clave 20**; soporte siempre. Cada quien borra
  solo las propias y solo **el mismo día** (hora de México); el texto queda en `auditoria`. Una renovación nace con el chat vacío
  (es otro plan).
- **Historial** (v2.78.0) — **solo lectura**, todo lo automático: avisos de **MontseAI** + eventos del plan (creado, activado/
  desactivado, contrato firmado, cancelación, nave liberada, INPC aplicado/revertido, pagos aplicados/desaplicados con monto,
  parcialidad, motivo y quién). Lo ve quien tenga la clave 20. Detalle de fuentes y regla anti-duplicado en `modulos/notas.md`.
- Colapsado por defecto (recuerda si lo abriste). Sondeo de 60 s solo con el panel abierto.
- **MontseAI** usa plantillas fijas (sin modelo de IA ni créditos) y firma como MontseAI «por <persona>»: **cancelación
  anticipada**, **INPC aplicado/revertido**, **contrato firmado**, **nave liberada** y **cambios manuales** (doble clic en la
  partida; Configuración: agregar/quitar concepto, activar/desactivar). Los cambios manuales de la misma persona con menos de
  10 min entre sí se agrupan en **un aviso desplegable**. No avisa la renovación ni eliminar un plan en diseño. Es *best-effort*:
  el aviso se escribe **después** del cambio; si falla, el cambio queda y el error va al log.
- **Efecto lateral corregido (v2.77.0):** las RPC `arrepdpdetalle_actualizar_campo_manual` y `arrepdp_agregar_concepto_financiado`
  rechazan con `{exito:false}` sin lanzar error; antes la pantalla mostraba éxito. Ahora `exigirExitoRpc` muestra el motivo.

## Moneda por concepto, renovación programada y reportes por moneda (v2.79.0, 2026-10-13)

**Contexto (ticket de soporte `ecb0f0bf`, BOLLHOFF · Actitek 09).** Dos planes de renta heredados de la migración traían la
moneda guardada como el **texto `'null'`** (no un NULL real). El modal «Renovar» precargaba ese valor, el combo *mostraba* MXN pero
el formulario enviaba `moneda: "null"` y el servidor respondía 400 «Datos de entrada inválidos» (solo MXN/USD son válidos). Se
corrigió en dos frentes: el servidor precarga `MXN` cuando la moneda no es USD (`precargaRenovacion`) y los dos planes se pasaron a MXN.

**Regla de fondo.** La moneda vive en **dos niveles**: `arrePdp."Moneda"` (encabezado del plan; es la que usa «Renovar» y la que
hereda la corrida nueva) y `arrePdpDetalle.moneda` (**por partida/concepto**). Un plan puede **mezclar** monedas (caso real: Fort
Wayne Wire Die, plan en USD con el concepto «Mtto BQ» en MXN). **Moneda efectiva de una partida** = la suya si es `MXN`/`USD`; si
está vacía (`''`) o es `'null'` → la del plan. Hay datos heredados con moneda vacía/`'null'` en ~19 contratos vigentes y en
planes vencidos: la app los lee como la moneda del plan y se corrigen con la columna nueva (abajo). En `movbancarios.moneda` hay
~935 depósitos con el typo `'MNX'` (= MXN): el código lo trata como MXN.

### Columna «Moneda» editable en la corrida (Planes de Renta → partida desplegada)
- En el detalle de una partida hay una columna **Moneda** (entre Monto y Cortesía). **Doble clic** abre un selector MXN/USD
  (misma mecánica que `$ × m²`, INPC, etc.). Una celda sin moneda válida se ve **«Sin moneda»** (ámbar punteado).
- **Alcance:** el cambio se aplica al **concepto** elegido **desde el año de esa partida hacia abajo** (`anio >= X`), igual que
  las demás columnas. Antes de aplicar, la pantalla hace una **simulación** y muestra «Aplica desde el año N hacia abajo: M
  partidas. Ninguna tiene pagos aplicados» con **Cancelar / Aplicar cambio**.
- **Bloqueo por pagos (decisión de Jereff):** si **alguna** partida del alcance ya tiene **pago aplicado** (`fecPago`, `uidPago`
  o `cantidadAplicada > 0`) **no se cambia nada** y sale el aviso rojo «No se puede cambiar la moneda de «<concepto>» — La
  partida N ya tiene un pago aplicado…». Para corregir esos casos: desaplicar el pago desde Cobranza o pedir apoyo a soporte.
  Caso conocido: **Farmer Parts (Acupark II, naves 31 y 32), partida 12** pagada el 03/06/2026 con moneda vacía; la app la lee
  como MXN (plan MXN y depósito MXN), no afecta montos.
- **Quién/cuándo:** permiso **20** (igual que las demás ediciones de la corrida), solo planes **vigentes** (`arrePdpVigente <> 'No'`).
  Solo `MXN`/`USD` (EUR no existe en la app). Deja **aviso de MontseAI** en el Historial del plan («Moneda (desde el año N): MXN → USD»).
- **Implementación:** RPC `v2_arrepdpdetalle_cambiar_moneda(p_id_arre_pdp, p_anio_desde, p_concepto, p_moneda, p_simular)` (sin
  SECURITY DEFINER, solo `service_role`; bloquea las filas del alcance con `FOR UPDATE` para que `aplicar_pago_arrendatario` no se
  cuele). Endpoint `PATCH /arrendatarios/planes/:idArrePdp/detalle/moneda` (`planes-arre.service.ts → cambiarMoneda`). El
  `concepto` se compara **exacto** (hay conceptos con espacios, p. ej. `'📌 KVAS '`). **No toca** `arrePdp."Moneda"`.
- **Decisión de diseño:** el `CHECK` en BD que impida valores distintos de MXN/USD **no se creó**: hoy hay ~4,700 partidas con moneda
  vacía/`'null'` que lo harían fallar; las corrige Arrendatarios con esta columna (no se sabe sin el contrato si son MXN o USD).

### Renovación programada (ya no desaparece)
Al registrar una renovación con la nave aún en un plan vigente, el plan nuevo queda **programado** (`pdpActivo=false`; inicia el día
siguiente al fin del vigente). Antes la pantalla lo ocultaba (lo trataba como plan «en diseño») y desaparecía también el botón
Renovar. Ahora: chip **«Renovación programada»**, aviso azul «Renovación registrada: inicia el … Se activa sola cuando venza el
plan vigente», y el recuadro grande dice **PROGRAMADA · Inicia el …**. Se puede abrir y consultar (y editar, es vigente).
**Activación automática:** el cron `v2-arrepdp-activar-renovaciones` (diario 02:00 **UTC**, ≈ 20:00 hora de México del día anterior)
apunta la nave a la renovación cuando el plan vigente pasa a `No` (el cron de vigencia corre a las 01:00 UTC); el de desvinculación
(07:30 UTC) ya no la toca. Condición: la renovación debe tener `arrePdpVigente <> 'No'` e iniciar después del fin del plan vigente.
**Regla al renovar:** la **moneda elegida en el modal** aplica a **todo** el plan nuevo (no se conservan monedas por concepto).

### Reportes y avisos agrupados por moneda (nunca se suman monedas distintas)
- **Estado de cuenta** (pantalla, PDF y CSV): si el plan **mezcla** monedas sale **un renglón por moneda** en cada mes (el segundo
  se marca «↳»), columna **Moneda**, **totales por moneda** y el encabezado dice «USD + MXN». Si el plan tiene una sola moneda se ve
  como siempre. (`reportes-arre.service.ts → estadoCuentaCorrida` devuelve `monedas[]` y `moneda` por renglón.)
- **Incrementos INPC** (vista previa, informe, bitácora, aviso de MontseAI y **correo** a responsables): un plan mixto muestra el monto
  mensual **por moneda** (`montos[]`); el correo trae una fila por moneda. Los planes de una sola moneda no cambian.
- **Historial del plan:** un pago que cubre partidas en dos monedas se muestra «$a MXN + $b USD».
- **Cobranza (dashboard)** ya agrupaba por la moneda de cada partida (`pagos_arrendatarios`, `COALESCE(NULLIF(NULLIF(moneda,''),'null'),'MXN')`).

### Aplicar pago valida la moneda
`CobranzaService.aplicarPago` **rechaza** el pago si la moneda del depósito (`movbancarios.moneda`; `MNX` = MXN) no coincide con la
moneda efectiva de las partidas: «El depósito es USD y la partida «Renta» está en MXN: no se puede aplicar sin tipo de cambio».
Los 136 pagos históricos no mezclaban monedas, así que no bloquea nada que antes se hiciera.
**La moneda es obligatoria y nunca se omite en silencio:** si el depósito no trae moneda válida («El depósito no tiene una moneda válida…» →
corregir el movimiento bancario) o una partida y su plan no la tienen («La partida «X» no tiene moneda válida ni su plan tampoco…» →
definirla en Planes de Renta → columna Moneda), el pago se rechaza explicando la causa.

## Tarjetas del sidebar de Gestión de Pagos (v2.80.0, 2026-10-14)

Pantalla Arrendatarios · Gestión de Pagos (clave 10), columna derecha, de arriba abajo:

| Tarjeta | Qué lista | Fuente |
|---|---|---|
| **Sin contrato firmado** (índigo) | Planes **vigentes** (`vigente=true`, `arrePdpVigente≠'No'`) con `contratoFirmado=false`, con vínculo a la nave activo (`arrenPropiedades.status=true`); sin arrendatarios de prueba ni parques Tickets | `GET /arrendatarios/cobranza/contratos-sin-firma` → `CobranzaService.contratosSinFirma()` (consultas por lote, sin RPC nueva) |
| **Sin renovación** (rojo) | Último contrato vencido de cada nave aún vinculada | RPC `contratos_vencidos_sin_renovacion` |
| **1 mes / 3 meses / 6 meses** | Contratos por vencer, en rangos **que no se traslapan**: 1 mes = vence en el próximo mes; 3 meses = entre 1 y 3 meses; 6 meses = entre 3 y 6 meses | RPC `contratos_por_vencer` (una fila por nave, el vigente de mayor `fecFin`) |

- La tarjeta de **2 meses se eliminó** (petición de Arrendatarios, 2026-10-14): ahora son 1, 3 y 6.
- «Sin contrato firmado» refleja el mismo `contratoFirmado` que se marca en la ficha del plan (v2.74.0): al marcarlo, el contrato sale de la tarjeta (la lista se refresca en ≤5 min por caché).
- Hoy hay **100** contratos vigentes sin firma. Es un conteo de **planes**: una nave con dos planes vigentes aparece dos veces (ver abajo).
- ⚠️ **Naves con 2 planes vigentes activos** (hallazgo 2026-10-14, incrementos INPC de octubre): 09, 12, 43, 44, 79, 80, 86 y 111. En KMEX nave 111 los dos planes recibieron su incremento y el correo trae dos renglones por la misma nave; **no es un fallo del incremento**, es el dato. Decide Arrendatarios si son contratos distintos o un duplicado (uno suele tener id sin prefijo `PDP_`).

## Traspaso de depósito de garantía (v2.81.0, 2026-11-11)

> Paquete de diseño completo: `docs/traspaso-deposito/` (00 brief → 07 verificación adversarial, `mockup.html`). Migración:
> `base-conocimiento/migraciones/2026-10-21-traspaso-deposito.sql` (aplicada en producción el 2026-10-21).

**Qué resuelve.** Al renovar un contrato el sistema crea un depósito de garantía **nuevo y completo** que queda «por cobrar», aunque el
inquilino ya tiene uno en poder de SPH. El **traspaso** mueve, en papel, el depósito ya recibido de contratos anteriores al contrato nuevo;
solo se cobra en efectivo la diferencia (el **complemento**). Caso real (Deumex): depósito nuevo $500,645.02 − traspaso $474,005.91 (dos
naves de $237,002.955) = **$26,639.11** por cobrar. **No entra dinero al banco**: por eso no es un pago ni toca `movbancarios`.

> ⚠️ **Dos «depósitos» distintos.** *Depósito de garantía* = la partida `numPartida = 0`, concepto «Deposito Garantia» de cada plan (el monto
> vive en `pm2`; `cantidad` es una columna **generada** `pm2 × constM2`). *Depósito bancario* = fila de `movbancarios` (dinero que entró); es el
> «saldo del depósito» de la pantalla Aplicar pago. No mezclarlos.

**Cómo se usa.**
- **Renovar** (claves 23 **y** 25): el modal trae la sección «Traspasar depósito de contratos anteriores». Se **eligen contratos** (nunca se
  teclean montos): el sistema traspasa el disponible completo de cada uno. Pide nota (≥10 caracteres), fecha (no futura) y la casilla
  «Confirmo que el depósito del contrato anterior fue recibido». Si el traspaso falla, el plan **queda creado** y el modal ofrece «Reintentar»
  (misma clave; no recrea el plan).
- **Botón «⇄ Traspasar depósito»** (clave 25) junto a Renovar: para contratos ya renovados; solo si el plan tiene depósito por cobrar sin pagar.
- **Revertir** (clave 25, motivo ≥5 caracteres): desde la franja del plan.
- **Franja «Depósito de garantía»** sobre la corrida: solo aparece si el plan tiene traspasos aplicados (contractual · traspasado · por cobrar).
  El Historial del plan registra `traspaso_deposito` y `traspaso_revertido`. El estado de cuenta muestra el origen como «Traspasado» (no suma al
  pendiente) y la cabecera suma «Traspasado» y «Depósito por cobrar».
- **Aplicar pago / cobranza**: los depósitos ya traspasados **dejan de aparecer** «por cobrar»; la partida del destino muestra solo el complemento.

**Reglas.**
- **Candidatos** a origen: mismo arrendador y misma moneda efectiva; contratos ya terminados antes del inicio del destino; de la **misma nave** solo
  el **más reciente** (los anteriores salen bloqueados «Ya incluido en el contrato siguiente de esta nave»); de **naves hermanas**, solo los que
  vencen el día anterior al inicio del destino.
- **Disponible** de un plan = `cantidad de su partida + Σ traspasos recibidos − Σ traspasos emitidos` (soporta cadenas 2023→2025→2026).
  Σ lo traspasado ≤ depósito del destino (sin devolución de excedente en esta versión).
- El **origen no se modifica** en `arrePdpDetalle`; el **destino** baja su `pm2` en lo traspasado y, si queda en 0, se marca pagado por traspaso
  (`fecPago`, sin `arre_pagos`). `arrePdp.deposito` (el total del contrato) no cambia.
- **Reversa aditiva** (`pm2 += monto`), en orden inverso; se bloquea si el destino ya emitió otro traspaso o si tiene un pago aplicado (primero
  *Desaplicar pago*).
- **Motivos de bloqueo** (`detalles.bloq`): `MONEDA_DISTINTA`, `DEPOSITO_EN_CERO`, `YA_TRASPASADO`, `DEPOSITO_NO_ESTANDAR`, `DEPOSITO_AMBIGUO`,
  `INCLUIDO_EN_SIGUIENTE`, `SUCESOR_SIN_DEPOSITO`.
- **Guardas** en flujos existentes, solo si hay traspaso aplicado: eliminar plan (cualquier fila, aplicada o revertida) → `PLAN_CON_TRASPASOS`;
  cambiar moneda → `TRASPASO_APLICADO`; editar o eliminar el concepto de depósito; **Desaplicar pago** del depósito de un origen ya traspasado → 409.
- Decisiones de Jereff (2026-10-20): sin segundo aprobador en esta versión (controles: nota, orígenes acotados, doble permiso, auditoría);
  Aplicar pago se endurece; `RenovarPlanModal` conserva su contenedor y aspecto.

**Técnico.**
- **Tabla** `arre_traspasos_deposito` (una fila por par origen→destino; nunca se borra, la reversa cambia `estado`): `idArrePdpOrigen/Destino`,
  `idDetOrigen/Destino`, `monto numeric(15,8)`, `pm2Antes` (solo auditoría), `marcoPagada`, `fecTraspaso`, `nota`, `claveIdempotencia`, `uid`
  (actor = `auth.uid()`), reversión. RLS activa **sin políticas** y `REVOKE` a anon/authenticated (solo `service_role`); `trg_auditoria`; FKs
  `ON DELETE RESTRICT`.
- **4 funciones** (`SECURITY INVOKER`, `search_path` fijo, `lock_timeout 3s`, solo `service_role`): `arre_traspaso_candidatos` (solo lectura, fuente única de
  las reglas), `arre_traspasar_deposito`, `arre_revertir_traspaso`, **`arre_aplicar_pago_atomico`** (Aplicar pago ahora hace **una** llamada atómica: bloquea
  partidas y movimiento, verifica los montos leídos y escribe `arre_pagos`; si algo cambió → 409 `PARTIDA_CAMBIO`). Todas devuelven JSON `{exito, codigo, mensaje, detalles}`.
- **API** (`apps/api/src/modules/arrendatarios/`): `traspasos-deposito.service.ts` (nuevo), rutas `GET planes/:id/deposito` (20), `GET planes/:id/traspaso-origenes` (25),
  `GET planes/:id/renovacion-traspaso-origenes` (23+25), `POST planes/:id/traspasos` (25), `POST traspasos/:id/revertir` (25), `POST planes/:id/renovar` (con `traspaso?`).
  Los errores llevan `codigo` en el cuerpo (el filtro global lo propaga); nunca se reenvía el mensaje de la RPC. `common/auth/exigir-permiso.ts` es ahora la única
  implementación de la regla de permisos (`PermisoGuard` delega en ella).
- **Web**: `TraspasoDepositoForm`, `TraspasarDepositoModal`, `ResumenDeposito`, `traspaso-deposito.util.ts`; cambios en `RenovarPlanModal`, `ArrendatariosPage`,
  `AplicarPagoModal` (etiqueta «complemento»), `ReportesArrePage`, `PanelNotas`/`notas.api`.
- **Datos al 2026-10-20**: 234 partidas de depósito (una por plan), 145 con monto y **ninguna marcada como pagada** en la plataforma (los depósitos se cobraban fuera).

## Ajustes de seguridad y calidad (v2.81.1, 2026-11-11)

- **Editar la corrida exige la clave 25** (antes bastaba la 20, «ver»): `PATCH planes/:id/detalle` (precio, const m², INPC, depósito) y `PATCH planes/:id/detalle/moneda`.
  En pantalla, sin la 25 el doble clic de edición y el selector de moneda no se ofrecen (dice «Sin permiso para editar»; «Plan no editable» solo si el plan está vencido).
- **Conceptos base protegidos también en el servidor**: Renta, Administración, Mantenimiento, Vigilancia, Deposito Garantia y sus «(Cortesía)» no se pueden
  eliminar (400 `CONCEPTO_BASE_PROTEGIDO`) ni usar como nombre de un cargo libre (400 `CONCEPTO_RESERVADO`). La comparación ignora acentos y mayúsculas, igual en web
  (`conceptos-base.ts`) y API (`esConceptoBase` en `deposito.util.ts`).
- **Fechas del módulo con ceros** (`05/03/2026`; con hora `dd/mm/aaaa HH:mm`): `fechaCorta()` lee el texto sin convertir zona horaria (la hora, si se pide, sale tal como viene).
- **Renovar** usa el modal compartido (`components/ui/Modal`): no se puede cerrar mientras guarda; el botón de registrar está en el pie.
- **Pruebas del API con Jest** (`pnpm --filter @erp/api test`, `apps/api/jest.config.cjs`; los specs de `modules/cxp/` corren aparte con `node --test`).
- `fallaBd(logger, contexto, error, codigo?)` acepta un código opcional que viaja en el cuerpo del error.

## Cargos dentro del plazo del contrato (v2.84.1, 2026-11-24)

**Caso N22 (2026-11-09):** un plan de **3 meses** recibió «RENTA TERRENO» ($10,510.65) en los **meses 4, 5 y 6**
(feb–abr 2027, después del fin del contrato). Causa en dos capas:

1. **Formulario «Cargos»** (`PlanPagoForm.tsx`, `CargosForm`): «Mes inicio» arrancaba fijo en **4**. El selector
   solo ofrece 1..plazo, así que en un plan de 3 meses se **veía «1»** pero el estado seguía en 4 y eso se enviaba.
   La usuaria capturó periodo 3 → partidas 4, 5 y 6 (la nota del plan lo confirma: «monto 10,510.65 a 3 mes(es)»).
2. **Sin candado atrás**: el Zod solo pedía `mesInicio ≥ 0` y la RPC `arrepdp_agregar_concepto_financiado` validaba
   `p_mes_inicio` entre 1 y 12, **nunca contra el plazo** ni el último mes del cargo. Un segundo plan (36 meses, cargo
   desde el mes 2 × 36) tenía la partida 37 por la misma razón.

**Regla desde v2.84.1 — un cargo cabe en el contrato:** `mesInicio ≥ 1` y `mesInicio + periodo − 1 ≤ plazo`, en las tres capas:
- **Web:** mes inicio arranca en 1; «Periodo» solo ofrece hasta `plazo − mesInicio + 1` y se recorta al cambiar el mes;
  antes de enviar avisa «El cargo se saldría del contrato: el plan dura N meses».
- **API** (`PlanesArreService.agregarConcepto`): lee el plazo real del plan y responde **400** «El cargo se saldría del
  contrato: el plan dura N meses y el cargo abarcaría del mes A al B»; Zod exige `mesInicio ≥ 1`.
- **BD** (migración `2026-11-09-arrepdp-concepto-financiado-dentro-del-plazo.sql`, aplicada en producción el
  2026-11-09): la RPC devuelve `{exito:false, codigo:'FUERA_DEL_PLAZO'}` sin insertar nada. Probado: inicio 4 × 1 e
  inicio 2 × 3 en el plan de 3 meses → rechazados, conteo de partidas sin cambio.

**Decisiones de Jereff (2026-11-24):** las partidas 4–6 de N22 las borró él; la partida 37 del plan de 36 meses
(`PDP_261013234632_b2b33c99`, «Renta de infraestructura eléctrica», $600, 01/08/2029, sin pago) **se queda** (descartado).
La RPC **conserva el tope «mes de inicio ≤ 12»** (descartado quitarlo): un cargo que empiece en el mes 13 o después se
rechaza con «El mes de inicio debe estar entre 1 y 12» aunque el plan dure 36 meses.

## Traspaso de depósito — migración #2: candado en la BD, un solo uidPago y asistente de soporte (v2.86.0, 2026-11-26)

> Migración `base-conocimiento/migraciones/2026-11-24-traspaso-deposito-2.sql`, **aplicada en producción el 2026-11-26** con autorización de
> Jereff del SQL exacto (sha256 `a672a090…`). Probada antes en un Postgres desechable (Docker) y revisada por un validador Opus adversarial
> (todos sus hallazgos corregidos). Cierra los pendientes 6, 10 y 11 del traspaso. **No toca datos** (0 traspasos al aplicarla) ni la tabla.

- **Candado en la BD (D13, sin ventana de carrera).** Trigger `trg_arre_guardia_deposito` sobre `arrePdpDetalle` (función
  `arre_guardia_deposito_traspasado`, `SECURITY DEFINER`, `search_path` fijo, sin EXECUTE para anon/authenticated). Con un traspaso **aplicado**:
  no se puede cambiar `pm2`/`constM2`/`moneda`/`status`/`concepto`/`numPartida`/`idArrePdp` ni **borrar** la partida de depósito (`numPartida = 0`)
  de un **origen o destino**; y tampoco cambiar el **pago** (`fecPago`/`uidPago`/`cantidadAplicada`) del depósito de un **origen** ya traspasado
  (desaplicarlo lo dejaría «sin pagar» y el destino con crédito sin respaldo). El **destino sí** puede pagar su complemento y desaplicarlo.
  Error de BD: SQLSTATE `SPH02`, mensaje `TRASPASO_APLICADO`; la API lo convierte en **409** con `codigo: TRASPASO_APLICADO`
  (`TraspasosDepositoService.convertirChoqueBd`, usado en editar campo, cambiar moneda, eliminar concepto y en los RPC). Es la red de seguridad
  de la BD: las guardas de la API (v2.81.0) siguen y dan el mensaje amable antes.
- **Cómo se salta el candado (solo traspasar/revertir).** Las dos funciones encienden `sph.traspaso_fn` con `set_config('…','on',true)` justo
  antes de escribir y lo **apagan** antes de devolver (la variable no queda encendida para el resto de la transacción). ⚠️ Gotcha de Supabase: la
  cláusula `SET sph.traspaso_fn = 'on'` a nivel de función da `42501 permission denied to set parameter` — hay que usar `set_config` dentro del cuerpo.
  Consecuencia: **editar a mano `pm2` de una partida con traspaso aplicado ya no se puede**, ni por SQL; hay que revertir el traspaso.
- **`ACTOR_INVALIDO` (409).** Si quien traspasa/revierte tiene sesión pero **no ficha en `catUsers`** (p. ej. una cuenta recién creada sin alta),
  la función lo dice («Tu cuenta no tiene ficha de usuario en el sistema: pide que te den de alta») en vez de fallar con un error interno de FK.
- **Idempotencia más precisa.** Solo cuentan los traspasos **aplicados**. Si la misma clave ya tiene alguna fila **revertida** → **`CLAVE_REVERTIDA`**
  (409): «Este envío ya se había registrado y fue revertido. Cierra el formulario y ábrelo de nuevo». Antes, tras revertir, un reintento con la
  misma clave podía responder un «ya aplicado» parcial o chocar con la restricción única.
- **Un solo `uidPago` (pendiente 11).** `arre_aplicar_pago_atomico` escribe el **mismo** `p_uid_pago` en la partida (`arrePdpDetalle.uidPago`) y
  en las filas de `arre_pagos`, así se pueden cruzar las dos tablas. Los pagos **anteriores** a esta migración no se reescriben.
  `desaplicarPago` sigue buscando por `arre_pagos.uidPago` (sin cambio).
- **Asistente de soporte (pendiente 10).** `GRANT SELECT` de `arre_traspasos_deposito` al rol `v2_agente_ro` (solo lectura; sin insert/update) y la
  tabla entra a la lista blanca de **Arrendatarios** en `consultas.service.ts` (`MODULOS_DATOS`): la ve quien tenga **cualquier** clave de
  Arrendatarios (10, 20–25, 30) o soporte, no un permiso aparte (riesgo B5 aceptado). El prompt del asistente explica la tabla: el `pm2` del destino
  **baja** con cada traspaso, hay que usar solo `estado = 'aplicado'` y `pm2Antes` es la foto previa. Spec nuevo `consultas.service.spec.ts` (6 pruebas).
- **Verificado en producción tras aplicar:** `md5(prosrc)` de `arre_traspasar_deposito` `9816d370…`, `arre_revertir_traspaso` `82334a63…`,
  `arre_aplicar_pago_atomico` `000ea034…` y `arre_guardia_deposito_traspasado` `0661a496…` **idénticos al laboratorio**; EXECUTE solo `service_role`;
  trigger habilitado; `v2_agente_ro` con `select` y sin `insert`; `anon`/`authenticated` sin acceso a la tabla; 0 traspasos.
- **Orden de despliegue:** la migración va **antes** del push (ya está). El código compatible (409 `TRASPASO_APLICADO`, `ACTOR_INVALIDO`,
  `CLAVE_REVERTIDA`, asistente) sale con el push.
- **Rareza del centavo del pendiente 6: descartada por Jereff (2026-11-25).** La función conserva el margen de 0.01 de `MONTO_INSUFICIENTE` tal cual.

## Reporte «Traspasos de depósito» (v2.87.0, 2026-11-26)

> Diseño: `docs/traspaso-deposito/08-reporte-traspasos.md` + mockup `reporte-traspasos.skydraw.json` (aprobados por Jereff el 2026-11-26). Es el **control
> compensatorio** del traspaso (sin segundo aprobador): un solo lugar para ver **todos** los traspasos y bajarlos a Excel/PDF. **Solo lectura**: sin migración
> ni tablas nuevas.

- **Dónde:** *Arrendatarios › Reportes*, 4.ª pestaña **«Traspasos de depósito»** (junto a Vencimientos, Estado de Cuenta y Cancelaciones Anticipadas).
- **Qué muestra:** una fila por traspaso (por contrato de origen → destino): fecha, arrendatario, contrato origen y destino (nave · parque · vigencia),
  monto + divisa, «¿dejó el depósito nuevo en 0?», estado (Aplicado/Revertido), nota, quién lo registró (+ fecha y hora) y, si se revirtió, quién, cuándo y el motivo.
  Tarjetas arriba (respetan los filtros): traspasos aplicados · revertidos · **monto traspasado por divisa** (MXN y USD por separado; cuenta solo los **aplicados**).
- **Filtros y orden:** por columna estilo Excel (componente compartido), buscador general (arrendatario, nave/parque de origen y destino, nota) y orden por columna.
  El filtro de «Monto traspasado» es por **divisa**; el de contratos, por «Nave · Parque».
- **Permisos (decisión de Jereff, 2026-11-25 «A y B»):** **ver** el reporte = clave **20**; **exportar** Excel/PDF = clave **20 o 25** (cualquiera de las dos).
  **No hay clave nueva.** *Excepción acordada con Jereff (2026-11-25):* la regla global pide un permiso propio `<módulo>.exportar`; para este reporte se usan las claves existentes 20/25.
  Quien solo tiene la 25 no ve la pestaña pero la API sí le deja exportar (los botones se ocultan sin ninguna de las dos).
- **Exportación (la arma el servidor):** el navegador manda solo el **estado de filtros** (`formato`, `filtros`, `q`, `orden`); el servidor vuelve a consultar, aplica los mismos
  filtros y genera el archivo (`traspasos-deposito_AAAA-MM-DD.xlsx|pdf`), que **imprime los filtros activos** y los totales por divisa. Excel (`exceljs`): 16 columnas con importes
  numéricos y autofiltro; PDF (`jspdf` + `jspdf-autotable`, A4 horizontal, 10 columnas como la pantalla, con número de página). Tope de **5,000 filas** en Excel y de **1,000 en PDF** (armar el PDF bloquea el servidor: medido, 5,000 filas = 3.9 s; con más se responde 400 con mensaje claro y se sugiere Excel o acotar con filtros).
- **Rastro:** cada exportación escribe una fila en la bitácora de actividad (`actividad`, `nomwidget = 'ExportarReporteTraspasos'`): quién, cuándo, formato, nº de filas y filtros.
  Si ese registro falla, la descarga no se corta (queda en el log del servidor).
- **Técnico:** API `reporte-traspasos.service.ts` (`listar()`, `exportar()`), `reporte-traspasos.filtros.ts` (`aplicarFiltros` pura + Zod), `reporte-traspasos.export.ts`; rutas
  `GET /arrendatarios/reportes/traspasos-deposito` (`@RequierePermiso(20)`) y `GET …/exportar` (`@RequierePermiso(20, 25)`). Consultas por lote (sin N+1). Web: `TraspasosDepositoReporteTab.tsx`,
  `traspasos-reporte.util.ts` (filtros/orden/totales; la **paridad** con el servidor se prueba con Jest desde el API), `components/ui/Cargando.tsx` (indicador animado), `api.getBlob` (descarga autenticada).
- **Límite conocido:** los filtros viajan en la URL como JSON; con selecciones enormes un proxy con límite de ~8 KB podría rechazar la petición (uso normal: no pasa).

## Devolución de excedente del traspaso — DESCARTADA (Jereff, 2026-11-26)

Si los depósitos de los contratos anteriores suman **más** que el depósito del contrato nuevo, el traspaso **se bloquea** (`EXCEDE_DESTINO`, «Lo traspasable supera el depósito destino») y el sobrante
se resuelve **fuera de la plataforma**; el sistema no registra «excedentes por devolver». Jereff descartó construirlo porque **no ha pasado** renovar con un depósito menor (el depósito sube o se queda igual).
Diseño, mockup de 8 marcos y SQL probado quedan **archivados** en `docs/traspaso-excedente/` (marcado DESCARTADO) por si el caso aparece. El caso normal es el de siempre: contrato vencido de $100,000 → renovación de $125,000
= se traspasan los $100,000 y se cobran $25,000. También es normal el traspaso entre **naves hermanas** del mismo arrendatario (contrato que termina el día anterior), pensado para casos como Deumex.

## Para el agente de soporte
- **"Me dice que lo traspasable supera el depósito del contrato nuevo" / "EXCEDE_DESTINO"** → los depósitos elegidos suman más que el depósito nuevo: el sistema no devuelve excedentes; quita un contrato de la lista o ajusta el depósito del plan nuevo, y la devolución de lo que sobra se hace fuera de la plataforma.
- **"No veo la pestaña Traspasos de depósito"** → requiere la clave **20** de Arrendatarios (igual que las otras pestañas de Reportes).
- **"No me deja exportar el reporte de traspasos"** → la exportación pide la clave **20 o 25**; sin ninguna de las dos los botones «Excel»/«PDF» no aparecen. Si pasa de 1,000 filas en PDF (o de 5,000 en Excel), filtra primero o usa Excel.
- **"¿Quién hizo este traspaso / quién lo revirtió?"** → en el reporte «Traspasos de depósito» (columnas «Registrado por» y «Revertido por», con fecha, hora y motivo).
- **"Me dice «Este depósito participa en un traspaso aplicado»" / "no me deja editar o borrar el depósito"** → el contrato está en un traspaso aplicado:
  la partida de depósito ya no se puede cambiar ni su pago tocarse. Quien tenga la clave 25 debe **revertir el traspaso** (franja «Depósito de garantía»,
  con motivo) y luego editar.
- **"Tu cuenta no tiene ficha de usuario en el sistema"** al traspasar o revertir → `ACTOR_INVALIDO`: la cuenta no está dada de alta en `catUsers`;
  que Jereff la dé de alta (no es un fallo del traspaso).
- **"Este envío ya se había registrado y fue revertido"** → `CLAVE_REVERTIDA`: cerrar el formulario y abrirlo de nuevo para registrar otro traspaso.
- **"¿Cuánto se traspasó al contrato X?"** → consulta `arre_traspasos_deposito` (solo filas `estado = 'aplicado'`; las revertidas son historia).
- **"En el dashboard no veo la tarjeta de 2 meses"** → se quitó en v2.80.0; las tarjetas son 1, 3 y 6 meses (rangos sin traslape).
- **"Un contrato no sale en Sin contrato firmado"** → la tarjeta solo lista planes vigentes con `contratoFirmado=false` y vínculo activo; si ya se marcó firmado, está vencido, desvinculado o es de prueba/Tickets, no aparece.
- **"La misma nave sale dos veces en el correo de incrementos o en Sin contrato firmado"** → la nave tiene 2 planes vigentes activos; revisar en Planes de Renta cuál es el real.

- **"Me dice «Datos de entrada inválidos» al renovar"** → casi siempre la **moneda del plan está en `'null'`** (texto) en vez de MXN/USD
  (arrePdp.Moneda). Desde v2.79.0 el modal ya precarga MXN; si aun así falla, revisa `arrePdp."Moneda"` y la moneda de las partidas.
- **"Ya renové y no aparece la renovación"** → está en la lista **Planes de esta propiedad** como chip **«Renovación programada»**
  (v2.79.0; antes se ocultaba). Se activa sola cuando vence el plan vigente (cron 02:00 UTC). Si no aparece: ¿la renovación existe en
  `arrePdp` (misma `idNavArrend`, `fecInicio` > `fecFin` del vigente, `arrePdpVigente <> 'No'`)?
- **"No me aparece el botón «Renovar» en una nave que está por vencer"** → casi siempre es **por diseño: la renovación ya está registrada**.
  `ArrendatariosPage.tsx` (`planRenovable`) oculta el botón cuando algún plan de la misma nave **inicia después del fin** del plan por
  vencer (un plan no se renueva dos veces). Verifica con `arrePdp` (misma `idNavArrend`): si hay un plan con `fecInicio` = `fecFin` del
  vigente + 1 día, ahí está la renovación; `uid` es quien la creó y `fc` cuándo (UTC; el correo del `uid` está en `auth.users`). Se ve
  en la lista como chip «Renovación programada». Solo si **no** hay renovación, entonces falta el permiso **23** (Renovar) del usuario,
  o el plan no está a ≤3 meses de vencer. Caso real (2026-11-24): Actitek naves 12 y 13 (arrendatario DEUMEX TRADING) — ambas ya
  renovadas del 17/10/2026 al 16/10/2027 por lcornejo@gruposph.mx (nave 12 el 05/10/2026, nave 13 el 19/10/2026); en la nave 13 la
  renovación se hizo después de la primera revisión, por eso al inicio parecía un problema de permisos.
- **"¿Cómo cambio la moneda de un concepto?" / "Sin moneda"** → Planes de Renta → partida desplegada → **doble clic en la columna
  Moneda** (permiso 20, plan vigente). Aplica desde ese año hacia abajo. **"No se puede cambiar la moneda"** → hay un pago aplicado
  en el alcance: desaplicar el pago o pedir apoyo a soporte. No se decide por el usuario si es MXN o USD: lo confirma Arrendatarios
  con el contrato.
- **"El depósito no tiene una moneda válida" / "La partida no tiene moneda válida ni su plan tampoco"** al aplicar un pago → la moneda es
  obligatoria en el depósito y en la partida/plan; el mensaje dice cuál falta y dónde corregirla.
- **"El depósito es USD y la partida está en MXN"** al aplicar un pago → la moneda del depósito y la de las partidas debe coincidir
  (no hay tipo de cambio). Verifica la moneda de las partidas (columna Moneda) y la del depósito.
- **"El estado de cuenta muestra dos renglones por mes"** → el plan **mezcla monedas** (ej. renta en USD y un cargo en MXN): un renglón
  por moneda y totales por moneda; es lo esperado.

- **"¿Quién cambió esto del plan?" / "¿Qué pasó con este plan?"** → mira el **panel «Notas del plan» → pestaña Historial** (derecha de la corrida):
  MontseAI registra cancelación, INPC aplicado/revertido, contrato firmado, nave liberada y los cambios manuales (con valor
  anterior → nuevo y quién). Si la persona **no ve el panel** → le falta la clave 20. Si **no puede borrar una nota** → solo se
  borran las propias y el mismo día; los avisos de MontseAI no se borran. Detalle en `modulos/notas.md`.
- "No puedo editar la renta" → el plan probablemente está en **vigencia `No`**
  (vencido) o **no está activo**; solo los planes vigentes y activos permiten editar
  partidas.
- **Plan de renta "huérfano"** (la nave sale "(con plan)" pero al abrirla "El plan no tiene parcialidades" /
  total $0, o **no deja Liberar/Desvincular la nave**) → mismo patrón que en Ventas pero en la cadena de
  renta: `arrenPropiedades.idArrePdp → arrePdp (maestro) → arrePdpDetalle (corrida)`. El sistema marca
  "(con plan)" por la bandera `tienePdp`/`idArrePdp` **sin validar** que el maestro `arrePdp` exista ni que
  haya corrida `arrePdpDetalle`; un `idArrePdp` puede quedar **colgante**. **Deducción** (`consultar_datos`):
  ¿existe `arrePdp` con ese `idArrePdp`? ¿hay filas en `arrePdpDetalle`? Si ambas dan 0 → **huérfano** (y por
  eso bloquea **Liberar nave**). El **método completo de detección** y el contraste **"puntero vacío"** (0
  parcialidades → limpiar seguro) **vs "datos colgados"** (parcialidades sin maestro → NO borrar, escalar)
  están en `modulos/inversionistas.md` **§9a**.
- "Actualizo el INPC manual de un concepto en el año 2 y se aplica al año 1 / el monto no cambia" → es el
  **desfase del `anio` por concepto**: esa fila quedó con un `anio` menor que el resto de su partida (mes de
  aniversario). Pasa en **cualquier concepto** (Renta, Admin/Mtto/Vig, Adecuaciones, Otros servicios). Ver
  la sección **"⚠️ Gotcha crítico — desfase del `anio` por concepto"** de este documento para el diagnóstico
  (consultas) y la corrección. **No es un fallo del código de v2 ni de la RPC** (ocurre igual en v1).
- "El depósito no me deja aplicar" → es **Insuficiente** (importe menor a la suma de
  partidas) o las partidas son de **otra divisa** que el depósito.
- "No aparece el depósito de un pago que sí recibimos" → probablemente el correo del banco no se registró.
  Usa **📥 Importar estado de cuenta** (Gestión de Pagos) y sube el **.xlsx de BanBajío**: registra los
  **SPEI recibidos** faltantes (sin duplicar, por clave de rastreo) y luego ya puedes aplicarlos con 💲.
  Ver "Importar estado de cuenta (BanBajío → `movbancarios`)" en este documento.
- **"El arrendatario/inquilino no aparece"** (en el selector de Arrendatarios → Planes de Renta) → el
  selector real (`PlanesArreService.arrendatarios()`, `apps/api/src/modules/arrendatarios/planes-arre.service.ts`,
  endpoint `GET /arrendatarios/lista`, clave 20) lista registros de `inversionista` con
  **`(arrendatario=true OR usuarioFinal=true) AND status=true AND pruebas=false`** (el filtro `pruebas=false`
  se agregó en **v2.56.0**). Causas probables, en orden:
  1. **Está en la Papelera** (`inversionista.pruebas=true`): desde v2.56.0 el selector lo **excluye
     explícitamente** (`.eq('pruebas', false)`); antes se colaban ahí clientes en papelera. Corrección:
     restaurarlo en **Clientes → Papelera**.
  2. Al registro le falta la bandera `arrendatario`/`usuarioFinal`, o está inactivo (`status=false`) → no
     aparece aunque exista.
  3. Si además no tiene **ninguna** bandera de tipo (`inversionista`, `arrendatario`, `ticket`,
     `usuarioFinal` todas en `false`), el cliente está en el estado **"Sin clasificar"** de Clientes
     (DISTINTO de "Papelera"); ver `modulos/clientes.md` §10 para el diagnóstico completo y el caso real
     (NEXGEN).
  La corrección de datos (marcar el tipo, o restaurar de la papelera) se hace en **Clientes (clave 300)**.
- **"¿Por qué se liberó/desvinculó esta nave?"** → revisa el **Historial de la nave** (Parques → editar
  nave → pestaña Historial): reconstruye la trayectoria completa desde la tabla `auditoria`, e incluye el
  **motivo** que capturó el operador al liberarla (columna `arrenPropiedades.motivoBaja`, desde v2.56.0).
  Antes de v2.56.0 no se registraba motivo, solo el actor/fecha por auditoría.
- **"La nave no aparece disponible para vincular/rentar"** → el selector de naves disponibles
  (`PlanesArreService.navesDisponibles()`, Configuración → Propiedades) exige **`status=true AND
  Arrendada=false`** (y excluye parques de Tickets, `esTicket=false`). Una nave con `Arrendada=true` ya
  está vinculada a un arrendatario vigente; vuelve a `Arrendada=false` al **cancelar anticipadamente**
  o **Liberar nave** (ver "Reglas de negocio" arriba), o si nunca se ha vinculado.
- **"¿Ya tenemos el contrato firmado de esta nave/arrendatario?"** → en **Arrendatarios → Planes de
  Renta**, selecciona el arrendatario y la propiedad; junto a "Estado del contrato" está la tarjeta
  **"Contrato firmado"** del **plan/versión seleccionado** (cada renovación tiene la suya). El
  interruptor y el documento vinculado solo se ven/editan con el permiso de **Configuración (clave
  25)**.
- **"No puedo marcar el contrato como firmado / no aparece el documento"** → el documento debe estar
  **ya subido** en ⚙ Configuración → Documentos **de ese mismo arrendatario** antes de poder
  elegirlo (no se sube desde la tarjeta). Si el selector muestra "Documento no disponible" es que el
  documento vinculado se borró después de marcarlo — hay que elegir uno nuevo.
- "No veo el botón de Configuración / Renovar / Cancelación / Liberar" → es por **permiso**: cada botón
  exige su clave (Config=25, Renovar=23, Cancelación=22, Liberar=24). Pídele al administrador que te asigne
  la clave en **Configuraciones → Permisos** (los usuarios de soporte ven todo).
- "No puedo cancelar a partir de ese mes" → no se pueden cancelar **meses ya pagados**: el corte debe ser
  posterior al último mes con pago aplicado. El botón de cancelación solo aparece en el **plan activo y vigente**.
- "Cancelé un contrato y la nave desapareció" → es lo esperado: la cancelación anticipada **libera la nave**
  (queda disponible para rentar de nuevo). El contrato cancelado queda en el reporte **Cancelaciones Anticipadas**.
- "¿Dónde veo los contratos cancelados?" → en **Arrendatarios → Reportes → Cancelaciones Anticipadas**
  (con arrendatario, nave, fechas, motivo y quién canceló; exportable a CSV/PDF).
- "Renové un contrato pero no aparece / no se activó" → desde **v2.27.3** la renovación se activa al instante
  si la nave ya **no** tenía contrato vigente; si **sí** había uno corriendo, queda **programada** y el cron
  (02:00) la activa al vencer. Una renovación **anterior** a v2.27.3 pudo quedar colgada (vínculo
  `arrenPropiedades` sin plan activo, `idArrePdp` NULL): se corrige re-apuntando el vínculo al plan de la
  renovación (`pdpActivo=true`). El plan futuro **no** se ve en Planes de Renta hasta que es el activo (la
  pantalla solo lista vencidos y el activo).

- **"¿Por qué el depósito de este contrato ya no es el del contrato (p. ej. $26,639.11 en vez de $500,645.02)?"** → se **traspasó** depósito de contratos
  anteriores; el plan muestra la franja «Depósito de garantía» (contractual · traspasado · por cobrar) y el Historial dice quién, cuánto y con qué nota.
  Lo que falta por cobrar es el **complemento**. Diagnóstico: `consultar_datos` sobre `arre_traspasos_deposito` por `idArrePdpDestino`/`idArrePdpOrigen`.
- **"No encuentro el botón «Traspasar depósito»"** → exige la clave **25** y que el plan seleccionado tenga el depósito **por cobrar y sin pagar**; en Renovar la sección exige 23 **y** 25.
- **"Me dice que lo que elijo supera el depósito del nuevo contrato"** (`EXCEDE_DESTINO`) → la suma de lo disponible de los contratos elegidos es mayor al depósito
  nuevo: quitar un origen o ajustar el depósito nuevo. No hay devolución de excedente en esta versión.
- **"Un contrato anterior sale bloqueado y no puedo elegirlo"** → el motivo viene en la fila: otra moneda, depósito en 0 (se muestran el de la partida y el del plan),
  ya traspasado, estructura no estándar, «ya incluido en el contrato siguiente de esta nave» (de cada nave solo cuenta el contrato terminado más reciente) o
  «el contrato siguiente tiene depósito en 0» (probablemente se consolidó en otra nave: revisar los planes).
- **"Me equivoqué en un traspaso"** → **Revertir** (clave 25, con motivo). Si dice que hay un pago aplicado: primero *Desaplicar pago* del depósito (Registro de movimientos);
  si dice que el destino ya traspasó a otro contrato: revertir primero ese traspaso (orden inverso).
- **"Aplicar pago dice «La partida cambió mientras aplicabas el pago; recarga»"** (409 `PARTIDA_CAMBIO`) → otra persona modificó la partida (o hizo un traspaso) en ese instante;
  recargar la pantalla y repetir. Ya no se pierde saldo del depósito bancario.
- **"El depósito de 2025 ya no aparece por cobrar en Aplicar pago / en la cobranza"** → se traspasó al contrato nuevo (es lo esperado). El origen queda como «Traspasado» en el estado de cuenta.
- **"No me deja eliminar el plan / cambiar la moneda / desaplicar el pago del depósito"** → el plan o ese depósito participa en traspasos (`PLAN_CON_TRASPASOS`, `TRASPASO_APLICADO`): revertir primero el traspaso.
- **"El traspaso falló pero la renovación sí se creó"** → es lo esperado (el plan nunca se revierte por un fallo del traspaso): usar «Reintentar traspaso» del modal o el botón «Traspasar depósito» del plan.

- **"No puedo editar el precio / la moneda de una partida" (dice «Sin permiso para editar»)** → desde v2.81.1 editar la corrida exige la clave **25** (antes bastaba la 20). Pedir la clave en Configuraciones ▸ Permisos.
- **"No me deja borrar «Renta/Vigilancia/Depósito…» o agregar un cargo con ese nombre"** → son conceptos base del plan (protegidos); un cargo libre debe llevar otro nombre (p. ej. «Mantenimiento de subestación»).
- **"Las fechas salen distintas (05/03/2026)"** → desde v2.81.1 el módulo muestra siempre día y mes con dos dígitos.
- **"Se duplicaron los meses al agregar un cargo" / "aparecen cargos después de que termina el contrato"** → antes de v2.84.1 el
  formulario «Cargos» arrancaba en mes 4 aunque mostrara «1» (caso N22, 2026-11-09). Desde v2.84.1 no puede pasar: la pantalla, el
  API y la BD rechazan un cargo que se salga del plazo («El cargo se saldría del contrato: el plan dura N meses», código
  `FUERA_DEL_PLAZO`). Si ya existen partidas con `numPartida > plazo`, se borran a mano (soporte), nunca desde la pantalla.
- **"No me deja agregar un cargo: «El mes de inicio debe estar entre 1 y 12»"** → es un tope de la RPC que se conserva por decisión
  (2026-11-24): un cargo no puede empezar en el mes 13 o después aunque el plan dure 36 meses. Alternativa: capturarlo cuando el
  plan se renueve, o pedir a soporte que lo inserte.
