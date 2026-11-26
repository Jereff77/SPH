# 08 · Reporte de traspasos de depósito (mini-plan, pendiente 4)

> **Estado:** **APROBADO por Jereff el 2026-11-26** (texto, mockup y permisos «A y B») y **CONSTRUIDO en la v2.87.0** (ver la KB `arrendatarios.md`,
> «Reporte Traspasos de depósito»). Mockup: `reporte-traspasos.skydraw.json` (sin sellar: Skydraw no escribe a través del acceso `docs`). Parte de la v2.81.x del traspaso (ver `00-brief-conceptual.md`).

## 1. Para qué
El traspaso no pide un segundo visto bueno; el **control compensatorio** es poder ver, en un solo lugar, **todos** los traspasos
(quién, cuándo, cuánto, con qué nota, si se revirtieron) y bajarlos a Excel/PDF para Contabilidad o una auditoría.

## 2. Qué se construye
- **Una cuarta pestaña «Traspasos de depósito»** en *Arrendatarios › Reportes* (hoy: Vencimientos · Estado de Cuenta · Cancelaciones Anticipadas).
- **Tabla** con una fila por traspaso (una fila por contrato de origen → destino):

| Columna | Fuente (tabla `arre_traspasos_deposito` + joins) |
|---|---|
| Fecha del traspaso | `fecTraspaso` |
| Arrendatario | `idArrendador` → `inversionista` |
| Contrato de origen | `idArrePdpOrigen` → nave · parque · vigencia (dd/mm/aaaa – dd/mm/aaaa) |
| Contrato destino | `idArrePdpDestino` → nave · parque · vigencia |
| Monto traspasado + divisa | `monto`, `moneda` |
| ¿Dejó el depósito nuevo en 0? | `marcoPagada` (Sí/No) |
| Estado | `estado` → «Aplicado» / «Revertido» |
| Nota | `nota` |
| Registrado por · fecha y hora | `uid` → nombre del usuario · `fc` |
| Revertido por · fecha y hora · motivo | `revertidoPor`, `fecReversion`, `motivoReversion` (solo si Revertido) |

- **Tarjetas de resumen** arriba (respetan los filtros): traspasos aplicados · revertidos · monto traspasado **por divisa** (MXN y USD por separado, nunca sumados).
- **Filtros por columna estilo Excel** (componente compartido de tablas del proyecto), orden por columna y buscador general.
- **Exportación Excel y PDF corporativas** que respetan e imprimen los filtros activos. ⛔ **La arma el servidor** (no con las filas del cliente): el cliente manda los filtros, el servidor vuelve a consultar y genera el archivo.
- Indicador animado mientras carga; estado vacío («Aún no hay traspasos de depósito») y estado de error.

## 3. Permisos (decisión de Jereff, 2026-11-25: «A y B»)
- **Ver el reporte:** clave **20** (igual que las otras pestañas de Reportes).
- **Exportar Excel/PDF:** clave **20 o 25** (cualquiera de las dos). **No se crea clave nueva.**
- **Excepción acordada con Jereff (2026-11-25):** la regla global pide un permiso `<modulo>.exportar` propio; para este reporte se
  acordó usar las claves existentes 20/25. Queda asentada aquí y en el contexto del proyecto.

## 4. Backend (verificar contra el código real antes de construir)
- `GET /arrendatarios/reportes/traspasos-deposito` (clave 20) → filas + totales por divisa; filtros por query (fechas, estado, arrendatario, parque, divisa, texto).
- `GET /arrendatarios/reportes/traspasos-deposito/exportar?formato=xlsx|pdf&…mismos filtros` (clave 20 o 25) → archivo generado en el servidor.
  Excel con `exceljs` (ya en `apps/api`). PDF: hoy el API no tiene librería; se reutiliza `jspdf` + `jspdf-autotable` (ya en `apps/web`) agregándolas a `apps/api`.
- Solo lectura: sin migración, sin tablas nuevas, sin tocar datos. Servicio nuevo hermano de `reportes-arre.service.ts` (no engordar ese archivo: 833 líneas).
- Nombres de usuario: salen de `catUsers` por el `uid` (solo nombre visible, sin correo).
- Cada exportación deja rastro en la bitácora de actividad (quién, cuándo, con qué filtros).

## 5. Fuera de alcance
- Editar o revertir desde el reporte (eso se hace donde ya se hace: el detalle del contrato).
- La devolución de excedente (pendiente 9) se agregará como columna cuando exista.

## 6. Verificación
Jest del servicio (filtros, totales por divisa, permisos 20 / 25 / sin permiso), `tsc`, `eslint`, y prueba manual con la cuenta de Toribio
(requiere su alta en `catUsers` y clave 20/25). Riesgo bajo (solo lectura): auto-revisión + `/code-review`.
