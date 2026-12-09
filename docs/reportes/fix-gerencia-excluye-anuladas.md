# Reporte — Gerencia ya no suma las ventas anuladas

- **Pedido por:** Christian Olivares (dueño), 2026-12-09: «revisa en el portal la pestaña Gerencia, por qué está sumando las ventas anuladas».
- **Rama:** `fix/gerencia-excluye-anuladas` (un tema, solo lógica; sin cambios visuales).

## Causa
El botón **Anular** de «Gastos e Ingresos» escribe `anulacion.estado = 'anulada'` en la orden (spec 086, B-9). «Gastos e Ingresos» excluye esas órdenes (`gastos-ingresos.html`), pero Gerencia decidía qué es venta solo con `cuentaComoIngreso` (pagada, Confirmada y no de prueba), que no mira la anulación. Caso real: `ORD-1796835102529158` ($66.990, compra de prueba de Mercado Pago, anulada el 9-12-2026) seguía sumando.

## Cambios
- `public/js/gerencia-datos.js`: `filasVentas` descarta las órdenes con `estaAnulada(orden)` (helper que ya existía en `orden-pagada.js`); cuentan en `cobertura.noContadas`.
- `public/js/gerencia-clientes.js`: `filasClientes` igual (una compra anulada no hace cliente).
- `public/gerencia.html` y `gerencia-clientes.js`: `?v=ger5` → `?v=ger6` en los imports de `gerencia-datos.js` y `gerencia-clientes.js` (invalida la caché del navegador; la prueba CA12 exige que coincidan).
- Pruebas nuevas (vistas fallar antes): 3 casos en `gerencia-datos.test.mjs` y `gerencia-clientes.test.mjs`.

## Decisiones (Ruling)
- No se agregó un campo nuevo a `cobertura` (una prueba existente fija su forma exacta): las anuladas van dentro de `noContadas`, sin cambio de pantalla.
- Una anulación con otro `estado` o malformada (texto, arreglo) NO excluye la venta: solo `anulacion.estado === 'anulada'`, igual que `estaAnulada`.
- Las notas de crédito siguen restando por separado. Una venta anulada NO debe tener además nota de crédito (se descontaría dos veces); es el criterio de «Gastos e Ingresos». Lo confirma el dueño con su contador.

## Verificación
`node --test tests/ public/js/`: 1199 de 1199 pasan.

## Plan de despliegue (lo ejecuta el dueño)
Tras fusionar el PR, desde `C:\Despliegue\GravecareOps` en el tag que se indique: `firebase deploy --only hosting:gravecare-ops --project gravecare-2e8d2`. Después recargar Gerencia con Ctrl+F5 y comprobar que el total del período ya no incluye la venta anulada.

## Reversa
Volver al tag anterior y publicar de nuevo el hosting. No hay cambios de datos, reglas ni funciones.
