// Mapa de Operaciones · la columna «Cliente / Titular» nunca imprime un objeto (`[object Object]`).
// Escrita ANTES del cambio: debe FALLAR hasta que mapa.html use el extractor compartido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nombreClienteParaMostrar } from '../public/js/nombre-cliente.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (ruta) => readFileSync(join(RAIZ, ruta), 'utf8').replace(/\r\n/g, '\n');

test('mapa-cliente · el extractor compartido arma el nombre desde un titular con objeto', () => {
  assert.equal(nombreClienteParaMostrar({ titular: { nombre: 'Ana', apellidoPaterno: 'Pérez' } }, []), 'Ana Pérez');
});

test('mapa-cliente · mapa.html usa nombreClienteParaMostrar y no imprime ord.titular como texto', () => {
  const h = leer('public/mapa.html');
  assert.match(h, /import \{[^}]*nombreClienteParaMostrar[^}]*\} from "\.\/js\/nombre-cliente\.js"/, 'falta importar nombreClienteParaMostrar');
  assert.match(h, /const cliente = nombreClienteParaMostrar\(ord, /, 'el cliente no usa el extractor compartido');
  assert.doesNotMatch(h, /const cliente = ord\.titular\?\.nombreCompleto \|\| ord\.titular\?\.nombre \|\| ord\.titular \|\|/, 'queda la cadena que imprime el objeto titular');
});

test('mapa-cliente · mapa.html carga los contratos como respaldo del nombre', () => {
  const h = leer('public/mapa.html');
  assert.match(h, /cargarContratos\(async \(\) => \{/, 'falta cargar los contratos como respaldo');
  assert.match(h, /contratosDeOrden\(contratosMap, ord, docSnap\.id\)/, 'no se pasan los contratos al extractor');
});
