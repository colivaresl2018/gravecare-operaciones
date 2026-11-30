# Gerencia — etapa 4: proyección simple y posición simplificada

**Fecha:** 2026-11-29 · **Rama:** `feat/gerencia-etapa4` (desde `main`, tag `ops-planserv-27`) · **Estado:** listo para revisión. **No desplegado**: lo despliega el dueño.
**Spec:** `docs/reportes/spec-gerencia-dashboard.md` (R11, R12, D3-A, D4-A). Cierra las cuatro etapas. Anteriores: `gerencia-etapa1.md`, `gerencia-etapa2.md`, `gerencia-etapa3.md`.

## Qué se agrega a «Gerencia»
Todo sigue siendo solo lectura.
- **Posición simplificada** (R11): entradas del período con IVA (órdenes pagadas + ingresos manuales − notas de crédito), salidas con IVA (gastos), **flujo del período**, **OC emitidas por pagar** (a hoy, no del período) e **IVA por pagar estimado** del período (negativo = remanente a favor). Usa el filtro de fechas. Rotulada «no es un balance contable»: no incluye caja ni bancos, deudas, activos ni patrimonio.
- **Proyección de ventas y gastos** (R12, D4-A): regresión lineal por mínimos cuadrados sobre las ventas y los gastos **mensuales**, con gráfico de líneas (real continuo, proyección punteada), tabla por mes (ventas, gastos, resultado) y selector de 3, 6 o 12 meses (3 por defecto). Aviso fijo: «Proyección simple por tendencia lineal, no es una promesa de ventas».

## Reglas y cuidados
- **Sin IA y sin red** (D4-A): es solo cálculo en el navegador. No se llama a Vertex ni a ningún servicio; una prueba lo exige.
- **Mismas cifras de las tarjetas:** las ventas mensuales son órdenes pagadas + ingresos manuales − notas de crédito; los gastos son los gastos netos.
- **El mes en curso no entra al ajuste** (está incompleto y bajaría la tendencia); la proyección parte desde ese mes. La pantalla lo dice. *Decisión mía; si prefieres incluirlo, se cambia en una línea.*
- **Usa todo el historial**, no el filtro de fechas (el texto lo dice); los meses sin movimientos entre el primero con datos y el último cerrado cuentan como cero; no se inventan ceros antes del primer dato.
- **Menos de 3 meses cerrados con datos → «No hay datos suficientes para proyectar»**, con cuántos meses hay.
- **Nunca proyecta negativos:** se corta en 0 y el resultado se calcula con los valores cortados.
- **Si no se pudieron leer órdenes o gastos**, la proyección y la posición dicen «No disponible» (no se muestran a medias); si fallan solo las OC, esa fila dice «No disponible» en vez de $0.
- Con pocos meses de historia la tendencia puede ser muy sensible (es lo esperable de una recta); por eso el aviso y el mínimo de 3 meses.
- Cambios aditivos: módulos nuevos `gerencia-proyeccion.js` y `gerencia-proyeccion-vistas.js` (`?v=ger4`); los de las etapas 1 a 3 **no cambian**. Ningún dato de Firestore se toca.

## Archivos
Nuevos: `public/js/gerencia-proyeccion.js`, `gerencia-proyeccion-vistas.js` y sus pruebas. Tocados: `public/gerencia.html` (dos secciones, imports y pintado) y `tests/gerencia-pagina.test.mjs`. Ninguna otra pantalla, regla ni dato.

## Verificación
- TDD: pruebas escritas antes y vistas fallar. `node --test tests/ public/js/` → **1125 pasan, 0 fallan** (antes 1100). La regresión se prueba con puntos conocidos (pendiente e intersección exactas).
- Navegador local con Firebase simulado y datos ficticios (nunca producción), cifras comprobadas a mano: proyección 500.000 / 600.000 / 700.000 en ventas y 40.000 / 52.000 / 64.000 en gastos; posición con entradas $1.190.000, salidas $115.200, flujo $1.074.800, OC por pagar $18.900 e IVA $174.800; horizonte de 6 meses; historia insuficiente → mensaje claro y sin gráfico; falla de órdenes → «No disponible»; falla de OC → solo esa fila; celular (375 px) sin scroll horizontal; 0 escrituras; sin errores de consola. Servidor detenido y pestaña cerrada.

## Para el dueño
1. Con esta etapa quedan las cuatro de la spec. Falta desplegar: `ops-planserv-25` a `ops-planserv-27` (y el tag de esta etapa) y comparar las cifras reales contra «Gastos e Ingresos» antes de confiar en ellas.
2. Sigue pendiente tu respuesta sobre qué es «nivel» (informe de la etapa 2) y si quieres mapa base en la etapa 3.
3. Si más adelante quieres una lectura con IA de las tendencias (D4-B), es una etapa aparte: comparte la cuota de 5 consultas diarias y tiene costo.

## Despliegue y reversa
Hosting solo, desde `C:\Despliegue\GravecareOps` en el tag que se cree tras fusionar (`ops-planserv-28`): `firebase deploy --only hosting:gravecare-ops --project gravecare-2e8d2` (siempre con `--project` y `--only`). Reversa: publicar `ops-planserv-27` (vuelve a la etapa 3).
