/**
 * puntaje-vistas.js — «Planificación óptima» (PR #33, opción A): presentación del puntaje y de las propuestas.
 * Solo arma textos y elementos; todo texto (incluido lo que viene de Firestore: cliente, cementerio, motivo) entra por textContent, nunca como HTML.
 * Sin Firebase: la página decide qué hace «Aprobar» (el mismo guardado de la edición de visitas) y este módulo solo pinta los botones.
 */
import { ETIQUETAS_CRITERIOS } from './puntaje-planificacion.js?v=opt1';

export const AVISO_OPTIMA = 'Propuestas por reglas, sin IA. No se guarda nada hasta que apruebes cada una; al aprobar se usa el mismo guardado de la edición de visitas.';
export const MAX_PROPUESTAS_VISIBLES = 50;

const display = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** «Puntaje de problemas hoy: 7. Con estas 4 propuestas quedaría en 2.» */
export function textoPuntaje(antes, despues, cantidadPropuestas) {
  if (antes.total === 0) return 'No hay problemas en la ventana revisada.';
  if (!cantidadPropuestas) return `Puntaje de problemas hoy: ${antes.total}. No hay propuestas automáticas para mejorarlo.`;
  const estas = cantidadPropuestas === 1 ? 'esta propuesta' : `estas ${cantidadPropuestas} propuestas`;
  return `Puntaje de problemas hoy: ${antes.total}. Con ${estas} quedaría en ${despues.total}.`;
}

/** Una fila por criterio: etiqueta, cantidad actual y cantidad con las propuestas aplicadas. */
export function filasCriterios(antes, despues) {
  return Object.keys(ETIQUETAS_CRITERIOS).map((k) => ({ etiqueta: ETIQUETAS_CRITERIOS[k], antes: antes.criterios[k].cantidad, despues: despues.criterios[k].cantidad }));
}

export function textoVentana(ventana) {
  return ventana && ventana.desde && ventana.hasta ? `Del ${display(ventana.desde)} al ${display(ventana.hasta)}` : '';
}

function agregar(doc, padre, etiqueta, contenido, clases) {
  const el = doc.createElement(etiqueta);
  el.textContent = contenido; // texto, nunca HTML
  if (clases) el.className = clases;
  padre.appendChild(el);
  return el;
}

/** Tabla de criterios (cantidad hoy → con las propuestas) dentro de `destino`; repintar reemplaza lo anterior. */
export function pintarCriterios(doc, destino, antes, despues) {
  destino.textContent = '';
  for (const f of filasCriterios(antes, despues)) {
    const linea = agregar(doc, destino, 'div', '', 'flex justify-between gap-3 py-1 border-b border-slate-100 text-xs');
    agregar(doc, linea, 'span', f.etiqueta, 'text-slate-700');
    agregar(doc, linea, 'span', f.antes === f.despues ? String(f.antes) : `${f.antes} → ${f.despues}`, 'font-bold text-[#002d1a] whitespace-nowrap');
  }
}

/**
 * Lista de propuestas con «Aprobar» y «Descartar». Aprobar es en dos pasos: la propuesta cuyo id es `confirmandoId` muestra «Confirmar».
 * Los botones llevan `data-accion` (aprobar | descartar) y `data-id` para que la página los atienda con un solo manejador.
 * @param {{confirmandoId?: string, ocupado?: boolean}} opciones  `ocupado`: se está guardando, los botones quedan desactivados.
 */
export function pintarPropuestas(doc, destino, propuestas, { confirmandoId = '', ocupado = false } = {}) {
  destino.textContent = '';
  const lista = Array.isArray(propuestas) ? propuestas : [];
  if (lista.length === 0) {
    agregar(doc, destino, 'p', 'No hay propuestas automáticas para esta ventana.', 'text-xs text-slate-600');
    return;
  }
  if (lista.length > MAX_PROPUESTAS_VISIBLES) agregar(doc, destino, 'p', `Se muestran ${MAX_PROPUESTAS_VISIBLES} de ${lista.length} propuestas; al aprobar se recalculan las demás.`, 'text-[11px] text-slate-500 mb-2');
  for (const p of lista.slice(0, MAX_PROPUESTAS_VISIBLES)) {
    const caja = agregar(doc, destino, 'div', '', 'mb-2 p-3 rounded-lg border border-slate-200 bg-white');
    agregar(doc, caja, 'p', `${p.numeroOrden} · ${p.cliente || 'Sin registrar'} · ${p.cementerio}`, 'text-xs font-bold text-[#002d1a]');
    agregar(doc, caja, 'p', p.tipo === 'fecha' ? `Fecha: ${display(p.de)} → ${display(p.a)}` : `Operador: ${p.de} → ${p.a}`, 'text-xs text-slate-800 mt-1');
    agregar(doc, caja, 'p', p.motivo, 'text-[11px] text-slate-600 mt-1');
    agregar(doc, caja, 'p', `Baja el puntaje en ${Math.abs(p.delta)}.`, 'text-[11px] text-emerald-700 mt-1');
    const botones = agregar(doc, caja, 'div', '', 'flex gap-2 mt-2');
    const confirmando = p.id === confirmandoId;
    const aprobar = agregar(doc, botones, 'button', confirmando ? 'Confirmar' : 'Aprobar', confirmando
      ? 'px-3 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold disabled:opacity-50'
      : 'px-3 py-1 rounded-lg bg-[#002d1a] text-white text-[11px] font-bold disabled:opacity-50');
    const descartar = agregar(doc, botones, 'button', 'Descartar', 'px-3 py-1 rounded-lg border border-slate-300 text-slate-700 text-[11px] font-bold disabled:opacity-50');
    aprobar.dataset.accion = 'aprobar';
    descartar.dataset.accion = 'descartar';
    aprobar.dataset.id = p.id;
    descartar.dataset.id = p.id;
    if (typeof aprobar.setAttribute === 'function') { aprobar.setAttribute('type', 'button'); descartar.setAttribute('type', 'button'); }
    aprobar.disabled = Boolean(ocupado);
    descartar.disabled = Boolean(ocupado);
  }
}
