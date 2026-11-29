# Gerencia — etapa 3: clientes nuevos por comuna con mapa

**Fecha:** 2026-11-29 · **Rama:** `feat/gerencia-etapa3` (desde `main`, tag `ops-planserv-26`) · **Estado:** listo para revisión. **No desplegado**: lo despliega el dueño.
**Spec:** `docs/reportes/spec-gerencia-dashboard.md` (R4 «Clientes nuevos», R11, D2-A, D8-A). Etapas anteriores: `gerencia-etapa1.md`, `gerencia-etapa2.md`.

## Qué se agrega a «Gerencia»
Todo sigue siendo solo lectura y respeta el filtro de fechas.
- **Tarjeta «Clientes nuevos»** (la séptima), con la comparación contra el período anterior.
- **Sección «Clientes nuevos por comuna»:** tabla (comuna, clientes nuevos, % del total, si aparece en el mapa) y un **mapa de burbujas**: cada burbuja es una comuna, más grande y más intensa cuanto más clientes nuevos; puntos grises de referencia para ubicarse.
- Una línea de **cobertura** que dice de dónde salió la comuna y qué no se pudo usar (ver abajo).

## Cómo se cuenta (D2-A)
- **Cliente** = RUT distinto entre las órdenes con pago real (mismo criterio de «orden pagada» del resto de Gerencia: estado Confirmado, sin órdenes de prueba de integración).
- **Nuevo** = su **primera** orden pagada cae dentro del período. Se mira todo el historial: quien compró en septiembre y vuelve a comprar en noviembre **no** es nuevo en noviembre. Un cliente con dos órdenes en el período cuenta una vez.
- El mismo RUT escrito distinto (con o sin puntos y guion, mayúsculas) es un solo cliente.
- **Comuna:** la del titular si es una comuna conocida; si no, la del cementerio (catálogo de la web); si no, «Sin comuna». Una dirección escrita a mano en el campo comuna **no** se usa ni se muestra. Si la primera orden no trae comuna, se usa la de su primera orden que sí la tenga.
- «Sin comuna» queda siempre al final de la tabla aunque tenga más clientes; la tabla suma el total de la tarjeta (hay prueba).

## Privacidad
El RUT se usa solo en memoria como clave para no contar dos veces. **No se muestra, no se imprime y no sale de la capa de datos**: las filas internas solo llevan id, fecha, comuna y de dónde salió la comuna; no llevan nombre, correo, teléfono ni dirección. Hay pruebas que lo exigen (módulos y página). En el navegador de prueba el RUT y el nombre ficticios no aparecen en la página.

## Desviación de la spec que debes conocer (D8-A)
La spec decía «círculos con Google Maps». **No se usó Google Maps**: pide una clave de API y la regla 7 prohíbe claves en el código servido (la página de «Mapa» actual tiene una embebida; no se copió). El mapa es un **SVG propio**, sin servicios externos, que además funciona sin conexión a mapas y se puede probar. Costo: no hay mapa base (calles) debajo, solo las burbujas y los puntos de referencia. Si prefieres mapa base, se puede agregar después con una clave restringida por dominio que pongas tú, o con Leaflet + OpenStreetMap (sin clave, con tráfico a un tercero): dime cuál.

## Datos de referencia (aproximados)
- **Cementerio → comuna:** copia del catálogo de la web (`cementerios.json`, versión 2). Ojo: ese catálogo pone «Parque del Recuerdo de Padre Hurtado» en **Peñaflor** (CUT 13605, revisado por el dueño el 29-oct); se respetó el catálogo. Un nombre que usan varios cementerios («Parque Sendero», «Cementerio Católico», «Parque del Recuerdo») es ambiguo y **no da comuna**.
- **Ubicación de cada comuna:** centro aproximado (las 52 de la Región Metropolitana y 11 de O'Higgins cercanas a Rancagua), puesto a mano para dibujar. Una comuna fuera de esa lista se cuenta en la tabla (columna «En el mapa»: No) pero no se dibuja. Si aparecen muchas, se agregan.
- Si en producción las comunas vienen escritas distinto (p. ej. «Stgo.»), irán a «Sin comuna»: la línea de cobertura lo muestra y se puede ampliar la lista de nombres.

## Límites conocidos
- Órdenes pagadas **sin RUT válido** (7 u 8 dígitos y verificador) no se pueden asignar a un cliente: no cuentan y se informa cuántas. No se valida el dígito verificador.
- Órdenes pagadas sin fecha válida se dejan fuera y se informan. Si la primera compra real de alguien no tiene fecha, esa persona podría aparecer como «nueva» más tarde. Esas cifras son del historial completo, no del período (el texto lo dice).
- Si no se pudieron leer las órdenes: tarjeta «—», tabla y mapa dicen «No disponible» (nunca «0 clientes nuevos»).

## Archivos
Nuevos: `public/js/gerencia-comunas.js`, `gerencia-clientes.js`, `gerencia-mapa.js` (+ pruebas `.test.mjs`). Tocados: `public/gerencia.html` (sección, tarjeta, imports) y `tests/gerencia-pagina.test.mjs`. Los módulos de las etapas 1 y 2 **no cambian**. Los módulos nuevos van con `?v=ger3`; los que ya existían siguen en `?v=ger2` y la prueba de versiones lo exige. Ninguna otra pantalla, regla ni dato.

## Verificación
- TDD: pruebas escritas antes y vistas fallar. `node --test tests/ public/js/` → **1100 pasan, 0 fallan** (antes 1071).
- Navegador local con Firebase simulado y datos ficticios (nunca producción): 7 clientes nuevos con 3 por comuna del titular, 1 por cementerio y 3 sin comuna; un cliente antiguo que vuelve a comprar no cuenta como nuevo; RUT sin formato idéntico se une; comuna con HTML y dirección escrita a mano van a «Sin comuna» y se ven como texto; falla de órdenes → «No disponible»; día sin clientes nuevos → mensaje claro; celular (375 px) sin scroll horizontal; perfil sin permiso → acceso denegado sin leer nada; 0 escrituras; sin errores de consola.
- **Error encontrado en ese ensayo y corregido con prueba nueva:** la tarjeta decía «sin datos en el período anterior» porque el rango anterior no trae la marca `ok`; ahora compara bien (7 vs. 1, +600 % en el ensayo). Servidor detenido y pestaña cerrada.

## Para el dueño
1. Despliega `ops-planserv-25` y `ops-planserv-26` si aún no lo hiciste (esta etapa se apoya en ellas) y compara las cifras con «Gastos e Ingresos».
2. Decide si quieres mapa base (ver «Desviación»).
3. Sigue pendiente tu respuesta sobre qué es «nivel» (informe de la etapa 2).

## Despliegue y reversa
Hosting solo, desde `C:\Despliegue\GravecareOps` en el tag que se cree tras fusionar (`ops-planserv-27`): `firebase deploy --only hosting:gravecare-ops --project gravecare-2e8d2` (siempre con `--project` y `--only`). Reversa: publicar `ops-planserv-26` (vuelve a la etapa 2).

## Falta
Etapa 4: proyección lineal (mínimos cuadrados mensual, 3 meses, desde 3 meses de datos) y posición simplificada (flujo, OC por pagar, IVA por pagar), rotulada «no es un balance contable».
