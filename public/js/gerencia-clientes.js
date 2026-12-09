/**
 * gerencia-clientes.js — pantalla «Gerencia» (spec docs/reportes/spec-gerencia-dashboard.md, etapa 3, R11 / D2-A).
 *
 * Clientes nuevos por comuna a partir de las órdenes pagadas.
 * - «Cliente» = RUT distinto entre las órdenes con pago real (mismo criterio que el resto de Gerencia: `cuentaComoIngreso`).
 * - «Nuevo» = su PRIMERA orden pagada cae dentro del período (se mira todo el historial, no solo el período).
 * - Comuna = la del titular si es una comuna conocida; si no, la del cementerio (catálogo de la web); si no, «Sin comuna».
 * Privacidad: el RUT solo se usa aquí, en memoria, como clave para no contar dos veces al mismo cliente. Las filas NO llevan nombre,
 * correo, teléfono ni dirección, y este módulo no imprime nada. Solo lee: no escribe, no toca el DOM ni importa Firebase.
 */
import { cuentaComoIngreso, estaAnulada, fechaDelIngreso } from './orden-pagada.js';
import { aFechaIso } from './gerencia-datos.js?v=ger6';
import { comunaConocida, comunaDeCementerio, ubicacionDeComuna } from './gerencia-comunas.js?v=ger3';

export const SIN_COMUNA = 'Sin comuna';

/** RUT sin puntos, guion ni espacios, en minúsculas; null si no tiene forma de RUT (7 u 8 dígitos y verificador). */
function claveDeRut(valor) {
  if (typeof valor !== 'string' && typeof valor !== 'number') return null;
  const limpio = String(valor).replace(/[.\-\s]/g, '').toLowerCase();
  return /^\d{7,8}[0-9k]$/.test(limpio) ? limpio : null;
}

const objeto = (v) => (v && typeof v === 'object' ? v : {});

/**
 * Una fila por orden pagada con RUT y fecha válidos: { id, fecha, clave, comuna, origen }.
 * `clave` es solo interna (para agrupar): no se muestra. `origen` dice de dónde salió la comuna: 'titular', 'cementerio' o 'ninguna'.
 * @param {{id:string, data:object}[]} docs documentos crudos de `ordenes`
 * @returns {{filas:object[], cobertura:{leidas:number, contadas:number, noContadas:number, sinRut:number, sinFecha:number}}}
 */
export function filasClientes(docs) {
  const filas = [];
  const cobertura = { leidas: 0, contadas: 0, noContadas: 0, sinRut: 0, sinFecha: 0 };
  for (const { id, data } of docs || []) {
    cobertura.leidas++;
    if (!cuentaComoIngreso(data) || estaAnulada(data)) { // una compra anulada no hace cliente (igual que en las ventas)
      cobertura.noContadas++;
      continue;
    }
    const titular = objeto(data.titular);
    const clave = claveDeRut(titular.rut || titular.rutDni || data.rut);
    if (!clave) {
      cobertura.sinRut++;
      continue;
    }
    const fecha = aFechaIso(fechaDelIngreso(data));
    if (!fecha) {
      cobertura.sinFecha++;
      continue;
    }
    let comuna = comunaConocida(titular.comuna);
    let origen = comuna ? 'titular' : 'ninguna';
    if (!comuna) {
      comuna = comunaDeCementerio(objeto(data.ubicacionSepultura).cementerio || data.cementerio);
      if (comuna) origen = 'cementerio';
    }
    filas.push({ id, fecha, clave, comuna: comuna || SIN_COMUNA, origen });
    cobertura.contadas++;
  }
  return { filas, cobertura };
}

const un = (n) => Math.round(n * 10) / 10;

/**
 * Clientes cuya primera orden pagada cae en [rango.desde, rango.hasta], agrupados por la comuna de esa primera orden
 * (si esa orden no tiene comuna, la de su primera orden que sí la tenga). Orden: más clientes primero; «Sin comuna» siempre al final.
 * @returns {{nuevos:number, porComuna:{comuna:string, nuevos:number, porcentaje:number, ubicacion:{lat:number,lng:number}|null}[], cobertura:{titular:number, cementerio:number, sinComuna:number}}}
 */
export function clientesNuevos(filas, rango) {
  const vacio = { nuevos: 0, porComuna: [], cobertura: { titular: 0, cementerio: 0, sinComuna: 0 } };
  // rangoAnterior() entrega solo {desde, hasta}, sin la marca ok de resolverRango(): vale todo rango con fechas y no marcado como inválido.
  if (!rango || rango.ok === false || !rango.desde || !rango.hasta) return vacio;
  const porCliente = new Map();
  for (const f of filas || []) {
    if (!porCliente.has(f.clave)) porCliente.set(f.clave, []);
    porCliente.get(f.clave).push(f);
  }
  const cuenta = new Map();
  const cobertura = { titular: 0, cementerio: 0, sinComuna: 0 };
  let nuevos = 0;
  for (const ordenes of porCliente.values()) {
    ordenes.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : String(a.id).localeCompare(String(b.id))));
    const primera = ordenes[0];
    if (primera.fecha < rango.desde || primera.fecha > rango.hasta) continue;
    nuevos++;
    const conComuna = ordenes.find((o) => o.origen !== 'ninguna');
    if (!conComuna) {
      cobertura.sinComuna++;
      cuenta.set(SIN_COMUNA, (cuenta.get(SIN_COMUNA) || 0) + 1);
      continue;
    }
    cobertura[conComuna.origen === 'titular' ? 'titular' : 'cementerio']++;
    cuenta.set(conComuna.comuna, (cuenta.get(conComuna.comuna) || 0) + 1);
  }
  const porComuna = [...cuenta.entries()]
    .map(([comuna, n]) => ({ comuna, nuevos: n, porcentaje: nuevos ? un((n / nuevos) * 100) : 0, ubicacion: ubicacionDeComuna(comuna) }))
    .sort((a, b) => (a.comuna === SIN_COMUNA) - (b.comuna === SIN_COMUNA) || b.nuevos - a.nuevos || a.comuna.localeCompare(b.comuna, 'es'));
  return { nuevos, porComuna, cobertura };
}
