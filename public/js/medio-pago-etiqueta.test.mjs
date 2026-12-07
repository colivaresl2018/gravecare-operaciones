// Gastos e Ingresos: la columna «Origen» de una venta de la web mostraba siempre «Webpay», aunque se pagara con Oneclick
// (hallazgo del 2026-12-07 con la compra real de $50). Solo cambia lo que se VE: el valor guardado `origen: "Webpay"`
// sigue siendo la clave que usan «Anular» y las notas de crédito (refOrigen), así que no se toca.
// Ejecutar:  node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { etiquetaMedioPago } from './medio-pago-etiqueta.js';

test('Oneclick se muestra como Oneclick (con mayúsculas y minúsculas distintas)', () => {
  assert.equal(etiquetaMedioPago({ metodoPago: 'Oneclick' }), 'Oneclick');
  assert.equal(etiquetaMedioPago({ metodoPago: 'oneclick' }), 'Oneclick');
  assert.equal(etiquetaMedioPago({ metodoPago: ' ONECLICK ' }), 'Oneclick');
});

test('Mercado Pago se muestra como Mercado Pago', () => {
  assert.equal(etiquetaMedioPago({ metodoPago: 'Mercado Pago' }), 'Mercado Pago');
  assert.equal(etiquetaMedioPago({ metodoPago: 'mercadopago' }), 'Mercado Pago');
});

test('Webpay, órdenes antiguas sin método y datos raros siguen mostrando Webpay (comportamiento de siempre)', () => {
  assert.equal(etiquetaMedioPago({ metodoPago: 'Webpay' }), 'Webpay');
  assert.equal(etiquetaMedioPago({ metodoPago: 'Webpay Plus' }), 'Webpay');
  assert.equal(etiquetaMedioPago({}), 'Webpay');
  assert.equal(etiquetaMedioPago(null), 'Webpay');
  assert.equal(etiquetaMedioPago(undefined), 'Webpay');
  assert.equal(etiquetaMedioPago({ metodoPago: 12345 }), 'Webpay');
  assert.equal(etiquetaMedioPago({ metodoPago: { x: 1 } }), 'Webpay');
});

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = readFileSync(join(RAIZ, 'public', 'gastos-ingresos.html'), 'utf8').replace(/\r\n/g, '\n');

test('la página importa el módulo y usa la etiqueta solo para MOSTRAR el origen', () => {
  assert.match(html, /import \{ etiquetaMedioPago \} from "\.\/js\/medio-pago-etiqueta\.js"/);
  assert.match(html, /medioPago: etiquetaMedioPago\(ord\)/, 'el movimiento de venta lleva su medio de pago');
  assert.match(html, /\$\{esc\(m\.medioPago \|\| m\.origen\)\}/, 'la columna Origen muestra el medio de pago (o el origen si no hay)');
});

test('el valor guardado origen: "Webpay" no cambia (lo usan Anular y las notas de crédito)', () => {
  assert.match(html, /origen: "Webpay",[^\n]*\n\s+medioPago: etiquetaMedioPago\(ord\),\n\s+tipo: "Ingreso"/, 'la venta de la web conserva origen "Webpay" y agrega medioPago');
  assert.match(html, /m\.origen === 'Webpay' && puedeAnularLibro/, 'el botón Anular sigue condicionado al origen Webpay');
  assert.match(html, /refOrigen: boleta\.origen/, 'las notas de crédito siguen guardando el origen original');
});
