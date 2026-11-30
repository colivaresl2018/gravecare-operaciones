/**
 * gerencia-proyeccion-vistas.js — pantalla «Gerencia» (spec docs/reportes/spec-gerencia-dashboard.md, etapa 4, R11 y R12).
 *
 * Presentación de la proyección simple y de la posición simplificada: avisos, datos del gráfico, filas de tabla y textos.
 * Solo arma datos y textos (la página los pinta con textContent: R14). Sin Firebase ni DOM.
 */
import { formatoPeso } from './gerencia-vistas.js?v=ger2';
import { MESES_MINIMOS } from './gerencia-proyeccion.js?v=ger4';

export const AVISO_PROYECCION = 'Proyección simple por tendencia lineal, no es una promesa de ventas.';
export const AVISO_POSICION = 'Posición simplificada: no es un balance contable. No incluye caja ni bancos, deudas, activos ni patrimonio; solo lo registrado en el sistema.';

/**
 * Series del gráfico de líneas: lo real en trazo continuo y la proyección en línea punteada que parte del último dato real
 * (así las dos líneas se unen). Sin proyección no hay series.
 */
export function datosGraficoProyeccion(p) {
  if (!p.suficiente) return { etiquetas: [], ventasReal: [], ventasProyectada: [], gastosReal: [], gastosProyectada: [] };
  const h = p.historia;
  const futuro = p.proyeccion;
  const huecos = (n) => new Array(n).fill(null);
  const ultimo = h[h.length - 1];
  return {
    etiquetas: [...h.map((m) => m.etiqueta), ...futuro.map((m) => m.etiqueta)],
    ventasReal: [...h.map((m) => m.ventas), ...huecos(futuro.length)],
    ventasProyectada: [...huecos(h.length - 1), ultimo.ventas, ...futuro.map((m) => m.ventas)],
    gastosReal: [...h.map((m) => m.gastos), ...huecos(futuro.length)],
    gastosProyectada: [...huecos(h.length - 1), ultimo.gastos, ...futuro.map((m) => m.gastos)],
  };
}

const celda = (texto, extra = {}) => ({ texto, ...extra });

/** Una fila por mes proyectado: mes, ventas, gastos y resultado. Sin datos suficientes, una fila que lo dice. */
export function filasProyeccion(p) {
  if (!p.suficiente) return [{ celdas: [celda('No hay datos suficientes para proyectar')], vacia: true }];
  return p.proyeccion.map((m) => ({
    celdas: [celda(m.etiqueta), celda(formatoPeso(m.ventas), { num: true }), celda(formatoPeso(m.gastos), { num: true }), celda(formatoPeso(m.resultado), { num: true, tono: m.resultado < 0 ? 'negativo' : '' })],
  }));
}

/** Texto bajo el gráfico: en qué se basa la proyección y el aviso; sin datos, cuántos meses hay y cuántos hacen falta. */
export function textoProyeccion(p) {
  if (!p.suficiente) {
    const n = p.mesesConDatos;
    return `No hay datos suficientes para proyectar: se necesitan al menos ${MESES_MINIMOS} meses cerrados con datos y hay ${n} ${n === 1 ? 'mes' : 'meses'} con datos.`;
  }
  const n = p.mesesAjuste;
  const pend = Math.round(p.tendencia.ventas.pendiente);
  const cambio = `${pend < 0 ? '-' : '+'}${formatoPeso(Math.abs(pend))} por mes`;
  return `Se ajusta con ${n} ${n === 1 ? 'mes cerrado' : 'meses cerrados'} (el mes en curso no entra al ajuste porque está incompleto) y usa todo el historial, sin importar el filtro de fechas. Tendencia de las ventas: ${cambio}. ${AVISO_PROYECCION}`;
}

/**
 * Filas de la posición simplificada. `ocDisponible: false` cuando no se pudieron leer las órdenes de compra: esa fila lo dice
 * en vez de mostrar $0.
 */
export function filasPosicion(pos, { ocDisponible = true } = {}) {
  const fila = (concepto, monto, { tono = '', total = false, sangria = false } = {}) => ({ celdas: [celda(concepto, { sangria }), celda(monto, { num: true, tono })], total });
  const oc = pos.ocPorPagar;
  return [
    fila('Entradas del período (con IVA)', formatoPeso(pos.entradas.total)),
    fila('Órdenes pagadas', formatoPeso(pos.entradas.ordenes), { sangria: true }),
    fila('Ingresos manuales', formatoPeso(pos.entradas.manuales), { sangria: true }),
    fila('(−) Notas de crédito', formatoPeso(pos.entradas.notas), { sangria: true, tono: pos.entradas.notas < 0 ? 'negativo' : '' }),
    fila('Salidas del período (con IVA)', formatoPeso(pos.salidas)),
    fila('Flujo del período (entradas − salidas)', formatoPeso(pos.flujo), { total: true, tono: pos.flujo < 0 ? 'negativo' : '' }),
    ocDisponible ? fila(`OC emitidas por pagar (a hoy) · ${oc.cantidad}`, formatoPeso(oc.monto)) : fila('OC emitidas por pagar (a hoy)', 'No disponible'),
    fila(pos.ivaPorPagar < 0 ? 'IVA por pagar estimado (período): remanente a favor' : 'IVA por pagar estimado (período)', formatoPeso(pos.ivaPorPagar), { tono: pos.ivaPorPagar < 0 ? 'negativo' : '' }),
  ];
}
