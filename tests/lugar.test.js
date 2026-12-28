import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distancia, mercadoAqui, lugarDe } from '../js/lugar.js';

// Pontos inventados. 0,001 grau de latitude = 111 m.
const A = { lat: -10, lng: -50 };
const norte = (m, p = A) => ({ lat: p.lat + m / 111195, lng: p.lng });
const em = (p, precisao = 20) => ({ ...p, precisao });

test('distância em metros', () => {
  assert.equal(distancia(A, A), 0);
  assert.ok(Math.abs(distancia(A, norte(500)) - 500) < 1);
});

test('reconhece o mercado de perto e ignora de longe', () => {
  const lugares = { a: A, b: norte(2000) };
  assert.equal(mercadoAqui(em(norte(60)), lugares), 'a');
  assert.equal(mercadoAqui(em(norte(1990)), lugares), 'b');
  assert.equal(mercadoAqui(em(norte(600)), lugares), null);
  assert.equal(mercadoAqui(em(A), {}), null);
});

test('localização imprecisa não vale', () => {
  assert.equal(mercadoAqui(em(A, 2000), { a: A }), null);
  assert.equal(mercadoAqui({ ...A }, { a: A }), null);
  assert.equal(mercadoAqui(null, { a: A }), null);
});

test('dois mercados no mesmo lugar: fica o que já estava escolhido', () => {
  const lugares = { a: A, b: norte(20) };
  assert.equal(mercadoAqui(em(norte(10)), lugares), null);
  assert.equal(mercadoAqui(em(norte(10)), lugares, 'b'), 'b');
});

test('guarda só o lugar, arredondado', () => {
  assert.deepEqual(lugarDe({ lat: -10.123456, lng: -50.654321, precisao: 12 }), { lat: -10.1235, lng: -50.6543 });
});
