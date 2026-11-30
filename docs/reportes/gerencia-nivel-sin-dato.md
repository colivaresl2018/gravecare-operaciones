# Gerencia — «Niveles»: nivel = arreglo floral, sin nivel = «Sin dato»

**Fecha:** 2026-11-29 · **Rama:** `fix/gerencia-nivel-sin-dato` (desde `main`, tag `ops-planserv-28`) · **Estado:** listo para revisión. **No desplegado**: lo despliega el dueño.
**Origen:** el dueño respondió la pregunta D7 de la etapa 2: «nivel» es un tipo de arreglo floral (en la web: Standard, Premium, Deluxe).

## Qué cambia
- La tabla «Niveles» de «Gerencia» agrupa por el campo `nivel` de la orden. Si la orden **no trae nivel**, queda en **«Sin dato»**. Antes, en ese caso, se usaba el nombre del plan, lo que mezclaba «Plan 4» o «Plan 12» con arreglos florales.
- El texto bajo el título dice ahora: «Nivel del arreglo floral. Si la orden no trae nivel, se agrupa en «Sin dato».»
- Un `nivel` que no es texto (objeto, número) también queda en «Sin dato».

## Cuidados
- Solo cambia cómo se agrupa «Niveles»: planes, tipo de servicio, ventas, IVA y el resto de las cifras no cambian; los montos de «Niveles» siguen sumando la tarjeta «ventas por órdenes».
- Versiones de módulos subidas para que el navegador no mezcle copias en caché: `gerencia-datos.js` y `gerencia-clientes.js` pasan a `?v=ger5` en la página y en quien los importa.
- Ningún dato de Firestore se toca. Sin cambios en el repo de la web.

## Verificación
- TDD: la prueba de `filasVentas` y la de la página se escribieron antes y se vieron fallar. `node --test tests/ public/js/` → **1126 pasan, 0 fallan**.

## Despliegue y reversa
Hosting solo, desde `C:\Despliegue\GravecareOps` en el tag que se cree tras fusionar: `firebase deploy --only hosting:gravecare-ops --project gravecare-2e8d2` (siempre con `--project` y `--only`). Reversa: publicar `ops-planserv-28`.
