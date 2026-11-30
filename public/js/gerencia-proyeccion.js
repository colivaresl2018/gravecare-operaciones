/**
 * gerencia-proyeccion.js — pantalla «Gerencia» (spec docs/reportes/spec-gerencia-dashboard.md, etapa 4, R11 y R12 / D3-A y D4-A).
 *
 * - Proyección simple: regresión lineal por mínimos cuadrados sobre las ventas y los gastos MENSUALES (los mismos de las tarjetas:
 *   ventas netas = órdenes pagadas + ingresos manuales − notas de crédito; gastos netos). Es solo cálculo: sin IA, sin red.
 *   Se ajusta con los meses CERRADOS (el mes en curso está incompleto y bajaría la tendencia) y se proyecta desde el mes en curso.
 *   Con menos de 3 meses con datos no se proyecta. Un valor proyectado nunca es negativo (se corta en 0).
 * - Posición simplificada: flujo del período (entradas y salidas con IVA), OC emitidas por pagar e IVA por pagar estimado.
 *   NO es un balance contable: no hay caja, bancos, activos, deudas ni patrimonio.
 * Sin Firebase ni DOM.
 */
import { serieVentasGastos, ocPorPagar, estadoResultados } from './gerencia-calculos.js?v=ger2';
import { mesDeIso, sumarMeses, sumarDias, nombreMes } from './fechas-semana.js?v=b5';

export const MESES_MINIMOS = 3;
const HORIZONTE_POR_DEFECTO = 3;
const HORIZONTES = [3, 6, 12];

/**
 * Recta y = interseccion + pendiente·x por mínimos cuadrados, con x = 0, 1, 2… (un valor por mes). Menos de 2 puntos → null.
 * @param {number[]} ys
 */
export function regresionLineal(ys) {
  if (!Array.isArray(ys) || ys.length < 2) return null;
  const n = ys.length;
  let sx = 0;
  let sy = 0;
  let sxy = 0;
  let sxx = 0;
  ys.forEach((y, x) => {
    sx += x;
    sy += y;
    sxy += x * y;
    sxx += x * x;
  });
  const pendiente = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return { pendiente, interseccion: (sy - pendiente * sx) / n };
}

const sinNegativos = (v) => Math.max(0, Math.round(v));

function primerMesConDatos(datos) {
  let primero = null;
  for (const lista of [datos.ventas, datos.movimientos, datos.notas]) {
    for (const f of lista || []) if (f.fecha && (primero === null || f.fecha < primero)) primero = f.fecha;
  }
  return primero ? mesDeIso(primero) : null;
}

/**
 * Proyección mensual de ventas y gastos.
 * @param {object} datos { ventas, movimientos, notas } (filas de gerencia-datos.js)
 * @param {string} hoy AAAA-MM-DD; su mes es el «mes en curso»
 * @param {number} [horizonte=3] meses a proyectar: 3, 6 o 12 (otro valor vuelve a 3)
 * @returns {{suficiente:false, mesesConDatos:number, historia:[], proyeccion:[]}|{suficiente:true, mesesConDatos:number, mesesAjuste:number,
 *   historia:{clave,etiqueta,ventas,gastos,resultado}[], proyeccion:{clave,etiqueta,ventas,gastos,resultado}[], tendencia:{ventas,gastos}}}
 */
export function proyeccionMensual(datos, hoy, horizonte = HORIZONTE_POR_DEFECTO) {
  const d = datos || {};
  const insuficiente = (mesesConDatos) => ({ suficiente: false, mesesConDatos, historia: [], proyeccion: [] });
  const mesActual = mesDeIso(hoy);
  const primerMes = primerMesConDatos(d);
  if (!primerMes || primerMes >= mesActual) return insuficiente(0); // sin ningún mes cerrado con datos
  const rango = { desde: `${primerMes}-01`, hasta: sumarDias(`${mesActual}-01`, -1) };
  const historia = serieVentasGastos(d, rango, 'mensual');
  const mesesConDatos = historia.filter((m) => m.ventas !== 0 || m.gastos !== 0).length;
  if (mesesConDatos < MESES_MINIMOS) return insuficiente(mesesConDatos);
  const tendencia = { ventas: regresionLineal(historia.map((m) => m.ventas)), gastos: regresionLineal(historia.map((m) => m.gastos)) };
  const meses = HORIZONTES.includes(horizonte) ? horizonte : HORIZONTE_POR_DEFECTO;
  const proyeccion = [];
  for (let i = 0; i < meses; i++) {
    const x = historia.length + i; // el primer mes proyectado es el mes en curso
    const clave = sumarMeses(mesActual, i);
    const ventas = sinNegativos(tendencia.ventas.interseccion + tendencia.ventas.pendiente * x);
    const gastos = sinNegativos(tendencia.gastos.interseccion + tendencia.gastos.pendiente * x);
    proyeccion.push({ clave, etiqueta: nombreMes(clave), ventas, gastos, resultado: ventas - gastos });
  }
  return {
    suficiente: true,
    mesesConDatos,
    mesesAjuste: historia.length,
    historia: historia.map((m) => ({ clave: m.clave, etiqueta: m.etiqueta, ventas: m.ventas, gastos: m.gastos, resultado: m.resultado })),
    proyeccion,
    tendencia,
  };
}

const suma = (lista, campo) => lista.reduce((a, x) => a + x[campo], 0);
const dentro = (f, rango) => f.fecha >= rango.desde && f.fecha <= rango.hasta;

/**
 * Posición simplificada del período (NO es un balance contable).
 * Entradas = bruto de las órdenes pagadas + ingresos manuales (total) − notas de crédito (con IVA); salidas = gastos (total, con IVA);
 * flujo = entradas − salidas. Las OC emitidas por pagar son «a hoy», no del período. IVA por pagar estimado = débito − crédito del período
 * (negativo = remanente a favor).
 */
export function posicionSimplificada(datos, rango) {
  const d = datos || {};
  const ordenes = suma((d.ventas || []).filter((v) => dentro(v, rango)), 'bruto');
  const manuales = suma((d.movimientos || []).filter((m) => m.tipo === 'Ingreso' && dentro(m, rango)), 'total');
  const notas = (d.notas || []).filter((n) => dentro(n, rango)).reduce((a, n) => a + n.neto + (n.iva || 0), 0);
  const salidas = suma((d.movimientos || []).filter((m) => m.tipo === 'Gasto' && dentro(m, rango)), 'total');
  const total = ordenes + manuales + notas;
  return {
    entradas: { ordenes, manuales, notas, total },
    salidas,
    flujo: total - salidas,
    ocPorPagar: ocPorPagar(d),
    ivaPorPagar: estadoResultados(d, rango).iva.saldo,
  };
}
