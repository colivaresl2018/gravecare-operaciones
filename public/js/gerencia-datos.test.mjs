// Spec Gerencia (etapa 1): normalización de los documentos crudos a filas con fecha AAAA-MM-DD (hora de Chile). Sin Firebase ni DOM.
// CA1 (solo órdenes con ingreso real), CA2 (neto = bruto / 1,19), CA4 (día calendario en hora de Chile), R16 (nada inventado).
// Ejecutar: node --test public/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aFechaIso, montoBruto, filasVentas, filasMovimientos, filasNotas, filasOC, puedeVerGerencia } from './gerencia-datos.js';

const orden = (id, data) => ({ id, data: { estado: 'Confirmado', pagoConfirmado: true, montoTotal: 119000, fechaPago: '2026-11-10', ...data } });

test('aFechaIso: texto de solo fecha pasa tal cual; fecha imposible o vacía → null', () => {
  assert.equal(aFechaIso('2026-11-05'), '2026-11-05');
  assert.equal(aFechaIso(' 2026-11-05 '), '2026-11-05');
  for (const malo of ['2026-02-30', '', null, undefined, 'hola', 12, {}]) assert.equal(aFechaIso(malo), null, String(malo));
});

test('aFechaIso: texto con hora y sin zona se toma como hora civil; con Z o desfase se convierte a la hora de Chile (CA4)', () => {
  assert.equal(aFechaIso('2026-11-05T23:30:00'), '2026-11-05');
  assert.equal(aFechaIso('2026-11-30T02:30:00Z'), '2026-11-29'); // verano: UTC-3, domingo 23:30 en Chile
  assert.equal(aFechaIso('2026-07-01T02:30:00Z'), '2026-06-30'); // invierno: UTC-4
  assert.equal(aFechaIso('2026-11-05T03:30:00.000-03:00'), '2026-11-05');
});

test('aFechaIso: Date, Timestamp de Firestore (toDate / seconds) usan el día calendario de Chile', () => {
  assert.equal(aFechaIso(new Date('2026-12-01T01:00:00Z')), '2026-11-30');
  assert.equal(aFechaIso({ toDate: () => new Date('2026-12-01T01:00:00Z') }), '2026-11-30');
  assert.equal(aFechaIso({ seconds: Date.parse('2026-12-01T01:00:00Z') / 1000 }), '2026-11-30');
  assert.equal(aFechaIso(new Date('invalid')), null);
});

test('montoBruto: montoTotal, si no total, si no precioNumerico; basura → 0 (mismo orden que Gastos e Ingresos)', () => {
  assert.equal(montoBruto({ montoTotal: 100, total: 5 }), 100);
  assert.equal(montoBruto({ total: 50 }), 50);
  assert.equal(montoBruto({ precioNumerico: 70 }), 70);
  assert.equal(montoBruto({ montoTotal: 'x' }), 0);
  assert.equal(montoBruto(null), 0);
});

test('CA1/CA2: solo cuentan las órdenes pagadas Confirmadas y no de prueba; neto = bruto / 1,19 redondeado y el IVA es el resto', () => {
  const { filas, cobertura } = filasVentas([
    orden('A', {}),
    orden('B', { montoTotal: 100000, fechaPago: '2026-11-11' }),
    orden('prueba', { modoPago: 'integracion' }),
    orden('sinpago', { estado: 'iniciada', pagoConfirmado: false }),
    orden('oneclick', { estado: 'inscrita', pagoConfirmado: true }), // pagoConfirmado sin estado Confirmado: no es ingreso
    orden('cero', { montoTotal: 0 }),
  ]);
  assert.deepEqual(filas.map((f) => f.id), ['A', 'B']);
  assert.deepEqual(filas[0], { id: 'A', fecha: '2026-11-10', bruto: 119000, neto: 100000, iva: 19000, plan: 'Sin dato', nivel: 'Sin dato', tipoServicio: 'Plan anual' });
  assert.equal(filas[1].neto, Math.round(100000 / 1.19));
  assert.equal(filas[1].iva, 100000 - filas[1].neto);
  assert.deepEqual(cobertura, { leidas: 6, contadas: 2, sinFecha: 0, noContadas: 4 });
});

test('R16: una orden contable sin fecha válida NO se cuenta con la fecha de hoy: se excluye y se avisa', () => {
  const { filas, cobertura } = filasVentas([orden('A', { fechaPago: undefined, creadoEl: undefined }), orden('B', { fechaPago: undefined, creadoEl: '2026-10-02' })]);
  assert.deepEqual(filas.map((f) => [f.id, f.fecha]), [['B', '2026-10-02']]);
  assert.equal(cobertura.sinFecha, 1);
  assert.equal(cobertura.contadas, 1);
});

test('la fecha de la venta es fechaPago y, si falta, creadoEl o createdAt (misma regla de fechaDelIngreso)', () => {
  const { filas } = filasVentas([orden('A', { fechaPago: undefined, createdAt: { toDate: () => new Date('2026-09-15T15:00:00Z') } })]);
  assert.equal(filas[0].fecha, '2026-09-15');
});

test('filasMovimientos: tipo Ingreso/Gasto (sin tipo = Gasto como la pantalla de Gastos e Ingresos), categoría vacía → «Sin dato», sin fecha válida se excluye', () => {
  const { filas, sinFecha } = filasMovimientos([
    { id: '1', data: { tipo: 'Gasto', fecha: '2026-11-02', categoria: 'Flores y Plantas', neto: 1000, impuesto: 190, total: 1190, dte: 'Factura Afecta' } },
    { id: '2', data: { tipo: 'Ingreso', fecha: '2026-11-03', categoria: 'Servicios Spot', neto: 500, impuesto: 0, total: 500 } },
    { id: '3', data: { fecha: '2026-11-04', neto: 300 } },
    { id: '4', data: { tipo: 'Gasto', fecha: 'no-es-fecha', neto: 9 } },
    { id: '5', data: { tipo: 'Gasto', fecha: '2026-11-05', categoria: '  ', neto: 'x' } },
  ]);
  assert.deepEqual(filas.map((f) => [f.id, f.tipo, f.categoria, f.neto]), [['1', 'Gasto', 'Flores y Plantas', 1000], ['2', 'Ingreso', 'Servicios Spot', 500], ['3', 'Gasto', 'Sin dato', 300], ['5', 'Gasto', 'Sin dato', 0]]);
  assert.equal(sinFecha, 1);
  assert.equal(filas[0].impuesto, 190);
  assert.equal(filas[0].total, 1190);
});

test('filasNotas: la nota de crédito resta (importes negativos); neto explícito manda, si no se desglosa del bruto', () => {
  const { filas, sinFecha } = filasNotas([
    { id: 'n1', data: { fecha: '2026-11-08', montoBruto: 119000, neto: 100000, iva: 19000 } },
    { id: 'n2', data: { fecha: '2026-11-09', total: 11900 } },
    { id: 'n3', data: { montoBruto: 5000 } },
  ]);
  assert.deepEqual(filas.map((f) => [f.id, f.fecha, f.neto, f.iva]), [['n1', '2026-11-08', -100000, -19000], ['n2', '2026-11-09', -10000, -1900]]);
  assert.equal(sinFecha, 1);
});

test('filasOC: número, fecha, total, estado y fecha de pago; estado ausente → «Sin estado»', () => {
  const { filas, sinFecha } = filasOC([
    { id: 'OC-0001', data: { numero: 'OC-0001', fecha: '2026-11-01', total: 11900, estado: 'Emitida' } },
    { id: 'OC-0002', data: { fecha: '2026-11-02', total: 5000, estado: 'Pagada', fechaPago: '2026-11-20' } },
    { id: 'OC-0003', data: { fecha: '2026-11-03', total: 700 } },
    { id: 'OC-0004', data: { fecha: '', total: 700, estado: 'Emitida' } },
  ]);
  assert.deepEqual(filas.map((f) => [f.numero, f.fecha, f.total, f.estado, f.fechaPago]), [
    ['OC-0001', '2026-11-01', 11900, 'Emitida', null], ['OC-0002', '2026-11-02', 5000, 'Pagada', '2026-11-20'], ['OC-0003', '2026-11-03', 700, 'Sin estado', null],
  ]);
  assert.equal(sinFecha, 1);
});

test('D1: ven Gerencia los administradores (administrador / admin, sin importar mayúsculas), el dueño y nadie más; sin perfil no', () => {
  for (const ok of [{ rol: 'administrador' }, { rol: 'admin' }, { rol: 'Administrador' }, { rol: 'operador', dueno: true }, { dueno: true }]) assert.equal(puedeVerGerencia(ok), true, JSON.stringify(ok));
  for (const no of [{ rol: 'supervisor' }, { rol: 'operador' }, { rol: 'administrador', activo: false }, { rol: 'operador', dueno: 'true' }, {}, null, undefined]) assert.equal(puedeVerGerencia(no), false, JSON.stringify(no));
});

test('R6: plan = servicio.planNombre, si no planNombre, si no plan/tipoPlan (texto); nivel = solo el campo nivel (arreglo floral); si falta, «Sin dato» y no el nombre del plan', () => {
  const v = (data) => filasVentas([orden('X', data)]).filas[0];
  assert.deepEqual([v({ servicio: { planNombre: ' Plan 4 ' } }).plan, v({ servicio: { planNombre: 'Plan 4' } }).nivel], ['Plan 4', 'Sin dato']);
  assert.equal(v({ planNombre: 'Plan 12' }).plan, 'Plan 12');
  assert.equal(v({ plan: 'Plan 6' }).plan, 'Plan 6');
  assert.equal(v({ tipoPlan: 'Plan 6' }).plan, 'Plan 6');
  assert.equal(v({ plan: { raro: true } }).plan, 'Sin dato');
  const conNivel = v({ planNombre: 'Plan 12', nivel: ' Premium ' });
  assert.deepEqual([conNivel.plan, conNivel.nivel], ['Plan 12', 'Premium']);
  assert.equal(v({ nivel: 'Básico' }).nivel, 'Básico');
  assert.deepEqual([v({}).plan, v({}).nivel], ['Sin dato', 'Sin dato']);
});

test('R6: tipo de servicio — Spot si tipoServicio es SPOT o el plan dice Spot (mismo criterio que Planificación); el resto, Plan anual', () => {
  const t = (data) => filasVentas([orden('X', data)]).filas[0].tipoServicio;
  assert.equal(t({ tipoServicio: 'SPOT' }), 'Spot');
  assert.equal(t({ tipoServicio: 'spot' }), 'Spot');
  assert.equal(t({ planNombre: 'Servicio Spot' }), 'Spot');
  assert.equal(t({ planNombre: 'Plan 4' }), 'Plan anual');
  assert.equal(t({}), 'Plan anual');
});

test('el módulo no escribe ni toca el DOM ni importa Firebase', () => {
  const fuente = readFileSync(new URL('./gerencia-datos.js', import.meta.url), 'utf8');
  assert.doesNotMatch(fuente, /\b(setDoc|updateDoc|addDoc|deleteDoc|runTransaction|writeBatch|innerHTML|document\.|firebase)\b/);
});

// Fix Gerencia (ventas anuladas): una venta anulada en «Gastos e Ingresos» (anulacion.estado = 'anulada', spec 086 B-9) no es ingreso.
test('ventas anuladas: no se suman (como en «Gastos e Ingresos») y entran en «no contadas»; una anulación con otro estado o malformada no excluye', () => {
  const { filas, cobertura } = filasVentas([
    orden('A', {}),
    orden('ANULADA', { anulacion: { estado: 'anulada', fecha: '2026-12-09T17:20:17.357Z', motivo: 'prueba' } }),
    orden('OTRO', { anulacion: { estado: 'pendiente' } }),
    orden('MALA', { anulacion: 'anulada' }),
    orden('LISTA', { anulacion: [{ estado: 'anulada' }] }),
  ]);
  assert.deepEqual(filas.map((f) => f.id), ['A', 'OTRO', 'MALA', 'LISTA']);
  assert.deepEqual(cobertura, { leidas: 5, contadas: 4, sinFecha: 0, noContadas: 1 });
});

test('ventas anuladas: no cambian el neto ni el IVA acumulados de las demás', () => {
  const { filas } = filasVentas([orden('A', { montoTotal: 119000 }), orden('ANULADA', { montoTotal: 66990, anulacion: { estado: 'anulada' } })]);
  assert.equal(filas.reduce((s, f) => s + f.bruto, 0), 119000);
  assert.equal(filas.reduce((s, f) => s + f.neto, 0), 100000);
  assert.equal(filas.reduce((s, f) => s + f.iva, 0), 19000);
});
