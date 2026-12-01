// Directriz B-9 (spec 086, fase 1) · la venta anulada y la orden de integración no entran al libro de «Gastos e ingresos».
// Pruebas escritas ANTES del cambio: las de comportamiento deben FALLAR con el código actual.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(RAIZ, 'public', 'gastos-ingresos.html'), 'utf8');

// Extrae la función esOrdenPagadaValida tal como está en la página (contando llaves) y la evalúa con un cuentaComoIngreso de prueba.
function cargarFiltro() {
  const inicio = html.indexOf('function esOrdenPagadaValida(ord) {');
  assert.ok(inicio > 0, 'no encuentro esOrdenPagadaValida en la página');
  let i = html.indexOf('{', inicio);
  let profundidad = 0;
  let fin = -1;
  for (let k = i; k < html.length; k++) {
    if (html[k] === '{') profundidad++;
    else if (html[k] === '}') { profundidad--; if (profundidad === 0) { fin = k + 1; break; } }
  }
  const texto = html.slice(inicio, fin);
  // cuentaComoIngreso de prueba con la regla real de orden-pagada.js para órdenes Confirmado no integración
  const cuentaComoIngreso = (o) => o.estado === 'Confirmado' && o.pagoConfirmado === true && o.modoPago !== 'integracion';
  return new Function('cuentaComoIngreso', texto + '\nreturn esOrdenPagadaValida;')(cuentaComoIngreso);
}

const pagada = { estado: 'Confirmado', pagoConfirmado: true, modoPago: 'produccion' };

test('B-9 · CA-B4: una orden anulada no entra al libro aunque esté pagada', () => {
  const f = cargarFiltro();
  assert.equal(f({ ...pagada, anulacion: { estado: 'anulada', fecha: '2026-12-01T10:00:00.000Z', responsable: { uid: 'x', nombre: 'Admin' }, motivo: 'prueba' } }), false);
});

test('B-9 · CA-B5: una orden de integración no entra al libro, aunque tenga estado Confirmado', () => {
  const f = cargarFiltro();
  assert.equal(f({ ...pagada, modoPago: 'integracion' }), false);
});

test('B-9 · sin regresión: una orden pagada de producción sigue entrando', () => {
  const f = cargarFiltro();
  assert.equal(f(pagada), true);
});

test('B-9 · sin regresión: una orden no pagada no entra', () => {
  const f = cargarFiltro();
  assert.equal(f({ estado: 'iniciada', pagoConfirmado: false }), false);
  assert.equal(f(null), false);
});

test('B-9 · la línea que suma el ingreso no cambia (tests/n80-paginas la busca literal)', () => {
  assert.ok(html.includes('if (totalBruto > 0 && esOrdenPagadaValida(ord)) {'));
});

test('B-9 · el botón Anular solo aparece para administrador o dueño, y escribe solo el campo anulacion', () => {
  assert.match(html, /data-anular-id="\$\{esc\(m\.id\)\}"/, 'falta el botón Anular en la fila');
  assert.match(html, /getDoc\b/, 'falta leer el perfil de staff');
  assert.match(html, /ROLES_ANULAR_LIBRO\s*=\s*\["administrador", "admin"\]/, 'falta la lista de roles que pueden anular');
  assert.match(html, /s\.dueno === true/, 'el dueño debe poder anular aunque su rol no sea administrador');
  assert.match(html, /updateDoc\(doc\(db, "ordenes", idOrdenAnulando\), \{ anulacion: \{/, 'la escritura debe ser solo el campo anulacion');
  assert.match(html, /motivo\.length > 300/, 'falta la validación del motivo');
});

test('B-9 · el modal de anulación existe y no cambia la tabla de otros movimientos', () => {
  assert.match(html, /id="modal-anular"/);
  assert.match(html, /id="anular-motivo"/);
  assert.match(html, /id="anular-confirmar"/);
});

test('B-9 · orden-pagada.js no cambia: esOrdenPagada y cuentaComoIngreso siguen igual', () => {
  const origen = readFileSync(join(RAIZ, 'public', 'js', 'orden-pagada.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(origen, /export function esOrdenPagada\(orden\) \{\n  return Boolean\(orden\) && \(orden\.pagoConfirmado === true \|\| orden\.estado === 'Confirmado'\);\n\}/);
  assert.match(origen, /if \(!esOrdenPagada\(orden\) \|\| esOrdenDePrueba\(orden\)\) return false;/);
});
