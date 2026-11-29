/**
 * gerencia-vistas.js — pantalla «Gerencia» (spec docs/reportes/spec-gerencia-dashboard.md, etapa 1).
 *
 * Presentación: formatos de pesos y porcentajes, tarjetas y filas de tabla. Sin lógica de negocio, sin Firebase.
 * AUD-01: todo texto (que puede venir de Firestore: categorías, estados) se pinta con textContent, nunca como HTML.
 * El `doc` se inyecta para poder probarlo sin navegador.
 */

import { variacion as variacionDe } from './gerencia-calculos.js?v=ger2'; // misma URL que usa la página: un solo módulo en memoria

const SEPARADOR_MILES = /\B(?=(\d{3})+(?!\d))/g;

/** «$1.234.567» (negativos: «-$9.500»). Redondea a pesos enteros; un valor que no es número cuenta como 0. */
export function formatoPeso(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return '$0';
  return `${v < 0 ? '-' : ''}$${String(Math.abs(v)).replace(SEPARADOR_MILES, '.')}`;
}

/** «66,7 %» */
export function formatoPorcentaje(p) {
  const v = Number(p);
  return `${(Number.isFinite(v) ? v : 0).toFixed(1).replace('.', ',')} %`;
}

/** Comparación con el período anterior: ▲ sube, ▼ baja; null = el período anterior no tiene base. */
export function textoVariacion(v) {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'Sin datos en el período anterior';
  const flecha = v > 0 ? '▲' : v < 0 ? '▼' : '=';
  return `${flecha} ${formatoPorcentaje(Math.abs(v))} vs. período anterior`;
}

/** Las seis tarjetas de arriba. `porPagar` = { cantidad, monto } de las OC emitidas (saldo a hoy, no del período). */
export function armarTarjetas(actual, anterior, porPagar) {
  const ant = anterior || {};
  const n = porPagar?.cantidad || 0;
  return [
    { titulo: 'Ventas netas', valor: formatoPeso(actual.ventasNetas), detalle: textoVariacion(variacionDe(actual.ventasNetas, ant.ventasNetas)), tono: '' },
    { titulo: 'Gastos netos', valor: formatoPeso(actual.gastosNetos), detalle: textoVariacion(variacionDe(actual.gastosNetos, ant.gastosNetos)), tono: '' },
    { titulo: 'Resultado', valor: formatoPeso(actual.resultado), detalle: textoVariacion(variacionDe(actual.resultado, ant.resultado)), tono: actual.resultado < 0 ? 'negativo' : '' },
    { titulo: 'Órdenes pagadas', valor: String(actual.ordenesPagadas), detalle: textoVariacion(variacionDe(actual.ordenesPagadas, ant.ordenesPagadas)), tono: '' },
    { titulo: 'Ticket promedio', valor: formatoPeso(actual.ticketPromedio), detalle: textoVariacion(variacionDe(actual.ticketPromedio, ant.ticketPromedio)), tono: '' },
    { titulo: 'OC por pagar (a hoy)', valor: formatoPeso(porPagar?.monto || 0), detalle: `${n} ${n === 1 ? 'orden emitida' : 'órdenes emitidas'} sin pagar`, tono: '' },
  ];
}

/** Datos del gráfico de barras (ventas y gastos por período). */
export function datosGrafico(serie) {
  return { etiquetas: serie.map((s) => s.etiqueta), ventas: serie.map((s) => s.ventas), gastos: serie.map((s) => s.gastos) };
}

const celda = (texto, extra = {}) => ({ texto, ...extra });

/** Filas de la tabla bajo el gráfico: período, órdenes, ventas netas, gastos netos y resultado. */
export function filasSerie(serie) {
  return serie.map((s) => ({
    celdas: [
      celda(s.etiqueta),
      celda(String(s.ordenes), { num: true }),
      celda(formatoPeso(s.ventas), { num: true }),
      celda(formatoPeso(s.gastos), { num: true }),
      celda(formatoPeso(s.resultado), { num: true, tono: s.resultado < 0 ? 'negativo' : '' }),
    ],
  }));
}

/** Filas de «Gastos por tipo»: categoría, monto y % del total. */
export function filasGastos(lista) {
  if (!lista.length) return [{ celdas: [celda('Sin gastos en el período')], vacia: true }];
  return lista.map((g) => ({ celdas: [celda(g.categoria), celda(formatoPeso(g.monto), { num: true }), celda(formatoPorcentaje(g.porcentaje), { num: true })] }));
}

/** Filas de «Órdenes de compra por estado», más la de compromiso. */
export function filasOC(resultado) {
  if (!resultado.porEstado.length) return [{ celdas: [celda('Sin órdenes de compra en el período')], vacia: true }];
  return [
    ...resultado.porEstado.map((e) => ({ celdas: [celda(e.estado), celda(String(e.cantidad), { num: true }), celda(formatoPeso(e.monto), { num: true })] })),
    { celdas: [celda('Compromiso (emitidas + pagadas)'), celda('', { num: true }), celda(formatoPeso(resultado.compromiso), { num: true })], total: true },
  ];
}

/** Filas de «Planes vendidos», «Niveles» y «Tipo de servicio»: etiqueta, órdenes, monto neto y % del monto. */
export function filasParticipacion(lista, textoVacio) {
  if (!lista.length) return [{ celdas: [celda(textoVacio)], vacia: true }];
  return lista.map((x) => ({ celdas: [celda(x.etiqueta), celda(String(x.cantidad), { num: true }), celda(formatoPeso(x.monto), { num: true }), celda(formatoPorcentaje(x.porcentaje), { num: true })] }));
}

/** Estado de resultados gerencial: ingresos, gastos por categoría, resultado y margen (el IVA va aparte, en filasIva). */
export function filasEstadoResultados(er) {
  const fila = (concepto, monto, extra = {}, celdaConcepto = {}) => ({ celdas: [celda(concepto, celdaConcepto), celda(monto, { num: true, tono: extra.tono })], total: extra.total });
  return [
    fila('Ventas por órdenes pagadas', formatoPeso(er.ingresos.ventasOrdenes)),
    fila('Ingresos manuales', formatoPeso(er.ingresos.ingresosManuales)),
    fila('(−) Notas de crédito', formatoPeso(er.ingresos.notasCredito)),
    fila('Ingresos netos', formatoPeso(er.ingresos.total), { total: true }),
    ...er.gastos.map((g) => fila(g.categoria, formatoPeso(g.monto), {}, { sangria: true })),
    fila('Gastos netos', formatoPeso(er.gastosTotal), { total: true }),
    fila('Resultado del período', formatoPeso(er.resultado), { total: true, tono: er.resultado < 0 ? 'negativo' : '' }),
    fila('Margen sobre ingresos', er.margen === null ? 'Sin ingresos' : formatoPorcentaje(er.margen)),
  ];
}

/** IVA del período, aparte del resultado: débito, crédito y saldo estimado. */
export function filasIva(er) {
  const fila = (concepto, monto, total) => ({ celdas: [celda(concepto), celda(formatoPeso(monto), { num: true })], total });
  return [fila('IVA débito (ventas)', er.iva.debito), fila('IVA crédito (compras y gastos)', er.iva.credito), fila('IVA por pagar estimado', er.iva.saldo, true)];
}

/** Línea de cobertura (R16): qué se leyó y qué quedó fuera, para que se vea la calidad del dato. */
export function textoCobertura(c, hora) {
  const sinFecha = c.sinFecha ? `, ${c.sinFecha} sin fecha (no se cuentan)` : '';
  return `Datos: ${c.leidas} órdenes leídas, ${c.contadas} con pago confirmado${sinFecha} · actualizado ${hora}`;
}

function agregar(doc, padre, tag, texto, clases) {
  const el = doc.createElement(tag);
  if (clases) el.className = clases;
  el.textContent = texto;
  padre.appendChild(el);
  return el;
}

/** Pinta las tarjetas en `destino` (vacía antes). */
export function pintarTarjetas(doc, destino, tarjetas) {
  destino.textContent = '';
  for (const t of tarjetas) {
    const caja = agregar(doc, destino, 'div', '', 'bg-white rounded-xl border border-slate-200 p-4 shadow-sm');
    agregar(doc, caja, 'p', t.titulo, 'text-[10px] uppercase font-bold text-slate-500 tracking-wide');
    agregar(doc, caja, 'p', t.valor, `text-2xl font-extrabold mt-1 ${t.tono === 'negativo' ? 'text-rose-700' : 'text-[#002d1a]'}`);
    agregar(doc, caja, 'p', t.detalle, 'text-[11px] text-slate-500 mt-1');
  }
}

/** Pinta filas de tabla en un <tbody> (vacío antes). */
export function pintarFilas(doc, tbody, filas) {
  tbody.textContent = '';
  for (const f of filas) {
    const tr = agregar(doc, tbody, 'tr', '', `border-t border-slate-100 ${f.total ? 'font-bold bg-slate-50' : ''}`);
    f.celdas.forEach((c, i) => {
      const colspan = f.vacia && i === 0;
      const td = agregar(doc, tr, 'td', c.texto, `px-3 py-2 text-xs ${c.num ? 'text-right tabular-nums' : ''} ${c.sangria ? 'pl-6' : ''} ${c.tono === 'negativo' ? 'text-rose-700 font-semibold' : 'text-slate-700'}`);
      if (colspan && typeof td.setAttribute === 'function') td.setAttribute('colspan', '5');
    });
  }
}
