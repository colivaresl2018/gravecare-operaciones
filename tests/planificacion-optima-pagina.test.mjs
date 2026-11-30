// «Planificación óptima» (PR #33, opción A: solo reglas, sin IA) en planificacion-servicios.html. Aditivo: lo existente no cambia.
// Pruebas estáticas de integración (no ejecutan la página). La lógica está en public/js/puntaje-planificacion.test.mjs y puntaje-vistas.test.mjs.
// Ejecutar: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const html = readFileSync(join(PUBLIC, 'planificacion-servicios.html'), 'utf8').replace(/\r/g, '');
const modulo = readFileSync(join(PUBLIC, 'js', 'puntaje-planificacion.js'), 'utf8');
const vistas = readFileSync(join(PUBLIC, 'js', 'puntaje-vistas.js'), 'utf8');
const script = html.slice(html.indexOf('<script type="module">'));
const corte = (inicio) => {
  const i = script.indexOf(inicio);
  return i >= 0 ? script.slice(i, script.indexOf('\n    }\n', i)) : '';
};
const revisar = corte('function revisarOptima');
const preparar = corte('function prepararOptima');
const alClic = corte('async function alHacerClicEnOptima');

test('importa los dos módulos nuevos con ?v=opt1 (la misma URL que usa el módulo de vistas)', () => {
  assert.match(script, /from "\.\/js\/puntaje-planificacion\.js\?v=opt1"/);
  assert.match(script, /from "\.\/js\/puntaje-vistas\.js\?v=opt1"/);
  assert.match(vistas, /from '\.\/puntaje-planificacion\.js\?v=opt1'/);
});

test('los imports del módulo de puntaje usan la MISMA versión que la página (si no, el navegador mezcla copias viejas)', () => {
  for (const [archivo, version] of [['fechas-semana.js', 'b5'], ['rutas-planificacion.js', 'cfg1'], ['planificacion-edicion.js', '085b']]) {
    assert.match(modulo, new RegExp(`from '\\./${archivo.replace('.', '\\.')}\\?v=${version}'`), `${archivo} en el módulo`);
    assert.match(script, new RegExp(`from "\\./js/${archivo.replace('.', '\\.')}\\?v=${version}"`), `${archivo} en la página`);
  }
});

test('el bloque tiene sus controles y empieza oculto (solo se muestra al dueño)', () => {
  for (const id of ['opt-bloque', 'opt-fecha', 'opt-modo', 'opt-btn', 'opt-aviso', 'opt-error', 'opt-resultado', 'opt-ventana', 'opt-resumen', 'opt-criterios', 'opt-propuestas']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(html, /<[a-z]+ id="opt-bloque"[^>]*class="[^"]*\bhidden\b/, 'oculto por defecto');
  assert.match(html, /Planificación óptima/);
  assert.match(html, /<input type="date" id="opt-fecha"/);
  assert.match(html, /<option value="semana"/);
  assert.match(html, /<option value="mes"/);
});

test('solo el dueño ve el bloque; aprobar además exige poder editar', () => {
  assert.match(preparar, /classList\.toggle\("hidden", !esDuenoUsuario\)/);
  assert.match(alClic, /!puedeEditar|puedeEditar &&/);
  assert.match(script, /prepararOptima\(\);/);
});

test('no usa IA ni llama a ninguna función de Firebase: es solo cálculo en el navegador', () => {
  assert.doesNotMatch(revisar + preparar + alClic, /httpsCallable|getFunctions|firebase-functions|fetch\(/);
  assert.doesNotMatch(modulo + vistas, /httpsCallable|getFunctions|firebase-functions|fetch\(|firebase-firestore|innerHTML/);
});

test('aprobar usa el MISMO guardado de la edición de visitas (B7) y no agrega otra escritura', () => {
  const guardado = corte('async function guardarCambioDeVisita');
  assert.match(guardado, /actualizar: updateDoc/);
  assert.match(guardado, /guardarCambioFecha\(/);
  assert.match(guardado, /guardarCambioOperador\(/);
  assert.match(alClic, /guardarCambioDeVisita\(/, 'la aprobación guarda por la función compartida');
  assert.match(corte('async function confirmarEdicion'), /guardarCambioDeVisita\(/, 'el modal de edición usa la misma función');
  assert.doesNotMatch(alClic, /updateDoc|guardarCambioFecha\(|guardarCambioOperador\(/, 'la aprobación no escribe por su cuenta');
  assert.doesNotMatch(revisar + preparar + alClic, /setDoc\(|addDoc\(|deleteDoc\(|runTransaction\(/);
  assert.match(alClic, /validarCambioFecha\(/, 'se vuelve a validar la fecha (no anterior al pago) antes de guardar');
  assert.match(alClic, /validarCambioOperador\(/);
});

test('aprobar es en dos pasos: el primer clic solo marca «Confirmar» y el guardado ocurre en el segundo', () => {
  const primero = alClic.indexOf('optima.confirmandoId = p.id');
  const guardar = alClic.indexOf('await guardarCambioDeVisita(');
  assert.ok(primero >= 0 && guardar > primero, 'primero se marca la confirmación y después se guarda');
  assert.match(alClic, /return;\s*\}\s*\n?\s*\/\/ segundo clic/);
});

test('tras guardar se actualiza la copia local, se reconstruyen las filas y se repinta sin recargar', () => {
  assert.match(corte('async function guardarCambioDeVisita'), /aplicarCambioEnOrden\(/);
  assert.match(alClic, /reconstruirFilas\(\)/);
  assert.match(alClic, /pintarTodo\(\)/);
});

test('descartar oculta la propuesta y no se vuelve a proponer (excluir)', () => {
  assert.match(alClic, /descartadas\.add\(/);
  assert.match(revisar, /excluir: \[\.\.\.optima\.descartadas\]/);
});

test('cada propuesta pasa por el mismo repintado; el recálculo ocurre tras cada aprobación', () => {
  const pintar = corte('function pintarOptima');
  assert.match(revisar, /proponerCambios\(/);
  assert.match(revisar, /pintarOptima\(\)/);
  assert.match(pintar, /pintarCriterios\(/);
  assert.match(pintar, /pintarPropuestas\(/);
  assert.match(alClic, /revisarOptima\(\)/);
});
