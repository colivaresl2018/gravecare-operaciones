// Spec Gerencia (etapa 4, R11 y R12): textos, filas y datos de gráfico de la proyección y de la posición simplificada.
// Lógica de presentación sin Firebase ni DOM real.
// Ejecutar: node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AVISO_PROYECCION, AVISO_POSICION, datosGraficoProyeccion, filasProyeccion, textoProyeccion, filasPosicion } from './gerencia-proyeccion-vistas.js';

const suficiente = {
  suficiente: true,
  mesesConDatos: 6,
  mesesAjuste: 6,
  historia: [{ clave: '2026-09', etiqueta: 'Septiembre 2026', ventas: 500, gastos: 50, resultado: 450 }, { clave: '2026-10', etiqueta: 'Octubre 2026', ventas: 600, gastos: 50, resultado: 550 }],
  proyeccion: [{ clave: '2026-11', etiqueta: 'Noviembre 2026', ventas: 700, gastos: 50, resultado: 650 }, { clave: '2026-12', etiqueta: 'Diciembre 2026', ventas: 800, gastos: 50, resultado: 750 }],
  tendencia: { ventas: { pendiente: 100, interseccion: 100 }, gastos: { pendiente: 0, interseccion: 50 } },
};
const insuficiente = { suficiente: false, mesesConDatos: 2, historia: [], proyeccion: [] };

test('los avisos dicen lo que la spec manda: tendencia lineal sin promesa; posición no es un balance contable', () => {
  assert.equal(AVISO_PROYECCION, 'Proyección simple por tendencia lineal, no es una promesa de ventas.');
  assert.match(AVISO_POSICION, /no es un balance contable/);
  assert.match(AVISO_POSICION, /caja|bancos/i);
});

test('datosGraficoProyeccion: etiquetas de historia y proyección; la línea punteada parte del último dato real; sin huecos raros', () => {
  const g = datosGraficoProyeccion(suficiente);
  assert.deepEqual(g.etiquetas, ['Septiembre 2026', 'Octubre 2026', 'Noviembre 2026', 'Diciembre 2026']);
  assert.deepEqual(g.ventasReal, [500, 600, null, null]);
  assert.deepEqual(g.ventasProyectada, [null, 600, 700, 800]);
  assert.deepEqual(g.gastosReal, [50, 50, null, null]);
  assert.deepEqual(g.gastosProyectada, [null, 50, 50, 50]);
});

test('datosGraficoProyeccion: sin proyección no hay series', () => {
  assert.deepEqual(datosGraficoProyeccion(insuficiente), { etiquetas: [], ventasReal: [], ventasProyectada: [], gastosReal: [], gastosProyectada: [] });
});

test('filasProyeccion: un mes por fila con ventas, gastos y resultado; negativo marcado; sin datos suficientes se dice claro', () => {
  const filas = filasProyeccion({ ...suficiente, proyeccion: [{ clave: '2026-11', etiqueta: 'Noviembre 2026', ventas: 100, gastos: 300, resultado: -200 }] });
  assert.deepEqual(filas[0].celdas.map((c) => c.texto), ['Noviembre 2026', '$100', '$300', '-$200']);
  assert.equal(filas[0].celdas[3].tono, 'negativo');
  assert.equal(filas[0].celdas[1].num, true);
  const vacia = filasProyeccion(insuficiente);
  assert.equal(vacia[0].vacia, true);
  assert.match(vacia[0].celdas[0].texto, /No hay datos suficientes para proyectar/);
});

test('textoProyeccion: con datos explica la base y el aviso; sin datos dice cuántos meses hay y cuántos hacen falta', () => {
  const t = textoProyeccion(suficiente);
  assert.match(t, /6 meses cerrados/);
  assert.match(t, /mes en curso no entra/i);
  assert.match(t, /no es una promesa de ventas/);
  assert.match(t, /\+\$100 por mes/);
  const s = textoProyeccion(insuficiente);
  assert.match(s, /No hay datos suficientes para proyectar/);
  assert.match(s, /al menos 3 meses/);
  assert.match(s, /2 meses con datos/);
  assert.match(textoProyeccion({ ...suficiente, mesesAjuste: 1, tendencia: { ventas: { pendiente: -2500, interseccion: 1 }, gastos: { pendiente: 0, interseccion: 0 } } }), /-\$2\.500 por mes/);
});

test('filasPosicion: entradas, salidas, flujo, OC por pagar e IVA; el flujo y el IVA negativos se marcan', () => {
  const pos = { entradas: { ordenes: 357000, manuales: 11900, notas: -11900, total: 357000 }, salidas: 79500, flujo: 277500, ocPorPagar: { cantidad: 2, monto: 16900 }, ivaPorPagar: 47500 };
  const filas = filasPosicion(pos);
  const textos = filas.map((f) => f.celdas.map((c) => c.texto));
  assert.deepEqual(textos[0], ['Entradas del período (con IVA)', '$357.000']);
  assert.ok(textos.some((t) => t[0].includes('Órdenes pagadas') && t[1] === '$357.000'));
  assert.ok(textos.some((t) => t[0].includes('Ingresos manuales') && t[1] === '$11.900'));
  assert.ok(textos.some((t) => t[0].includes('Notas de crédito') && t[1] === '-$11.900'));
  assert.ok(textos.some((t) => t[0].includes('Salidas del período') && t[1] === '$79.500'));
  const flujo = filas.find((f) => f.celdas[0].texto.startsWith('Flujo del período'));
  assert.equal(flujo.celdas[1].texto, '$277.500');
  assert.equal(flujo.total, true);
  assert.ok(textos.some((t) => t[0] === 'OC emitidas por pagar (a hoy) · 2' && t[1] === '$16.900'));
  assert.ok(textos.some((t) => t[0].startsWith('IVA por pagar estimado') && t[1] === '$47.500'));
  const neg = filasPosicion({ ...pos, flujo: -1000, ivaPorPagar: -500 });
  assert.equal(neg.find((f) => f.celdas[0].texto.startsWith('Flujo del período')).celdas[1].tono, 'negativo');
  assert.ok(neg.find((f) => f.celdas[0].texto.startsWith('IVA por pagar estimado')).celdas[0].texto.includes('a favor'), 'IVA negativo = remanente a favor');
});

test('filasPosicion: si no se pudieron leer las OC, esa fila dice «No disponible» en vez de $0', () => {
  const pos = { entradas: { ordenes: 0, manuales: 0, notas: 0, total: 0 }, salidas: 0, flujo: 0, ocPorPagar: { cantidad: 0, monto: 0 }, ivaPorPagar: 0 };
  const oc = filasPosicion(pos, { ocDisponible: false }).find((f) => f.celdas[0].texto.startsWith('OC emitidas por pagar'));
  assert.equal(oc.celdas[1].texto, 'No disponible');
});

test('sin claves, HTML ni escrituras: el módulo solo arma textos y datos', () => {
  const fuente = readFileSync(new URL('./gerencia-proyeccion-vistas.js', import.meta.url), 'utf8');
  assert.doesNotMatch(fuente, /innerHTML|AIza|\b(setDoc|updateDoc|addDoc|deleteDoc)\b|document\./);
});
