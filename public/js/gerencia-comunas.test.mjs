import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarTexto, comunaConocida, comunaDeCementerio, ubicacionDeComuna, COMUNAS } from './gerencia-comunas.js';

test('normalizarTexto: sin tildes, minúsculas y espacios simples', () => {
  assert.equal(normalizarTexto('  Maipú  '), 'maipu');
  assert.equal(normalizarTexto('PEÑALOLÉN'), 'penalolen');
  assert.equal(normalizarTexto('San   José de  Maipo'), 'san jose de maipo');
  assert.equal(normalizarTexto(null), '');
  assert.equal(normalizarTexto(undefined), '');
  assert.equal(normalizarTexto({}), '');
});

test('comunaConocida: devuelve el nombre oficial; texto libre (dirección) no es una comuna', () => {
  assert.equal(comunaConocida('maipu'), 'Maipú');
  assert.equal(comunaConocida(' LAS CONDES '), 'Las Condes');
  assert.equal(comunaConocida('Ñuñoa'), 'Ñuñoa');
  assert.equal(comunaConocida('Av. Siempre Viva 123, Maipú'), null, 'una dirección no se acepta como comuna (y no se muestra)');
  assert.equal(comunaConocida(''), null);
  assert.equal(comunaConocida(42), null);
});

test('comunaDeCementerio: cementerios conocidos → su comuna; nombres ambiguos → null', () => {
  assert.equal(comunaDeCementerio('Cementerio General de Recoleta'), 'Recoleta');
  assert.equal(comunaDeCementerio('Cementerio General de Santiago'), 'Recoleta', 'alias');
  assert.equal(comunaDeCementerio('parque del recuerdo de huechuraba'), 'Huechuraba');
  assert.equal(comunaDeCementerio('Parque Canaán de Pudahuel'), 'Pudahuel');
  assert.equal(comunaDeCementerio('Cementerio Metropolitano de Lo Espejo'), 'Lo Espejo');
  assert.equal(comunaDeCementerio('Parque Jardín Las Flores de Machalí'), 'Machalí');
  assert.equal(comunaDeCementerio('Parque del Recuerdo de Padre Hurtado'), 'Peñaflor', 'la comuna es la del catálogo de la web (revisada por el dueño), no la que sugiere el nombre');
  assert.equal(comunaDeCementerio('Cementerio Católico'), null, 'hay uno en Recoleta y otro en Maipú');
  assert.equal(comunaDeCementerio('Parque Sendero'), null, 'hay varios');
  assert.equal(comunaDeCementerio('Parque del Recuerdo'), null, 'hay varios');
  assert.equal(comunaDeCementerio('Cementerio Inventado'), null);
  assert.equal(comunaDeCementerio(''), null);
  assert.equal(comunaDeCementerio(undefined), null);
});

test('toda comuna de un cementerio existe en la tabla de comunas con ubicación', () => {
  for (const nombre of ['Cementerio General de Recoleta', 'Cementerio Católico de Maipú', 'Parque Sendero de San Bernardo', 'Cementerio Municipal N° 1 de Rancagua', 'Cementerio El Prado de Puente Alto', 'Parque Jardín Las Flores de Machalí']) {
    const c = comunaDeCementerio(nombre);
    assert.ok(c, nombre);
    assert.ok(ubicacionDeComuna(c), 'sin ubicación: ' + c);
  }
});

test('ubicacionDeComuna: lat/lng aproximadas dentro de Chile; comuna sin punto → null', () => {
  const u = ubicacionDeComuna('Maipú');
  assert.ok(u.lat < -33 && u.lat > -34 && u.lng < -70 && u.lng > -71);
  assert.equal(ubicacionDeComuna('Sin comuna'), null);
  assert.equal(ubicacionDeComuna('Atlantis'), null);
});

test('COMUNAS: sin nombres repetidos y con coordenadas válidas', () => {
  const vistos = new Set();
  for (const c of COMUNAS) {
    const k = normalizarTexto(c.nombre);
    assert.ok(!vistos.has(k), 'repetida: ' + c.nombre);
    vistos.add(k);
    assert.ok(Number.isFinite(c.lat) && c.lat < -17 && c.lat > -56, c.nombre);
    assert.ok(Number.isFinite(c.lng) && c.lng < -66 && c.lng > -76, c.nombre);
  }
  assert.ok(COMUNAS.length >= 52, 'al menos las 52 comunas de la Región Metropolitana');
});
