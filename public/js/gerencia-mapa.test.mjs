// Spec Gerencia (etapa 3, R11/D8-A): tarjeta «Clientes nuevos», tabla por comuna y mapa de burbujas (SVG propio, sin claves ni servicios externos).
// R14: lo que viene de Firestore se pinta como texto (textContent), nunca como HTML.
// Ejecutar: node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tarjetaClientesNuevos, filasClientesPorComuna, textoCoberturaClientes, puntosMapa, pintarMapa } from './gerencia-mapa.js';

const comuna = (nombre, nuevos, lat, lng, total = 10) => ({ comuna: nombre, nuevos, porcentaje: Math.round((nuevos / total) * 1000) / 10, ubicacion: lat === undefined ? null : { lat, lng } });
const resultado = (porComuna, cobertura = { titular: 5, cementerio: 3, sinComuna: 2 }) => ({ nuevos: porComuna.reduce((s, c) => s + c.nuevos, 0), porComuna, cobertura });

test('tarjetaClientesNuevos: valor, comparación con el período anterior y sin base se dice claro', () => {
  assert.deepEqual(tarjetaClientesNuevos(12, 10), { titulo: 'Clientes nuevos', valor: '12', detalle: '▲ 20,0 % vs. período anterior', tono: '' });
  assert.equal(tarjetaClientesNuevos(5, 10).detalle, '▼ 50,0 % vs. período anterior');
  assert.equal(tarjetaClientesNuevos(5, 0).detalle, 'Sin datos en el período anterior');
  assert.equal(tarjetaClientesNuevos(0, 0).valor, '0');
});

test('filasClientesPorComuna: comuna, clientes nuevos, % y si está en el mapa; vacío se dice claro', () => {
  const filas = filasClientesPorComuna(resultado([comuna('Maipú', 6, -33.5, -70.7, 10), comuna('Sin comuna', 4, undefined, undefined, 10)]));
  assert.deepEqual(filas.map((f) => f.celdas.map((c) => c.texto)), [['Maipú', '6', '60,0 %', 'Sí'], ['Sin comuna', '4', '40,0 %', 'No']]);
  assert.equal(filas[0].celdas[1].num, true);
  const vacio = filasClientesPorComuna(resultado([]));
  assert.equal(vacio[0].vacia, true);
  assert.match(vacio[0].celdas[0].texto, /Sin clientes nuevos/);
});

test('textoCoberturaClientes: cuántos clientes tienen comuna y de dónde salió; qué órdenes no se pudieron usar; «aproximado»', () => {
  const t = textoCoberturaClientes(resultado([comuna('Maipú', 10, -33.5, -70.7)], { titular: 5, cementerio: 3, sinComuna: 2 }), { sinRut: 4, sinFecha: 1 });
  assert.match(t, /10 clientes nuevos/);
  assert.match(t, /5 por la comuna del titular/);
  assert.match(t, /3 por el cementerio/);
  assert.match(t, /2 sin comuna/);
  assert.match(t, /4 órdenes pagadas sin RUT válido/);
  assert.match(t, /1 sin fecha/);
  assert.match(t, /ubicaciones? aproximadas?/i);
  assert.doesNotMatch(textoCoberturaClientes(resultado([comuna('Maipú', 1, -33.5, -70.7)], { titular: 1, cementerio: 0, sinComuna: 0 }), { sinRut: 0, sinFecha: 0 }), /sin RUT|sin fecha/);
  assert.match(textoCoberturaClientes(resultado([comuna('Maipú', 1, -33.5, -70.7)], { titular: 1, cementerio: 0, sinComuna: 0 }), { sinRut: 0, sinFecha: 0 }), /1 cliente nuevo\b/);
});

test('puntosMapa: solo comunas con ubicación; burbuja más grande y más intensa con más clientes; todo dentro del lienzo', () => {
  const r = resultado([comuna('Maipú', 8, -33.51, -70.76), comuna('Las Condes', 2, -33.41, -70.57), comuna('Sin comuna', 5, undefined, undefined), comuna('Rancagua', 1, -34.17, -70.74)]);
  const { puntos, referencia } = puntosMapa(r, 600, 400);
  assert.deepEqual(puntos.map((p) => p.comuna).sort(), ['Las Condes', 'Maipú', 'Rancagua']);
  const por = Object.fromEntries(puntos.map((p) => [p.comuna, p]));
  assert.ok(por['Maipú'].r > por['Las Condes'].r && por['Las Condes'].r > por.Rancagua.r);
  assert.ok(por['Maipú'].opacidad > por.Rancagua.opacidad);
  for (const p of puntos) {
    assert.ok(p.x >= 0 && p.x <= 600 && p.y >= 0 && p.y <= 400, p.comuna);
    assert.ok(p.opacidad > 0 && p.opacidad <= 1);
    assert.ok(p.r >= 6);
  }
  assert.ok(por.Rancagua.y > por['Maipú'].y, 'más al sur = más abajo');
  assert.ok(por['Las Condes'].x > por['Maipú'].x, 'más al este = más a la derecha');
  assert.ok(Array.isArray(referencia) && referencia.length > 0, 'puntos grises de comunas de referencia para ubicarse');
  for (const p of referencia) assert.ok(p.x >= 0 && p.x <= 600 && p.y >= 0 && p.y <= 400);
});

test('puntosMapa: una sola comuna o ninguna con ubicación no revienta (sin NaN)', () => {
  const uno = puntosMapa(resultado([comuna('Maipú', 3, -33.51, -70.76)]), 600, 400);
  assert.equal(uno.puntos.length, 1);
  assert.ok(Number.isFinite(uno.puntos[0].x) && Number.isFinite(uno.puntos[0].y));
  const ninguno = puntosMapa(resultado([comuna('Sin comuna', 3, undefined, undefined)]), 600, 400);
  assert.deepEqual(ninguno, { puntos: [], referencia: [] });
  assert.deepEqual(puntosMapa(resultado([]), 600, 400), { puntos: [], referencia: [] });
});

const docSvg = () => {
  const crea = (tag) => ({ tag, children: [], attrs: {}, _t: '', setAttribute(k, v) { this.attrs[k] = String(v); }, appendChild(h) { this.children.push(h); return h; }, set textContent(v) { this._t = String(v); if (v === '') this.children = []; }, get textContent() { return this._t; } });
  return { createElementNS: (_ns, tag) => crea(tag) };
};
const todos = (n) => [n, ...n.children.flatMap(todos)];

test('R14: pintarMapa dibuja con textContent: un nombre con HTML queda como texto y nunca se crean nodos desde texto', () => {
  const svg = docSvg().createElementNS('', 'svg');
  const doc = docSvg();
  const malo = '<img src=x onerror=alert(1)>';
  pintarMapa(doc, svg, { puntos: [{ comuna: malo, nuevos: 3, x: 10, y: 20, r: 12, opacidad: 0.6 }], referencia: [{ comuna: 'Maipú', x: 50, y: 60 }] }, { ancho: 600, alto: 400 });
  const nodos = todos(svg);
  assert.ok(nodos.some((n) => n.tag === 'circle'));
  assert.ok(nodos.some((n) => n._t.includes(malo)), 'el texto malicioso queda como texto');
  assert.ok(!nodos.some((n) => n.tag === 'img'), 'no se crean etiquetas desde datos');
  pintarMapa(doc, svg, { puntos: [], referencia: [] }, { ancho: 600, alto: 400 });
  assert.equal(svg.children.length, 0, 'se limpia al repintar');
});

test('sin claves ni servicios externos: el mapa no usa Google Maps ni claves; no hay innerHTML ni escrituras', () => {
  for (const f of ['gerencia-mapa.js', 'gerencia-comunas.js', 'gerencia-clientes.js']) {
    const fuente = readFileSync(new URL('./' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(fuente, /AIza[0-9A-Za-z_-]{20,}|maps\.googleapis|google\.maps|innerHTML|eval\(|new Function|\b(setDoc|updateDoc|addDoc|deleteDoc)\b/, f);
  }
});
