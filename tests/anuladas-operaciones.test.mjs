// Spec 086 (B-9, operaciones) · una orden anulada sale de las listas activas y aparece en «Órdenes de Servicios Terminadas» con estado Anulada.
// Escritas ANTES del cambio: deben FALLAR hasta implementarlo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esOrdenPagada, estaAnulada } from '../public/js/orden-pagada.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (ruta) => readFileSync(join(RAIZ, ruta), 'utf8').replace(/\r\n/g, '\n');

const pagada = { pagoConfirmado: true, estado: 'Confirmado', modoPago: 'produccion' };

test('086-ops · estaAnulada: solo cuenta anulacion.estado «anulada»', () => {
  assert.equal(estaAnulada(pagada), false);
  assert.equal(estaAnulada({ ...pagada, anulacion: { estado: 'anulada', fecha: '2026-12-01T10:00:00.000Z', responsable: { uid: 'x', nombre: 'Dueño' }, motivo: 'prueba' } }), true);
  assert.equal(estaAnulada({ ...pagada, anulacion: null }), false);
  assert.equal(estaAnulada({ ...pagada, anulacion: 'anulada' }), false);
  assert.equal(estaAnulada(null), false);
  assert.equal(esOrdenPagada({ ...pagada, anulacion: { estado: 'anulada' } }), true, 'la orden anulada sigue pagada en la web (no cambia el criterio de pago)');
});

// Las listas activas dejan de mostrar la orden anulada.
const ACTIVAS = ['todos-los-trabajos.html', 'mis-trabajos.html', 'mapa.html', 'ordenes.html', 'planificacion.html', 'planificacion-servicios.html', 'clientes.html'];
for (const p of ACTIVAS) {
  test(`086-ops · ${p}: no lista las órdenes anuladas`, () => {
    const h = leer(`public/${p}`);
    assert.match(h, /estaAnulada/, 'falta importar estaAnulada');
    assert.match(h, /if \(!esOrdenPagada\((d|ord)\)\) return;/, 'falta la guarda original de órdenes pagadas');
    assert.match(h, /if \(estaAnulada\((d|ord)\)\) return;/, 'el filtro de órdenes activas no excluye las anuladas');
  });
}

test('086-ops · trabajos-terminados.html: incluye la orden anulada con estado Anulada', () => {
  const h = leer('public/trabajos-terminados.html');
  assert.match(h, /estaAnulada/, 'falta importar estaAnulada');
  assert.match(h, /etiquetaVisita: "Anulada"/, 'la orden anulada no aparece como Anulada en terminadas');
  assert.match(h, /anulada: true/, 'la fila anulada no lleva la marca anulada');
  assert.match(h, /\$\{item\.anulada\s*\n?\s*\?/, 'la columna Estado no cambia para la orden anulada');
});
