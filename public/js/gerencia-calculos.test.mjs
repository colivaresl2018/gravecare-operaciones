// Spec Gerencia (etapa 1): rangos, agrupación, series, tarjetas, gastos por tipo y órdenes de compra. Lógica pura, sin Firebase ni DOM.
// CA2 (la tabla suma la tarjeta), CA3 (día, rango, atajos, rango invertido), CA4 (semana lunes–domingo y bordes), CA5 (períodos en cero),
// CA6 (gastos por tipo suman el total), CA7 (OC por estado), CA8 (resultado = ingresos netos − gastos; las notas restan).
// Ejecutar: node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  resolverRango, rangoAnterior, agrupacionSugerida, claveDePeriodo, periodosDelRango, serieVentasGastos, resumenPeriodo, variacion, gastosPorTipo,
  ocPorEstado, ocPorPagar, ESTADOS_OC, ventasPorPlan, ventasPorNivel, ventasPorTipoServicio, estadoResultados,
} from './gerencia-calculos.js';

const venta = (fecha, neto, id = fecha) => ({ id, fecha, bruto: Math.round(neto * 1.19), neto, iva: Math.round(neto * 0.19) });
const mov = (tipo, fecha, neto, categoria = 'Otros Gastos') => ({ id: `${tipo}${fecha}${neto}`, tipo, fecha, categoria, neto, impuesto: 0, total: neto, dte: 'Factura Afecta' });
const nota = (fecha, neto) => ({ id: `n${fecha}`, fecha, neto: -neto });
const oc = (numero, fecha, total, estado) => ({ numero, fecha, total, estado, fechaPago: null });

test('CA3: resolverRango — día específico, rango y atajos (hoy, 7 días, mes y año)', () => {
  assert.deepEqual(resolverRango({ modo: 'dia', dia: '2026-11-10' }, '2026-11-29'), { ok: true, desde: '2026-11-10', hasta: '2026-11-10' });
  assert.deepEqual(resolverRango({ modo: 'rango', desde: '2026-11-01', hasta: '2026-11-15' }, '2026-11-29'), { ok: true, desde: '2026-11-01', hasta: '2026-11-15' });
  assert.deepEqual(resolverRango({ modo: 'atajo', atajo: 'hoy' }, '2026-11-29'), { ok: true, desde: '2026-11-29', hasta: '2026-11-29' });
  assert.deepEqual(resolverRango({ modo: 'atajo', atajo: '7d' }, '2026-11-29'), { ok: true, desde: '2026-11-23', hasta: '2026-11-29' });
  assert.deepEqual(resolverRango({ modo: 'atajo', atajo: 'mes' }, '2026-02-10'), { ok: true, desde: '2026-02-01', hasta: '2026-02-28' });
  assert.deepEqual(resolverRango({ modo: 'atajo', atajo: 'anio' }, '2026-11-29'), { ok: true, desde: '2026-01-01', hasta: '2026-12-31' });
});

test('CA3: rango invertido o fechas inválidas → aviso claro y no se calcula', () => {
  const r = resolverRango({ modo: 'rango', desde: '2026-11-15', hasta: '2026-11-01' }, '2026-11-29');
  assert.equal(r.ok, false);
  assert.match(r.error, /inicio no puede ser posterior/i);
  for (const e of [{ modo: 'dia', dia: '' }, { modo: 'rango', desde: '2026-13-01', hasta: '2026-11-01' }, { modo: 'rango', desde: '2026-11-01' }, { modo: 'atajo', atajo: 'xx' }, { modo: 'otro' }, null]) {
    const x = resolverRango(e, '2026-11-29');
    assert.equal(x.ok, false, JSON.stringify(e));
    assert.ok(x.error);
  }
});

test('rangoAnterior: igual largo y termina el día antes del inicio (también con bisiesto y cambio de año)', () => {
  assert.deepEqual(rangoAnterior({ desde: '2026-11-10', hasta: '2026-11-16' }), { desde: '2026-11-03', hasta: '2026-11-09' });
  assert.deepEqual(rangoAnterior({ desde: '2026-11-10', hasta: '2026-11-10' }), { desde: '2026-11-09', hasta: '2026-11-09' });
  assert.deepEqual(rangoAnterior({ desde: '2026-01-01', hasta: '2026-01-31' }), { desde: '2025-12-01', hasta: '2025-12-31' });
});

test('agrupacionSugerida: ≤ 31 días diaria, ≤ 182 semanal, ≤ 731 mensual, más anual', () => {
  assert.equal(agrupacionSugerida('2026-11-01', '2026-11-30'), 'diaria');
  assert.equal(agrupacionSugerida('2026-10-01', '2026-11-30'), 'semanal');
  assert.equal(agrupacionSugerida('2026-01-01', '2026-12-31'), 'mensual');
  assert.equal(agrupacionSugerida('2024-01-01', '2026-12-31'), 'anual');
});

test('CA4: claveDePeriodo — semana de lunes a domingo; el domingo cae en SU semana y el lunes abre la siguiente', () => {
  assert.equal(claveDePeriodo('2026-11-29', 'semanal'), '2026-11-23'); // domingo
  assert.equal(claveDePeriodo('2026-11-30', 'semanal'), '2026-11-30'); // lunes
  assert.equal(claveDePeriodo('2026-11-30', 'mensual'), '2026-11');
  assert.equal(claveDePeriodo('2026-12-31', 'anual'), '2026');
  assert.equal(claveDePeriodo('2026-12-31', 'diaria'), '2026-12-31');
  assert.equal(claveDePeriodo('2027-01-01', 'semanal'), '2026-12-28'); // la semana cruza el año
});

test('periodosDelRango: contiguos, con etiqueta legible, incluida la semana parcial del borde', () => {
  assert.deepEqual(periodosDelRango('2026-11-30', '2026-12-02', 'diaria').map((p) => p.clave), ['2026-11-30', '2026-12-01', '2026-12-02']);
  assert.deepEqual(periodosDelRango('2026-11-25', '2026-12-08', 'semanal').map((p) => p.clave), ['2026-11-23', '2026-11-30', '2026-12-07']);
  assert.deepEqual(periodosDelRango('2026-11-15', '2027-01-10', 'mensual').map((p) => [p.clave, p.etiqueta]), [['2026-11', 'Noviembre 2026'], ['2026-12', 'Diciembre 2026'], ['2027-01', 'Enero 2027']]);
  assert.deepEqual(periodosDelRango('2025-06-01', '2027-01-10', 'anual').map((p) => p.etiqueta), ['2025', '2026', '2027']);
  assert.equal(periodosDelRango('2026-11-10', '2026-11-10', 'diaria')[0].etiqueta, '10/11/2026');
  assert.match(periodosDelRango('2026-11-23', '2026-11-29', 'semanal')[0].etiqueta, /^Sem\. 23\/11\/2026/);
});

test('CA5: períodos sin movimientos salen en cero y una serie vacía no falla', () => {
  const datos = { ventas: [venta('2026-11-02', 1000)], movimientos: [mov('Gasto', '2026-11-04', 300)], notas: [], oc: [] };
  const serie = serieVentasGastos(datos, { desde: '2026-11-01', hasta: '2026-11-05' }, 'diaria');
  assert.deepEqual(serie.map((s) => [s.clave, s.ventas, s.gastos, s.resultado]), [
    ['2026-11-01', 0, 0, 0], ['2026-11-02', 1000, 0, 1000], ['2026-11-03', 0, 0, 0], ['2026-11-04', 0, 300, -300], ['2026-11-05', 0, 0, 0],
  ]);
  const vacia = serieVentasGastos({ ventas: [], movimientos: [], notas: [], oc: [] }, { desde: '2026-11-01', hasta: '2026-11-02' }, 'diaria');
  assert.equal(vacia.length, 2);
  assert.ok(vacia.every((s) => s.ventas === 0 && s.gastos === 0 && s.ordenes === 0));
});

test('CA8: las ventas netas son órdenes + ingresos manuales − notas de crédito; el resultado = ventas − gastos', () => {
  const datos = {
    ventas: [venta('2026-11-02', 100000), venta('2026-11-02', 50000, 'b')],
    movimientos: [mov('Ingreso', '2026-11-03', 20000, 'Servicios Spot'), mov('Gasto', '2026-11-03', 40000, 'Flores y Plantas')],
    notas: [nota('2026-11-04', 10000)],
    oc: [],
  };
  const r = resumenPeriodo(datos, { desde: '2026-11-01', hasta: '2026-11-30' });
  assert.equal(r.ventasOrdenes, 150000);
  assert.equal(r.ingresosManuales, 20000);
  assert.equal(r.notasCredito, -10000);
  assert.equal(r.ventasNetas, 160000);
  assert.equal(r.gastosNetos, 40000);
  assert.equal(r.resultado, 120000);
  assert.equal(r.ordenesPagadas, 2);
  assert.equal(r.ticketPromedio, 75000);
});

test('CA2: la suma de las filas de la serie (cualquier agrupación) es igual a la tarjeta del período', () => {
  const datos = {
    ventas: ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-29', '2026-11-30'].map((f, i) => venta(f, 1000 * (i + 1) + 7)),
    movimientos: [mov('Gasto', '2026-11-02', 111), mov('Gasto', '2026-11-29', 222), mov('Ingreso', '2026-11-30', 333)],
    notas: [nota('2026-11-09', 50)],
    oc: [],
  };
  const rango = { desde: '2026-11-01', hasta: '2026-11-30' };
  const r = resumenPeriodo(datos, rango);
  for (const agrup of ['diaria', 'semanal', 'mensual', 'anual']) {
    const serie = serieVentasGastos(datos, rango, agrup);
    assert.equal(serie.reduce((a, s) => a + s.ventas, 0), r.ventasNetas, agrup);
    assert.equal(serie.reduce((a, s) => a + s.gastos, 0), r.gastosNetos, agrup);
    assert.equal(serie.reduce((a, s) => a + s.ordenes, 0), r.ordenesPagadas, agrup);
  }
});

test('lo que cae fuera del rango no se cuenta (bordes incluidos); el domingo 29 y el lunes 30 quedan en semanas distintas', () => {
  const datos = { ventas: [venta('2026-10-31', 1), venta('2026-11-01', 10), venta('2026-11-30', 100), venta('2026-12-01', 1000)], movimientos: [], notas: [], oc: [] };
  assert.equal(resumenPeriodo(datos, { desde: '2026-11-01', hasta: '2026-11-30' }).ventasNetas, 110);
  const sem = serieVentasGastos({ ventas: [venta('2026-11-29', 5), venta('2026-11-30', 7)], movimientos: [], notas: [], oc: [] }, { desde: '2026-11-23', hasta: '2026-12-06' }, 'semanal');
  assert.deepEqual(sem.map((s) => [s.clave, s.ventas]), [['2026-11-23', 5], ['2026-11-30', 7]]);
});

test('ticket promedio: sin órdenes es 0 (no NaN)', () => {
  const r = resumenPeriodo({ ventas: [], movimientos: [mov('Ingreso', '2026-11-03', 20000)], notas: [], oc: [] }, { desde: '2026-11-01', hasta: '2026-11-30' });
  assert.equal(r.ticketPromedio, 0);
  assert.equal(r.ordenesPagadas, 0);
  assert.equal(r.ventasNetas, 20000);
});

test('variacion: porcentaje contra el período anterior con un decimal; sin base (0) → null', () => {
  assert.equal(variacion(110, 100), 10);
  assert.equal(variacion(90, 100), -10);
  assert.equal(variacion(1, 3), -66.7);
  assert.equal(variacion(50, 0), null);
  assert.equal(variacion(0, 0), null);
  assert.equal(variacion(-50, -100), 50); // base negativa: se compara contra su valor absoluto
});

test('CA6: gastos por tipo suman el total de gastos del período, de mayor a menor, con porcentaje; categoría vacía ya llega como «Sin dato»', () => {
  const datos = {
    ventas: [], notas: [], oc: [],
    movimientos: [
      mov('Gasto', '2026-11-02', 300, 'Flores y Plantas'), mov('Gasto', '2026-11-03', 100, 'Combustible y Traslado'), mov('Gasto', '2026-11-04', 100, 'Flores y Plantas'),
      mov('Gasto', '2026-11-05', 100, 'Sin dato'), mov('Ingreso', '2026-11-06', 999, 'Servicios Spot'), mov('Gasto', '2026-12-05', 777, 'Herramientas'),
    ],
  };
  const g = gastosPorTipo(datos, { desde: '2026-11-01', hasta: '2026-11-30' });
  assert.deepEqual(g.map((x) => [x.categoria, x.monto, x.porcentaje]), [['Flores y Plantas', 400, 66.7], ['Combustible y Traslado', 100, 16.7], ['Sin dato', 100, 16.7]]);
  assert.equal(g.reduce((a, x) => a + x.monto, 0), resumenPeriodo(datos, { desde: '2026-11-01', hasta: '2026-11-30' }).gastosNetos);
  assert.deepEqual(gastosPorTipo({ ventas: [], movimientos: [], notas: [], oc: [] }, { desde: '2026-11-01', hasta: '2026-11-30' }), []);
});

test('CA7: órdenes de compra por estado en el período (fecha de la OC); las anuladas se muestran pero no son compromiso', () => {
  assert.deepEqual(ESTADOS_OC, ['Emitida', 'Pagada', 'Anulada']);
  const datos = {
    ventas: [], movimientos: [], notas: [],
    oc: [oc('OC-1', '2026-11-01', 1000, 'Emitida'), oc('OC-2', '2026-11-02', 2000, 'Emitida'), oc('OC-3', '2026-11-03', 500, 'Pagada'), oc('OC-4', '2026-11-04', 300, 'Anulada'),
      oc('OC-5', '2026-10-30', 9999, 'Emitida'), oc('OC-6', '2026-11-05', 40, 'Sin estado')],
  };
  const r = ocPorEstado(datos, { desde: '2026-11-01', hasta: '2026-11-30' });
  assert.deepEqual(r.porEstado.map((e) => [e.estado, e.cantidad, e.monto]), [['Emitida', 2, 3000], ['Pagada', 1, 500], ['Anulada', 1, 300], ['Sin estado', 1, 40]]);
  assert.equal(r.compromiso, 3500); // emitidas + pagadas; sin anuladas ni sin estado
});

test('CA7: «por pagar» son todas las Emitidas (sin importar el período) y no incluye anuladas ni pagadas', () => {
  const datos = { ventas: [], movimientos: [], notas: [], oc: [oc('OC-1', '2026-01-01', 1000, 'Emitida'), oc('OC-2', '2026-11-02', 2000, 'Emitida'), oc('OC-3', '2026-11-03', 500, 'Pagada'), oc('OC-4', '2026-11-04', 300, 'Anulada')] };
  assert.deepEqual(ocPorPagar(datos), { cantidad: 2, monto: 3000 });
  assert.deepEqual(ocPorPagar({ ventas: [], movimientos: [], notas: [], oc: [] }), { cantidad: 0, monto: 0 });
});

const ventaPlan = (fecha, neto, plan, nivel = plan, tipoServicio = 'Plan anual') => ({ ...venta(fecha, neto, `${fecha}${plan}${neto}`), plan, nivel, tipoServicio });
const R = { desde: '2026-11-01', hasta: '2026-11-30' };

test('R6: ventas por plan — cantidad y monto neto por plan, de mayor a menor, con % del monto; solo órdenes del período', () => {
  const datos = { movimientos: [mov('Ingreso', '2026-11-03', 99999, 'Servicios Spot')], notas: [], oc: [], ventas: [
    ventaPlan('2026-11-02', 100000, 'Plan 12'), ventaPlan('2026-11-03', 100000, 'Plan 12'), ventaPlan('2026-11-04', 50000, 'Plan 4'), ventaPlan('2026-11-05', 50000, 'Sin dato'),
    ventaPlan('2026-10-31', 777, 'Plan 12'),
  ] };
  const r = ventasPorPlan(datos, R);
  assert.deepEqual(r.map((x) => [x.etiqueta, x.cantidad, x.monto, x.porcentaje]), [['Plan 12', 2, 200000, 66.7], ['Plan 4', 1, 50000, 16.7], ['Sin dato', 1, 50000, 16.7]]);
  assert.equal(r.reduce((a, x) => a + x.monto, 0), resumenPeriodo(datos, R).ventasOrdenes, 'los ingresos manuales no son planes vendidos');
  assert.deepEqual(ventasPorPlan({ ventas: [], movimientos: [], notas: [], oc: [] }, R), []);
});

test('R6: ventas por nivel agrupa por el nivel (que ya viene con el respaldo del plan); tipo de servicio da Plan anual y Spot con su participación', () => {
  const datos = { movimientos: [], notas: [], oc: [], ventas: [
    ventaPlan('2026-11-02', 100000, 'Plan 12', 'Premium'), ventaPlan('2026-11-03', 100000, 'Plan 4', 'Premium'), ventaPlan('2026-11-04', 50000, 'Plan 4', 'Plan 4'),
    ventaPlan('2026-11-05', 50000, 'Spot', 'Spot', 'Spot'),
  ] };
  assert.deepEqual(ventasPorNivel(datos, R).map((x) => [x.etiqueta, x.cantidad, x.monto]), [['Premium', 2, 200000], ['Plan 4', 1, 50000], ['Spot', 1, 50000]]);
  const t = ventasPorTipoServicio(datos, R);
  assert.deepEqual(t.map((x) => [x.etiqueta, x.cantidad, x.monto, x.porcentaje]), [['Plan anual', 3, 250000, 83.3], ['Spot', 1, 50000, 16.7]]);
});

test('CA8: estado de resultados — ingresos netos (órdenes + manuales − notas) menos gastos por categoría = resultado; margen; el IVA queda aparte', () => {
  const datos = {
    ventas: [venta('2026-11-02', 100000), venta('2025-11-02', 5)],
    movimientos: [
      { ...mov('Ingreso', '2026-11-03', 20000, 'Venta de Planes'), dte: 'Factura Afecta', impuesto: 3800 },
      { ...mov('Ingreso', '2026-11-03', 5000, 'Servicios Spot'), dte: 'Factura Exenta', impuesto: 0 },
      { ...mov('Gasto', '2026-11-04', 40000, 'Flores y Plantas'), dte: 'Factura Afecta', impuesto: 7600 },
      { ...mov('Gasto', '2026-11-05', 10000, 'Honorarios Terreno'), dte: 'Boleta Honorarios', impuesto: 1500 },
      { ...mov('Gasto', '2026-12-05', 999, 'Herramientas'), dte: 'Factura Afecta', impuesto: 190 },
    ],
    notas: [{ id: 'n', fecha: '2026-11-09', neto: -10000, iva: -1900 }],
    oc: [],
  };
  const er = estadoResultados(datos, R);
  assert.deepEqual(er.ingresos, { ventasOrdenes: 100000, ingresosManuales: 25000, notasCredito: -10000, total: 115000 });
  assert.deepEqual(er.gastos.map((g) => [g.categoria, g.monto]), [['Flores y Plantas', 40000], ['Honorarios Terreno', 10000]]);
  assert.equal(er.gastosTotal, 50000);
  assert.equal(er.resultado, 65000);
  assert.equal(er.resultado, resumenPeriodo(datos, R).resultado, 'misma cifra que la tarjeta');
  assert.equal(er.margen, 56.5);
  // IVA: solo documentos afectos (Factura Afecta, Boleta Venta, Nota de Crédito); la orden aporta su IVA; la nota lo resta; la boleta de honorarios no da crédito
  assert.deepEqual(er.iva, { debito: 19000 + 3800 - 1900, credito: 7600, saldo: 19000 + 3800 - 1900 - 7600 });
});

test('estado de resultados: sin ingresos el margen es null (no ∞); con pérdida el resultado es negativo; vacío no falla', () => {
  const er = estadoResultados({ ventas: [], notas: [], oc: [], movimientos: [mov('Gasto', '2026-11-04', 300)] }, R);
  assert.equal(er.margen, null);
  assert.equal(er.resultado, -300);
  const vacio = estadoResultados({ ventas: [], notas: [], oc: [], movimientos: [] }, R);
  assert.deepEqual([vacio.resultado, vacio.gastosTotal, vacio.iva.saldo, vacio.gastos], [0, 0, 0, []]);
});

test('el módulo no escribe ni toca el DOM ni importa Firebase', () => {
  const fuente = readFileSync(new URL('./gerencia-calculos.js', import.meta.url), 'utf8');
  assert.doesNotMatch(fuente, /\b(setDoc|updateDoc|addDoc|deleteDoc|runTransaction|writeBatch|innerHTML|document\.|firebase)\b/);
});
