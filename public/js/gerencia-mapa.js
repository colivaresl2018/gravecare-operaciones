/**
 * gerencia-mapa.js — pantalla «Gerencia» (spec docs/reportes/spec-gerencia-dashboard.md, etapa 3, R11 / D8-A).
 *
 * Presentación de «clientes nuevos por comuna»: tarjeta, tabla, texto de cobertura y mapa de burbujas.
 * El mapa es un SVG propio (burbujas por comuna, más grandes y más intensas con más clientes, sobre puntos grises de referencia).
 * No usa Google Maps ni ningún servicio externo: así no hace falta ninguna clave en el código servido (regla 7) y funciona sin conexión a mapas.
 * Las ubicaciones son aproximadas (centro de cada comuna).
 * R14: lo que viene de Firestore se escribe con textContent, nunca como HTML. Sin Firebase.
 */
import { formatoPorcentaje, textoVariacion } from './gerencia-vistas.js?v=ger2';
import { variacion } from './gerencia-calculos.js?v=ger2';
import { COMUNAS } from './gerencia-comunas.js?v=ger3';

/** Tarjeta «Clientes nuevos» con su comparación contra el período anterior. */
export function tarjetaClientesNuevos(actual, anterior) {
  return { titulo: 'Clientes nuevos', valor: String(actual), detalle: textoVariacion(variacion(actual, anterior)), tono: '' };
}

const celda = (texto, extra = {}) => ({ texto, ...extra });

/** Filas de la tabla por comuna: comuna, clientes nuevos, % del total y si la comuna aparece en el mapa. */
export function filasClientesPorComuna(resultado) {
  if (!resultado.porComuna.length) return [{ celdas: [celda('Sin clientes nuevos en el período')], vacia: true }];
  return resultado.porComuna.map((c) => ({
    celdas: [celda(c.comuna), celda(String(c.nuevos), { num: true }), celda(formatoPorcentaje(c.porcentaje), { num: true }), celda(c.ubicacion ? 'Sí' : 'No', { num: true })],
  }));
}

/**
 * Cuánto de lo mostrado es dato y cuánto no: de dónde salió la comuna, qué órdenes no se pudieron usar y que el mapa es aproximado.
 * @param {{nuevos:number, cobertura:{titular:number, cementerio:number, sinComuna:number}}} resultado
 * @param {{sinRut:number, sinFecha:number}} orden cobertura de órdenes (filasClientes)
 */
export function textoCoberturaClientes(resultado, orden) {
  const n = resultado.nuevos;
  const c = resultado.cobertura;
  let t = `${n} ${n === 1 ? 'cliente nuevo' : 'clientes nuevos'}: ${c.titular} por la comuna del titular, ${c.cementerio} por el cementerio y ${c.sinComuna} sin comuna.`;
  const omitidas = [];
  if (orden && orden.sinRut > 0) omitidas.push(`${orden.sinRut} ${orden.sinRut === 1 ? 'orden pagada' : 'órdenes pagadas'} sin RUT válido`);
  if (orden && orden.sinFecha > 0) omitidas.push(`${orden.sinFecha} sin fecha`);
  if (omitidas.length) t += ` En todo el historial no se pudieron usar: ${omitidas.join(', ')}.`;
  return t + ' Mapa con ubicaciones aproximadas (centro de cada comuna).';
}

const MARGEN = 40;
const MIN_TRAMO = 0.2; // grados mínimos de ancho y de alto del recuadro (una sola comuna no debe dar escala infinita)

/**
 * Posiciones (en píxeles de un lienzo ancho × alto) de las burbujas y de los puntos de referencia. Solo se dibujan comunas con ubicación.
 * Proyección plana con la longitud corregida por la latitud (suficiente para una zona pequeña); el norte queda arriba.
 */
export function puntosMapa(resultado, ancho, alto) {
  const con = resultado.porComuna.filter((c) => c.ubicacion);
  if (!con.length) return { puntos: [], referencia: [] };
  const lats = con.map((c) => c.ubicacion.lat);
  const lngs = con.map((c) => c.ubicacion.lng);
  const latMedia = (Math.min(...lats) + Math.max(...lats)) / 2;
  const k = Math.cos((latMedia * Math.PI) / 180);
  const xMedio = ((Math.min(...lngs) + Math.max(...lngs)) / 2) * k;
  const tramoX = Math.max((Math.max(...lngs) - Math.min(...lngs)) * k, MIN_TRAMO);
  const tramoY = Math.max(Math.max(...lats) - Math.min(...lats), MIN_TRAMO);
  const escala = Math.min((ancho - 2 * MARGEN) / tramoX, (alto - 2 * MARGEN) / tramoY);
  const proyectar = (lat, lng) => ({ x: ancho / 2 + (lng * k - xMedio) * escala, y: alto / 2 - (lat - latMedia) * escala });
  const maximo = Math.max(...con.map((c) => c.nuevos));
  const puntos = con.map((c) => {
    const p = proyectar(c.ubicacion.lat, c.ubicacion.lng);
    const peso = c.nuevos / maximo;
    return { comuna: c.comuna, nuevos: c.nuevos, x: p.x, y: p.y, r: 6 + 14 * Math.sqrt(peso), opacidad: 0.25 + 0.6 * peso };
  });
  const dibujadas = new Set(con.map((c) => c.comuna));
  const referencia = COMUNAS.filter((c) => !dibujadas.has(c.nombre))
    .map((c) => ({ comuna: c.nombre, ...proyectar(c.lat, c.lng) }))
    .filter((p) => p.x >= 0 && p.x <= ancho && p.y >= 0 && p.y <= alto);
  return { puntos, referencia };
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function nodo(doc, padre, tag, atributos, texto) {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  if (texto !== undefined) el.textContent = texto;
  padre.appendChild(el);
  return el;
}

/** Dibuja el mapa en un <svg> (lo vacía antes). Nombres y cifras van con textContent. Sin puntos no dibuja nada. */
export function pintarMapa(doc, svg, { puntos, referencia }, { ancho, alto }) {
  svg.textContent = '';
  if (!puntos.length) return;
  svg.setAttribute('viewBox', `0 0 ${ancho} ${alto}`);
  nodo(doc, svg, 'rect', { x: 0, y: 0, width: ancho, height: alto, fill: '#f8fafc' });
  for (const p of referencia) {
    const c = nodo(doc, svg, 'circle', { cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: 2.5, fill: '#cbd5e1' });
    nodo(doc, c, 'title', {}, p.comuna);
  }
  const mayoresPrimero = [...puntos].sort((a, b) => b.nuevos - a.nuevos);
  for (const p of mayoresPrimero) {
    const c = nodo(doc, svg, 'circle', { cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: p.r.toFixed(1), fill: '#d97706', 'fill-opacity': p.opacidad.toFixed(2), stroke: '#92400e', 'stroke-width': 1 });
    nodo(doc, c, 'title', {}, `${p.comuna}: ${p.nuevos} ${p.nuevos === 1 ? 'cliente nuevo' : 'clientes nuevos'}`);
  }
  for (const p of mayoresPrimero.slice(0, 15)) {
    nodo(doc, svg, 'text', { x: p.x.toFixed(1), y: (p.y - p.r - 3).toFixed(1), 'text-anchor': 'middle', 'font-size': 10, fill: '#334155' }, p.comuna);
  }
}
