// Spec Gerencia (etapa 1): gerencia.html — pantalla de SOLO LECTURA. Aditiva: no cambia ninguna otra pantalla salvo una entrada de menú.
// Pruebas estáticas de integración (no ejecutan la página). La lógica está en public/js/gerencia-*.test.mjs.
// Ejecutar: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const leer = (...ruta) => readFileSync(join(PUBLIC, ...ruta), 'utf8').replace(/\r/g, '');
const html = leer('gerencia.html');
const script = html.slice(html.indexOf('<script type="module">'));
const portal = leer('portal.html');
const common = leer('js', 'portal-common.js');

test('R13: solo lectura — ni la página ni sus módulos escriben en Firestore', () => {
  const todo = [html, leer('js', 'gerencia-datos.js'), leer('js', 'gerencia-calculos.js'), leer('js', 'gerencia-vistas.js')].join('\n');
  assert.doesNotMatch(todo, /\b(setDoc|updateDoc|addDoc|deleteDoc|runTransaction|writeBatch|httpsCallable|firebase-functions|firebase-storage)\b/);
  assert.match(script, /getDocs\(collection\(db, coleccion\)\)/);
});

test('R20: lee las cuatro colecciones una sola vez por carga y filtra en memoria (los filtros no leen de Firestore)', () => {
  for (const c of ['ordenes', 'gastos_ingresos', 'notasCredito', 'ordenesCompra']) assert.ok(script.includes(`"${c}"`), c);
  const pintar = script.slice(script.indexOf('function pintarGerencia'), script.indexOf('\n    }\n', script.indexOf('function pintarGerencia')));
  assert.ok(pintar.length > 100, 'existe pintarGerencia');
  assert.doesNotMatch(pintar, /getDocs|getDoc\(|collection\(/);
});

test('R17: si una colección falla no cae todo: ordenes de compra y notas son secundarias y se avisa qué falta', () => {
  assert.match(script, /fallos\./);
  assert.match(script, /id="aviso-lectura"|\$\("aviso-lectura"\)/);
  assert.match(script, /fallos\.oc \? filasNoDisponible\(\)/, 'si las OC no se leyeron, la tabla no dice «sin órdenes» (sería falso)');
  assert.match(script, /fallos\.gastos \? filasNoDisponible\(\)/, 'si los gastos no se leyeron, la tabla no dice «sin gastos»');
  assert.ok(html.includes('id="btn-reintentar"'));
  assert.ok(html.includes('id="estado-carga"'));
});

test('R14/R15: ningún dato se pega como HTML; no se muestran RUT, correos ni nombres de clientes', () => {
  assert.doesNotMatch(html, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  assert.doesNotMatch(script, /\.rut\b|\.email\b|\.telefono\b|nombreCompleto|titular/);
});

test('D1: acceso solo para administradores y el dueño (puedeVerGerencia) con bloque de acceso denegado, y exigirStaff antes de leer', () => {
  assert.match(script, /exigirStaff\(auth, user\)/);
  assert.match(script, /puedeVerGerencia\(perfil\)/);
  assert.ok(html.includes('id="acceso-denegado"'));
  assert.match(html, /<[a-z]+ id="acceso-denegado"[^>]*class="[^"]*\bhidden\b/);
  assert.ok(script.indexOf('puedeVerGerencia(perfil)') < script.indexOf('leerSegura("ordenes", "ordenes")'), 'el permiso se revisa antes de leer datos');
});

test('R1/R2: filtros — día, rango y atajos, agrupación; todos los controles existen', () => {
  for (const id of ['f-periodo', 'f-dia', 'f-desde', 'f-hasta', 'f-agrupar', 'aviso-filtro', 'btn-actualizar', 'cobertura', 'tarjetas', 'grafico-ventas', 'tabla-serie', 'tabla-gastos', 'tabla-oc']) {
    assert.ok(html.includes(`id="${id}"`), id);
  }
  for (const v of ['hoy', '7d', 'mes', 'anio', 'dia', 'rango']) assert.match(html, new RegExp(`<option value="${v}"`), v);
  for (const v of ['auto', 'diaria', 'semanal', 'mensual', 'anual']) assert.match(html, new RegExp(`<option value="${v}"`), v);
  assert.match(html, /<option value="mes" selected/, 'por defecto: mes actual');
  assert.match(script, /resolverRango\(/);
});

test('R5: el gráfico no es el único acceso al dato (tabla) y la página sigue sirviendo si Chart.js no carga', () => {
  assert.match(html, /cdn\.jsdelivr\.net\/npm\/chart\.js@4\.4\.4/);
  assert.match(script, /typeof Chart/);
});

test('CA12: los imports de los módulos llevan ?v= y la MISMA versión que usa la página (si no, el navegador mezcla copias viejas)', () => {
  const enPagina = new Map([...script.matchAll(/from "\.\/js\/([a-z0-9-]+\.js)(\?v=[A-Za-z0-9]+)?"/g)].map((m) => [m[1], m[2] || '']));
  for (const f of ['gerencia-datos.js', 'gerencia-calculos.js', 'gerencia-vistas.js', 'fechas-semana.js']) {
    assert.ok(enPagina.has(f), `la página importa ${f}`);
    assert.match(enPagina.get(f), /^\?v=/, `${f} con ?v=`);
  }
  for (const modulo of ['gerencia-datos.js', 'gerencia-calculos.js', 'gerencia-vistas.js']) {
    const fuente = leer('js', modulo);
    for (const m of fuente.matchAll(/^import [^\n]*? from '\.\/([a-z0-9-]+\.js)(\?v=[A-Za-z0-9]+)?';/gm)) {
      if (enPagina.has(m[1])) assert.equal(m[2] || '', enPagina.get(m[1]), `${modulo} → ${m[1]}: misma versión que la página`);
      if (m[1].startsWith('gerencia-') || m[1] === 'fechas-semana.js') assert.match(m[2] || '', /^\?v=/, `${modulo} → ${m[1]} debe llevar ?v=`);
    }
  }
});

test('R18/R19: solo cambia el portal en una entrada de menú, el título del módulo y el permiso; el resto del menú queda igual', () => {
  assert.match(portal, /id="btn-gerencia" onclick="cargarModulo\('gerencia'\)"/);
  assert.match(portal, /"gerencia": \{ title: "Gerencia"/);
  assert.match(common, /"gerencia\.html": \["administrador", "admin"\]/);
  for (const t of ['btn-gastos-ingresos', 'btn-clientes', 'btn-ordenes-compra', 'btn-mapa', 'btn-admin-usuarios', 'btn-planificacion-servicios']) assert.ok(portal.includes(`id="${t}"`), t);
});

test('R19: el menú «Gerencia» se oculta a quien no es administrador (el resto del menú admin-only no cambia)', () => {
  assert.match(portal, /<li class="admin-only solo-administrador" style="display: none;">\s*<button class="nav-btn" id="btn-gerencia"/);
  assert.match(portal, /solo-administrador/);
  assert.match(portal, /querySelectorAll\("\.solo-administrador"\)/);
});

test('etapa 2 (R6, R10): planes, niveles, tipo de servicio y estado de resultados gerencial (no contable) con el IVA aparte', () => {
  for (const id of ['tabla-planes', 'tabla-niveles', 'tabla-tipo', 'tabla-resultados', 'tabla-iva']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /Estado de resultados gerencial/);
  assert.match(html, /no es un estado financiero contable|no contable/i, 'se rotula como no contable (D3)');
  assert.doesNotMatch(html, />\s*Balance\s*</i, 'no se llama «balance» (D3)');
  for (const f of ['ventasPorPlan', 'ventasPorNivel', 'ventasPorTipoServicio', 'estadoResultados']) assert.match(script, new RegExp(`${f}\\(datos, rango\\)`), f);
  assert.match(script, /fallos\.ordenes \? filasNoDisponible\(\)/, 'planes/niveles/tipo no dicen «sin ventas» si las órdenes no se leyeron');
  assert.match(script, /fallos\.ordenes \|\| fallos\.gastos \? filasNoDisponible\(\)/, 'el estado de resultados no se muestra a medias');
});

test('niveles: nivel es el arreglo floral; sin nivel se agrupa en «Sin dato» y la pantalla ya no dice que se usa el nombre del plan', () => {
  assert.match(html, /arreglo floral/i);
  assert.match(html, /Sin dato/);
  assert.doesNotMatch(html, /se usa el nombre del plan/);
});

test('etapa 4 (R11, R12): proyección simple y posición simplificada, rotuladas; sin IA y sin llamadas externas', () => {
  for (const id of ['grafico-proyeccion', 'tabla-proyeccion', 'texto-proyeccion', 'f-horizonte', 'tabla-posicion']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /Proyecci[oó]n/);
  assert.match(html, /Posici[oó]n simplificada/);
  assert.match(html, /no es un balance contable/, 'D3: la posición no se presenta como balance');
  assert.match(leer('js', 'gerencia-proyeccion-vistas.js'), /no es una promesa de ventas/, 'R12: el aviso de la proyección sale de la página vía textoProyeccion');
  assert.match(script, /textoProyeccion\(proy\)/);
  for (const f of ['proyeccionMensual', 'posicionSimplificada', 'datosGraficoProyeccion', 'filasProyeccion', 'textoProyeccion', 'filasPosicion']) assert.ok(script.includes(f), f);
  assert.doesNotMatch(script, /httpsCallable|firebase-functions|vertex|gemini/i, 'D4-A: sin IA');
  assert.match(script, /fallos\.ordenes \|\| fallos\.gastos \? filasNoDisponible\(\)[^\n]*(Proyeccion|proyeccion)/, 'la proyección no se muestra a medias si faltan órdenes o gastos');
  assert.match(script, /fallos\.ordenes \|\| fallos\.gastos \? filasNoDisponible\(\)[^\n]*(Posicion|posicion)/, 'la posición tampoco');
});

test('etapa 4: los módulos nuevos van con ?v= (misma versión que la página), no escriben y la proyección no depende del filtro de fechas', () => {
  const enPagina = new Map([...script.matchAll(/from "\.\/js\/([a-z0-9-]+\.js)(\?v=[A-Za-z0-9]+)?"/g)].map((m) => [m[1], m[2] || '']));
  for (const f of ['gerencia-proyeccion.js', 'gerencia-proyeccion-vistas.js']) {
    assert.ok(enPagina.has(f), `la página importa ${f}`);
    assert.match(enPagina.get(f), /^\?v=/, `${f} con ?v=`);
  }
  for (const modulo of ['gerencia-proyeccion.js', 'gerencia-proyeccion-vistas.js']) {
    const fuente = leer('js', modulo);
    assert.doesNotMatch(fuente, /\b(setDoc|updateDoc|addDoc|deleteDoc|runTransaction|writeBatch|httpsCallable)\b/, modulo);
    for (const m of fuente.matchAll(/^import [^\n]*? from '\.\/([a-z0-9-]+\.js)(\?v=[A-Za-z0-9]+)?';/gm)) {
      if (enPagina.has(m[1])) assert.equal(m[2] || '', enPagina.get(m[1]), `${modulo} → ${m[1]}: misma versión que la página`);
      if (m[1].startsWith('gerencia-') || m[1] === 'fechas-semana.js') assert.match(m[2] || '', /^\?v=/, `${modulo} → ${m[1]} debe llevar ?v=`);
    }
  }
  assert.match(script, /proyeccionMensual\(datos, hoyIso\(\), /, 'usa todo el historial y la fecha de hoy, no el rango del filtro');
});

test('etapa 3 (R11, D8-A): clientes nuevos por comuna con mapa propio (SVG, sin Google ni claves), tabla y tarjeta', () => {
  for (const id of ['mapa-clientes', 'tabla-clientes', 'cobertura-clientes', 'aviso-mapa']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /Clientes nuevos por comuna/);
  assert.doesNotMatch(html + script, /maps\.googleapis|google\.maps/, 'el mapa no usa Google Maps (la clave no va en el código servido)');
  for (const f of ['filasClientes', 'clientesNuevos', 'tarjetaClientesNuevos', 'filasClientesPorComuna', 'puntosMapa', 'pintarMapa', 'textoCoberturaClientes']) assert.ok(script.includes(f), f);
  assert.match(script, /fallos\.ordenes\) \{\s*pintarFilas\(document, \$\("tabla-clientes"\), filasNoDisponible\(\)\)/, 'si no se leyeron las órdenes no se dice «sin clientes nuevos»');
});

test('etapa 3: el RUT y los datos del titular no llegan al DOM ni a la consola desde la página', () => {
  assert.doesNotMatch(script, /\.rut\b|rutDni|titular|\.email|telefono|direccion/i);
  assert.doesNotMatch(script, /console\.(log|info)/);
});

test('etapa 3: los módulos nuevos van con ?v= (misma versión que usa la página) y no escriben', () => {
  const enPagina = new Map([...script.matchAll(/from "\.\/js\/([a-z0-9-]+\.js)(\?v=[A-Za-z0-9]+)?"/g)].map((m) => [m[1], m[2] || '']));
  for (const f of ['gerencia-clientes.js', 'gerencia-mapa.js']) {
    assert.ok(enPagina.has(f), `la página importa ${f}`);
    assert.match(enPagina.get(f), /^\?v=/, `${f} con ?v=`);
  }
  for (const modulo of ['gerencia-clientes.js', 'gerencia-mapa.js', 'gerencia-comunas.js']) {
    const fuente = leer('js', modulo);
    assert.doesNotMatch(fuente, /\b(setDoc|updateDoc|addDoc|deleteDoc|runTransaction|writeBatch|httpsCallable)\b/, modulo);
    for (const m of fuente.matchAll(/^import [^\n]*? from '\.\/([a-z0-9-]+\.js)(\?v=[A-Za-z0-9]+)?';/gm)) {
      if (enPagina.has(m[1])) assert.equal(m[2] || '', enPagina.get(m[1]), `${modulo} → ${m[1]}: misma versión que la página`);
      if (m[1].startsWith('gerencia-')) assert.match(m[2] || '', /^\?v=/, `${modulo} → ${m[1]} debe llevar ?v=`);
    }
  }
});

test('sin claves ni secretos en la página', () => {
  assert.doesNotMatch(html, /AIza[0-9A-Za-z_-]{20,}/);
});
