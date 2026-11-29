# Gerencia — etapa 1: ventas y gastos por período, gastos por tipo y órdenes de compra

**Fecha:** 2026-11-29 · **Rama:** `feat/gerencia-etapa1` (sobre `docs/spec-gerencia`, PR #34) · **Estado:** listo para revisión. **No desplegado**: lo despliega el dueño.
**Spec:** `docs/reportes/spec-gerencia-dashboard.md` (aprobada por el dueño el 2026-11-29 con las recomendaciones D1–D9).

## Qué se entrega
Pantalla nueva **«Gerencia»** (`public/gerencia.html`), solo lectura, con datos reales de `ordenes`, `gastos_ingresos`, `notasCredito` y `ordenesCompra` (una lectura por carga; los filtros trabajan en memoria).
- **Filtros (R1–R3):** Hoy · Últimos 7 días · Mes actual (por defecto) · Año actual · Un día específico · Rango de fechas; agrupación Automática / Diaria / Semanal (lunes a domingo) / Mensual / Anual. Rango invertido → aviso y no se calcula. Fechas en hora de Chile.
- **Tarjetas (R4):** ventas netas, gastos netos, resultado, órdenes pagadas, ticket promedio y OC por pagar (saldo a hoy), con ▲/▼ % contra el período anterior de igual largo.
- **Ventas vs. gastos por período (R5):** gráfico de barras (Chart.js 4.4.4, el mismo de «Gastos e Ingresos») **y** tabla con los mismos números; si Chart.js no carga, queda la tabla.
- **Gastos por tipo (R7)** y **Órdenes de compra por estado (R8)** (Emitida / Pagada / Anulada, con compromiso = emitidas + pagadas).
- **Cobertura (R16):** «Datos: N órdenes leídas, M con pago confirmado, K sin fecha (no se cuentan) · actualizado hh:mm».
- **Acceso (D1):** administrador/admin y el dueño (`staff.dueno === true`). Otro perfil ve «Sin acceso» y **no se lee ninguna colección**. Entrada de menú «Gerencia» visible solo a administradores.

Lo que **no** está todavía (etapas siguientes de la spec): planes/niveles/tipo de servicio y estado de resultados (etapa 2), clientes nuevos por comuna con mapa (etapa 3), proyección y posición simplificada (etapa 4).

## Reglas de negocio aplicadas
- Ventas = órdenes con `cuentaComoIngreso` (pagada, `estado === 'Confirmado'`, sin `modoPago === 'integracion'`; regla 11) + ingresos manuales de `gastos_ingresos` − notas de crédito. **Netas** (bruto / 1,19 redondeado, igual que «Gastos e Ingresos»).
- Fecha de la venta = `fechaPago` (si falta, `creadoEl`/`createdAt`). **Una orden sin fecha válida se excluye y se avisa**; no se le pone la fecha de hoy (a diferencia de la pantalla de Gastos e Ingresos, que sí lo hace).
- Gastos = `gastos_ingresos` con `tipo` Gasto (sin `tipo` cuenta como Gasto, como esa pantalla). Las OC pagadas **no** se suman al gasto (D5-A: pagar una OC no crea un registro en `gastos_ingresos`; sumarlas duplicaría si además se digita la factura).
- Si una colección no se puede leer, la pantalla sigue y avisa qué cifras faltan; su tabla dice «No disponible» (no «sin datos»). Si fallan órdenes **y** gastos a la vez: error con «Reintentar».
- No se muestran RUT, correos, teléfonos ni nombres de clientes. Todo texto de Firestore va por `textContent`.

## Archivos
- Nuevos: `public/gerencia.html`, `public/js/gerencia-datos.js`, `gerencia-calculos.js`, `gerencia-vistas.js` y sus pruebas (`*.test.mjs`), `tests/gerencia-pagina.test.mjs`.
- Tocados (mínimo): `public/portal.html` (una entrada de menú, el título del módulo y 2 líneas para ocultarla a no administradores) y `public/js/portal-common.js` (una línea en `PERMISOS_PAGINAS`). Ningún otro archivo ni pantalla cambia. Sin reglas, sin datos, sin colecciones nuevas.
- Versión de los módulos: `?v=ger1` en la página y en los imports entre ellos (misma URL que la página: lección del 2026-11-27); hay prueba que lo exige.

## Verificación
- TDD: las tres pruebas de módulo y la de página se escribieron antes y se vieron fallar. `node --test tests/ public/js/` → **1060 pasan, 0 fallan** (antes 1011 + 49 nuevas).
- **Navegador, datos ficticios, sin producción** (servidor local, Firebase simulado): cifras de Mes actual comprobadas a mano (ventas 500.000, gastos 100.000, resultado 400.000, 4 órdenes, ticket 125.000, OC por pagar 18.900 con 2 emitidas; domingo 29 en la semana del 23 y lunes 30 en la siguiente; un Timestamp que en UTC cae el 1 de diciembre sale el 30 de noviembre en Chile); día específico, rango, rango invertido, año y agrupaciones diaria/semanal/mensual/anual; perfil supervisor → «Sin acceso» con cero lecturas; falla de OC → aviso, tarjeta «—» y tabla «No disponible»; falla total → error con «Reintentar»; categoría con HTML se ve como texto (sin ejecutarse); **0 escrituras**; ningún RUT en pantalla; sin errores de consola; móvil 375 px sin scroll horizontal. Servidor detenido, pestaña cerrada, tamaño restablecido.
- Prueba estática: ni la página ni los módulos contienen `setDoc/updateDoc/addDoc/deleteDoc/runTransaction/writeBatch`, `innerHTML`, Functions ni Storage.

## Para el dueño (tras fusionar y tag)
1. **Antes de confiar en las cifras**, abrir la pantalla en producción y mirar la línea «Datos: …»: si hay órdenes «sin fecha», avisarme y las revisamos.
2. Comparar «Ventas netas» del mes con «Gastos e Ingresos» (mismo mes): deberían coincidir salvo las órdenes sin fecha, que aquí no se cuentan.
3. Que las OC pagadas no cuenten como gasto es la decisión D5-A; si prefieres lo contrario, es un cambio pequeño.

## Despliegue y reversa
Hosting solo, desde `C:\Despliegue\GravecareOps` en el tag que se cree tras fusionar: `firebase deploy --only hosting:gravecare-ops --project gravecare-2e8d2` (con `--project` y `--only`, nunca sin ellos). Reversa: publicar el tag anterior (`ops-planserv-24`): quita la pantalla y la entrada de menú; no hay datos que deshacer.

## Notas
- Con base negativa en el período anterior, la variación se calcula contra su valor absoluto (puede dar porcentajes grandes, p. ej. un día anterior con solo una nota de crédito). Es el criterio de la spec.
- El PR de esta etapa está apilado sobre el de la spec (#34): al fusionar, conviene fusionar primero #34.
