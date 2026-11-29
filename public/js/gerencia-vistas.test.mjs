// Spec Gerencia (etapa 1): textos, tarjetas y tablas de la pantalla. Lógica de presentación sin Firebase ni DOM real.
// R4 (tarjetas con comparación), R5 (tabla debajo del gráfico), R7/R8 (gastos por tipo y OC por estado), R14 (datos de Firestore como texto, nunca HTML).
// Ejecutar: node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatoPeso, formatoPorcentaje, textoVariacion, armarTarjetas, datosGrafico, filasSerie, filasGastos, filasOC, textoCobertura, pintarTarjetas, pintarFilas, filasParticipacion, filasEstadoResultados, filasIva } from './gerencia-vistas.js';

const doc = () => {
  const crea = (tag) => ({ tag, children: [], className: '', _t: '', set textContent(v) { this._t = String(v); if (v === '') this.children = []; }, get textContent() { return this._t; }, appendChild(h) { this.children.push(h); return h; } });
  return { createElement: crea };
};
const textos = (nodo) => [nodo._t, ...nodo.children.flatMap(textos)].filter((t) => t !== '');

test('formatoPeso: miles con punto, signo delante, sin decimales', () => {
  assert.equal(formatoPeso(1234567), '$1.234.567');
  assert.equal(formatoPeso(0), '$0');
  assert.equal(formatoPeso(-9500), '-$9.500');
  assert.equal(formatoPeso(1234.6), '$1.235');
  assert.equal(formatoPeso('x'), '$0');
});

test('formatoPorcentaje: coma decimal y un decimal', () => {
  assert.equal(formatoPorcentaje(66.7), '66,7 %');
  assert.equal(formatoPorcentaje(0), '0,0 %');
});

test('textoVariacion: ▲ sube, ▼ baja, sin base se dice claro (nunca ∞ ni NaN)', () => {
  assert.equal(textoVariacion(8), '▲ 8,0 % vs. período anterior');
  assert.equal(textoVariacion(-3.5), '▼ 3,5 % vs. período anterior');
  assert.equal(textoVariacion(0), '= 0,0 % vs. período anterior');
  assert.equal(textoVariacion(null), 'Sin datos en el período anterior');
});

test('R4: armarTarjetas — seis tarjetas con valor, comparación y tono; el resultado negativo se marca', () => {
  const actual = { ventasNetas: 160000, gastosNetos: 40000, resultado: 120000, ordenesPagadas: 2, ticketPromedio: 75000 };
  const anterior = { ventasNetas: 100000, gastosNetos: 50000, resultado: 50000, ordenesPagadas: 0, ticketPromedio: 0 };
  const t = armarTarjetas(actual, anterior, { cantidad: 2, monto: 3000 });
  assert.deepEqual(t.map((x) => x.titulo), ['Ventas netas', 'Gastos netos', 'Resultado', 'Órdenes pagadas', 'Ticket promedio', 'OC por pagar (a hoy)']);
  assert.equal(t[0].valor, '$160.000');
  assert.equal(t[0].detalle, '▲ 60,0 % vs. período anterior');
  assert.equal(t[1].detalle, '▼ 20,0 % vs. período anterior');
  assert.equal(t[3].valor, '2');
  assert.equal(t[3].detalle, 'Sin datos en el período anterior');
  assert.equal(t[5].valor, '$3.000');
  assert.match(t[5].detalle, /2 órdenes emitidas/);
  assert.notEqual(t[2].tono, 'negativo');
  const neg = armarTarjetas({ ...actual, resultado: -5 }, anterior, { cantidad: 1, monto: 10 });
  assert.equal(neg[2].tono, 'negativo');
  assert.match(neg[5].detalle, /1 orden emitida\b/);
});

test('R5: datosGrafico y filasSerie salen de la misma serie (el gráfico no es el único acceso al dato)', () => {
  const serie = [
    { clave: '2026-11-01', etiqueta: '01/11/2026', ventas: 1000, gastos: 300, resultado: 700, ordenes: 1 },
    { clave: '2026-11-02', etiqueta: '02/11/2026', ventas: 0, gastos: 500, resultado: -500, ordenes: 0 },
  ];
  assert.deepEqual(datosGrafico(serie), { etiquetas: ['01/11/2026', '02/11/2026'], ventas: [1000, 0], gastos: [300, 500] });
  const f = filasSerie(serie);
  assert.deepEqual(f.map((x) => x.celdas.map((c) => c.texto)), [['01/11/2026', '1', '$1.000', '$300', '$700'], ['02/11/2026', '0', '$0', '$500', '-$500']]);
  assert.equal(f[1].celdas[4].tono, 'negativo');
  assert.ok(f.every((x) => x.celdas.slice(1).every((c) => c.num === true)));
});

test('R7: filasGastos — categoría, monto y porcentaje; vacío → una fila que lo dice', () => {
  const f = filasGastos([{ categoria: 'Flores y Plantas', monto: 400, porcentaje: 66.7 }]);
  assert.deepEqual(f[0].celdas.map((c) => c.texto), ['Flores y Plantas', '$400', '66,7 %']);
  assert.deepEqual(filasGastos([]).map((x) => x.celdas[0].texto), ['Sin gastos en el período']);
});

test('R8: filasOC — por estado con cantidad y monto, y una fila de compromiso; vacío → una fila que lo dice', () => {
  const f = filasOC({ porEstado: [{ estado: 'Emitida', cantidad: 2, monto: 3000 }, { estado: 'Anulada', cantidad: 1, monto: 300 }], compromiso: 3000 });
  assert.deepEqual(f.map((x) => x.celdas.map((c) => c.texto)), [['Emitida', '2', '$3.000'], ['Anulada', '1', '$300'], ['Compromiso (emitidas + pagadas)', '', '$3.000']]);
  assert.deepEqual(filasOC({ porEstado: [], compromiso: 0 }).map((x) => x.celdas[0].texto), ['Sin órdenes de compra en el período']);
});

test('R16: textoCobertura dice cuántas órdenes se leyeron y cuántas quedaron fuera por no tener fecha', () => {
  const t = textoCobertura({ leidas: 312, contadas: 300, sinFecha: 2, noContadas: 10 }, '10:42');
  assert.match(t, /312 órdenes leídas/);
  assert.match(t, /300 con pago confirmado/);
  assert.match(t, /2 sin fecha/);
  assert.match(t, /actualizado 10:42/);
  assert.doesNotMatch(textoCobertura({ leidas: 5, contadas: 5, sinFecha: 0, noContadas: 0 }, '09:00'), /sin fecha/);
});

test('R6: filasParticipacion — etiqueta, cantidad, monto y %; vacío → fila que lo dice', () => {
  const f = filasParticipacion([{ etiqueta: 'Plan 12', cantidad: 2, monto: 200000, porcentaje: 66.7 }], 'Sin ventas en el período');
  assert.deepEqual(f[0].celdas.map((c) => [c.texto, c.num === true]), [['Plan 12', false], ['2', true], ['$200.000', true], ['66,7 %', true]]);
  assert.deepEqual(filasParticipacion([], 'Sin ventas en el período').map((x) => x.celdas[0].texto), ['Sin ventas en el período']);
});

const ER = {
  ingresos: { ventasOrdenes: 100000, ingresosManuales: 25000, notasCredito: -10000, total: 115000 },
  gastos: [{ categoria: 'Flores y Plantas', monto: 40000 }, { categoria: 'Honorarios Terreno', monto: 10000 }],
  gastosTotal: 50000, resultado: 65000, margen: 56.5, iva: { debito: 20900, credito: 7600, saldo: 13300 },
};

test('R10: filasEstadoResultados — ingresos, gastos por categoría, resultado y margen, en ese orden; totales marcados', () => {
  const f = filasEstadoResultados(ER);
  assert.deepEqual(f.map((x) => x.celdas.map((c) => c.texto)), [
    ['Ventas por órdenes pagadas', '$100.000'], ['Ingresos manuales', '$25.000'], ['(−) Notas de crédito', '-$10.000'], ['Ingresos netos', '$115.000'],
    ['Flores y Plantas', '$40.000'], ['Honorarios Terreno', '$10.000'], ['Gastos netos', '$50.000'], ['Resultado del período', '$65.000'], ['Margen sobre ingresos', '56,5 %'],
  ]);
  assert.deepEqual(f.map((x) => Boolean(x.total)), [false, false, false, true, false, false, true, true, false]);
  assert.ok(f[4].celdas[0].sangria && f[5].celdas[0].sangria, 'las categorías van con sangría');
});

test('R10: resultado negativo en rojo; sin ingresos el margen dice «Sin ingresos»; sin gastos no hay filas de categoría', () => {
  const f = filasEstadoResultados({ ...ER, gastos: [], gastosTotal: 0, resultado: -5, margen: null, ingresos: { ventasOrdenes: 0, ingresosManuales: 0, notasCredito: 0, total: 0 } });
  const res = f.find((x) => x.celdas[0].texto === 'Resultado del período');
  assert.equal(res.celdas[1].tono, 'negativo');
  assert.equal(f.at(-1).celdas[1].texto, 'Sin ingresos');
  assert.equal(f.filter((x) => x.celdas[0].sangria).length, 0);
});

test('R10: filasIva — débito, crédito y saldo, aparte del resultado', () => {
  assert.deepEqual(filasIva(ER).map((x) => x.celdas.map((c) => c.texto)), [['IVA débito (ventas)', '$20.900'], ['IVA crédito (compras y gastos)', '$7.600'], ['IVA por pagar estimado', '$13.300']]);
  assert.equal(filasIva(ER)[2].total, true);
});

test('R14: pintarTarjetas y pintarFilas usan textContent; un nombre con HTML se queda como texto', () => {
  const d = doc();
  const destino = d.createElement('div');
  pintarTarjetas(d, destino, [{ titulo: '<img src=x onerror=alert(1)>', valor: '$1', detalle: '<b>x</b>', tono: 'negativo' }]);
  assert.ok(textos(destino).includes('<img src=x onerror=alert(1)>'));
  const tbody = d.createElement('tbody');
  pintarFilas(d, tbody, [{ celdas: [{ texto: '<script>alert(1)</script>' }, { texto: '$5', num: true, tono: 'negativo' }] }]);
  assert.ok(textos(tbody).includes('<script>alert(1)</script>'));
  assert.equal(tbody.children[0].tag, 'tr');
  assert.equal(tbody.children[0].children[0].tag, 'td');
  assert.match(tbody.children[0].children[1].className, /text-right/);
  assert.match(tbody.children[0].children[1].className, /text-rose/);
  pintarFilas(d, tbody, [{ celdas: [{ texto: 'x', sangria: true }] }]);
  assert.match(tbody.children[0].children[0].className, /pl-6/);
  const fuente = readFileSync(new URL('./gerencia-vistas.js', import.meta.url), 'utf8');
  assert.doesNotMatch(fuente, /innerHTML|outerHTML|insertAdjacentHTML|document\.|firebase|setDoc|updateDoc|addDoc|deleteDoc/);
});
