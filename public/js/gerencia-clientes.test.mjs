// Spec Gerencia (etapa 3, R11/D2-A): clientes nuevos por comuna. «Cliente» = RUT distinto entre las órdenes pagadas; «nuevo» = su primera
// orden pagada cae en el período (se mira TODO el historial). El RUT solo se usa en memoria para contar: nunca se muestra.
// Ejecutar: node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filasClientes, clientesNuevos } from './gerencia-clientes.js';
import { rangoAnterior } from './gerencia-calculos.js?v=ger2';

const orden = (id, data) => ({ id, data: { estado: 'Confirmado', pagoConfirmado: true, montoTotal: 119000, fechaPago: '2026-11-10', titular: { rut: '11.111.111-1', comuna: 'Maipú' }, ...data } });
const rango = (desde, hasta) => ({ ok: true, desde, hasta });

test('filasClientes: solo órdenes con pago real; la clave es el RUT normalizado y la comuna sale del titular', () => {
  const { filas, cobertura } = filasClientes([
    orden('A', { titular: { rut: '11.111.111-1', comuna: ' MAIPÚ ' } }),
    orden('B', { titular: { rut: '12345678-K', comuna: 'Ñuñoa' } }),
    orden('PRUEBA', { modoPago: 'integracion' }),
    orden('SINPAGO', { estado: 'iniciada', pagoConfirmado: false }),
  ]);
  assert.deepEqual(filas.map((f) => [f.id, f.clave, f.comuna, f.origen]), [['A', '111111111', 'Maipú', 'titular'], ['B', '12345678k', 'Ñuñoa', 'titular']]);
  assert.equal(cobertura.leidas, 4);
  assert.equal(cobertura.contadas, 2);
  assert.equal(cobertura.noContadas, 2);
});

test('filasClientes: sin RUT válido no se puede saber quién es el cliente → se deja fuera y se cuenta; sin fecha igual', () => {
  const { filas, cobertura } = filasClientes([
    orden('SINRUT', { titular: { comuna: 'Maipú' } }),
    orden('RUTRARO', { titular: { rut: 'sin dato', comuna: 'Maipú' } }),
    orden('RUTCORTO', { titular: { rut: '1-9', comuna: 'Maipú' } }),
    orden('SINFECHA', { fechaPago: undefined }),
    orden('OK'),
  ]);
  assert.deepEqual(filas.map((f) => f.id), ['OK']);
  assert.equal(cobertura.sinRut, 3);
  assert.equal(cobertura.sinFecha, 1);
});

test('filasClientes: el RUT también se toma de titular.rutDni o de la orden, como en la pantalla de Clientes', () => {
  const { filas } = filasClientes([
    orden('A', { titular: { rutDni: '9.999.999-9', comuna: 'Maipú' } }),
    orden('B', { titular: { comuna: 'Maipú' }, rut: '8.888.888-8' }),
  ]);
  assert.deepEqual(filas.map((f) => f.clave), ['99999999', '88888888']);
});

test('filasClientes: comuna = la del titular; si no es una comuna conocida, la del cementerio; si no, «Sin comuna»', () => {
  const { filas } = filasClientes([
    orden('T', { titular: { rut: '1.111.111-1', comuna: 'Providencia' }, ubicacionSepultura: { cementerio: 'Cementerio General de Recoleta' } }),
    orden('C', { titular: { rut: '2.222.222-2', comuna: '' }, ubicacionSepultura: { cementerio: 'Cementerio General de Recoleta' } }),
    orden('C2', { titular: { rut: '3.333.333-3' }, cementerio: 'Parque Canaán de Pudahuel' }),
    orden('DIR', { titular: { rut: '4.444.444-4', comuna: 'Av. Los Leones 123 depto 4' } }),
    orden('AMB', { titular: { rut: '5.555.555-5' }, ubicacionSepultura: { cementerio: 'Cementerio Católico' } }),
  ]);
  const por = Object.fromEntries(filas.map((f) => [f.id, [f.comuna, f.origen]]));
  assert.deepEqual(por.T, ['Providencia', 'titular']);
  assert.deepEqual(por.C, ['Recoleta', 'cementerio']);
  assert.deepEqual(por.C2, ['Pudahuel', 'cementerio']);
  assert.deepEqual(por.DIR, ['Sin comuna', 'ninguna'], 'una dirección escrita a mano no se usa ni se muestra');
  assert.deepEqual(por.AMB, ['Sin comuna', 'ninguna'], 'un cementerio ambiguo no da comuna');
});

test('filasClientes: las filas no llevan nombre, correo, teléfono ni dirección (solo clave interna, fecha y comuna)', () => {
  const { filas } = filasClientes([orden('A', { titular: { rut: '11.111.111-1', comuna: 'Maipú', nombreCompleto: 'NO DEBE VERSE', email: 'x@y.cl', telefono: '999', direccion: 'Calle 1' } })]);
  assert.deepEqual(Object.keys(filas[0]).sort(), ['clave', 'comuna', 'fecha', 'id', 'origen']);
  assert.doesNotMatch(JSON.stringify(filas[0].comuna), /NO DEBE|x@y|999|Calle/);
});

test('clientesNuevos: nuevo = su primera orden pagada (en todo el historial) cae en el período', () => {
  const { filas } = filasClientes([
    orden('A1', { titular: { rut: '1.111.111-1', comuna: 'Maipú' }, fechaPago: '2026-09-01' }), // cliente antiguo
    orden('A2', { titular: { rut: '1.111.111-1', comuna: 'Maipú' }, fechaPago: '2026-11-10' }), // compra de nuevo en noviembre: NO es nuevo
    orden('B1', { titular: { rut: '2.222.222-2', comuna: 'Maipú' }, fechaPago: '2026-11-05' }),
    orden('B2', { titular: { rut: '2.222.222-2', comuna: 'Maipú' }, fechaPago: '2026-11-20' }), // dos órdenes: cuenta una vez
    orden('C1', { titular: { rut: '3.333.333-3', comuna: 'Ñuñoa' }, fechaPago: '2026-11-30' }),
    orden('D1', { titular: { rut: '4.444.444-4', comuna: 'Ñuñoa' }, fechaPago: '2026-12-02' }), // después del período
  ]);
  const r = clientesNuevos(filas, rango('2026-11-01', '2026-11-30'));
  assert.equal(r.nuevos, 2);
  assert.deepEqual(r.porComuna.map((c) => [c.comuna, c.nuevos]), [['Maipú', 1], ['Ñuñoa', 1]]);
  assert.equal(clientesNuevos(filas, rango('2026-09-01', '2026-09-30')).nuevos, 1);
  assert.equal(clientesNuevos(filas, rango('2026-01-01', '2026-12-31')).nuevos, 4);
  assert.equal(clientesNuevos(filas, rango('2025-01-01', '2025-12-31')).nuevos, 0);
});

test('clientesNuevos: el mismo RUT escrito distinto es un solo cliente; la comuna es la de su primera orden (o la primera que tenga comuna)', () => {
  const { filas } = filasClientes([
    orden('P1', { titular: { rut: '5.555.555-5' }, fechaPago: '2026-11-02' }), // primera orden sin comuna
    orden('P2', { titular: { rut: '5555555-5', comuna: 'Las Condes' }, fechaPago: '2026-11-15' }),
    orden('Q1', { titular: { rut: '6.666.666-6', comuna: 'Maipú' }, fechaPago: '2026-11-03' }),
    orden('Q2', { titular: { rut: '6666666-6', comuna: 'Puente Alto' }, fechaPago: '2026-11-04' }),
  ]);
  const r = clientesNuevos(filas, rango('2026-11-01', '2026-11-30'));
  assert.equal(r.nuevos, 2);
  assert.deepEqual(r.porComuna.map((c) => [c.comuna, c.nuevos]), [['Las Condes', 1], ['Maipú', 1]]);
});

test('clientesNuevos: ordena de más a menos y «Sin comuna» queda al final aunque tenga más; % del total y cobertura de comuna', () => {
  const docs = [];
  for (let i = 0; i < 3; i++) docs.push(orden('S' + i, { titular: { rut: `7.00${i}.000-0`, comuna: 'x' }, fechaPago: '2026-11-05' })); // comuna desconocida
  docs.push(orden('M1', { titular: { rut: '8.000.001-1', comuna: 'Maipú' }, fechaPago: '2026-11-06' }));
  docs.push(orden('M2', { titular: { rut: '8.000.002-2', comuna: 'Maipú' }, fechaPago: '2026-11-07' }));
  docs.push(orden('N1', { titular: { rut: '8.000.003-3', comuna: 'Ñuñoa' }, fechaPago: '2026-11-08' }));
  docs.push(orden('R1', { titular: { rut: '8.000.004-4' }, ubicacionSepultura: { cementerio: 'Cementerio General de Recoleta' }, fechaPago: '2026-11-09' }));
  const r = clientesNuevos(filasClientes(docs).filas, rango('2026-11-01', '2026-11-30'));
  assert.equal(r.nuevos, 7);
  assert.deepEqual(r.porComuna.map((c) => c.comuna), ['Maipú', 'Ñuñoa', 'Recoleta', 'Sin comuna']);
  assert.deepEqual(r.porComuna.map((c) => c.nuevos), [2, 1, 1, 3]);
  assert.equal(r.porComuna[0].porcentaje, 28.6);
  assert.deepEqual(r.cobertura, { titular: 3, cementerio: 1, sinComuna: 3 });
  assert.equal(r.porComuna.reduce((s, c) => s + c.nuevos, 0), r.nuevos, 'la tabla suma el total');
});

test('clientesNuevos: cada comuna trae su ubicación aproximada (o null si no hay punto en el mapa)', () => {
  const { filas } = filasClientes([
    orden('A', { titular: { rut: '1.111.111-1', comuna: 'Maipú' }, fechaPago: '2026-11-05' }),
    orden('B', { titular: { rut: '2.222.222-2' }, fechaPago: '2026-11-05' }),
  ]);
  const r = clientesNuevos(filas, rango('2026-11-01', '2026-11-30'));
  const maipu = r.porComuna.find((c) => c.comuna === 'Maipú');
  assert.ok(maipu.ubicacion && Number.isFinite(maipu.ubicacion.lat) && Number.isFinite(maipu.ubicacion.lng));
  assert.equal(r.porComuna.find((c) => c.comuna === 'Sin comuna').ubicacion, null);
});

test('clientesNuevos: acepta el rango anterior tal como lo entrega rangoAnterior (sin marca ok) — lo vio el navegador: la tarjeta decía «sin datos»', () => {
  const { filas } = filasClientes([orden('A', { titular: { rut: '1.111.111-1', comuna: 'Maipú' }, fechaPago: '2026-10-20' })]);
  const actual = { ok: true, desde: '2026-11-01', hasta: '2026-11-29' };
  const anterior = rangoAnterior(actual);
  assert.equal(clientesNuevos(filas, anterior).nuevos, 1);
  assert.equal(clientesNuevos(filas, actual).nuevos, 0);
});

test('clientesNuevos: rango inválido o vacío no revienta ni cuenta nada', () => {
  const filas = filasClientes([orden('A')]).filas;
  assert.equal(clientesNuevos(filas, { ok: false, error: 'x' }).nuevos, 0, 'rango marcado como inválido');
  assert.equal(clientesNuevos(filas, undefined).nuevos, 0);
  assert.equal(clientesNuevos(filas, { desde: '', hasta: '' }).nuevos, 0);
});

test('clientesNuevos: sin datos no revienta', () => {
  assert.deepEqual(clientesNuevos([], rango('2026-11-01', '2026-11-30')), { nuevos: 0, porComuna: [], cobertura: { titular: 0, cementerio: 0, sinComuna: 0 } });
  assert.equal(clientesNuevos(undefined, rango('2026-11-01', '2026-11-30')).nuevos, 0);
});

test('solo lectura y sin datos personales: el módulo no escribe, no toca el DOM ni importa Firebase; el RUT no sale de la clave interna', () => {
  const fuente = readFileSync(new URL('./gerencia-clientes.js', import.meta.url), 'utf8');
  assert.doesNotMatch(fuente, /\b(setDoc|updateDoc|addDoc|deleteDoc|firebase|document\.|innerHTML)\b/);
  assert.doesNotMatch(fuente, /console\.(log|info|warn|error)/, 'no imprime RUT ni nada');
});

// Fix Gerencia (ventas anuladas): un cliente cuya única compra fue anulada no es un cliente con pago real.
test('filasClientes: una orden anulada no cuenta como cliente (se suma a «no contadas»); una anulación con otro estado no excluye', () => {
  const { filas, cobertura } = filasClientes([
    orden('A', { titular: { rut: '11.111.111-1', comuna: 'Maipú' } }),
    orden('ANULADA', { titular: { rut: '12.345.678-5', comuna: 'Ñuñoa' }, anulacion: { estado: 'anulada', fecha: '2026-12-09T17:20:17.357Z' } }),
    orden('OTRO', { titular: { rut: '9.999.999-9', comuna: 'Maipú' }, anulacion: { estado: 'pendiente' } }),
  ]);
  assert.deepEqual(filas.map((f) => f.id), ['A', 'OTRO']);
  assert.equal(cobertura.leidas, 3);
  assert.equal(cobertura.contadas, 2);
  assert.equal(cobertura.noContadas, 1);
});
