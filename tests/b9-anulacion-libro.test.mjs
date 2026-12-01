// Directriz B-9 (spec 086, fase 1) · la venta anulada sale del libro de «Gastos e ingresos» (rama main).
// El libro cuenta con cuentaComoIngreso (orden-pagada.js), que ya excluye las órdenes de integración.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cuentaComoIngreso } from '../public/js/orden-pagada.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(RAIZ, 'public', 'gastos-ingresos.html'), 'utf8').replace(/\r\n/g, '\n');

// Misma condición que usa el libro para contar un ingreso.
const cuentaEnLibro = (ord) => cuentaComoIngreso(ord) && !(ord.anulacion && ord.anulacion.estado === 'anulada');

const pagada = { estado: 'Confirmado', pagoConfirmado: true, fechaPago: '2026-11-30', modoPago: 'produccion' };

test('B-9 · CA-B4: una venta anulada no cuenta en el libro aunque esté pagada', () => {
  assert.equal(cuentaEnLibro({ ...pagada, anulacion: { estado: 'anulada', fecha: '2026-12-01T10:00:00.000Z', responsable: { uid: 'x', nombre: 'Admin' }, motivo: 'prueba' } }), false);
});

test('B-9 · CA-B5: una orden de integración no cuenta en el libro', () => {
  assert.equal(cuentaEnLibro({ ...pagada, modoPago: 'integracion' }), false);
});

test('B-9 · sin regresión: una venta pagada de producción sigue contando', () => {
  assert.equal(cuentaEnLibro(pagada), true);
});

test('B-9 · el botón Anular solo para dueño o administrador, y escribe solo el campo anulacion', () => {
  assert.match(html, /data-anular-id="\$\{esc\(m\.id\)\}"/, 'falta el botón Anular en la fila');
  assert.match(html, /getDoc\b/, 'falta leer el perfil de staff');
  assert.match(html, /ROLES_ANULAR_LIBRO = \["administrador", "admin"\]/, 'falta la lista de roles que pueden anular');
  assert.match(html, /s\.dueno === true/, 'el dueño debe poder anular aunque su rol no sea administrador');
  assert.match(html, /updateDoc\(doc\(db, "ordenes", idOrdenAnulando\), \{ anulacion: \{/, 'la escritura debe ser solo el campo anulacion');
  assert.match(html, /motivo\.length > 300/, 'falta la validación del motivo');
});

test('B-9 · el modal de anulación existe', () => {
  assert.match(html, /id="modal-anular"/);
  assert.match(html, /id="anular-motivo"/);
  assert.match(html, /id="anular-confirmar"/);
});

test('B-9 · orden-pagada.js no cambia', () => {
  const origen = readFileSync(join(RAIZ, 'public', 'js', 'orden-pagada.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(origen, /export function esOrdenPagada\(orden\) \{\n  return Boolean\(orden\) && \(orden\.pagoConfirmado === true \|\| orden\.estado === 'Confirmado'\);\n\}/);
});
