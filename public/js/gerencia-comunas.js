/**
 * gerencia-comunas.js — pantalla «Gerencia» (spec docs/reportes/spec-gerencia-dashboard.md, etapa 3).
 *
 * Datos de referencia para «clientes nuevos por comuna»: nombres de comunas con una ubicación APROXIMADA (centro de la comuna,
 * solo para dibujar burbujas; no es un dato exacto) y la comuna de cada cementerio.
 * - Cementerios: copiados del catálogo de la web (docs/referencias/cementerios.json, versión 2, comuna revisada por el dueño el 29-oct;
 *   la comuna sale del CUT de ese catálogo, que no siempre coincide con el nombre: p. ej. «Parque del Recuerdo de Padre Hurtado» figura en Peñaflor).
 *   Un nombre que usan cementerios de distintas comunas («Parque Sendero», «Cementerio Católico»…) NO da comuna: es ambiguo.
 * - Comunas con ubicación: las 52 de la Región Metropolitana y las más cercanas de O'Higgins (donde está la cobertura inicial).
 *   Una comuna fuera de esta lista igual se cuenta en la tabla, pero no se dibuja.
 * Sin Firebase, sin DOM y sin servicios externos.
 */

/** Comunas con su ubicación aproximada (centro, en grados). */
export const COMUNAS = [
  // Región Metropolitana
  { nombre: 'Alhué', lat: -34.04, lng: -71.09 }, { nombre: 'Buin', lat: -33.73, lng: -70.74 }, { nombre: 'Calera de Tango', lat: -33.63, lng: -70.78 },
  { nombre: 'Cerrillos', lat: -33.5, lng: -70.72 }, { nombre: 'Cerro Navia', lat: -33.43, lng: -70.74 }, { nombre: 'Colina', lat: -33.2, lng: -70.68 },
  { nombre: 'Conchalí', lat: -33.38, lng: -70.67 }, { nombre: 'Curacaví', lat: -33.4, lng: -71.14 }, { nombre: 'El Bosque', lat: -33.56, lng: -70.68 },
  { nombre: 'El Monte', lat: -33.68, lng: -70.98 }, { nombre: 'Estación Central', lat: -33.46, lng: -70.68 }, { nombre: 'Huechuraba', lat: -33.36, lng: -70.64 },
  { nombre: 'Independencia', lat: -33.42, lng: -70.66 }, { nombre: 'Isla de Maipo', lat: -33.75, lng: -70.9 }, { nombre: 'La Cisterna', lat: -33.53, lng: -70.66 },
  { nombre: 'La Florida', lat: -33.52, lng: -70.58 }, { nombre: 'La Granja', lat: -33.54, lng: -70.62 }, { nombre: 'La Pintana', lat: -33.58, lng: -70.63 },
  { nombre: 'La Reina', lat: -33.45, lng: -70.54 }, { nombre: 'Lampa', lat: -33.29, lng: -70.88 }, { nombre: 'Las Condes', lat: -33.41, lng: -70.57 },
  { nombre: 'Lo Barnechea', lat: -33.35, lng: -70.52 }, { nombre: 'Lo Espejo', lat: -33.52, lng: -70.69 }, { nombre: 'Lo Prado', lat: -33.44, lng: -70.72 },
  { nombre: 'Macul', lat: -33.49, lng: -70.6 }, { nombre: 'Maipú', lat: -33.51, lng: -70.76 }, { nombre: 'María Pinto', lat: -33.52, lng: -71.12 },
  { nombre: 'Melipilla', lat: -33.69, lng: -71.21 }, { nombre: 'Ñuñoa', lat: -33.46, lng: -70.6 }, { nombre: 'Padre Hurtado', lat: -33.57, lng: -70.82 },
  { nombre: 'Paine', lat: -33.81, lng: -70.74 }, { nombre: 'Pedro Aguirre Cerda', lat: -33.49, lng: -70.67 }, { nombre: 'Peñaflor', lat: -33.61, lng: -70.88 },
  { nombre: 'Peñalolén', lat: -33.49, lng: -70.52 }, { nombre: 'Pirque', lat: -33.67, lng: -70.57 }, { nombre: 'Providencia', lat: -33.43, lng: -70.61 },
  { nombre: 'Pudahuel', lat: -33.44, lng: -70.76 }, { nombre: 'Puente Alto', lat: -33.61, lng: -70.58 }, { nombre: 'Quilicura', lat: -33.36, lng: -70.73 },
  { nombre: 'Quinta Normal', lat: -33.43, lng: -70.7 }, { nombre: 'Recoleta', lat: -33.4, lng: -70.64 }, { nombre: 'Renca', lat: -33.4, lng: -70.73 },
  { nombre: 'San Bernardo', lat: -33.59, lng: -70.7 }, { nombre: 'San Joaquín', lat: -33.5, lng: -70.62 }, { nombre: 'San José de Maipo', lat: -33.64, lng: -70.35 },
  { nombre: 'San Miguel', lat: -33.5, lng: -70.65 }, { nombre: 'San Pedro', lat: -33.9, lng: -71.46 }, { nombre: 'San Ramón', lat: -33.54, lng: -70.64 },
  { nombre: 'Santiago', lat: -33.45, lng: -70.66 }, { nombre: 'Talagante', lat: -33.66, lng: -70.93 }, { nombre: 'Tiltil', lat: -33.08, lng: -70.93 },
  { nombre: 'Vitacura', lat: -33.38, lng: -70.57 },
  // O'Higgins (cercanas a Rancagua)
  { nombre: 'Rancagua', lat: -34.17, lng: -70.74 }, { nombre: 'Machalí', lat: -34.18, lng: -70.65 }, { nombre: 'Graneros', lat: -34.07, lng: -70.73 },
  { nombre: 'Mostazal', lat: -33.98, lng: -70.71 }, { nombre: 'Codegua', lat: -34.03, lng: -70.67 }, { nombre: 'Rengo', lat: -34.41, lng: -70.86 },
  { nombre: 'Requínoa', lat: -34.28, lng: -70.82 }, { nombre: 'Doñihue', lat: -34.22, lng: -70.97 }, { nombre: 'Olivar', lat: -34.22, lng: -70.83 },
  { nombre: 'Coltauco', lat: -34.25, lng: -71.08 }, { nombre: 'San Fernando', lat: -34.58, lng: -70.99 },
];

/** Minúsculas, sin tildes ni signos, espacios simples. Lo que no es texto da ''. */
export function normalizarTexto(valor) {
  if (typeof valor !== 'string') return '';
  return valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const POR_NOMBRE = new Map(COMUNAS.map((c) => [normalizarTexto(c.nombre), c]));

/**
 * Catálogo de cementerios → comuna (copia de docs/referencias/cementerios.json de la web, v2). Cada fila: [comuna, nombres y alias].
 */
const CEMENTERIOS = [
  ['Huechuraba', ['Parque del Recuerdo de Huechuraba', 'Parque del Recuerdo', 'Parque del Recuerdo Américo Vespucio']],
  ['Recoleta', ['Cementerio General de Recoleta', 'Cementerio General', 'Cementerio General de Santiago']],
  ['Recoleta', ['Cementerio Católico de Recoleta', 'Cementerio Católico']],
  ['Pudahuel', ['Parque Canaán de Pudahuel', 'Parque Canaán']],
  ['Lo Espejo', ['Cementerio Metropolitano de Lo Espejo', 'Cementerio Metropolitano']],
  ['Puente Alto', ['Parque del Recuerdo Cordillera de Puente Alto', 'Parque del Recuerdo Cordillera']],
  ['Puente Alto', ['Cementerio El Prado de Puente Alto', 'Cementerio El Prado', 'Parque del Prado', 'Parque El Prado', 'Parque del Prado de Puente Alto']],
  ['San Bernardo', ['Parque Sendero de San Bernardo', 'Parque Sendero', 'Parque Sendero San Bernardo']],
  ['Maipú', ['Parque Sendero de Maipú', 'Parque Sendero', 'Parque Sendero Maipú']],
  ['Maipú', ['Parque El Manantial de Maipú', 'Parque El Manantial']],
  ['Maipú', ['Cementerio Católico de Maipú', 'Cementerio Católico']],
  ['Peñaflor', ['Parque del Recuerdo de Padre Hurtado', 'Parque del Recuerdo', 'Padre Hurtado', 'Parque del Recuerdo Padre Hurtado', 'Cementerio Parque Padre Hurtado']],
  ['Rancagua', ['Cementerio Municipal N° 1 de Rancagua', 'Cementerio Municipal N° 1']],
  ['Rancagua', ['Cementerio Municipal N° 2 de Rancagua', 'Cementerio Municipal N° 2', 'Cementerio Municipal N° 2 (Baquedano)']],
  ['Rancagua', ['Parque Jardín de Rancagua', 'Parque Jardín', 'Parque Jardín Rancagua']],
  ['Machalí', ['Parque Jardín Las Flores de Machalí', 'Parque Jardín Las Flores', 'Parque Jardín Las Flores de Rancagua']],
  ['Rancagua', ['Parque Sendero de Rancagua', 'Parque Sendero', 'Parque Sendero Rancagua', 'Sendero Rancagua', 'Parque del Recuerdo Rancagua']],
];

// Nombre normalizado → comuna; si un mismo nombre apunta a comunas distintas queda marcado como ambiguo (null).
const COMUNA_POR_CEMENTERIO = (() => {
  const mapa = new Map();
  for (const [comuna, nombres] of CEMENTERIOS) {
    for (const n of nombres) {
      const k = normalizarTexto(n);
      if (!mapa.has(k)) mapa.set(k, comuna);
      else if (mapa.get(k) !== comuna) mapa.set(k, null);
    }
  }
  return mapa;
})();

/** Nombre oficial de la comuna si el texto ES una comuna conocida (una dirección o texto libre no cuenta); si no, null. */
export function comunaConocida(texto) {
  const c = POR_NOMBRE.get(normalizarTexto(texto));
  return c ? c.nombre : null;
}

/** Comuna de un cementerio por su nombre o alias; null si no se conoce o el nombre es ambiguo. */
export function comunaDeCementerio(nombre) {
  const k = normalizarTexto(nombre);
  return k && COMUNA_POR_CEMENTERIO.get(k) ? COMUNA_POR_CEMENTERIO.get(k) : null;
}

/** Ubicación aproximada {lat, lng} de una comuna, o null si no hay punto para dibujarla. */
export function ubicacionDeComuna(nombre) {
  const c = POR_NOMBRE.get(normalizarTexto(nombre));
  return c ? { lat: c.lat, lng: c.lng } : null;
}
