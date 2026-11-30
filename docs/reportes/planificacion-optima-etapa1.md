# Reporte — «Planificación óptima», etapa 1 (opción A: solo reglas, sin IA)

- **Rama:** `feat/planificacion-optima-puntaje` · **Pedido por:** Christian Olivares (dueño) — «Sí, continúa con la planificación óptima» sobre la propuesta del PR #33.
- **Estado:** implementado y probado en local con un Firebase ficticio. **Sin desplegar.** El dueño aprueba la fusión, el tag y el despliegue.
- **Fecha:** 2026-11-29.

## 1. Qué se entregó
Un panel nuevo **«Planificación óptima (solo dueño)»** dentro de `planificacion-servicios.html`, debajo de «Sugerir rutas con IA». Es aditivo: lo que ya existía no cambia.

1. **Puntaje de problemas** (menos es mejor) para una ventana de **semana o mes** elegida con una fecha de referencia. Criterios y peso:

   | Criterio | Peso |
   |---|---|
   | Visita fuera de su día de ruta (el de la colección `rutas`) | 10 |
   | Visita en día no hábil (fin de semana o feriado) | 10 |
   | Visita atrasada (pendiente con fecha pasada) | 10 |
   | Visita sin operador | 5 |
   | Visitas sobre el tope por operador y día (**6**) | 2 |
   | Operador con ejes distintos el mismo día | 1 |

2. **Propuestas por reglas** (cambio de fecha o de operador de una visita), cada una con el motivo y cuánto baja el puntaje. Se aceptan solo si el puntaje total baja.
3. **Aprobar en dos pasos** (primer clic «Confirmar», segundo clic guarda) y **Descartar** (la propuesta no se vuelve a ofrecer). Tras cada aprobación se recalcula todo.
4. Aviso visible: «Propuestas por reglas, sin IA. No se guarda nada hasta que apruebes cada una…».

## 2. Decisiones del dueño aplicadas
- **Opción A:** solo reglas, sin IA ni llamadas a Functions (una prueba lo impide).
- **Tope de 6 visitas por operador y día.**
- **Día de ruta = lo cargado hoy en `rutas`** (nada copiado en el código).
- Solo el **dueño** (`staff.dueno === true`) ve el panel; aprobar además exige poder editar.

## 3. Rulings que tomé (para que el dueño los vea)
1. **Kilómetros omitidos:** no hay coordenadas confiables para todos los cementerios; medir distancia sería inventar. El criterio de dispersión usa el eje.
2. **Visitas atrasadas se cuentan aunque queden fuera de la ventana**, para que el puntaje no las esconda.
3. **Rancagua–Machalí no se mezcla con Santiago:** a una visita de Rancagua no se le propone operador y a una de Santiago no se le propone un operador que ese día ya tiene visitas de Rancagua.
4. **Solo se propone mover fechas tentativas** (calculadas por el plan). Las confirmadas con el cliente y las Spot (las elige el cliente) no se mueven; de una Spot, a lo más se propone operador.
5. **Visitas realizadas o en revisión, sin cementerio o «Sin eje»:** no se tocan.
6. **Fecha nunca anterior al pago** y el orden de las visitas de una misma orden se mantiene.

## 4. Cómo escribe (contrato de datos)
No hay una escritura nueva. Aprobar usa **el mismo guardado de la edición de visitas (B7)** — `planificacion-edicion-db.js` — extraído en una sola función de la página, `guardarCambioDeVisita`, que ahora comparten el modal «Editar» y el panel. Escribe en `ordenes/{id}` solo las claves de esa visita (las mismas de antes: `fechasPorVisita.Vn`, `fechaProgramada`, `proximaVisita` u `operadoresPorVisita.Vn`). **Sin colecciones, campos ni rutas de Storage nuevos; sin cambios de reglas.** El dueño ya podía hacer exactamente estos cambios a mano.

## 5. Archivos
- Nuevo `public/js/puntaje-planificacion.js` (lógica pura) y `public/js/puntaje-vistas.js` (presentación; todo texto por `textContent`, nunca HTML).
- `public/planificacion-servicios.html`: el panel, sus funciones y la función compartida de guardado.
- Pruebas: `puntaje-planificacion.test.mjs` (26), `puntaje-vistas.test.mjs` (11), `tests/planificacion-optima-pagina.test.mjs`.
- **Prueba existente ajustada** (`tests/planificacion-edicion-pagina.test.mjs`): ya no busca «guardar → aplicar» dentro de `confirmarEdicion`, sino que comprueba que `confirmarEdicion` guarda por `guardarCambioDeVisita` y que esa función aplica el cambio local **después** de guardar. Misma garantía; solo cambió el lugar. Las pruebas de «una sola escritura» (`updateDoc` inyectado una vez, una sola llamada a `guardarCambioFecha(` y a `guardarCambioOperador(`) **no se tocaron** y pasan.
- Imports nuevos con `?v=opt1` (la misma versión en la página y en el módulo de vistas), según la lección de las versiones mezcladas.

## 6. Verificación
- `node --test tests/ public/js/` → **1172 pruebas, 1172 en verde.**
- En navegador con Firebase ficticio (nada salió a la red):
  - Dueño: ve el panel. Con datos inventados (Planes y Spot) el puntaje era 52 y con las 6 propuestas quedaba en 0; los motivos y los números cuadran con los criterios.
  - **Aprobar:** el primer clic no escribe y cambia el botón a «Confirmar»; el segundo hace **una** escritura (la de B7), la lista se refresca sin recargar y el puntaje se recalcula (52 → 42).
  - **Descartar:** cero escrituras, la propuesta desaparece y no vuelve.
  - Administrador no dueño y operador: el panel no aparece y no hay escrituras.
  - Móvil (375 px): sin scroll horizontal. Sin errores en consola.

## 7. Plan de despliegue y reversa
- **Despliegue (solo el dueño),** desde el clon limpio `C:\Despliegue\GravecareOps` en el tag que se cree tras fusionar, con `--project gravecare-2e8d2 --only hosting:gravecare-ops`. Solo Hosting; no toca reglas ni datos.
- **Antes de desplegar:** fusionar también el PR #39 (corrección de «nivel → Sin dato» en Gerencia) si se quiere que vaya en el mismo tag.
- **Reversa:** volver a desplegar el tag anterior (`ops-planserv-28`, o el tag con el PR #39 si ya está en producción). No hay datos que revertir: el panel no guarda nada por sí solo; las visitas que el dueño apruebe quedan como cambios manuales de B7 (se pueden volver a editar a mano).

## 8. Pendiente / fuera de alcance
- Etapa 2 (si el dueño la quiere): sugerencias con IA sobre este mismo puntaje.
- La optimización es voraz (una propuesta a la vez); no busca el mínimo global. Para las cantidades de visitas actuales basta; se revisa si crece.
