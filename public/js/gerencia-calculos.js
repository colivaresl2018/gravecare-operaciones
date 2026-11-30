/**
 * gerencia-calculos.js — pantalla «Gerencia» (spec docs/reportes/spec-gerencia-dashboard.md, etapa 1).
 *
 * Cálculos puros sobre las filas de gerencia-datos.js: rango de fechas, agrupación por período, series, tarjetas, gastos por
 * tipo y órdenes de compra. Sin Firebase ni DOM. Todo trabaja con fechas AAAA-MM-DD (sin desfases de zona horaria).
 *
 * `datos` = { ventas, movimientos, notas, oc }:
 *   ventas      filas de filasVentas()          {fecha, neto, …}  → ventas por orden pagada
 *   movimientos filas de filasMovimientos()     {tipo:'Ingreso'|'Gasto', fecha, categoria, neto, …}
 *   notas       filas de filasNotas()           {fecha, neto<0}   → restan de las ventas
 *   oc          filas de filasOC()              {numero, fecha, total, estado}
 */
import { esDocumentoAfecto } from './liquidacion-tributaria.js'; // documentos que dan débito o crédito de IVA (misma regla de Gastos e Ingresos)
import { esFechaIso, hoyIso, sumarDias, lunesDeLaSemana, mesDeIso, sumarMeses, nombreMes, fechaDisplay } from './fechas-semana.js?v=b5';

export const ESTADOS_OC = ['Emitida', 'Pagada', 'Anulada'];
export const AGRUPACIONES = ['diaria', 'semanal', 'mensual', 'anual'];

const MS_DIA = 86400000;
const aUtc = (iso) => {
  const [a, m, d] = iso.split('-').map(Number);
  return Date.UTC(a, m - 1, d);
};
const diasDelRango = (desde, hasta) => Math.round((aUtc(hasta) - aUtc(desde)) / MS_DIA) + 1;
const dentro = (fecha, rango) => fecha >= rango.desde && fecha <= rango.hasta;
const suma = (lista, campo) => lista.reduce((a, x) => a + x[campo], 0);
const un = (n) => Math.round(n * 10) / 10;

function ultimoDiaDelMes(anio, mes) {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate(); // mes 1–12
}

/**
 * Rango de fechas según el filtro de la pantalla.
 * @param {{modo:'dia'|'rango'|'atajo', dia?:string, desde?:string, hasta?:string, atajo?:'hoy'|'7d'|'mes'|'anio'}} entrada
 * @param {string} hoy AAAA-MM-DD
 * @returns {{ok:true, desde:string, hasta:string}|{ok:false, error:string}}
 */
export function resolverRango(entrada, hoy = hoyIso()) {
  const e = entrada || {};
  if (e.modo === 'dia') {
    if (!esFechaIso(e.dia)) return { ok: false, error: 'Indica un día válido.' };
    return { ok: true, desde: e.dia, hasta: e.dia };
  }
  if (e.modo === 'rango') {
    if (!esFechaIso(e.desde) || !esFechaIso(e.hasta)) return { ok: false, error: 'Indica fechas de inicio y de término válidas.' };
    if (e.desde > e.hasta) return { ok: false, error: 'La fecha de inicio no puede ser posterior a la de término.' };
    return { ok: true, desde: e.desde, hasta: e.hasta };
  }
  if (e.modo === 'atajo') {
    if (!esFechaIso(hoy)) return { ok: false, error: 'No se pudo determinar la fecha de hoy.' };
    const [a, m] = hoy.split('-').map(Number);
    if (e.atajo === 'hoy') return { ok: true, desde: hoy, hasta: hoy };
    if (e.atajo === '7d') return { ok: true, desde: sumarDias(hoy, -6), hasta: hoy };
    if (e.atajo === 'mes') return { ok: true, desde: `${a}-${String(m).padStart(2, '0')}-01`, hasta: `${a}-${String(m).padStart(2, '0')}-${String(ultimoDiaDelMes(a, m)).padStart(2, '0')}` };
    if (e.atajo === 'anio') return { ok: true, desde: `${a}-01-01`, hasta: `${a}-12-31` };
  }
  return { ok: false, error: 'Elige un día, un rango de fechas o un atajo.' };
}

/** Período anterior de igual largo, terminando el día antes del inicio. */
export function rangoAnterior({ desde, hasta }) {
  const n = diasDelRango(desde, hasta);
  return { desde: sumarDias(desde, -n), hasta: sumarDias(desde, -1) };
}

/** Agrupación sugerida según el largo del rango: ≤ 31 días diaria, ≤ 182 semanal, ≤ 731 mensual, más anual. */
export function agrupacionSugerida(desde, hasta) {
  const n = diasDelRango(desde, hasta);
  if (n <= 31) return 'diaria';
  if (n <= 182) return 'semanal';
  if (n <= 731) return 'mensual';
  return 'anual';
}

/** Clave del período de una fecha: el día, el lunes de su semana, el mes (AAAA-MM) o el año. */
export function claveDePeriodo(iso, agrupacion) {
  if (agrupacion === 'semanal') return lunesDeLaSemana(iso);
  if (agrupacion === 'mensual') return mesDeIso(iso);
  if (agrupacion === 'anual') return iso.slice(0, 4);
  return iso;
}

function etiquetaDe(clave, agrupacion) {
  if (agrupacion === 'semanal') return `Sem. ${fechaDisplay(clave)}`;
  if (agrupacion === 'mensual') return nombreMes(clave);
  if (agrupacion === 'anual') return clave;
  return fechaDisplay(clave);
}

/** Todos los períodos que toca el rango (contiguos, incluidos los parciales de los bordes): [{ clave, etiqueta }]. */
export function periodosDelRango(desde, hasta, agrupacion) {
  const claves = [];
  if (agrupacion === 'semanal') {
    for (let c = lunesDeLaSemana(desde); c <= hasta; c = sumarDias(c, 7)) claves.push(c);
  } else if (agrupacion === 'mensual') {
    for (let c = mesDeIso(desde); c <= mesDeIso(hasta); c = sumarMeses(c, 1)) claves.push(c);
  } else if (agrupacion === 'anual') {
    for (let a = +desde.slice(0, 4); a <= +hasta.slice(0, 4); a++) claves.push(String(a));
  } else {
    for (let c = desde; c <= hasta; c = sumarDias(c, 1)) claves.push(c);
  }
  return claves.map((clave) => ({ clave, etiqueta: etiquetaDe(clave, agrupacion) }));
}

function ventasYGastos(datos, rango) {
  const ventasOrdenes = (datos.ventas || []).filter((v) => dentro(v.fecha, rango));
  const manuales = (datos.movimientos || []).filter((m) => m.tipo === 'Ingreso' && dentro(m.fecha, rango));
  const notas = (datos.notas || []).filter((n) => dentro(n.fecha, rango));
  const gastos = (datos.movimientos || []).filter((m) => m.tipo === 'Gasto' && dentro(m.fecha, rango));
  return { ventasOrdenes, manuales, notas, gastos };
}

/**
 * Serie por período: ventas netas (órdenes + ingresos manuales − notas de crédito), gastos netos, resultado y órdenes pagadas.
 * Los períodos sin movimientos salen en cero.
 */
export function serieVentasGastos(datos, rango, agrupacion) {
  const periodos = periodosDelRango(rango.desde, rango.hasta, agrupacion).map((p) => ({ ...p, ventas: 0, gastos: 0, resultado: 0, ordenes: 0 }));
  const porClave = new Map(periodos.map((p) => [p.clave, p]));
  const { ventasOrdenes, manuales, notas, gastos } = ventasYGastos(datos, rango);
  const poner = (fila, campo, valor) => {
    const p = porClave.get(claveDePeriodo(fila.fecha, agrupacion));
    if (p) p[campo] += valor;
  };
  for (const v of ventasOrdenes) {
    poner(v, 'ventas', v.neto);
    poner(v, 'ordenes', 1);
  }
  for (const m of manuales) poner(m, 'ventas', m.neto);
  for (const n of notas) poner(n, 'ventas', n.neto);
  for (const g of gastos) poner(g, 'gastos', g.neto);
  for (const p of periodos) p.resultado = p.ventas - p.gastos;
  return periodos;
}

/** Tarjetas del período. ventasNetas = ventasOrdenes + ingresosManuales + notasCredito (negativas). */
export function resumenPeriodo(datos, rango) {
  const { ventasOrdenes, manuales, notas, gastos } = ventasYGastos(datos, rango);
  const vOrd = suma(ventasOrdenes, 'neto');
  const ingresosManuales = suma(manuales, 'neto');
  const notasCredito = suma(notas, 'neto');
  const ventasNetas = vOrd + ingresosManuales + notasCredito;
  const gastosNetos = suma(gastos, 'neto');
  return {
    ventasOrdenes: vOrd,
    ingresosManuales,
    notasCredito,
    ventasNetas,
    gastosNetos,
    resultado: ventasNetas - gastosNetos,
    ordenesPagadas: ventasOrdenes.length,
    ticketPromedio: ventasOrdenes.length ? Math.round(vOrd / ventasOrdenes.length) : 0,
  };
}

/** Variación % contra el período anterior (un decimal). Sin base (0) → null. Base negativa: se compara contra su valor absoluto. */
export function variacion(actual, anterior) {
  if (!anterior) return null;
  return un(((actual - anterior) / Math.abs(anterior)) * 100);
}

/** Gastos netos por categoría del período, de mayor a menor, con su porcentaje del total. */
export function gastosPorTipo(datos, rango) {
  const { gastos } = ventasYGastos(datos, rango);
  const porCategoria = new Map();
  for (const g of gastos) porCategoria.set(g.categoria, (porCategoria.get(g.categoria) || 0) + g.neto);
  const total = [...porCategoria.values()].reduce((a, b) => a + b, 0);
  return [...porCategoria.entries()]
    .map(([categoria, monto]) => ({ categoria, monto, porcentaje: total ? un((monto / total) * 100) : 0 }))
    .sort((a, b) => b.monto - a.monto || a.categoria.localeCompare(b.categoria, 'es'));
}

/**
 * Órdenes de compra del período (por fecha de la OC) agrupadas por estado. Orden fijo Emitida, Pagada, Anulada y luego los
 * estados desconocidos. `compromiso` = emitidas + pagadas (las anuladas y las sin estado no comprometen dinero).
 */
export function ocPorEstado(datos, rango) {
  const delPeriodo = (datos.oc || []).filter((o) => dentro(o.fecha, rango));
  const estados = [...ESTADOS_OC, ...new Set(delPeriodo.map((o) => o.estado).filter((e) => !ESTADOS_OC.includes(e)))];
  const porEstado = estados
    .map((estado) => {
      const lista = delPeriodo.filter((o) => o.estado === estado);
      return { estado, cantidad: lista.length, monto: suma(lista, 'total') };
    })
    .filter((e) => e.cantidad > 0);
  const compromiso = porEstado.filter((e) => e.estado === 'Emitida' || e.estado === 'Pagada').reduce((a, e) => a + e.monto, 0);
  return { porEstado, compromiso };
}

/** OC «por pagar»: todas las Emitidas, sin importar el período (es un saldo a hoy, no un movimiento del período). */
export function ocPorPagar(datos) {
  const emitidas = (datos.oc || []).filter((o) => o.estado === 'Emitida');
  return { cantidad: emitidas.length, monto: suma(emitidas, 'total') };
}

function participacion(filas, campo) {
  const grupos = new Map();
  for (const f of filas) {
    const g = grupos.get(f[campo]) || { cantidad: 0, monto: 0 };
    g.cantidad += 1;
    g.monto += f.neto;
    grupos.set(f[campo], g);
  }
  const total = [...grupos.values()].reduce((a, g) => a + g.monto, 0);
  return [...grupos.entries()]
    .map(([etiqueta, g]) => ({ etiqueta, cantidad: g.cantidad, monto: g.monto, porcentaje: total ? un((g.monto / total) * 100) : 0 }))
    .sort((a, b) => b.monto - a.monto || a.etiqueta.localeCompare(b.etiqueta, 'es'));
}

const ventasDeOrdenes = (datos, rango) => (datos.ventas || []).filter((v) => dentro(v.fecha, rango));

/** Planes vendidos en el período: cantidad de órdenes y monto neto por plan, de mayor a menor. Solo órdenes (no ingresos manuales). */
export function ventasPorPlan(datos, rango) {
  return participacion(ventasDeOrdenes(datos, rango), 'plan');
}

/** Ventas por nivel (D7: el campo `nivel` de la orden, que es el arreglo floral; si falta, «Sin dato»). */
export function ventasPorNivel(datos, rango) {
  return participacion(ventasDeOrdenes(datos, rango), 'nivel');
}

/** Ventas por tipo de servicio (Plan anual / Spot) con su participación en el monto. */
export function ventasPorTipoServicio(datos, rango) {
  return participacion(ventasDeOrdenes(datos, rango), 'tipoServicio');
}

/**
 * Estado de resultados GERENCIAL (no contable): ingresos netos − gastos netos por categoría = resultado, sobre las fechas de
 * pago y de los documentos (no devengado). El IVA se muestra aparte, fuera del resultado: débito (órdenes, ingresos con documento
 * afecto y notas de crédito, que restan) y crédito (gastos con documento afecto).
 */
export function estadoResultados(datos, rango) {
  const { ventasOrdenes, manuales, notas, gastos } = ventasYGastos(datos, rango);
  const vOrd = suma(ventasOrdenes, 'neto');
  const ingresosManuales = suma(manuales, 'neto');
  const notasCredito = suma(notas, 'neto');
  const total = vOrd + ingresosManuales + notasCredito;
  const gastosTotal = suma(gastos, 'neto');
  const resultado = total - gastosTotal;
  const debito = suma(ventasOrdenes, 'iva') + suma(manuales.filter((m) => esDocumentoAfecto(m.dte)), 'impuesto') + suma(notas, 'iva');
  const credito = suma(gastos.filter((g) => esDocumentoAfecto(g.dte)), 'impuesto');
  return {
    ingresos: { ventasOrdenes: vOrd, ingresosManuales, notasCredito, total },
    gastos: gastosPorTipo(datos, rango).map((g) => ({ categoria: g.categoria, monto: g.monto })),
    gastosTotal,
    resultado,
    margen: total > 0 ? un((resultado / total) * 100) : null,
    iva: { debito, credito, saldo: debito - credito },
  };
}
