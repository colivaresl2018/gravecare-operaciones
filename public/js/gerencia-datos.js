/**
 * gerencia-datos.js — pantalla «Gerencia» (spec docs/reportes/spec-gerencia-dashboard.md, etapa 1).
 *
 * Convierte los documentos crudos de Firestore (ordenes, gastos_ingresos, notasCredito, ordenesCompra) en filas simples con
 * `fecha` AAAA-MM-DD en hora de Chile. Solo LEE: no escribe, no toca el DOM ni importa Firebase (se prueba con node --test).
 *
 * Regla: nada se inventa. Un documento sin fecha válida se deja fuera y se cuenta (`sinFecha`) para mostrarlo en pantalla;
 * a diferencia de «Gastos e Ingresos», jamás se le pone la fecha de hoy.
 *
 * Los imports usan la MISMA URL que ya usan las demás páginas (sin ?v= para orden-pagada.js y notas-credito.js; así el navegador
 * nunca mezcla dos copias: lección del 2026-11-27).
 */
import { cuentaComoIngreso, estaAnulada, fechaDelIngreso } from './orden-pagada.js';
import { desglosarBruto } from './notas-credito.js';
import { nombrePlanDeOrden, esSpot } from './planificacion-servicios.js?v=b5'; // mismo criterio de plan y de Spot que Planificación (URL idéntica a la de esas páginas)

const ZONA = 'America/Santiago';
const FORMATO_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });

function esDiaReal(iso) {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!r) return false;
  const d = new Date(Date.UTC(+r[1], +r[2] - 1, +r[3]));
  return d.getUTCFullYear() === +r[1] && d.getUTCMonth() === +r[2] - 1 && d.getUTCDate() === +r[3];
}

function diaDeChile(fecha) {
  return isNaN(fecha.getTime()) ? null : FORMATO_DIA.format(fecha);
}

/**
 * Día calendario (AAAA-MM-DD) de un valor de fecha de Firestore.
 * - Texto de solo fecha, o con hora y SIN zona: se toma como hora civil (los primeros 10 caracteres).
 * - Texto con Z o desfase, Date y Timestamp (`toDate()` o `seconds`): se convierte al día de Chile (America/Santiago).
 * @returns {string|null} null si el valor no es una fecha real
 */
export function aFechaIso(valor) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'string') {
    const t = valor.trim();
    if (!t) return null;
    const civil = /^(\d{4}-\d{2}-\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/.exec(t);
    if (civil) return esDiaReal(civil[1]) ? civil[1] : null;
    if (/^\d{4}-\d{2}-\d{2}[T ]/.test(t)) return esDiaReal(t.slice(0, 10)) ? diaDeChile(new Date(t)) : null;
    return null;
  }
  if (valor instanceof Date) return diaDeChile(valor);
  if (typeof valor === 'object') {
    if (typeof valor.toDate === 'function') {
      const d = valor.toDate();
      return d instanceof Date ? diaDeChile(d) : null;
    }
    if (typeof valor.seconds === 'number') return diaDeChile(new Date(valor.seconds * 1000));
  }
  return null;
}

const numero = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Monto bruto de una orden (con IVA): montoTotal, si no total, si no precioNumerico (mismo orden que «Gastos e Ingresos»). */
export function montoBruto(orden) {
  if (!orden) return 0;
  return numero(orden.montoTotal || orden.total || orden.precioNumerico || 0);
}

/**
 * Ventas: una fila por orden que cuenta como ingreso (pagada, estado Confirmado, no de prueba; regla 11) y con monto > 0.
 * neto = bruto / 1,19 redondeado (igual que «Gastos e Ingresos»); iva = bruto − neto.
 * @param {{id:string, data:object}[]} docs
 * Además de los montos, cada fila lleva `plan`, `nivel` (D7) y `tipoServicio` ('Spot' | 'Plan anual'); lo que falta queda como «Sin dato».
 * @returns {{filas:{id,fecha,bruto,neto,iva,plan,nivel,tipoServicio}[], cobertura:{leidas,contadas,sinFecha,noContadas}}}
 */
export function filasVentas(docs) {
  const filas = [];
  const cobertura = { leidas: 0, contadas: 0, sinFecha: 0, noContadas: 0 };
  for (const { id, data } of docs || []) {
    cobertura.leidas++;
    const bruto = montoBruto(data);
    // Una venta anulada en «Gastos e Ingresos» (anulacion.estado = 'anulada', spec 086) no es ingreso: igual que ese libro, no se suma.
    if (!(bruto > 0) || !cuentaComoIngreso(data) || estaAnulada(data)) {
      cobertura.noContadas++;
      continue;
    }
    const fecha = aFechaIso(fechaDelIngreso(data));
    if (!fecha) {
      cobertura.sinFecha++;
      continue;
    }
    const neto = Math.round(bruto / 1.19);
    const nombrePlan = nombrePlanDeOrden(data);
    const plan = nombrePlan && !nombrePlan.startsWith('[object') ? nombrePlan : 'Sin dato'; // un valor que no es texto (objeto) no es un plan
    const nivel = typeof data.nivel === 'string' && data.nivel.trim() ? data.nivel.trim() : 'Sin dato'; // D7 (ajustado por el dueño): nivel = arreglo floral (campo nivel); si falta, «Sin dato»
    filas.push({ id, fecha, bruto, neto, iva: bruto - neto, plan, nivel, tipoServicio: esSpot(data) ? 'Spot' : 'Plan anual' });
    cobertura.contadas++;
  }
  return { filas, cobertura };
}

/**
 * Movimientos manuales de `gastos_ingresos`. Sin `tipo` cuenta como Gasto (igual que la pantalla de Gastos e Ingresos).
 * @returns {{filas:{id,tipo,fecha,categoria,neto,impuesto,total,dte}[], sinFecha:number}}
 */
export function filasMovimientos(docs) {
  const filas = [];
  let sinFecha = 0;
  for (const { id, data } of docs || []) {
    const fecha = aFechaIso(data?.fecha);
    if (!fecha) {
      sinFecha++;
      continue;
    }
    filas.push({
      id,
      tipo: data.tipo === 'Ingreso' ? 'Ingreso' : 'Gasto',
      fecha,
      categoria: String(data.categoria ?? '').trim() || 'Sin dato',
      neto: numero(data.neto),
      impuesto: numero(data.impuesto ?? data.iva),
      total: numero(data.total),
      dte: String(data.dte ?? ''),
    });
  }
  return { filas, sinFecha };
}

/** Notas de crédito: restan de las ventas (neto negativo). Neto explícito manda; si no, se desglosa del bruto. */
export function filasNotas(docs) {
  const filas = [];
  let sinFecha = 0;
  for (const { id, data } of docs || []) {
    const fecha = aFechaIso(data?.fecha);
    if (!fecha) {
      sinFecha++;
      continue;
    }
    const bruto = Math.round(numero(data.montoBruto ?? data.total ?? 0));
    const neto = data.neto !== undefined && data.neto !== null ? numero(data.neto) : desglosarBruto(bruto).neto;
    const iva = data.iva !== undefined && data.iva !== null ? numero(data.iva) : data.neto !== undefined && data.neto !== null ? bruto - neto : desglosarBruto(bruto).iva;
    filas.push({ id, fecha, neto: -Math.abs(neto), iva: -Math.abs(iva) });
  }
  return { filas, sinFecha };
}

/** Órdenes de compra: número, fecha de la OC, total, estado (sin estado → «Sin estado») y fecha de pago. */
export function filasOC(docs) {
  const filas = [];
  let sinFecha = 0;
  for (const { id, data } of docs || []) {
    const fecha = aFechaIso(data?.fecha);
    if (!fecha) {
      sinFecha++;
      continue;
    }
    filas.push({
      numero: String(data.numero || id),
      fecha,
      total: numero(data.total),
      estado: String(data.estado ?? '').trim() || 'Sin estado',
      fechaPago: aFechaIso(data.fechaPago),
    });
  }
  return { filas, sinFecha };
}

/**
 * Acceso (decisión D1 de la spec): administrador / admin (como «Gastos e Ingresos») y el dueño (`staff.dueno === true`).
 * Es control de interfaz; las reglas del servidor no cambian. Sin perfil legible: no.
 */
export function puedeVerGerencia(perfil) {
  if (!perfil || typeof perfil !== 'object') return false;
  if (perfil.dueno === true) return true;
  if (perfil.activo === false) return false;
  return ['administrador', 'admin'].includes(String(perfil.rol ?? '').toLowerCase().trim());
}
