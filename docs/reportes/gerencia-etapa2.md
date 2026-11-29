# Gerencia — etapa 2: planes, niveles, tipo de servicio y estado de resultados

**Fecha:** 2026-11-29 · **Rama:** `feat/gerencia-etapa2` (desde `main`, tag `ops-planserv-25`) · **Estado:** listo para revisión. **No desplegado**: lo despliega el dueño.
**Spec:** `docs/reportes/spec-gerencia-dashboard.md` (R6, R10, D3, D7). Etapa 1: `docs/reportes/gerencia-etapa1.md`.

## Qué se agrega a «Gerencia»
Todo sigue siendo solo lectura y respeta el filtro de fechas ya existente.
- **Planes vendidos** (R6): órdenes y monto neto por plan, de mayor a menor, con % del monto.
- **Niveles** (D7): igual, por el campo `nivel` de la orden; si la orden no trae nivel se usa el nombre del plan (la pantalla lo dice).
- **Tipo de servicio** (R6): Plan anual vs. Spot, con su participación. Spot = `tipoServicio === 'SPOT'` o plan que dice «Spot» (mismo criterio que Planificación; se reutiliza su función, no se copia).
- **Estado de resultados gerencial** (R10, D3-A): ventas por órdenes pagadas + ingresos manuales − notas de crédito = **ingresos netos**; gastos netos por categoría; **resultado del período** y **margen**. Rotulado «vista de gestión, no es un estado financiero contable»; no se llama «balance».
- **IVA del período, aparte del resultado:** débito (IVA de las órdenes, de los ingresos manuales con documento afecto y de las notas de crédito, que restan), crédito (gastos con documento afecto) y saldo estimado. «Afecto» = Factura Afecta, Boleta Venta o Nota de Crédito (la misma regla de «Gastos e Ingresos»; una boleta de honorarios no da crédito).

## Reglas y cuidados
- Planes, niveles y tipo salen **solo de órdenes** pagadas (los ingresos manuales no son «planes vendidos»); sus montos suman exactamente la tarjeta «ventas por órdenes». El resultado del estado es el mismo número de la tarjeta «Resultado» (hay prueba).
- Lo que falta (plan, nivel) se agrupa en «Sin dato»; un plan que viene como objeto y no como texto también. Nada se inventa.
- Si no se pudieron leer las órdenes, planes/niveles/tipo/estado de resultados dicen «No disponible» (no «sin ventas»); si fallan órdenes o gastos, el estado de resultados no se muestra a medias.
- Margen sin ingresos → «Sin ingresos» (no ∞).
- Cambios de datos solo aditivos en las filas internas: las ventas llevan además `plan`, `nivel` y `tipoServicio`; las notas de crédito llevan `iva`. Ningún dato de Firestore se toca.
- Versión de módulos `?v=ger2` (página y entre módulos); la prueba de versiones lo exige. Un navegador con la página anterior en caché sigue funcionando (los módulos nuevos solo agregan exportaciones).

## Archivos
Tocados: `public/gerencia.html`, `public/js/gerencia-datos.js`, `gerencia-calculos.js`, `gerencia-vistas.js` y sus pruebas, `tests/gerencia-pagina.test.mjs`. Ninguna otra pantalla, reglas ni datos.

## Verificación
- TDD: pruebas escritas antes y vistas fallar (también una prueba existente que fijaba la forma de las filas se actualizó a propósito, no se borró). `node --test tests/ public/js/` → **1071 pasan, 0 fallan** (antes 1060).
- Navegador local, Firebase simulado, datos ficticios (nunca producción): planes, niveles, tipo, ingresos, gastos, resultado, margen e IVA comprobados a mano (p. ej. IVA débito 95.000, crédito 15.200, saldo 79.800; Spot 20 %); falla de órdenes → tablas «No disponible» y aviso; texto con HTML se ve como texto; 0 escrituras; sin errores de consola; el nombre y RUT de prueba no aparecen. Servidor detenido y pestaña cerrada.

## Para el dueño
1. **Confirma qué es «nivel»** (D7): hoy usamos el campo `nivel` de la orden y, si no existe, el nombre del plan. Si no hay órdenes con `nivel`, «Niveles» se verá igual a «Planes vendidos»; dime si «nivel» es otra cosa (p. ej. 4, 6 o 12 visitas) y lo ajusto.
2. El estado de resultados es de gestión: no incluye depreciaciones, deudas, caja ni lo devengado. Para eso haría falta una fuente contable (decisión D3).

## Despliegue y reversa
Hosting solo, desde `C:\Despliegue\GravecareOps` en el tag que se cree tras fusionar: `firebase deploy --only hosting:gravecare-ops --project gravecare-2e8d2` (siempre con `--project` y `--only`). Reversa: publicar `ops-planserv-25` (vuelve a la etapa 1).

## Falta (etapas siguientes)
Etapa 3: clientes nuevos por comuna con mapa. Etapa 4: proyección lineal y posición simplificada.
