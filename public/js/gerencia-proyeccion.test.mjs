// Spec Gerencia (etapa 4, R11 y R12 / D3-A y D4-A): proyección simple por tendencia lineal y posición simplificada. Lógica pura, sin Firebase ni DOM.
// CA11: regresión exacta con puntos conocidos; menos de 3 meses con datos → «sin datos suficientes»; nunca proyecta negativos.
// Ejecutar: node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { regresionLineal, proyeccionMensual, posicionSimplificada, MESES_MINIMOS } from './gerencia-proyeccion.js';

const venta = (fecha, neto) => ({ id: fecha + neto, fecha, bruto: Math.round(neto * 1.19), neto, iva: Math.round(neto * 0.19) });
const gasto = (fecha, neto, categoria = 'Otros') => ({ id: 'g' + fecha + neto, tipo: 'Gasto', fecha, categoria, neto, impuesto: 0, total: neto, dte: 'Factura Afecta' });
const mes = (m, neto) => venta(`2026-${m}-10`, neto);
const claves = (lista) => lista.map((x) => x.clave);

test('regresionLineal: puntos conocidos dan pendiente e intersección exactas (x = 0, 1, 2…)', () => {
  assert.deepEqual(regresionLineal([10, 20, 30, 40, 50, 60]), { pendiente: 10, interseccion: 10 });
  assert.deepEqual(regresionLineal([5, 5, 5]), { pendiente: 0, interseccion: 5 });
  const r = regresionLineal([2, 4, 5, 4, 5, 7]);
  assert.ok(Math.abs(r.pendiente - 81 / 105) < 1e-12);
  assert.ok(Math.abs(r.interseccion - (27 - (81 / 105) * 15) / 6) < 1e-12);
});

test('regresionLineal: con menos de 2 puntos no hay recta', () => {
  assert.equal(regresionLineal([]), null);
  assert.equal(regresionLineal([7]), null);
  assert.equal(regresionLineal(undefined), null);
});

test('MESES_MINIMOS es 3 (R12)', () => assert.equal(MESES_MINIMOS, 3));

test('CA11: seis meses cerrados con tendencia exacta → proyecta los 3 meses siguientes desde el mes en curso (que no entra al ajuste)', () => {
  const datos = {
    ventas: [mes('05', 100000), mes('06', 200000), mes('07', 300000), mes('08', 400000), mes('09', 500000), mes('10', 600000), venta('2026-11-03', 999999)], // noviembre es parcial: no cuenta
    movimientos: ['05', '06', '07', '08', '09', '10'].map((m) => gasto(`2026-${m}-12`, 50000)),
  };
  const p = proyeccionMensual(datos, '2026-11-15');
  assert.equal(p.suficiente, true);
  assert.deepEqual(claves(p.historia), ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10']);
  assert.deepEqual(p.historia.map((h) => h.ventas), [100000, 200000, 300000, 400000, 500000, 600000]);
  assert.deepEqual(claves(p.proyeccion), ['2026-11', '2026-12', '2027-01']);
  assert.deepEqual(p.proyeccion.map((x) => x.ventas), [700000, 800000, 900000]);
  assert.deepEqual(p.proyeccion.map((x) => x.gastos), [50000, 50000, 50000]);
  assert.deepEqual(p.proyeccion.map((x) => x.resultado), [650000, 750000, 850000]);
  assert.equal(p.mesesAjuste, 6);
  assert.equal(p.tendencia.ventas.pendiente, 100000);
});

test('CA11: menos de 3 meses con datos → no proyecta y dice cuántos hay', () => {
  const dos = proyeccionMensual({ ventas: [mes('09', 100), mes('10', 200)], movimientos: [] }, '2026-11-15');
  assert.deepEqual([dos.suficiente, dos.mesesConDatos], [false, 2]);
  const soloEnCurso = proyeccionMensual({ ventas: [venta('2026-11-03', 500)], movimientos: [] }, '2026-11-15');
  assert.deepEqual([soloEnCurso.suficiente, soloEnCurso.mesesConDatos], [false, 0]);
  const nada = proyeccionMensual({ ventas: [], movimientos: [], notas: [] }, '2026-11-15');
  assert.deepEqual([nada.suficiente, nada.mesesConDatos], [false, 0]);
  assert.equal(proyeccionMensual(undefined, '2026-11-15').suficiente, false);
});

test('CA11: tres meses cerrados bastan (el límite exacto)', () => {
  const p = proyeccionMensual({ ventas: [mes('08', 100), mes('09', 200), mes('10', 300)], movimientos: [] }, '2026-11-15');
  assert.equal(p.suficiente, true);
  assert.deepEqual(p.proyeccion.map((x) => x.ventas), [400, 500, 600]);
});

test('CA11: nunca proyecta negativos (se corta en 0), también el resultado se calcula con los valores cortados', () => {
  const p = proyeccionMensual({ ventas: [mes('08', 300000), mes('09', 200000), mes('10', 100000)], movimientos: [gasto('2026-08-01', 10), gasto('2026-09-01', 10), gasto('2026-10-01', 10)] }, '2026-11-15');
  assert.deepEqual(p.proyeccion.map((x) => x.ventas), [0, 0, 0]);
  assert.deepEqual(p.proyeccion.map((x) => x.gastos), [10, 10, 10]);
  assert.deepEqual(p.proyeccion.map((x) => x.resultado), [-10, -10, -10]);
});

test('los meses sin movimientos entre el primero con datos y el último cerrado cuentan como cero (no se saltan)', () => {
  const p = proyeccionMensual({ ventas: [mes('05', 100), mes('07', 300), mes('08', 400), mes('09', 500)], movimientos: [] }, '2026-10-20');
  assert.deepEqual(claves(p.historia), ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09']);
  assert.equal(p.historia[1].ventas, 0);
  assert.equal(p.mesesConDatos, 4);
});

test('la historia empieza en el primer mes con datos (no hay ceros inventados antes)', () => {
  const p = proyeccionMensual({ ventas: [mes('08', 1), mes('09', 2), mes('10', 3)], movimientos: [gasto('2026-08-05', 1)] }, '2026-11-15');
  assert.equal(p.historia[0].clave, '2026-08');
  assert.equal(p.historia.length, 3);
});

test('las ventas mensuales son las mismas de la tarjeta: órdenes + ingresos manuales − notas de crédito', () => {
  const datos = {
    ventas: [mes('08', 100000), mes('09', 100000), mes('10', 100000)],
    movimientos: [{ id: 'i', tipo: 'Ingreso', fecha: '2026-09-02', categoria: 'Otros', neto: 10000, impuesto: 0, total: 10000, dte: '' }],
    notas: [{ id: 'n', fecha: '2026-09-03', neto: -4000, iva: -760 }],
  };
  const p = proyeccionMensual(datos, '2026-11-15');
  assert.deepEqual(p.historia.map((h) => h.ventas), [100000, 106000, 100000]);
});

test('horizonte: 3 por defecto; 6 y 12 permitidos; un valor raro vuelve a 3; cruza de año bien', () => {
  const datos = { ventas: [mes('08', 100), mes('09', 200), mes('10', 300)], movimientos: [] };
  assert.equal(proyeccionMensual(datos, '2026-11-15').proyeccion.length, 3);
  const seis = proyeccionMensual(datos, '2026-11-15', 6);
  assert.equal(seis.proyeccion.length, 6);
  assert.equal(seis.proyeccion[5].clave, '2027-04');
  assert.equal(proyeccionMensual(datos, '2026-11-15', 12).proyeccion.length, 12);
  for (const raro of [0, -1, 99, 'x', null, 2.5]) assert.equal(proyeccionMensual(datos, '2026-11-15', raro).proyeccion.length, 3, String(raro));
});

test('el resultado de la proyección es ventas − gastos de cada mes', () => {
  const p = proyeccionMensual({ ventas: [mes('08', 100), mes('09', 200), mes('10', 300)], movimientos: [gasto('2026-08-01', 10), gasto('2026-09-01', 20), gasto('2026-10-01', 30)] }, '2026-11-15');
  for (const x of p.proyeccion) assert.equal(x.resultado, x.ventas - x.gastos);
});

// ---- Posición simplificada (R11 / D3-A)
test('posicionSimplificada: entradas y salidas con IVA, flujo, OC por pagar e IVA por pagar estimado del período', () => {
  const datos = {
    ventas: [venta('2026-11-05', 100000), venta('2026-11-06', 200000), venta('2026-10-20', 999000)], // la de octubre queda fuera
    movimientos: [
      { id: 'i', tipo: 'Ingreso', fecha: '2026-11-08', categoria: 'Spot', neto: 10000, impuesto: 1900, total: 11900, dte: 'Factura Afecta' },
      { id: 'g1', tipo: 'Gasto', fecha: '2026-11-05', categoria: 'Flores', neto: 50000, impuesto: 9500, total: 59500, dte: 'Factura Afecta' },
      { id: 'g2', tipo: 'Gasto', fecha: '2026-11-07', categoria: 'Otros', neto: 20000, impuesto: 0, total: 20000, dte: 'Boleta Honorarios' },
    ],
    notas: [{ id: 'n', fecha: '2026-11-09', neto: -10000, iva: -1900 }],
    oc: [
      { numero: '1', fecha: '2026-11-02', total: 11900, estado: 'Emitida' },
      { numero: '2', fecha: '2026-10-02', total: 5000, estado: 'Emitida' }, // las OC por pagar son a hoy, no del período
      { numero: '3', fecha: '2026-11-03', total: 7000, estado: 'Pagada' },
      { numero: '4', fecha: '2026-11-04', total: 300, estado: 'Anulada' },
    ],
  };
  const pos = posicionSimplificada(datos, { desde: '2026-11-01', hasta: '2026-11-30' });
  assert.deepEqual(pos.entradas, { ordenes: 357000, manuales: 11900, notas: -11900, total: 357000 });
  assert.equal(pos.salidas, 79500);
  assert.equal(pos.flujo, 277500);
  assert.deepEqual(pos.ocPorPagar, { cantidad: 2, monto: 16900 });
  assert.equal(pos.ivaPorPagar, 47500); // débito 57.000 (órdenes 57.000 + manual 1.900 − nota 1.900) − crédito 9.500
});

test('posicionSimplificada: sin datos todo en cero; un flujo negativo se ve negativo', () => {
  const vacia = posicionSimplificada({}, { desde: '2026-11-01', hasta: '2026-11-30' });
  assert.deepEqual([vacia.entradas.total, vacia.salidas, vacia.flujo, vacia.ocPorPagar.monto, vacia.ivaPorPagar], [0, 0, 0, 0, 0]);
  const neg = posicionSimplificada({ ventas: [], movimientos: [gasto('2026-11-02', 1000)] }, { desde: '2026-11-01', hasta: '2026-11-30' });
  assert.equal(neg.flujo, -1000);
});

test('solo lectura: el módulo no escribe, no toca el DOM ni importa Firebase y no usa Google ni claves', () => {
  const fuente = readFileSync(new URL('./gerencia-proyeccion.js', import.meta.url), 'utf8');
  assert.doesNotMatch(fuente, /\b(setDoc|updateDoc|addDoc|deleteDoc|runTransaction|writeBatch|firebase|document\.|innerHTML|fetch\()/);
  assert.doesNotMatch(fuente, /Vertex|gemini|generativeai|AIza/i, 'D4-A: sin IA, solo cálculo');
});
