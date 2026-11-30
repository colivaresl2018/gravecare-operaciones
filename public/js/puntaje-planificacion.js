/**
 * puntaje-planificacion.js — «Planificación óptima» (propuesta del PR #33, opción A: solo reglas, sin IA).
 *
 * «Óptimo» se mide con un PUNTAJE DE PROBLEMAS (menos es mejor), calculado aquí con datos que el backoffice ya tiene.
 * Además arma PROPUESTAS válidas (cambio de fecha o de operador de una visita) y para cada una dice cuánto baja el puntaje.
 * No escribe nada ni llama a ninguna IA: el dueño aprueba cada propuesta en la pantalla y el guardado es el de la edición de visitas (B7).
 * Lógica pura, sin Firebase ni DOM: se prueba con `node --test public/js/`.
 *
 * Reglas que nunca se rompen (las propuestas no las pueden violar):
 *  1. Una visita realizada o en revisión no se mueve ni se reasigna.
 *  2. La fecha no puede ser anterior a la fecha del pago.
 *  3. Spot: su fecha la elige el cliente y no se propone moverla (a lo más, operador).
 *  4. Rancagua–Machalí no se mezcla con Santiago: a una visita de Rancagua no se le propone operador y a una de Santiago no se le
 *     propone un operador que ese día tiene visitas de Rancagua.
 *  5. Una visita sin cementerio o «Sin eje» no se toca (no hay base para medirla).
 *  Además: solo se propone mover fechas tentativas (calculadas), no las ya confirmadas con el cliente, y el orden de las visitas de
 *  una misma orden se mantiene.
 *
 * OJO con los imports: llevan ?v= y la MISMA versión que usa la página (planificacion-servicios.html). Sin ?v= es otra URL y el navegador
 * puede traer una copia vieja guardada (el hosting la conserva 1 hora). Si cambia uno de esos módulos, se cambia su ?v= en la página Y aquí.
 */
import { esFechaIso, diaSemanaIso, sumarDias, lunesDeLaSemana, mesDeIso, sumarMeses, DIAS_SEMANA } from './fechas-semana.js?v=b5';
import { normalizarNombre, SIN_EJE } from './rutas-planificacion.js?v=cfg1';
import { visitaEditable, SIN_ASIGNAR } from './planificacion-edicion.js?v=085b';

/** Tope de visitas por operador y por día (decisión del dueño: 6). */
export const TOPE_VISITAS_DIA = 6;
/** Peso de cada criterio: 1, 2 y 3 pesan mucho; 4 medio; 5 y 6 poco (desempatan). */
export const PESOS = Object.freeze({ fueraDeRuta: 10, diaNoHabil: 10, atrasada: 10, sinOperador: 5, carga: 2, dispersion: 1 });
export const ETIQUETAS_CRITERIOS = Object.freeze({
  fueraDeRuta: 'Visita fuera de su día de ruta',
  diaNoHabil: 'Visita en día no hábil (fin de semana o feriado)',
  atrasada: 'Visita atrasada (pendiente con fecha pasada)',
  sinOperador: 'Visita sin operador',
  carga: 'Visitas sobre el tope por operador y día',
  dispersion: 'Operador con ejes distintos el mismo día',
});

const LIMITE_BUSQUEDA_DIAS = 120;
const texto = (v) => String(v ?? '').trim();
const esObjeto = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const esSpot = (f) => f.lista === 'spot';
const operadorDe = (f) => { const o = texto(f.operador); return o && o !== SIN_ASIGNAR ? o : ''; };
const conFecha = (f) => esFechaIso(f.fechaIso);
const diaRutaValido = (f) => Number.isInteger(f.diaRuta) && f.diaRuta >= 1 && f.diaRuta <= 5;
const ejeConocido = (f) => texto(f.eje) !== '' && texto(f.eje) !== SIN_EJE;
const esEjeRancagua = (eje) => { const n = normalizarNombre(eje); return n.includes('rancagua') || n.includes('machali'); };
/** Una visita se puede tocar si está pendiente, tiene cementerio y un eje conocido (regla 1 y 5). */
const tocable = (f) => visitaEditable(f) && texto(f.cementerio) !== '' && ejeConocido(f);
const clave = (f) => `${f.lista || ''}|${f.docId}|${f.visitaNumero}`;
const porFechaYClave = (a, b) => a.fechaIso.localeCompare(b.fechaIso) || clave(a).localeCompare(clave(b), 'es');

/** Ventana de revisión: la semana (lunes a domingo) o el mes de una fecha. null si la fecha no vale. */
export function ventanaDe(fechaIso, modo = 'semana') {
  if (typeof fechaIso !== 'string' || !esFechaIso(fechaIso)) return null;
  if (modo === 'mes') {
    const mes = mesDeIso(fechaIso);
    return { desde: `${mes}-01`, hasta: sumarDias(`${sumarMeses(mes, 1)}-01`, -1) };
  }
  const lunes = lunesDeLaSemana(fechaIso);
  return { desde: lunes, hasta: sumarDias(lunes, 6) };
}

function pendientesConFecha(filas) {
  return (Array.isArray(filas) ? filas : []).filter((f) => esObjeto(f) && visitaEditable(f) && conFecha(f));
}

/**
 * Puntaje de problemas de las visitas PENDIENTES. «Atrasada» se cuenta en todo el historial pendiente; los demás criterios, dentro de la ventana.
 * @param {object[]} filas  filas de Planificación con `lista` ('planes' | 'spot')
 * @param {{hoy: string, feriados?: {nombre: Function}, ventana?: {desde: string, hasta: string}, tope?: number, pesos?: object}} ctx
 */
export function calcularPuntaje(filas, { hoy = '', feriados = null, ventana = null, tope = TOPE_VISITAS_DIA, pesos = PESOS } = {}) {
  const enVentana = (f) => !ventana || (f.fechaIso >= ventana.desde && f.fechaIso <= ventana.hasta);
  const c = { fueraDeRuta: 0, diaNoHabil: 0, atrasada: 0, sinOperador: 0, carga: 0, dispersion: 0 };
  const cargas = new Map(); // operador|fecha → visitas
  const ejes = new Map(); // operador|fecha → ejes distintos
  for (const f of pendientesConFecha(filas)) {
    if (!esSpot(f)) {
      if (hoy && f.fechaIso < hoy) c.atrasada += 1;
      if (enVentana(f)) {
        const dia = diaSemanaIso(f.fechaIso);
        if (diaRutaValido(f) && dia !== f.diaRuta) c.fueraDeRuta += 1;
        if (dia >= 6 || (feriados && typeof feriados.nombre === 'function' && feriados.nombre(f.fechaIso))) c.diaNoHabil += 1;
      }
    }
    if (!enVentana(f)) continue;
    const op = operadorDe(f);
    if (!op) { c.sinOperador += 1; continue; }
    const k = `${op}|${f.fechaIso}`;
    cargas.set(k, (cargas.get(k) || 0) + 1);
    if (ejeConocido(f)) {
      if (!ejes.has(k)) ejes.set(k, new Set());
      ejes.get(k).add(texto(f.eje));
    }
  }
  let cargaMaxima = 0;
  const porDia = new Map(); // fecha → conteos por operador
  for (const [k, n] of cargas) {
    c.carga += Math.max(0, n - tope);
    cargaMaxima = Math.max(cargaMaxima, n);
    const fecha = k.slice(k.lastIndexOf('|') + 1);
    if (!porDia.has(fecha)) porDia.set(fecha, []);
    porDia.get(fecha).push(n);
  }
  for (const set of ejes.values()) c.dispersion += Math.max(0, set.size - 1);
  let diferenciaCarga = 0;
  for (const conteos of porDia.values()) if (conteos.length > 1) diferenciaCarga = Math.max(diferenciaCarga, Math.max(...conteos) - Math.min(...conteos));
  const criterios = {};
  let total = 0;
  for (const nombre of Object.keys(c)) {
    const puntos = c[nombre] * (pesos[nombre] ?? 0);
    criterios[nombre] = { cantidad: c[nombre], puntos };
    total += puntos;
  }
  return { total, criterios, cargaMaxima, diferenciaCarga };
}

/** Copia de las filas con la propuesta aplicada (no muta la original). `tipo`: 'fecha' (a = AAAA-MM-DD) u 'operador' (a = nombre). */
export function aplicarPropuestaEnFilas(filas, p) {
  return (Array.isArray(filas) ? filas : []).map((f) => {
    if (!esObjeto(f) || f.docId !== p.docId || String(f.visitaNumero) !== String(p.visitaNumero) || (p.lista && f.lista !== p.lista)) return f;
    return p.tipo === 'fecha' ? { ...f, fechaIso: p.a } : { ...f, operador: p.a };
  });
}

/** Primer día de ruta (1 = lunes … 5 = viernes) desde `desde` inclusive que no es feriado; null si no hay en ~4 meses. */
function proximoDiaDeRuta(desde, diaRuta, feriados) {
  for (let i = 0; i <= LIMITE_BUSQUEDA_DIAS; i += 1) {
    const d = sumarDias(desde, i);
    if (diaSemanaIso(d) === diaRuta && !(feriados && typeof feriados.nombre === 'function' && feriados.nombre(d))) return d;
  }
  return null;
}

const nombreDia = (iso) => DIAS_SEMANA[diaSemanaIso(iso) - 1].toLowerCase();

function motivosDeFecha(f, { hoy, feriados }) {
  const m = [];
  if (!esSpot(f) && hoy && f.fechaIso < hoy) m.push('Visita atrasada: la fecha ya pasó.');
  const feriado = feriados && typeof feriados.nombre === 'function' ? feriados.nombre(f.fechaIso) : null;
  if (diaSemanaIso(f.fechaIso) >= 6) m.push(`La fecha cae en ${nombreDia(f.fechaIso)}.`);
  else if (feriado) m.push(`La fecha es feriado: ${feriado}.`);
  if (diaRutaValido(f) && diaSemanaIso(f.fechaIso) !== f.diaRuta) m.push(`El día de ruta de este cementerio es el ${DIAS_SEMANA[f.diaRuta - 1].toLowerCase()} y la fecha cae en ${nombreDia(f.fechaIso)}.`);
  return m.join(' ');
}

/**
 * Propuestas por reglas (sin IA). Cada una se acepta solo si BAJA el puntaje al aplicarla sobre las anteriores (así dependen unas de otras
 * y el efecto de cada una es real). Orden: primero fechas, luego operadores sin asignar y por último el exceso de carga.
 * @param {object[]} filas
 * @param {{hoy: string, feriados?: object, ventana?: object, operadores?: string[], pagoDe?: (docId: string) => (string|null),
 *          tope?: number, pesos?: object, excluir?: string[]}} ctx  `excluir`: ids de propuestas descartadas por el dueño
 * @returns {{antes: object, despues: object, propuestas: object[], cambios: number}}
 */
export function proponerCambios(filas, { hoy = '', feriados = null, ventana = null, operadores = [], pagoDe = null, tope = TOPE_VISITAS_DIA, pesos = PESOS, excluir = [] } = {}) {
  const ctx = { hoy, feriados, ventana, tope, pesos };
  const descartadas = new Set(Array.isArray(excluir) ? excluir : []); // propuestas que el dueño descartó: no se vuelven a intentar
  let actual = (Array.isArray(filas) ? filas : []).filter(esObjeto);
  const antes = calcularPuntaje(actual, ctx);
  let totalActual = antes.total;
  const propuestas = [];
  const enVentana = (f) => !ventana || (f.fechaIso >= ventana.desde && f.fechaIso <= ventana.hasta);
  const nombresOperadores = [...new Set((Array.isArray(operadores) ? operadores : []).map(texto).filter((o) => o && o !== SIN_ASIGNAR))].sort((a, b) => a.localeCompare(b, 'es'));

  const intentar = (f, tipo, de, a, motivo) => {
    const prop = { id: `${clave(f)}|${tipo}`, tipo, docId: f.docId, visitaNumero: f.visitaNumero, lista: f.lista || '', numeroOrden: texto(f.numeroOrden) || texto(f.docId),
      cliente: texto(f.cliente), cementerio: texto(f.cementerio), de, a, motivo };
    if (descartadas.has(prop.id)) return false;
    const siguiente = aplicarPropuestaEnFilas(actual, prop);
    const total = calcularPuntaje(siguiente, ctx).total;
    if (total >= totalActual) return false;
    propuestas.push({ ...prop, delta: total - totalActual });
    actual = siguiente;
    totalActual = total;
    return true;
  };

  // 1) Fechas: solo planes con fecha tentativa; la nueva fecha es el próximo día de ruta, hábil, no anterior a hoy ni al pago.
  const candidatasFecha = actual.filter((f) => !esSpot(f) && tocable(f) && conFecha(f) && f.esTentativa === true && diaRutaValido(f)).sort(porFechaYClave);
  for (const base of candidatasFecha) {
    const f = actual.find((x) => clave(x) === clave(base)); // versión vigente (puede haber cambiado por una propuesta anterior)
    if (!f || !conFecha(f)) continue;
    const atrasada = hoy && f.fechaIso < hoy;
    const dia = diaSemanaIso(f.fechaIso);
    const feriado = feriados && typeof feriados.nombre === 'function' && feriados.nombre(f.fechaIso);
    const problema = atrasada || (enVentana(f) && ((diaRutaValido(f) && dia !== f.diaRuta) || dia >= 6 || feriado));
    if (!problema) continue;
    const pago = typeof pagoDe === 'function' ? pagoDe(f.docId) : null;
    let desde = hoy && f.fechaIso < hoy ? hoy : f.fechaIso;
    if (pago && esFechaIso(pago) && pago > desde) desde = pago;
    const nueva = proximoDiaDeRuta(desde, f.diaRuta, feriados);
    if (!nueva || nueva === f.fechaIso) continue;
    const hermanas = actual.filter((x) => x.docId === f.docId && x.lista === f.lista && x.visitaNumero !== f.visitaNumero && conFecha(x));
    const previas = hermanas.filter((x) => Number(x.visitaNumero) < Number(f.visitaNumero)).map((x) => x.fechaIso);
    const siguientes = hermanas.filter((x) => Number(x.visitaNumero) > Number(f.visitaNumero)).map((x) => x.fechaIso);
    if (previas.length && nueva <= previas.reduce((a, b) => (a > b ? a : b))) continue; // el orden de las visitas se mantiene
    if (siguientes.length && nueva >= siguientes.reduce((a, b) => (a < b ? a : b))) continue;
    intentar(f, 'fecha', f.fechaIso, nueva, motivosDeFecha(f, { hoy, feriados }));
  }

  // Ayudas de operador: carga por día y operadores que ese día están en Rancagua–Machalí.
  const cargaDelDia = (fecha) => {
    const m = new Map();
    for (const f of pendientesConFecha(actual)) if (f.fechaIso === fecha && operadorDe(f)) m.set(operadorDe(f), (m.get(operadorDe(f)) || 0) + 1);
    return m;
  };
  const operadoresEnRancagua = (fecha) => new Set(pendientesConFecha(actual).filter((f) => f.fechaIso === fecha && operadorDe(f) && esEjeRancagua(f.eje)).map(operadorDe));
  const ejesDelOperador = (fecha, op) => new Set(pendientesConFecha(actual).filter((f) => f.fechaIso === fecha && operadorDe(f) === op && ejeConocido(f)).map((f) => texto(f.eje)));
  /** Mejor destino para la visita `f`: con holgura bajo el tope, sin mezclar Rancagua con Santiago, de preferencia del mismo eje y con menos carga. */
  const mejorOperador = (f, excluir = '') => {
    const cargas = cargaDelDia(f.fechaIso);
    const enRancagua = operadoresEnRancagua(f.fechaIso);
    const opciones = nombresOperadores.filter((o) => o !== excluir && (cargas.get(o) || 0) < tope && !enRancagua.has(o));
    // Conflicto = el operador ya tiene OTRO eje ese día (sumaría dispersión); sin visitas ese día o con el mismo eje no hay conflicto.
    const conflicto = (o) => { const ejes = ejesDelOperador(f.fechaIso, o); return ejes.size > 0 && !ejes.has(texto(f.eje)) ? 1 : 0; };
    opciones.sort((a, b) => conflicto(a) - conflicto(b) || (cargas.get(a) || 0) - (cargas.get(b) || 0) || a.localeCompare(b, 'es'));
    return opciones[0] || null;
  };

  // 2) Visitas sin operador (regla 4: las de Rancagua–Machalí no reciben operador propuesto).
  const sinOperador = actual.filter((f) => tocable(f) && conFecha(f) && enVentana(f) && !operadorDe(f) && !esEjeRancagua(f.eje)).sort(porFechaYClave);
  for (const base of sinOperador) {
    const f = actual.find((x) => clave(x) === clave(base));
    if (!f || operadorDe(f)) continue;
    const destino = mejorOperador(f);
    if (!destino) continue;
    const n = cargaDelDia(f.fechaIso).get(destino) || 0;
    intentar(f, 'operador', texto(f.operador) || SIN_ASIGNAR, destino, `Sin operador asignado. ${destino} tiene ${n} ${n === 1 ? 'visita' : 'visitas'} ese día.`);
  }

  // 3) Exceso de carga: se reasigna del operador que pasa el tope al que tiene holgura (de preferencia del mismo eje).
  const fechasConCarga = [...new Set(pendientesConFecha(actual).filter(enVentana).map((f) => f.fechaIso))].sort();
  for (const fecha of fechasConCarga) {
    for (const [op] of [...cargaDelDia(fecha)].sort((a, b) => a[0].localeCompare(b[0], 'es'))) {
      for (let i = 0; i < 100 && (cargaDelDia(fecha).get(op) || 0) > tope; i += 1) {
        const ejePrincipal = [...ejesDelOperador(fecha, op)].map((e) => [e, actual.filter((f) => f.fechaIso === fecha && operadorDe(f) === op && texto(f.eje) === e).length]).sort((a, b) => b[1] - a[1])[0];
        const candidatas = actual.filter((f) => tocable(f) && conFecha(f) && f.fechaIso === fecha && operadorDe(f) === op && !esEjeRancagua(f.eje))
          .sort((a, b) => (texto(a.eje) === (ejePrincipal && ejePrincipal[0]) ? 1 : 0) - (texto(b.eje) === (ejePrincipal && ejePrincipal[0]) ? 1 : 0) || clave(a).localeCompare(clave(b), 'es'));
        let movida = false;
        for (const f of candidatas) {
          const destino = mejorOperador(f, op);
          if (destino && intentar(f, 'operador', op, destino, `${op} pasa el tope de ${tope} visitas por día; ${destino} tiene holgura.`)) { movida = true; break; }
        }
        if (!movida) break;
      }
    }
  }

  return { antes, despues: calcularPuntaje(actual, ctx), propuestas, cambios: propuestas.length };
}
