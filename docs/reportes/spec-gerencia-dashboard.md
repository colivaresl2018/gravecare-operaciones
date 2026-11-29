# Spec — Pantalla «Gerencia» (tablero de solo lectura con datos reales)

- **Estado:** **APROBADA por el dueño el 2026-11-29** con las recomendaciones de §11 (D1 a D9: A en todas; D6 netas; D7 nivel = campo `nivel` y si no el nombre del plan; D9 cuatro etapas en orden). Implementación por etapas, un PR y un tag por etapa.
- **Aclaración de D1 al implementar:** además de `administrador`/`admin` entra quien tenga `staff.dueno === true` (el dueño siempre ve su propio tablero).
- **Pedido por:** Christian Olivares (dueño), vía la sesión de la web.
- **Autor / fecha:** Claude Code (ejecutor), 2026-11-29 · rama `docs/spec-gerencia` (solo documentación).
- **Aprobada por:** Christian Olivares (2026-11-29, en la conversación) · **Decisiones:** §11, opción recomendada en cada D.

## 1. Contexto
Hoy los números del negocio están repartidos: ventas en «Gastos e Ingresos» (mes a mes), clientes en «Clientes», órdenes de compra en su pantalla, planes en «Órdenes de Servicio». El dueño quiere **una sola pantalla de lectura** para decidir: cuánto se vende y se gasta por día/semana/mes/año, qué planes y tipos de servicio se venden, dónde están los clientes nuevos, en qué se gasta, cuánto hay en órdenes de compra, un estado de resultados, un balance y una proyección simple.

## 2. Objetivo
Una pantalla nueva `gerencia.html` dentro del portal, **solo lectura**, que calcula todo en el navegador con lo que el personal ya puede leer. Sin escrituras, sin colecciones nuevas, sin cambios en reglas, sin tocar las demás pantallas.

## 3. Fuera de alcance
- Escribir o corregir datos (no hay ningún botón que guarde).
- Contabilidad formal (balance tributario, libro mayor, F22). Ver D3.
- Cambios en reglas de Firestore/Storage o en Cloud Functions (viven en el repo de la web; este repo no los toca).
- Leer la colección `usuarios` (las reglas solo dejan leerla a su propio dueño). Ver D2.
- Llamadas a Vertex/IA en la primera entrega. Ver D4.
- Exportar a Excel/PDF (posible etapa posterior).

## 4. Fuentes de datos (todas ya legibles por el personal; cero reglas nuevas)
| Qué se muestra | Colección y campos que se leen (alias que el backoffice ya usa) | Regla de negocio |
|---|---|---|
| Ventas | `ordenes`: `montoTotal` ∥ `total` ∥ `precioNumerico` (bruto con IVA), fecha de pago = `fechaDelIngreso(orden)` (`fechaPago`, si no `creadoEl`/`createdAt`) | Solo `esOrdenPagada` **y** `cuentaComoIngreso` (`estado === 'Confirmado'`, sin `modoPago === 'integracion'`): regla 11 de CLAUDE.md. Neto = bruto / 1,19 (igual que «Gastos e Ingresos») |
| Ingresos manuales | `gastos_ingresos` con `tipo === 'Ingreso'`: `fecha`, `neto`, `impuesto`, `total`, `categoria`, `dte` | Suman a ventas (aparte, con su etiqueta «Manual») |
| Notas de crédito | `notasCredito` (B-3, lectura de staff) | Restan de ventas del mes de su fecha. Si la lectura falla se avisa y se sigue sin ellas |
| Gastos | `gastos_ingresos` con `tipo === 'Gasto'`: `fecha`, `categoria`, `neto`, `impuesto`, `total`, `clasificacionF22` | Gasto por tipo = `categoria` (Flores y Plantas, Insumos Limpieza, Herramientas, Combustible y Traslado, Servicios Básicos, Honorarios Terreno, Otros Gastos…) |
| Órdenes de compra | `ordenesCompra`: `numero`, `fecha` (ISO), `total`, `estado` (`Emitida` · `Pagada` · `Anulada`), `fechaPago` | Monto y cantidad por estado; fecha = `fecha` de la OC (y `fechaPago` para «pagadas en el período») |
| Planes, niveles, tipo de servicio | `ordenes` pagadas: `planNombre` ∥ `plan` ∥ `servicio.planNombre`, `nivel`, `tipoServicio` (`SPOT` = Spot; el resto, plan anual) | Mismo criterio de nombre que usa «Clientes» y planificación (Spot 1 visita; 12/6/4) |
| Clientes y comuna | `ordenes` pagadas: `titular.rut` ∥ `rut` (solo para contar, nunca se muestra), `titular.comuna`, `ubicacionSepultura.cementerio` ∥ `cementerio` | Ver D2 |

Reutiliza (sin modificarlos) `esOrdenPagada`, `cuentaComoIngreso`, `fechaDelIngreso` de `public/js/orden-pagada.js` y las semanas de `fechas-semana.js`. Los imports del módulo nuevo llevarán `?v=` igual que la página (lección del 2026-11-27).

## 5. Requisitos
**Período y agrupación**
- **R1.** Filtro de fechas con tres modos: *día específico*, *inicio y término* y *atajos* (hoy, últimos 7 días, mes actual, año actual). Por defecto: mes actual. Inicio ≤ término; si no, aviso claro y no se calcula.
- **R2.** Agrupación **diaria, semanal (lunes a domingo), mensual y anual** de las ventas y los gastos, elegible; por defecto la sugerida según el largo del rango (≤ 31 días diario, ≤ 26 semanas semanal, ≤ 24 meses mensual, más anual). Los períodos sin movimientos se muestran en cero (la serie no se corta).
- **R3.** Todas las fechas se interpretan en hora de Chile y se comparan como día calendario (`YYYY-MM-DD`), nunca con desfases de zona horaria.

**Tarjetas y gráficos**
- **R4.** Tarjetas del período: ventas netas, gastos netos, resultado, n.º de órdenes pagadas, ticket promedio, clientes nuevos, OC emitidas por pagar. Cada tarjeta compara con el período anterior de igual largo (▲/▼ %).
- **R5.** Ventas vs. gastos por período (barras), con el detalle numérico en tabla debajo (los gráficos no son el único acceso al dato).
- **R6.** Planes vendidos y niveles: cantidad y monto por plan/nivel; tipo de servicio (Plan anual vs. Spot) con participación %.
- **R7.** Gastos por tipo (categoría): monto y % del total, ordenado de mayor a menor.
- **R8.** Órdenes de compra por estado (Emitida / Pagada / Anulada): cantidad y monto; las anuladas no cuentan como compromiso.
- **R9.** Clientes nuevos por comuna con **mapa de calor** (ver D2 y D8) y tabla ordenada con el mismo dato.
- **R10.** **Estado de resultados gerencial** del período (ver D3): ingresos netos (ventas + manuales − notas de crédito) − costos y gastos por categoría = resultado; IVA débito/crédito se muestra aparte, fuera del resultado.
- **R11.** **Posición simplificada** (ver D3): flujo del período, OC emitidas por pagar e IVA por pagar estimado. Rotulada «no es un balance contable».
- **R12.** **Proyección simple** (ver D4): regresión lineal por mínimos cuadrados sobre las ventas **mensuales** (y, si se elige, los gastos), con horizonte por defecto de 3 meses, línea punteada y el aviso «Proyección simple por tendencia lineal, no es una promesa de ventas». Con menos de 3 meses con datos: «No hay datos suficientes para proyectar».

**Transversales**
- **R13.** Solo lectura: ningún `setDoc/updateDoc/addDoc/deleteDoc/runTransaction/writeBatch` en la página ni en sus módulos (prueba estática, como en la etapa 3 de IA).
- **R14.** Todo texto que venga de Firestore (categorías, planes, comunas, nombres) se pinta con `textContent`/`esc()`, nunca `innerHTML` (AUD-01).
- **R15.** Privacidad: la pantalla **no muestra** RUT, correos, teléfonos ni nombres de clientes; solo conteos y montos agregados. El RUT se usa en memoria para contar clientes distintos y se descarta.
- **R16.** Cobertura visible: una línea «Datos: N órdenes pagadas leídas (M con comuna, K sin comuna) · actualizado hh:mm» y un botón «Actualizar». Un dato faltante se agrupa en «Sin dato», nunca se inventa (ver BO-4).
- **R17.** Estados de pantalla: «Cargando…», vacío («Sin movimientos en el período»), error de lectura (mensaje claro + reintentar). Una colección que falle no tumba el resto (cada tarjeta indica «no disponible»).
- **R18.** Diseño: mismos componentes, colores y tipografía del portal (Tailwind + Chart.js 4.4.4 que ya usa «Gastos e Ingresos»). Sin cambios visuales en otras pantallas; la única modificación fuera de la página nueva es **una entrada de menú** y **una línea de permisos**.
- **R19.** Acceso por perfil (ver D1), con el mismo mecanismo de las demás pantallas (`PERMISOS_PAGINAS` + `admin-only`). Es control de interfaz; las reglas del servidor no cambian.
- **R20.** Costo: una lectura completa de `ordenes`, `gastos_ingresos`, `ordenesCompra` y `notasCredito` por carga (la misma estrategia que «Gastos e Ingresos»); sin lecturas repetidas al cambiar filtros (se filtra en memoria). Sin auto-refresco.

## 6. Criterios de aceptación (CA)
| CA | Se cumple cuando | Prueba |
|---|---|---|
| CA1 | Una orden sin pago confirmado, de integración, o con estado distinto de `Confirmado` **no** suma en ventas, planes, clientes ni mapa | unitaria sobre el módulo de cálculo |
| CA2 | Ventas netas = bruto / 1,19 redondeado igual que «Gastos e Ingresos»; la suma de las filas de la tabla = la tarjeta | unitaria |
| CA3 | Día específico, rango y atajos devuelven el mismo total que sumar a mano; rango invertido muestra aviso y no calcula | unitaria |
| CA4 | Semana lunes–domingo; un movimiento del domingo 23:30 hora de Chile cae en su semana, no en la siguiente | unitaria (fechas en el borde de semana, mes y año) |
| CA5 | Períodos sin datos aparecen en cero; con serie vacía no hay error | unitaria |
| CA6 | Gastos por tipo suman el total de gastos del período; categoría vacía → «Sin dato» | unitaria |
| CA7 | OC anuladas no entran a «por pagar»; cantidad y monto por estado cuadran con el listado | unitaria |
| CA8 | Estado de resultados: resultado = ingresos netos − gastos netos; IVA queda fuera; notas de crédito restan | unitaria |
| CA9 | Clientes nuevos = RUT cuya **primera** orden pagada cae en el período; un cliente con 2 órdenes cuenta una vez; ningún RUT aparece en el DOM | unitaria + página |
| CA10 | Sin comuna ni cementerio conocido → «Sin comuna»; el mapa no inventa puntos | unitaria |
| CA11 | Regresión lineal con 6 puntos conocidos devuelve pendiente/intersección exactas; con < 3 meses devuelve «sin datos suficientes»; nunca proyecta negativos (se corta en 0) | unitaria |
| CA12 | Sin escrituras ni `innerHTML` con datos; imports con `?v=` y misma versión que la página | pruebas estáticas |
| CA13 | Perfil sin permiso no ve la entrada de menú y la página lo devuelve a su portal | página (estática) + navegador local |
| CA14 | Suite completa `node --test tests/ public/js/` en verde; cero cambios visibles en las demás pantallas | suite + diff fuera de `<script>` |
| CA15 | En navegador con emuladores (puertos desplazados, datos ficticios): totales de la pantalla = totales calculados a mano sobre el mismo set | validación manual documentada |

## 7. Diseño de la pantalla (propuesta; bosquejo)
```
Gerencia                                   [Día] [Rango: 2026-11-01 → 2026-11-29] [Hoy|7d|Mes|Año]  Agrupar: (Diario|Semanal|Mensual|Anual)  [Actualizar]
Datos: 312 órdenes pagadas (287 con comuna, 25 sin) · actualizado 10:42
[Ventas netas ▲8%] [Gastos ▼3%] [Resultado] [Órdenes pagadas] [Ticket prom.] [Clientes nuevos] [OC por pagar]
┌ Ventas vs gastos por período (barras) ───────────────┐ ┌ Proyección (3 meses, línea punteada) ┐
├ Planes y niveles │ Tipo de servicio (Plan/Spot) ─────┤ ├ Gastos por tipo ─────────────────────┤
├ Clientes nuevos por comuna (mapa de calor + tabla) ──┤ ├ Órdenes de compra por estado ────────┤
├ Estado de resultados gerencial │ Posición simplificada ────────────────────────────────────────┤
```
Una sola columna en móvil; tablas debajo de cada gráfico.

## 8. Módulos (para la implementación, tras aprobar)
- `public/js/gerencia-datos.js` — normaliza documentos crudos a filas `{fecha:'YYYY-MM-DD', …}` (alias, `Timestamp`/texto, montos); aplica `esOrdenPagada`/`cuentaComoIngreso`.
- `public/js/gerencia-calculos.js` — funciones puras: rango y atajos, agrupación por período, series, comparativo, gastos por tipo, OC por estado, clientes nuevos, estado de resultados, posición simplificada, regresión lineal.
- `public/js/gerencia-vistas.js` — pinta tarjetas/tablas con `textContent`; sin lógica de negocio.
- `public/gerencia.html` — carga una vez, filtra en memoria, gráficos con Chart.js.
- Cambios mínimos fuera: `portal.html` (una entrada `admin-only`) y `portal-common.js` (una línea en `PERMISOS_PAGINAS`).
- TDD: cada módulo con su `*.test.mjs` primero en rojo, igual que las pantallas de IA.

## 9. Seguridad y datos
- Sin colecciones, campos ni rutas nuevos; sin escrituras (contrato de datos intacto).
- El control por perfil es de interfaz: **las reglas actuales dejan leer estas colecciones a cualquier personal con `staffActivo`**. Restringir de verdad a un solo perfil exigiría un cambio de reglas en el repo de la web (fuera de este proyecto). La spec lo deja dicho para que la decisión D1 sea informada.
- Sin secretos, sin llamadas externas salvo Chart.js (CDN ya usado) y, según D8, el mapa.

## 10. Validación, despliegue y reversa
- **Validación:** pruebas unitarias + estáticas; navegador en `localhost` con puertos desplazados y el arnés de Firebase simulado (datos ficticios, nunca producción), incluyendo caché vieja simulada (`?v=`).
- **Despliegue:** solo Hosting, lo ejecuta el dueño desde `C:\Despliegue\GravecareOps` en un tag, con `--only hosting:gravecare-ops --project gravecare-2e8d2`. Yo preparo el tag y el procedimiento; **no despliego**.
- **Reversa:** publicar el tag anterior quita la pantalla y la entrada de menú; no hay datos que deshacer.
- **Entrega por etapas (propuesta):** (1) ventas/gastos por período, tarjetas, gastos por tipo, OC por estado; (2) planes, niveles, tipo de servicio y estado de resultados; (3) clientes por comuna + mapa; (4) proyección y posición simplificada. Cada etapa es un PR con su «Fusiona y tag».

## 11. Decisiones que necesito del dueño (con mi recomendación)

**D1 — ¿Quién ve «Gerencia»?**
- **A (recomendada):** perfiles `administrador`/`admin`, igual que «Gastos e Ingresos» (muestra el mismo dinero).
- B: solo el dueño (`staff.dueno`), como «Sugerir rutas con IA».
- C: también supervisor.
En los tres casos el candado es de interfaz; ver §9.

**D2 — Clientes nuevos por comuna sin leer `usuarios` (no se puede).**
- **A (recomendada):** «cliente» = RUT distinto entre las órdenes pagadas; «nuevo» = su primera orden pagada cae en el período. Comuna = `titular.comuna` de la orden; si falta, la del cementerio (tabla fija cementerio → comuna dentro del módulo, editable por pull request); si falta, «Sin comuna». La pantalla muestra cuántas órdenes quedan sin comuna para que se vea la calidad del dato antes de confiar en el mapa.
- B: pedir a la web una función que agregue clientes por comuna (cambio en el repo de la web; más exacto, más lento).
- **Aviso:** no puedo leer producción para confirmar cuántas órdenes traen `titular.comuna`; la etapa 3 parte con ese diagnóstico en pantalla.

**D3 — Estado de resultados y balance (no hay fuente contable).**
- **A (recomendada):** *Estado de resultados gerencial* con lo que existe (ingresos netos − gastos por categoría, base de documento/pago, IVA aparte) y *Posición simplificada* (flujo del período, OC emitidas por pagar, IVA por pagar estimado). Se rotula «gerencial, no contable» y **no se llama «balance»**: faltan caja, bancos, activos, deudas y patrimonio.
- B: solo estado de resultados; sin posición.
- C: balance contable real → necesita una fuente (planilla del contador o sistema contable) que hoy no existe; queda para otra spec.

**D4 — Proyección: ¿IA o modelo simple?**
- **A (recomendada):** regresión lineal en el navegador (puro cálculo, gratis, explicable, sin cupo). Con pocos meses de historia un modelo más complejo no es más fiable.
- B: resumen/lectura de tendencias con IA en Vertex, **opcional y en una etapa posterior**; comparte la cuota de 5 consultas por día por usuario y cuesta dinero por consulta. No lo incluiría de entrada.

**D5 — Gastos: ¿las OC pagadas cuentan como gasto?** Pagar una OC **no** crea un registro en `gastos_ingresos`; si además se digita la factura del proveedor allí, sumar ambas duplicaría.
- **A (recomendada):** el resultado usa solo `gastos_ingresos`; las OC se muestran aparte (comprometido / pagado). Interruptor «Incluir OC pagadas» apagado por defecto, con aviso de posible doble conteo.
- B: contar OC pagadas como gasto del mes de `fechaPago` y no digitar esas facturas en `gastos_ingresos`.

**D6 — Ventas: ¿netas o brutas?** Recomiendo **netas** (sin IVA) en tarjetas y resultado, con el bruto en la tabla de detalle.

**D7 — «Nivel» de plan:** no sé si «nivel» es el nombre del plan (Plan 4/6/12) o un campo aparte. Propuesta: nivel = campo `nivel` si existe; si no, el nombre del plan; lo demás en «Sin dato». Confírmame qué quieres ver.

**D8 — Mapa de calor:** el mapa de Operaciones ya usa Google Maps. La capa «heatmap» de Google figura como retirada/en retiro (verificarlo antes de usarla).
- **A (recomendada):** círculos translúcidos por comuna, color e intensidad según clientes nuevos (con Google Maps ya cargado), más la tabla; si el mapa no carga, queda la tabla.
- B: solo tabla con barras de intensidad (sin mapa).
- Necesito saber si hay comunas fuera de la Región Metropolitana: para el mapa hace falta una tabla de coordenadas por comuna (se parte con las que aparezcan en los datos).

**D9 — Alcance de la primera entrega:** recomiendo las 4 etapas de §10 en orden, empezando por (1), que ya responde ventas/gastos/OC con filtros.

## 12. Riesgos
| Riesgo | Mitigación |
|---|---|
| `ordenes` crece y la carga se enlentece | Misma lectura que ya hace «Gastos e Ingresos»; indicador de lectura; si molesta, agregados guardados por la web (otra spec) |
| Datos incompletos (comuna, plan, fecha de pago) | Cubeta «Sin dato» + cobertura visible; nunca se inventan valores |
| Dos definiciones de «ingreso» en pantallas distintas | Se reutilizan las mismas funciones de `orden-pagada.js`; prueba que compara contra el cálculo de `liquidacion-tributaria.js` |
| Cualquier personal podría leer los datos aunque la pantalla se oculte | Declarado en §9; solución real es de reglas (repo de la web) |
| Imports sin `?v=` rompen la carga con caché vieja | Misma versión que la página + prueba estática (como `ia-rutas.js`) |

## 13. Código de referencia
`public/gastos-ingresos.html` (cálculo de ingresos y categorías), `public/js/liquidacion-tributaria.js`, `public/js/orden-pagada.js`, `public/js/fechas-semana.js`, `public/js/clientes-agrupar.js`, `public/mapa.html`, `public/js/portal-common.js` (`PERMISOS_PAGINAS`), `docs/10-contrato-de-datos.md` del repo de la web (campos y reglas, solo lectura).
