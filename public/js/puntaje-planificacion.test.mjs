// «Planificación óptima» (PR #33, opción A: solo reglas, sin IA): puntaje de problemas y propuestas válidas.
// Lógica pura: sin Firebase ni DOM. Ejecutar: node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularPuntaje, proponerCambios, aplicarPropuestaEnFilas, ventanaDe, TOPE_VISITAS_DIA, PESOS } from './puntaje-planificacion.js';

// 2026-11-30 es lunes; 12-01 martes; 12-02 miércoles; 12-05 sábado; 12-06 domingo; 12-08 martes feriado (Inmaculada Concepción).
const HOY = '2026-11-30';
const feriados = { nombre: (iso) => (iso === '2026-12-08' ? 'Inmaculada Concepción' : null) };
const VENTANA = { desde: '2026-11-30', hasta: '2026-12-13' };

let n = 0;
/** Fila de planificación con valores por defecto «sin problemas»: martes, día de ruta martes, con operador. */
const fila = (o = {}) => ({
  docId: o.docId ?? `ORD-${++n}`, visitaNumero: 1, visitaTotal: 1, lista: 'planes', numeroOrden: 'N1', cliente: 'X',
  cementerio: 'Cementerio Uno', eje: 'Eje Norte', diaRuta: 2, fechaIso: '2026-12-01', esTentativa: true,
  operador: 'Ana', estadoClave: 'pendiente', terminada: false, ...o,
});
const base = { hoy: HOY, feriados, ventana: VENTANA };

test('una visita en su día de ruta, hábil, con operador y sin carga extra no suma problemas', () => {
  const p = calcularPuntaje([fila()], base);
  assert.equal(p.total, 0);
  assert.deepEqual(Object.values(p.criterios).map((c) => c.cantidad), [0, 0, 0, 0, 0, 0]);
});

test('criterio 1: visita fuera de su día de ruta suma el peso de «fuera de ruta»', () => {
  const p = calcularPuntaje([fila({ fechaIso: '2026-12-02' })], base); // miércoles, la ruta es martes
  assert.equal(p.criterios.fueraDeRuta.cantidad, 1);
  assert.equal(p.total, PESOS.fueraDeRuta);
});

test('criterio 2: sábado, domingo y feriado son día no hábil; una visita Spot (fecha del cliente) no cuenta en los criterios de fecha', () => {
  const filas = [
    fila({ fechaIso: '2026-12-05', diaRuta: 6 }), fila({ fechaIso: '2026-12-06', diaRuta: null }), fila({ fechaIso: '2026-12-08' }),
    fila({ lista: 'spot', fechaIso: '2026-12-05', diaRuta: 2 }),
  ];
  assert.equal(calcularPuntaje(filas, base).criterios.diaNoHabil.cantidad, 3);
  assert.equal(calcularPuntaje([filas[3]], base).total, 0);
});

test('criterio 3: pendiente con fecha anterior a hoy es atrasada, aunque esté fuera de la ventana; una visita hecha no cuenta; Spot no cuenta', () => {
  const filas = [fila({ fechaIso: '2026-11-17' }), fila({ fechaIso: '2026-11-17', estadoClave: 'completada', terminada: true }),
    fila({ fechaIso: '2026-11-17', estadoClave: 'en revision' }), fila({ lista: 'spot', fechaIso: '2026-11-17' })];
  const p = calcularPuntaje(filas, base);
  assert.equal(p.criterios.atrasada.cantidad, 1);
});

test('criterio 4: sin operador («Sin asignar» o vacío) dentro de la ventana; fuera de la ventana no', () => {
  const filas = [fila({ operador: 'Sin asignar' }), fila({ operador: '' }), fila({ operador: 'Sin asignar', fechaIso: '2026-12-22' }), fila({ operador: undefined, lista: 'spot', fechaIso: '2026-12-02' })];
  assert.equal(calcularPuntaje(filas, base).criterios.sinOperador.cantidad, 3);
});

test('criterio 5: carga sobre el tope por operador y día; informa la carga máxima y la diferencia entre el que más y el que menos tiene', () => {
  assert.equal(TOPE_VISITAS_DIA, 6);
  const filas = [
    ...Array.from({ length: 8 }, () => fila({ operador: 'Ana' })),
    ...Array.from({ length: 2 }, () => fila({ operador: 'Beto' })),
  ];
  const p = calcularPuntaje(filas, base);
  assert.equal(p.criterios.carga.cantidad, 2); // 8 − 6
  assert.equal(p.cargaMaxima, 8);
  assert.equal(p.diferenciaCarga, 6); // 8 − 2
  assert.equal(calcularPuntaje(filas, { ...base, tope: 8 }).criterios.carga.cantidad, 0);
});

test('criterio 6: un operador con ejes distintos el mismo día suma (ejes − 1); «Sin eje» no cuenta', () => {
  const filas = [fila({ eje: 'Eje Norte' }), fila({ eje: 'Eje Sur' }), fila({ eje: 'Sin eje', diaRuta: null })];
  assert.equal(calcularPuntaje(filas, base).criterios.dispersion.cantidad, 1);
});

test('solo cuentan las visitas pendientes: una realizada o en revisión no suma carga ni problemas', () => {
  const filas = [fila({ fechaIso: '2026-12-02', estadoClave: 'en revision' }), fila({ fechaIso: '2026-12-02', terminada: true, estadoClave: 'completada' })];
  assert.equal(calcularPuntaje(filas, base).total, 0);
});

test('ventanaDe: semana (lunes a domingo) y mes de una fecha', () => {
  assert.deepEqual(ventanaDe('2026-12-02', 'semana'), { desde: '2026-11-30', hasta: '2026-12-06' });
  assert.deepEqual(ventanaDe('2026-12-02', 'mes'), { desde: '2026-12-01', hasta: '2026-12-31' });
  assert.equal(ventanaDe('no-es-fecha', 'semana'), null);
});

// ---------------------------------------------------------------- propuestas
const pagoDe = () => null;
const proponer = (filas, extra = {}) => proponerCambios(filas, { ...base, operadores: ['Ana', 'Beto', 'Carla'], pagoDe, ...extra });

test('propone mover una visita tentativa fuera de ruta al próximo día de ruta, con motivo y efecto', () => {
  const r = proponer([fila({ docId: 'A', fechaIso: '2026-12-02' })]); // miércoles → martes 12-08 es feriado → martes 12-15
  assert.equal(r.propuestas.length, 1);
  const p = r.propuestas[0];
  assert.deepEqual([p.tipo, p.docId, p.de, p.a], ['fecha', 'A', '2026-12-02', '2026-12-15']);
  assert.match(p.motivo, /día de ruta/i);
  assert.ok(p.delta < 0);
  assert.ok(r.despues.total < r.antes.total);
});

test('salta los feriados al buscar el día de ruta', () => {
  const r = proponer([fila({ docId: 'A', fechaIso: '2026-12-05', diaRuta: 2 })]); // sábado: el martes siguiente es feriado
  assert.equal(r.propuestas[0].a, '2026-12-15');
});

test('una visita atrasada se propone desde hoy en adelante (nunca al pasado)', () => {
  const r = proponer([fila({ docId: 'A', fechaIso: '2026-11-17' })]);
  assert.equal(r.propuestas[0].a, '2026-12-01'); // primer martes desde hoy (lunes 30/11)
});

test('regla: una fecha ya confirmada con el cliente (no tentativa) no se propone mover', () => {
  assert.equal(proponer([fila({ fechaIso: '2026-12-02', esTentativa: false })]).propuestas.length, 0);
});

test('regla: Spot no recibe cambio de fecha; sin operador se le propone uno', () => {
  const r = proponer([fila({ lista: 'spot', fechaIso: '2026-12-05', operador: 'Sin asignar' })]);
  assert.deepEqual(r.propuestas.map((p) => p.tipo), ['operador']);
});

test('regla: una visita realizada o en revisión no se mueve ni se reasigna', () => {
  assert.equal(proponer([fila({ fechaIso: '2026-12-02', estadoClave: 'en revision', operador: 'Sin asignar' })]).propuestas.length, 0);
});

test('regla: la fecha propuesta no es anterior a la fecha del pago', () => {
  const r = proponer([fila({ docId: 'A', fechaIso: '2026-11-17' })], { pagoDe: () => '2026-12-09' });
  assert.equal(r.propuestas[0].a, '2026-12-15'); // martes 12-08 es anterior al pago y 12-15 es el siguiente
});

test('regla: el orden de las visitas de una orden se mantiene (la nueva fecha queda después de la anterior y antes de la siguiente)', () => {
  const filas = [
    fila({ docId: 'A', visitaNumero: 1, fechaIso: '2026-12-01' }),
    fila({ docId: 'A', visitaNumero: 2, fechaIso: '2026-12-02' }), // fuera de ruta: el martes libre sería 12-15…
    fila({ docId: 'A', visitaNumero: 3, fechaIso: '2026-12-10' }), // …pero la visita 3 es el 12-10: no cabe
  ];
  const r = proponer(filas);
  assert.equal(r.propuestas.filter((p) => p.tipo === 'fecha' && p.visitaNumero === 2).length, 0);
});

test('regla: una visita sin eje conocido o sin cementerio no se toca', () => {
  const sinEje = fila({ eje: 'Sin eje', diaRuta: null, fechaIso: '2026-12-05', operador: 'Sin asignar' });
  const sinCementerio = fila({ cementerio: '', operador: 'Sin asignar' });
  assert.equal(proponer([sinEje, sinCementerio]).propuestas.length, 0);
});

test('sin operador: propone el operador con menos visitas ese día', () => {
  const filas = [fila({ docId: 'X', operador: 'Sin asignar' }), fila({ operador: 'Ana' }), fila({ operador: 'Ana' }), fila({ operador: 'Beto' })];
  const p = proponer(filas).propuestas.find((q) => q.docId === 'X');
  assert.deepEqual([p.tipo, p.a], ['operador', 'Carla']); // Carla no tiene visitas
});

test('regla: Rancagua–Machalí no se mezcla con Santiago (ni se asigna a un operador de Santiago, ni al revés)', () => {
  const filas = [
    fila({ docId: 'R', operador: 'Sin asignar', eje: 'Rancagua - Machalí' }),
    fila({ docId: 'S', operador: 'Sin asignar', eje: 'Eje Norte' }),
    fila({ operador: 'Beto', eje: 'Rancagua - Machalí' }), // Beto trabaja Rancagua ese día
  ];
  const r = proponer(filas, { operadores: ['Ana', 'Beto'] });
  assert.equal(r.propuestas.filter((p) => p.docId === 'R').length, 0, 'una visita de Rancagua no recibe operador propuesto');
  assert.equal(r.propuestas.find((p) => p.docId === 'S').a, 'Ana', 'una de Santiago no va con el operador que está en Rancagua');
});

test('carga: reasigna el exceso sobre el tope a un operador con holgura, de preferencia del mismo eje', () => {
  const filas = [
    ...Array.from({ length: 7 }, (_, i) => fila({ docId: `C${i}`, operador: 'Ana', eje: 'Eje Norte' })),
    fila({ docId: 'B1', operador: 'Beto', eje: 'Eje Norte' }),
    fila({ docId: 'K1', operador: 'Carla', eje: 'Eje Sur' }),
  ];
  const r = proponer(filas, { operadores: ['Ana', 'Beto', 'Carla'] });
  assert.equal(r.propuestas.length, 1);
  assert.deepEqual([r.propuestas[0].tipo, r.propuestas[0].de, r.propuestas[0].a], ['operador', 'Ana', 'Beto']);
  assert.equal(r.despues.criterios.carga.cantidad, 0);
});

test('cada propuesta mejora el puntaje (delta < 0) y el puntaje de después es el de aplicarlas todas', () => {
  const filas = [fila({ docId: 'A', fechaIso: '2026-12-02', operador: 'Sin asignar' }), fila({ docId: 'B', fechaIso: '2026-11-17' })];
  const r = proponer(filas);
  assert.ok(r.propuestas.length >= 2);
  assert.ok(r.propuestas.every((p) => p.delta < 0));
  const final = r.propuestas.reduce((acc, p) => aplicarPropuestaEnFilas(acc, p), filas);
  assert.equal(calcularPuntaje(final, base).total, r.despues.total);
});

test('no modifica las filas de entrada y el resultado es repetible', () => {
  const filas = [fila({ docId: 'A', fechaIso: '2026-12-02' }), fila({ docId: 'B', operador: 'Sin asignar' })];
  const copia = JSON.stringify(filas);
  const a = proponer(filas);
  const b = proponer(filas);
  assert.equal(JSON.stringify(filas), copia);
  assert.deepEqual(a, b);
});

test('aplicarPropuestaEnFilas cambia solo la visita indicada y no muta la original', () => {
  const filas = [fila({ docId: 'A' }), fila({ docId: 'B' })];
  const nuevas = aplicarPropuestaEnFilas(filas, { tipo: 'operador', docId: 'B', visitaNumero: 1, lista: 'planes', a: 'Beto' });
  assert.equal(filas[1].operador, 'Ana');
  assert.deepEqual(nuevas.map((f) => f.operador), ['Ana', 'Beto']);
});

test('las propuestas descartadas (excluir) no se vuelven a proponer y el puntaje de después no las cuenta', () => {
  const filas = [fila({ docId: 'A', fechaIso: '2026-12-02' }), fila({ docId: 'B', operador: 'Sin asignar' })];
  const todas = proponer(filas);
  const idFecha = todas.propuestas.find((p) => p.tipo === 'fecha').id;
  const sin = proponer(filas, { excluir: [idFecha] });
  assert.equal(sin.propuestas.some((p) => p.id === idFecha), false);
  assert.equal(sin.propuestas.length, todas.propuestas.length - 1);
  assert.ok(sin.despues.total > todas.despues.total);
});

test('sin visitas o con datos raros no falla', () => {
  assert.equal(calcularPuntaje([], base).total, 0);
  assert.equal(calcularPuntaje(null, base).total, 0);
  assert.deepEqual(proponer(null).propuestas, []);
  assert.doesNotThrow(() => calcularPuntaje([null, 5, {}], base));
});
