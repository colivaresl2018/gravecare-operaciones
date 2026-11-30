// «Planificación óptima» (PR #33, opción A): presentación del puntaje y de las propuestas. Todo texto entra por textContent.
// Ejecutar: node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AVISO_OPTIMA, textoPuntaje, filasCriterios, textoVentana, pintarCriterios, pintarPropuestas } from './puntaje-vistas.js';

function docFalso() {
  const crea = (tag) => ({ tag, children: [], className: '', dataset: {}, disabled: false, _t: '',
    set textContent(v) { this._t = String(v); if (v === '') this.children = []; }, get textContent() { return this._t; },
    appendChild(h) { this.children.push(h); return h; } });
  return { createElement: crea };
}
const textosDe = (n, acc = []) => { acc.push(n.textContent); n.children.forEach((h) => textosDe(h, acc)); return acc; };
const botonesDe = (n, acc = []) => { if (n.tag === 'button') acc.push(n); n.children.forEach((h) => botonesDe(h, acc)); return acc; };

const crit = (c) => Object.fromEntries(Object.entries(c).map(([k, n]) => [k, { cantidad: n, puntos: n }]));
const ANTES = { total: 7, criterios: crit({ fueraDeRuta: 3, diaNoHabil: 2, atrasada: 1, sinOperador: 1, carga: 0, dispersion: 0 }), cargaMaxima: 8, diferenciaCarga: 5 };
const DESPUES = { total: 2, criterios: crit({ fueraDeRuta: 1, diaNoHabil: 0, atrasada: 0, sinOperador: 1, carga: 0, dispersion: 0 }), cargaMaxima: 6, diferenciaCarga: 2 };
const PROPUESTAS = [
  { id: 'planes|O1|2|fecha', tipo: 'fecha', docId: 'O1', visitaNumero: 2, lista: 'planes', numeroOrden: 'N-12', cliente: 'Cliente Uno', cementerio: 'Parque X', de: '2026-12-02', a: '2026-12-15', motivo: 'La fecha cae en miércoles.', delta: -10 },
  { id: 'planes|O2|1|operador', tipo: 'operador', docId: 'O2', visitaNumero: 1, lista: 'planes', numeroOrden: 'N-13', cliente: '', cementerio: 'Parque Y', de: 'Sin asignar', a: 'Ana', motivo: 'Sin operador asignado.', delta: -5 },
];

test('el aviso dice que son propuestas por reglas, sin IA, y que nada se guarda sin aprobar', () => {
  assert.match(AVISO_OPTIMA, /sin IA/i);
  assert.match(AVISO_OPTIMA, /aprob/i);
});

test('textoPuntaje: «hoy N problemas; con estas M propuestas quedan K»; sin problemas lo dice; sin propuestas no promete mejora', () => {
  assert.equal(textoPuntaje(ANTES, DESPUES, 4), 'Puntaje de problemas hoy: 7. Con estas 4 propuestas quedaría en 2.');
  assert.equal(textoPuntaje(ANTES, DESPUES, 1), 'Puntaje de problemas hoy: 7. Con esta propuesta quedaría en 2.');
  assert.equal(textoPuntaje({ ...ANTES, total: 0 }, { ...ANTES, total: 0 }, 0), 'No hay problemas en la ventana revisada.');
  assert.equal(textoPuntaje(ANTES, ANTES, 0), 'Puntaje de problemas hoy: 7. No hay propuestas automáticas para mejorarlo.');
});

test('filasCriterios: una fila por criterio con su etiqueta, cantidad actual y cantidad con las propuestas', () => {
  const filas = filasCriterios(ANTES, DESPUES);
  assert.equal(filas.length, 6);
  assert.deepEqual(filas[0], { etiqueta: 'Visita fuera de su día de ruta', antes: 3, despues: 1 });
  assert.deepEqual(filas[3], { etiqueta: 'Visita sin operador', antes: 1, despues: 1 });
});

test('textoVentana: «Del 30/11/2026 al 06/12/2026»', () => {
  assert.equal(textoVentana({ desde: '2026-11-30', hasta: '2026-12-06' }), 'Del 30/11/2026 al 06/12/2026');
  assert.equal(textoVentana(null), '');
});

test('pintarCriterios: pinta cada criterio con textContent y repintar reemplaza lo anterior', () => {
  const doc = docFalso();
  const destino = doc.createElement('div');
  pintarCriterios(doc, destino, ANTES, DESPUES);
  pintarCriterios(doc, destino, ANTES, DESPUES);
  const t = textosDe(destino);
  assert.equal(t.filter((x) => x === 'Visita fuera de su día de ruta').length, 1);
  assert.ok(t.includes('Visita sin operador'));
});

test('pintarPropuestas: cada propuesta muestra orden, cementerio, el cambio, el motivo y el efecto; HTML de Firestore queda como texto', () => {
  const doc = docFalso();
  const destino = doc.createElement('div');
  const malas = [{ ...PROPUESTAS[0], cliente: '<img src=x onerror=1>', motivo: '<b>x</b>' }];
  pintarPropuestas(doc, destino, malas, {});
  const t = textosDe(destino).join(' | ');
  assert.match(t, /N-12/);
  assert.match(t, /Parque X/);
  assert.match(t, /Fecha: 02\/12\/2026 → 15\/12\/2026/);
  assert.match(t, /Baja el puntaje en 10/);
  assert.ok(t.includes('<img src=x onerror=1>') && t.includes('<b>x</b>'), 'se muestra como texto, no se interpreta');
});

test('pintarPropuestas: una propuesta de operador dice «Operador: de → a»; sin cliente se muestra «Sin registrar»', () => {
  const doc = docFalso();
  const destino = doc.createElement('div');
  pintarPropuestas(doc, destino, [PROPUESTAS[1]], {});
  const t = textosDe(destino).join(' | ');
  assert.match(t, /Operador: Sin asignar → Ana/);
  assert.match(t, /Sin registrar/);
});

test('aprobar en dos pasos: el primer clic pide confirmar (el botón dice «Confirmar»); descartar no necesita confirmación', () => {
  const doc = docFalso();
  const destino = doc.createElement('div');
  pintarPropuestas(doc, destino, PROPUESTAS, { confirmandoId: PROPUESTAS[0].id });
  const botones = botonesDe(destino);
  assert.equal(botones.length, 4);
  assert.deepEqual(botones.map((b) => b.textContent), ['Confirmar', 'Descartar', 'Aprobar', 'Descartar']);
  assert.deepEqual(botones.map((b) => b.dataset.accion), ['aprobar', 'descartar', 'aprobar', 'descartar']);
  assert.equal(botones[0].dataset.id, PROPUESTAS[0].id);
});

test('mientras se guarda, los botones quedan desactivados', () => {
  const doc = docFalso();
  const destino = doc.createElement('div');
  pintarPropuestas(doc, destino, PROPUESTAS, { ocupado: true });
  assert.ok(botonesDe(destino).every((b) => b.disabled === true));
});

test('sin propuestas se pinta un texto que lo dice y ningún botón', () => {
  const doc = docFalso();
  const destino = doc.createElement('div');
  pintarPropuestas(doc, destino, [], {});
  assert.equal(botonesDe(destino).length, 0);
  assert.match(textosDe(destino).join(' '), /No hay propuestas/);
});

test('un listado largo se recorta a 50 y avisa cuántas más hay', () => {
  const doc = docFalso();
  const destino = doc.createElement('div');
  const muchas = Array.from({ length: 60 }, (_, i) => ({ ...PROPUESTAS[1], id: `x${i}`, docId: `O${i}` }));
  pintarPropuestas(doc, destino, muchas, {});
  assert.equal(botonesDe(destino).length, 100);
  assert.match(textosDe(destino).join(' '), /Se muestran 50 de 60/);
});
