# 03 — UI/UX (texto): Devolución de excedente del traspaso de depósito

> Anclado a `00-brief-conceptual.md` §6. Rutas relativas a `version2/apps/web/src/`. **El mockup (Skydraw) es la fuente visual**: `docs/traspaso-excedente/excedente-traspaso.skydraw.json` (marcos 1–7 hechos; **marco 8 y las adiciones del §14 los agrega otro Nicanor**). Este documento **describe el mockup** y fija el texto y el comportamiento; donde corresponde se marca `[MOCKUP: marco N]` y lo que **todavía no está en el mockup** se marca **`[AGREGAR AL MOCKUP]`**.
> Estado: **BORRADOR para el gate (2026-11-26), conciliado con el mockup, con el SQL de la ronda 1 y con `02-TRD.md` §11 y §12** (decisiones tras el gate adversarial). Códigos definitivos: `EXCEDENTE_DEVUELTO`, `ORIGEN_SOBRANTE` (`sobrante`/`sobrantes`), `COMPLEMENTO_SIN_COBRAR`, `EXCEDENTE_CAMBIO`, `TRASPASO_REVERTIDO`. Redactó: Nicanor (Sonnet) para Toribio.
> Las pantallas se **calcan del código real** (leído hoy): `TraspasoDepositoForm.tsx`, `TraspasarDepositoModal.tsx`, `RenovarPlanModal.tsx`, `ResumenDeposito.tsx`, `ArrendatariosPage.tsx`, `ReportesArrePage.tsx`, `TraspasosDepositoReporteTab.tsx`. **Lo existente no cambia de aspecto; lo nuevo se marca** (Jereff, 2026-10-20).

## 0. Marcos del mockup

| Marco | Pantalla | Estado en el mockup |
|---|---|---|
| 1 | Formulario de traspaso **con excedente** (modal «Traspasar depósito» y sección de *Renovar*) | hecho · **[AGREGAR]** columna «Se aplica» y pastilla «Aporta el excedente» |
| 2 | Variante de error **`ORIGEN_SOBRANTE`** (contrato que ya no hace falta) | hecho · ajustar la nota de la regla y el nombre del contrato (§14) |
| 3 | **Franja «Depósito de garantía»** del plan (destino y origen) con chip «Por devolver» / «Devuelto» | hecho |
| 4 | Pestaña **«Excedentes por devolver»** (Reportes) | hecho (**sus nombres de columnas y acciones mandan**) |
| 5 | Modales **«Marcar devuelto»** y **«Deshacer devolución»** | hecho · **[AGREGAR]** filas «Contrato destino» y «Registró» y el aviso «La plataforma no mueve dinero…» |
| 6 | **Reversa bloqueada** por devolución registrada (con y sin el permiso) | hecho |
| 7 | Pestaña **cargando / vacía** | hecho |
| 8 | **Cambios a pantallas existentes**: columnas «Excedente»/«Devolución» del reporte #4, cabecera del Estado de cuenta, 2 eventos del Historial, «Ya traspasado» con excedente, aviso del modal Revertir con el excedente «por devolver» | **[AGREGAR] marco nuevo** |

## 1. Marca y componentes reales (no se inventa nada)

- Marca (`base-conocimiento/modulos/branding.md`): azul `#1f2a4d` (encabezados de tabla, botón primario, bordes de acción), fondo `#f9fafb`, tarjetas `#ffffff` con borde `#e5e7eb`, peligro `#dc2626`, tipografía Inter, esquinas 8–12 px. Los logos viven en la BD (`SPHConfiguraciones`); nunca se copian al repo.
- Componentes: `components/ui/Modal.tsx` (props `abierto`, `onCerrar`, `titulo`, `ancho`, `cabeceraAzul`, `pie`, `bloqueado`; portal sobre `body`), `components/InputFecha.tsx`, `components/ui/Tooltip.tsx`, `components/tabla/SortableTh` (`THEAD_STICKY`, `THEAD_TR`, prop `filtro`), `FiltroColumnaOpciones` (filtro Excel de selección múltiple), `useSort`, `Tabs`, `components/Badge` (colores `azul`, `verde`, `ambar`, `gris`, `rojo`) y **`components/ui/Cargando.tsx`** (indicador animado compartido; **ya existe**, lo creó la pestaña «Traspasos de depósito»). La pestaña nueva **calca** `TraspasosDepositoReporteTab.tsx` (tarjetas, buscador «Buscar», botones «Excel»/«PDF» con `Tooltip`, tabla con scroll interno, `Cargando`, estados vacío/error).
- Patrones de color ya en uso: aviso **ámbar** `border-amber-300 bg-amber-50 text-amber-800`; **verde** `border-green-200 bg-green-50 text-green-800`; **rojo** `border-red-200 bg-red-50 text-red-800`; pastillas `bg-amber-100 text-amber-700` / `bg-green-100 text-green-700` / `bg-gray-100 text-gray-500`; franja azul `rounded-xl border border-[#c9d6ee] bg-[#eef3fb] px-4 py-2 text-xs text-[#1f2a4d]`; botones `BTN_PRI` (azul `#1f2a4d`) y `BTN_SEC` (borde gris).
- **Importes:** los **montos** traspasados con `montoExacto(n, divisa)` (2 a 4 decimales: 237,002.955 + 212,997.168 se ve **$450,000.123**) y la **divisa a la vista**. **El excedente («Sobran», «Por devolver», «Excedente») se muestra a 2 decimales** (`moneda()`): un excedente guardado como 24,005.787 se ve «$24,005.79»; la base **no redondea**. Fechas: `fechaCorta()` (dd/mm/aaaa, con `conHora` → `dd/mm/aaaa HH:mm`) y `InputFecha` para capturar; nunca `type="date"`.

## 2. Reglas de `reglas-ui` aplicadas a lo nuevo

| Regla | Cómo se cumple |
|---|---|
| Scroll interno sin barra | Tablas dentro de un contenedor `scrollbar-hide overflow-auto` (como las existentes). |
| **Tabla de datos:** filtros por columna estilo Excel | La pestaña usa `SortableTh` + `FiltroColumnaOpciones` (menú en **portal**, selección en blanco al abrir, sin nada marcado = sin filtro). Estado vacío por filtros **dentro** de la tabla y «Limpiar filtros» **fuera** de ella. |
| **Exportación Excel/PDF** | Botones «Excel» y «PDF» con tooltip («Descargar Excel (con los filtros activos)», «Descargar PDF (con los filtros activos)») **igual que en «Traspasos de depósito»**; **no se renderizan** sin permiso (clave **20 o 25**, la excepción acordada para ese reporte; el gate real es el servidor). La arma el **servidor**: el cliente manda solo `formato`, `filtros`, `q`, `orden`; el documento imprime «Filtros aplicados». |
| Flotantes y modales en **portal** | Todos los modales nuevos usan `Modal`; el menú de filtro ya va en portal. |
| Fechas dd/mm/aaaa | `InputFecha` y `fechaCorta`. |
| Campos numéricos | **Ninguno nuevo**: no se teclean montos (D3). |
| Códigos se eligen | La divisa llega del traspaso; no se teclea. |
| Importe con divisa | Todo importe lleva su divisa. |
| Pantalla entra de inmediato y muestra que carga | La pestaña monta al instante y muestra el **`Cargando` compartido que ya existe** (no se crea otro). Doble clic bloqueado mientras guarda (`bloqueado`/`disabled`). |
| Anclas `data-ancla` | **No aplican**: el proyecto no las usa (0 coincidencias en `apps/web/src`). No se introducen. |

## 3. Formulario de traspaso con excedente `[MOCKUP: marco 1]`

Componente: `TraspasoDepositoForm.tsx` (compartido por el modal «Traspasar depósito», `modo='manual'`, y la sección de *Renovar*, `modo='renovar'`). **Solo cambia cuando hay excedente**; sin excedente se ve **exactamente igual que hoy**.

La vista previa se calcula con `repartirDeposito` (archivo web puro `reparto-deposito.ts`): ordena **igual que el SQL** (`fecInicio` → `fecFin` → `idArrePdp`, cadenas con `<`), aplica la **R2 estricta** (`Σ − disponible_i ≥ N` ⇒ ese contrato sobra) y devuelve `{ traspasado (= lo aplicado), seleccionado, complemento, excedente, aplicaciones[], sobrantes[], contratos }`. **Es informativa: la BD manda** y el resultado muestra lo que la BD aplicó de verdad.

### 3.1 Cuando hay excedente (de arriba abajo, como en el mockup)

1. **Tarjetas** del modal (sin cambio de aspecto): «Depósito contractual» · «**Traspasado (esta operación)**» (= lo **aplicado**, $500,000.00 en el caso A) · «Por cobrar» (resaltada).
2. **Lista de orígenes** (sin cambio: «Nave / contrato · Periodo · Etiqueta · Disponible»). **[AGREGAR AL MOCKUP]** columna **«Se aplica»** («Se aplican {$a} de {$d}» en cada contrato marcado; «—» en los no marcados) y, en el contrato que carga el excedente, la pastilla ámbar **«Aporta el excedente»**. Sirve para nombrar siempre el contrato que carga el excedente (también en empates de fecha).
3. **NUEVO · franja ámbar** (`aria-live="polite"`): «**Sobran {$100,000.00} {MXN}**: quedan por devolver al arrendatario (salen del contrato más reciente elegido)».
4. **NUEVO · bloque «Cómo se reparte el depósito nuevo»** (etiqueta «NUEVO»): una línea por contrato elegido, con su divisa: «**Nave 07** — Se aplican $237,002.95 de $237,002.95 disponibles» · «**Nave 12** — Se aplican $262,997.05 de $362,997.05 disponibles · **Sobran $100,000.00**». *(El bloque y la columna «Se aplica» muestran lo mismo; ver §14.)*
5. **Resultado en dos cifras** (reemplaza al bloque único «Por cobrar en efectivo»): izquierda, «**Por cobrar en efectivo**» con la leyenda `$500,000.00 − $500,000.00` y **$0.00 MXN**; derecha **NUEVO** (ámbar), «**Por devolver**» con la leyenda «Sale del contrato más reciente elegido» y **$100,000.00 MXN**. *(El brief llama «Complemento a cobrar» a la cifra de la izquierda; es el mismo dato y se conserva la etiqueta existente.)*
6. Nota, fecha y «Confirmo que el depósito del contrato anterior fue recibido» (sin cambio) y **la casilla NUEVA** (P2), sin marcar por defecto, solo con excedente: «**Entiendo que {$100,000.00} {MXN} quedan por devolver al arrendatario; Contabilidad lo registra al pagarlo**». Obligatoria si P2 = obligatoria (recomendado); si P2 = informativa, el mismo texto como aviso sin casilla.
7. **Botón** del modal: «Traspasar depósito» (sin cambio). Habilitado solo con ≥ 1 contrato, nota ≥ 10, fecha válida, casilla de recibido, casilla de enterado (P2) y **sin** contrato sobrante.
8. **Qué viaja al servidor:** los orígenes, la nota, la fecha, `confirmado`, la clave y **`excedenteEsperado` = el excedente de la vista previa** (0 si no hay): la cifra que la persona aceptó. Si la base calcula otra, **no se aplica** (§4.3).

### 3.2 Textos que **sí** cambian (porque hoy dicen algo que ya no es cierto)

| Dónde | Texto actual | Texto nuevo |
|---|---|---|
| Ayuda de la sección de *Renovar* | «No tecleas montos: se traspasa el disponible completo de cada contrato elegido.» | «No tecleas montos: se traspasa el disponible de cada contrato elegido, del más antiguo al más reciente, hasta cubrir el depósito nuevo; si sobra, queda por devolver al arrendatario.» |
| Tooltip del botón deshabilitado (`TraspasarDepositoModal`) | «Elige al menos un contrato, escribe la nota, confirma y cuida que no supere el depósito.» | «Elige al menos un contrato, escribe la nota, confirma y quita los contratos que ya no hacen falta.» |
| Error de *Renovar* (`traspasoIncompleto`) | «Para traspasar el depósito escribe la nota, confirma que fue recibido y cuida que no supere el depósito nuevo; o desmarca los contratos de origen.» | «Para traspasar el depósito escribe la nota, confirma que fue recibido (y, si sobra, que quedará por devolver) y quita los contratos que ya no hacen falta; o desmarca los contratos de origen.» |

El banner rojo «Lo que eliges (…) supera el depósito del nuevo contrato (…). Quita un origen…» **desaparece** (ya no es un error): lo sustituyen la franja ámbar (§3.1) o el error de §4.

### 3.3 Sin excedente
Igual que hoy: bloque «Por cobrar en efectivo», sugerencia 💡 de naves hermanas (`sugerenciaAdicional` no cambia: solo propone naves que caben **sin** excedente), sin columna «Se aplica», sin franja, sin bloque de reparto, sin casilla extra. `excedenteEsperado` viaja como 0.

### 3.4 Estados
- **Cargando** candidatos: «Cargando…» del modal (como hoy). **Sin candidatos / destino pagado:** vistas actuales sin cambio.
- **Éxito** (modal «Traspasar depósito», vista de resultado): `Depósito traspasado {$total}` · `Por cobrar {$0.00} {DIVISA}`; con excedente se **añade** un aviso ámbar: «**Quedan {$E} {DIVISA} por devolver al arrendatario** (del contrato {Nave X · periodo}). Contabilidad lo marca como devuelto en *Reportes › Excedentes por devolver*.» y se mantiene «El depósito de este contrato quedó **pagado por traspaso**: no hay nada que cobrar.»
- **Éxito en *Renovar*:** «**Depósito traspasado {$total}** desde N contratos · **Por cobrar {$0.00} {DIVISA}** · el depósito del nuevo contrato quedó pagado por traspaso.» + «**Quedan {$E} {DIVISA} por devolver al arrendatario.**»
- **Fallo tras crear el plan (Renovar):** «**El traspaso no se aplicó.** {motivo}» con [Reintentar traspaso] y [Cerrar]; **con `ORIGEN_SOBRANTE`, `COMPLEMENTO_SIN_COBRAR` o `EXCEDENTE_CAMBIO` no se ofrece Reintentar** (volvería a fallar con el mismo cuerpo): el texto agrega «Hazlo con el botón «Traspasar depósito» del contrato.»

## 4. Errores del traspaso con excedente

### 4.1 `ORIGEN_SOBRANTE` `[MOCKUP: marco 2]`

Cuando, quitando **cualquiera** de los contratos elegidos, el depósito nuevo igual queda cubierto (R2 estricta):
- La fila de **cada** contrato que sobra se **resalta** (rojo suave) con la pastilla **«Ya no hace falta»**, y su casilla sigue marcable para poder **quitarla**.
- Banner rojo (`role="alert"`) sobre la lista, que nombra **el primero** que sobra: «**El contrato {Nave X · dd/mm/aaaa – dd/mm/aaaa} ya no hace falta:** el depósito nuevo se cubre sin él. Quítalo.» Si sobran varios se agrega «También sobra: {contrato}, {contrato}.» (el servidor devuelve `sobrante` = el primero y `sobrantes` = todos).
- El bloque de resultado muestra «Quita el contrato que ya no hace falta para ver el resultado» y el botón «Traspasar depósito» queda **deshabilitado** (mismo tooltip de §3.2). Sin franja ámbar ni casilla extra.
- Variante servidor (si el cliente no lo detectó): el mismo texto llega en el banner de error y se ofrece [Recargar].
- En el mismo marco, una fila **bloqueada «Ya traspasado»** (contrato cuyo depósito ya se aplicó, incluido un excedente): casilla deshabilitada, «Disponible $0.00» y «**Su depósito ya se aplicó a otro contrato (incluye $100,000.00 MXN por devolver al arrendatario).**» (con la variante «…(incluye $100,000.00 MXN ya devuelto al arrendatario).» cuando ya se devolvió; el texto sale de `bloqueoTexto` del servidor).

### 4.2 `COMPLEMENTO_SIN_COBRAR` (solo servidor)
Lo decide la BD (el cliente no puede preverlo): banner rojo «**El contrato {Nave X · periodo} recibió un traspaso y su complemento todavía no está cobrado.** Cóbralo con Aplicar pago antes de traspasar su excedente.» + [Recargar]. Nada se aplicó. **[AGREGAR AL MOCKUP]** como variante del marco 2 (texto del banner).

### 4.3 `EXCEDENTE_CAMBIO` (solo servidor)
Entre la vista previa y el envío cambió el reparto (otra persona traspasó al mismo destino, un origen recibió un traspaso…): banner rojo «**El reparto cambió mientras lo revisabas. Revisa de nuevo.**» + [**Recargar**]. Al pulsar, la web **rehace la vista previa con el `reparto` que devolvió el servidor** (y vuelve a pedir candidatos y depósito); la casilla de enterado se **desmarca** para que la persona vuelva a aceptar la cifra nueva. **[AGREGAR AL MOCKUP]** como variante del marco 2.

### 4.4 Resto
`OCUPADO`: «Otro usuario está modificando este depósito» + [Reintentar]. Con `ORIGEN_BLOQUEADO`, `ORIGEN_NO_VALIDO`, `DESTINO_PAGADO`, `DESTINO_SIN_SALDO`, `PARTIDA_CAMBIO`, `DEPOSITO_TRASPASADO` se ofrece **[Recargar]** (vuelve a pedir candidatos y depósito; limpia la selección), como hoy. `EXCEDE_DESTINO` ya no llega (la web nueva llama a la firma de 7 parámetros); si llegara, se muestra su texto actual.

## 5. Franja «Depósito de garantía» del plan `[MOCKUP: marco 3]`

Componente: `ResumenDeposito.tsx` (franja azul con «Ver traspasos ▾»; visible solo con traspasos aplicados). **El aspecto no cambia**; se agrega **solo el chip** cuando hay excedente, en **el plan destino y en el plan origen**:
- **Plan destino** («Pagado por traspaso el 26/11/2026» sin cambio): chip ámbar **«Por devolver {$100,000.00} {MXN}»**; después de marcar devuelto, chip verde **«Devuelto el dd/mm/aaaa»**; si se deshace, vuelve al ámbar.
- **Plan origen** (el contrato más reciente de los elegidos, de él sale el excedente): la franja conserva «contractual {$} · traspasado a otro contrato {$ aplicado} · por cobrar {$0.00}» —**«traspasado a otro contrato» muestra lo aplicado**, no lo aplicado más el excedente (usa `emitidoAplicado`)— y el mismo chip. Sus datos originales no se modifican.
- Lista desplegada («Recibido de …») y modal «Revertir traspaso»: **sin cambio** en la tabla; el modal cambia como en §8.
- Chip «⇄ traspaso» de la partida 0 (`ArrendatariosPage`, `chipTraspaso`): solo cambia el texto del tooltip del origen: «Traspasó {$ aplicado} a otro contrato · {$E} por devolver». El del destino («Recibió … por traspaso de otros contratos») no cambia. *(No está en el mockup: si Toribio lo quiere visible, agregarlo al marco 8.)*
- Botón «⇄ Traspasar depósito»: sin cambio (sigue exigiendo permiso 25 y depósito por cobrar > 0; un destino con excedente queda en $0 y no lo muestra).

## 6. Pestaña «Excedentes por devolver» `[MOCKUP: marcos 4 y 7]`

Ubicación: *Arrendatarios › Reportes*, **pestaña nueva** tras las existentes (Vencimientos · Estado de Cuenta · Cancelaciones Anticipadas · **Traspasos de depósito** (pendiente 4, **ya commiteado**, v2.87.0) · **Excedentes por devolver** con la insignia «NUEVO»). Archivo nuevo `ExcedentesPorDevolverTab.tsx`; **calca** `TraspasosDepositoReporteTab.tsx`.
Quién la ve: quien llegue a *Reportes* (**clave 20**). Quién exporta: **clave 20 o 25** (P7). Quién actúa: **clave 26** (P1); sin ella la columna «Acción» **no se muestra**. Contabilidad necesita **20 + 26**.

### 6.1 Componentes (como en el mockup)
1. **Tarjetas** (4; respetan los filtros y la búsqueda; solo filas `aplicado` con excedente): «**Por devolver · MXN**», «**Por devolver · USD**», «**Devueltos · MXN**», «**Devueltos · USD**» — importe con su chip de divisa (MXN y USD **nunca se suman**) y, de pie, la pastilla ámbar «Por devolver» / verde «Devuelto».
2. **Barra de herramientas:** campo «**Buscar**» (placeholder «Arrendatario, nave, parque o nota…»); botón «Limpiar filtros» (solo si hay algún filtro o búsqueda puesta); botones «**Excel**» y «**PDF**» con tooltip (ocultos sin la 20 o la 25; deshabilitados sin filas; «Generando…» mientras descargan).
3. **Tabla** (encabezado azul sticky `THEAD_STICKY`/`THEAD_TR`, embudo en cada columna salvo la de acción; 10 columnas, **scroll interno horizontal** a 1440 px). **Orden inicial: «Fecha del traspaso», la más reciente primero** (como «Traspasos de depósito»; los estados van mezclados).

| Columna (texto del mockup) | Contenido |
|---|---|
| Fecha del traspaso | `dd/mm/aaaa` |
| Arrendatario | razón social o nombre |
| Contrato de origen | «Nave 12 · Acupark II» y vigencia `dd/mm/aaaa – dd/mm/aaaa` (el contrato de donde sale el excedente) |
| Contrato destino | ídem (el que recibió el traspaso) |
| Excedente | «{100,000.00}» + chip de divisa (el filtro de esta columna lista la **divisa**, igual que «Monto» en el reporte de traspasos); **2 decimales** |
| Estado | pastilla ámbar **«Por devolver»** / verde **«Devuelto»** |
| Fecha de devolución | `dd/mm/aaaa` o «—» |
| Nota de devolución | texto (trunca con CSS y `title`) o «—» |
| **Devolución registrada por** | «{Nombre} · dd/mm/aaaa HH:mm» o «—» (no es quien hizo el traspaso, que en el reporte de traspasos sale como «Registrado por») |
| **Acción** | **«Marcar devuelto»** (fila «Por devolver») o **«Deshacer devolución»** (fila «Devuelto»), solo con la clave 26; sin ella la columna no se muestra |

El texto por el que se filtra es el **mismo que se ve en la celda**. **No aparecen traspasos revertidos** aunque la fila revertida conserve su excedente en la base (el servidor filtra `estado = 'aplicado'`).

### 6.2 Estados `[MOCKUP: marco 7]`
- **Cargando:** el `Cargando` compartido dentro de la tabla con el texto «Cargando excedentes por devolver…»; las tarjetas muestran su esqueleto animado. Los botones de exportar y las acciones no se muestran hasta tener datos.
- **Vacío (no hay datos de origen):** «**Aún no hay excedentes por devolver**» y debajo «Cuando un traspaso de depósito deje un excedente, aparecerá aquí.»; las tarjetas muestran «0.00» con «sin excedentes».
- **Vacío por filtros** (hay datos pero ninguno coincide): el encabezado con los embudos **se queda**; una fila dentro de la tabla: «No hay excedentes con los filtros actuales.»; «Limpiar filtros» queda **fuera** de la tabla (junto al buscador).
- **Error de carga:** «No se pudo cargar el reporte de excedentes por devolver.» + [Reintentar].
- **Éxito de una acción:** el modal se cierra, la tabla se refresca y aparece un aviso verde dentro de la pestaña: «Excedente de {$100,000.00} {DIVISA} marcado como devuelto a {arrendatario}.» (o «Devolución deshecha: el excedente vuelve a «Por devolver».»). Sin realtime: otras personas lo verán al recargar o con el 409.
- **Exportación:** los botones quedan deshabilitados mientras descargan («Generando…»); error: «No se pudo generar el archivo. Inténtalo de nuevo.»; más de 5,000 filas: el servidor pide acotar con filtros (mismo mensaje que el reporte de traspasos).

## 7. Modales «Marcar devuelto» y «Deshacer devolución» `[MOCKUP: marco 5]`

Archivo nuevo `DevolucionExcedenteModal.tsx` (exporta los dos modales; `Modal` ancho `md`, `cabeceraAzul`, `bloqueado` mientras guarda).

### 7.1 «Marcar devuelto»
- Título: «**Marcar devuelto**».
- Resumen (tabla): **Arrendatario** · **Contrato de origen** («Nave 12 · 01/12/2023 – 30/11/2026») · **Contrato destino** *[AGREGAR AL MOCKUP]* · **Importe a devolver** («{$100,000.00} {MXN}», en negritas).
- *[AGREGAR AL MOCKUP]* Aviso gris: «La plataforma no mueve dinero: solo registra que el excedente se devolvió.»
- Campos: «**Fecha de devolución**» (`InputFecha`, hoy por defecto; ayuda «No puede ser futura ni anterior al traspaso.») · «**Nota o folio de la transferencia (obligatoria, mín. 10 caracteres)**» con contador `n/400` y placeholder «Ej.: Transferencia SPEI folio 884213». El mismo folio puede repetirse (no se valida).
- Casilla (sin marcar): «**Confirmo que se devolvieron {$100,000.00} {MXN} a {arrendatario}**».
- Pie: [**Cancelar**] [**Marcar devuelto**] (deshabilitado hasta tener fecha válida, nota ≥ 10 y casilla; mientras guarda: «Guardando…»).
- Errores (banner rojo `role="alert"`, texto escrito por la API): `DEVOLUCION_YA_REGISTRADA` («Este excedente ya fue marcado como devuelto. Recarga para ver el estado actual.» + [Recargar]) · `TRASPASO_REVERTIDO` («Este traspaso fue revertido: ya no hay excedente que devolver.» + [Recargar]) · `SIN_EXCEDENTE` («Este traspaso no tiene excedente por devolver.») · `FECHA_INVALIDA` («La fecha de la devolución es obligatoria, no puede ser futura ni anterior a la fecha del traspaso.») · `NOTA_INVALIDA` («La nota debe tener entre 10 y 400 caracteres (por ejemplo, el folio de la transferencia).») · `PARAMETRO_INVALIDO` («Falta el traspaso de la devolución. Recarga e inténtalo de nuevo.») · `ACTOR_INVALIDO` («Tu cuenta no tiene ficha de usuario en el sistema. Pide que te den de alta para poder registrar devoluciones.») · `OCUPADO` («Otro usuario está modificando este traspaso. Recarga e inténtalo de nuevo.» + [Reintentar]) · 403: «Acceso denegado (permiso 26).».

### 7.2 «Deshacer devolución»
- Título: «**Deshacer devolución**».
- Resumen: **Importe** · **Devuelto el** («dd/mm/aaaa · {nota}», p. ej. «15/12/2026 · SPEI folio 884213») · **Registró** *[AGREGAR AL MOCKUP]* («{Nombre} · dd/mm/aaaa HH:mm»).
- Avisos (del mockup): «La fila vuelve a “Por devolver”.» y «El importe regresa a los pendientes de Contabilidad; la devolución anterior queda en la bitácora.»
- Campo: «**Motivo (obligatorio, mín. 5 caracteres)**» (máx. 400).
- Pie: [**Cancelar**] [**Deshacer devolución**] (mientras guarda: «Deshaciendo…»).
- Errores: `DEVOLUCION_NO_REGISTRADA` («Este excedente no está marcado como devuelto: no hay nada que deshacer. Recarga para ver el estado actual.» + [Recargar]) · `TRASPASO_REVERTIDO` («Este traspaso fue revertido: ya no hay devolución que deshacer.» + [Recargar]) · `SIN_EXCEDENTE` · `MOTIVO_INVALIDO` («El motivo debe tener entre 5 y 400 caracteres.») · `PARAMETRO_INVALIDO` · `ACTOR_INVALIDO` · `OCUPADO`.
- Tras deshacer, el excedente vuelve a «Por devolver»; el **último motivo, quién y cuándo** quedan guardados (se ven en el Historial) y volver a marcar «Devuelto» **no** los borra.

## 8. Reversa bloqueada por devolución registrada `[MOCKUP: marco 6]`

Componente: `RevertirTraspasoModal` (dentro de `ResumenDeposito.tsx`). Como el estado del excedente ya viene en la fila (`estadoExcedente`), el modal lo **muestra al abrir**, sin esperar al servidor (el servidor lo vuelve a exigir con `EXCEDENTE_DEVUELTO`). Sobre el modal «Revertir traspaso» de hoy **solo cambia el texto del aviso y el pie**.

- **Excedente «devuelto»** — banner rojo (`role="alert"`): «**No se puede revertir todavía.**» + «El excedente de este traspaso ya se devolvió: primero deshaz la devolución.» (mensaje del servidor) y, debajo, dos líneas de contexto: «Traspaso del {dd/mm/aaaa} · {Nave X · periodo origen} → {Nave Y · periodo destino}» y «Excedente devuelto el {dd/mm/aaaa}: {$100,000.00} {MXN}».
  - **Con la clave 26** (P1): pie [**Deshacer devolución**] a la izquierda de [**Entendido**] (el primero abre el modal de §7.2; al terminar, el traspaso queda revertible).
  - **Sin la 26** (p. ej. quien solo tiene la 25): pie solo [**Entendido**] y la insignia NUEVO con «**Pide a Contabilidad que deshaga la devolución.**» **No** se le ofrece el botón.
  - El botón [Revertir] queda **deshabilitado**.
- **Excedente «por devolver»** — *(marco 8, **[AGREGAR AL MOCKUP]**)* se agrega al aviso ámbar existente: «Este traspaso tiene un excedente de **{$100,000.00} {MXN} por devolver**: al revertir, el excedente desaparece y el depósito completo del contrato de origen queda disponible de nuevo.» El resto del modal (monto, origen, fecha/nota, motivo ≥ 5) **no cambia**.
- Si el servidor responde `EXCEDENTE_DEVUELTO` (estado cambiado mientras operabas), se muestra la misma vista bloqueada. Las demás causas de bloqueo (`PAGO_APLICADO`, `DESTINO_YA_EMITIO`, `REVERTIR_ANTES_OTRO`, …) **no cambian**.

## 9. Marco 8 — Cambios a pantallas existentes `[AGREGAR AL MOCKUP: marco nuevo]`

Todo lo que **ya existe** y cambia **solo cuando hay excedente** (sin excedente, igual que hoy):

1. **Reporte «Traspasos de depósito» (pendiente 4):** dos columnas nuevas con su filtro Excel como las demás y en el Excel/PDF: «**Excedente**» («{$E} {divisa}» a 2 decimales o «—») y «**Devolución**» («Por devolver» ámbar / «Devuelto el dd/mm/aaaa» verde / «—»). **En una fila `revertido` ambas dicen «— (revertido)»** (aunque la base conserve «por devolver»; nunca un «Por devolver» fantasma). Las tarjetas siguen sumando solo los traspasos aplicados y **no** suman excedente.
2. **Estado de cuenta** (pantalla, PDF y Excel; salen del mismo arreglo en `ReportesArrePage.tsx`): en el **origen**, el renglón 0 sigue sin sumar al pendiente y su nota dice «Traspasado → Nave 12 · 2026 · Por devolver $100,000.00» (o «· Devuelto $100,000.00»; el texto es corto: la columna Nota trunca a 16 rem). La cabecera muestra «**Traspasado**» (= lo aplicado), «**Depósito por cobrar**» y, **solo si hay excedente**, «**Por devolver**». Sin columnas nuevas.
3. **Historial del plan** (`PanelNotas`): «Depósito traspasado» y «Depósito traspasado a otro contrato» añaden «· Excedente por devolver {$E} {DIVISA}». **Renglones nuevos:** «**Excedente devuelto**» — «{$E} {DIVISA} · Fecha de devolución: dd/mm/aaaa · Nota: {nota}» (autor = quien marcó, hora = registro) — y «**Devolución deshecha**» — «{$E} {DIVISA} vuelve a «por devolver» · Motivo: {motivo}» (autor = `deshechaPor`, hora = `fecDeshacerDevolucion`). Muestra **solo el último ciclo** devolver/deshacer (la historia completa está en la auditoría; no hay pantalla nueva). Estilo: verde (como «traspaso») con icono de billete para el primero; ámbar (como «traspaso revertido») para el segundo. El `Record<TipoEventoHistorial, …>` de `PanelNotas.tsx` obliga a declarar ambos.
4. **Lista de orígenes** del formulario: «Ya traspasado» de un origen con excedente → «Su depósito ya se aplicó a otro contrato (incluye {$E} {MXN} por devolver al arrendatario).» («…ya devuelto…» si ya se devolvió); sin excedente conserva el texto de hoy.
5. **Modal «Revertir traspaso»** con el excedente «por devolver»: el aviso ámbar de §8.
6. **Aplicar pago / dashboard de cobranza:** **sin cambio** de pantalla; el depósito de un origen con excedente deja de ofrecerse (queda en $0 por cobrar), igual que ya ocurre con lo traspasado.
7. **Asistente de soporte:** sin pantalla nueva; aprende las columnas (ver TRD §5.2). Descripción de la clave 26 en la pantalla de permisos (`permisos-descripciones.ts`).

## 10. Qué **no** cambia de las pantallas existentes

La lista de candidatos (columnas «Nave / contrato · Periodo · Etiqueta · Disponible» y sus etiquetas «Mismo contrato (renovado)», «Misma nave», «Nave hermana · …»; la columna «Se aplica» aparece **solo** con excedente), los motivos de bloqueo (salvo «Ya traspasado» de un origen con excedente), los campos de nota, fecha y la casilla «Confirmo que el depósito del contrato anterior fue recibido»; el modal de resultado cuando **no** hay excedente; el aviso «Pagado por traspaso»; el modal «Revertir traspaso» (cuando no hay excedente); el chip «⇄ traspaso» del destino; *Aplicar pago* (con «complemento · {$} traspasados»); la estructura de las pestañas de *Reportes* existentes; colores, tipografía y contenedores (`Modal` en portal). Una selección **sin** excedente se ve y se comporta idéntico a hoy.

## 11. Accesibilidad y pantallas chicas

- Franja ámbar y bloque de resultado con `aria-live="polite"`; errores con `role="alert"`; casillas con etiqueta visible y `aria-label` en la lista de candidatos (como hoy); foco atrapado y Escape en los modales (`Modal`).
- Pastillas con texto (no solo color): «Por devolver» / «Devuelto».
- Las tablas hacen scroll **interno**; en pantallas angostas la columna «Se aplica» baja bajo el monto (la lista de candidatos ya es un contenedor con scroll); los modales usan `ancho` `md`/`lg` con 16 px de margen. Los dos botones de exportar mantienen tooltip por teclado y por toque.

## 12. Resumen de textos nuevos (para el mockup y para QA)

| Clave | Texto exacto |
|---|---|
| Franja ámbar | Sobran {E} {DIVISA}: quedan por devolver al arrendatario (salen del contrato más reciente elegido) |
| Bloque | Cómo se reparte el depósito nuevo · «Se aplican {$a} de {$d} disponibles» · «Sobran {$E}» |
| Columna / pastilla | Se aplica · «Se aplican {$a} de {$d}» · Aporta el excedente |
| Resultado | Por cobrar en efectivo · Por devolver · Sale del contrato más reciente elegido |
| Casilla P2 | Entiendo que {E} {DIVISA} quedan por devolver al arrendatario; Contabilidad lo registra al pagarlo |
| Sobrante | El contrato {contrato} ya no hace falta: el depósito nuevo se cubre sin él. Quítalo. (+ «También sobra: …» si son varios) · pastilla «Ya no hace falta» |
| Complemento sin cobrar | El contrato {contrato} recibió un traspaso y su complemento todavía no está cobrado. Cóbralo con Aplicar pago antes de traspasar su excedente. |
| Reparto cambió | El reparto cambió mientras lo revisabas. Revisa de nuevo. · [Recargar] |
| Origen con excedente en la lista | Su depósito ya se aplicó a otro contrato (incluye {E} {DIVISA} por devolver al arrendatario). |
| Chip | Por devolver {E} {DIVISA} · Devuelto el dd/mm/aaaa |
| Pestaña | Excedentes por devolver |
| Tarjetas | Por devolver · MXN · Por devolver · USD · Devueltos · MXN · Devueltos · USD |
| Columnas nuevas | Contrato de origen · Nota de devolución · Devolución registrada por · Acción |
| Acciones | Marcar devuelto · Deshacer devolución |
| Modal 1 | Marcar devuelto · Fecha de devolución · Nota o folio de la transferencia · Confirmo que se devolvieron {E} {DIVISA} a {arrendatario} · La plataforma no mueve dinero: solo registra que el excedente se devolvió. |
| Modal 2 | Deshacer devolución · Motivo · La fila vuelve a “Por devolver”. · El importe regresa a los pendientes de Contabilidad; la devolución anterior queda en la bitácora. |
| Reversa bloqueada (`EXCEDENTE_DEVUELTO`) | No se puede revertir todavía. El excedente de este traspaso ya se devolvió: primero deshaz la devolución. · (sin la 26) Pide a Contabilidad que deshaga la devolución. |
| Vacío | Aún no hay excedentes por devolver · Cuando un traspaso de depósito deje un excedente, aparecerá aquí. · (con filtros) No hay excedentes con los filtros actuales. |
| Reporte #4, fila revertida | — (revertido) |

## 13. Reglas de presentación del excedente (resumen)

1. **El excedente se muestra a 2 decimales**; los montos traspasados, a 2–4 (`montoExacto`).
2. **«Por devolver» nunca se muestra si ya se devolvió** (en el chip, en el texto de «Ya traspasado» y en el reporte #4).
3. **«— (revertido)»** en las columnas nuevas del reporte #4 para filas revertidas.
4. El contrato que carga el excedente **siempre se nombra** (línea del reparto y pastilla «Aporta el excedente»).

## 14. Conciliación texto ↔ mockup (para Toribio y quien edita el mockup)

| Punto | Mockup hoy | Decisión / acción |
|---|---|---|
| Marco 1: columna «Se aplica» y pastilla «Aporta el excedente» | no existen | **[AGREGAR AL MOCKUP]** (decisión de Toribio) |
| Marco 1: bloque «Cómo se reparte el depósito nuevo» **y** columna «Se aplica» | solo el bloque | Quedan **ambos** como se indicó; **muestran lo mismo** (redundancia): sugiero conservar uno solo; decide Toribio |
| Marco 1: importes de origen «$237,002.95» | 2 decimales | Es un ejemplo; en la app los montos se muestran con 2–4 decimales (`montoExacto`) y el excedente con 2 |
| Marco 2: nota de la regla («sin el contrato más reciente ya alcanza…») | regla de la ronda 1 | **Ajustar** a la R2 estricta («si quitando cualquiera de los elegidos el depósito nuevo igual se cubre…») |
| Marco 2: banner «El contrato **PDP-0231 · Nave 15** ya no hace falta…» | nombra por identificador | **Ajustar** a «**Nave 15 · 01/12/2024 – 30/11/2026**» (los ids reales de producción son cadenas como `0na9PVMrlzhZjO1`, no `PDP-…`) |
| Marco 2: variantes `COMPLEMENTO_SIN_COBRAR` y `EXCEDENTE_CAMBIO` | no existen | **[AGREGAR AL MOCKUP]** (§4.2, §4.3) |
| Marco 3: chip en destino **y** origen | sí | Tal cual |
| Marco 4: columnas y acciones | «Contrato de origen», «Nota de devolución», «Devolución registrada por», «Acción», «Deshacer devolución»; orden por fecha descendente | **Manda el mockup**; el 03 ya lo describe |
| Marco 5: «Marcar devuelto» | 3 filas, título sin arrendatario, sin aviso | **[AGREGAR]** fila «Contrato destino» y el aviso «La plataforma no mueve dinero: solo registra que el excedente se devolvió.» (título se queda «Marcar devuelto») |
| Marco 5: «Deshacer devolución» | «Importe», «Devuelto el» | **[AGREGAR]** fila «Registró»; los avisos del mockup se quedan |
| Marco 5/6: «Devuelto el 15/12/2026» con hoy = 26/11/2026 | fecha futura (la BD la rechaza) | Cosmético: poner una fecha ≤ hoy |
| Marco 8 | no existe | **[AGREGAR]** (§9) |
| Chip «⇄ traspaso» (tooltip del origen) | no aparece | Cambio de texto menor (§5); agregarlo al marco 8 si Toribio lo quiere visible |
| Versión en la barra lateral | «v. 2.86.0» | Cosmético (hoy 2.87.0) |
