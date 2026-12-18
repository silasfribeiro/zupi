import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerEtiqueta, precoEfetivo } from '../js/etiqueta.js';

test('maior número é o preço', () => {
  const r = lerEtiqueta({ texto: 'ARROZ TIO JOAO 5KG R$ 25,90 COD 123 0,52', palavras: [
    { texto: 'ARROZ', altura: 20 }, { texto: 'TIO', altura: 20 }, { texto: 'JOAO', altura: 20 }, { texto: '5KG', altura: 20 },
    { texto: 'R$', altura: 30 }, { texto: '25,90', altura: 80 }, { texto: '0,52', altura: 12 },
  ] });
  assert.equal(r.preco, 25.9);
  assert.equal(r.porKg, false);
});

test('centavos pequenos ao lado', () => {
  const r = lerEtiqueta({ texto: 'CAFE 18 90', palavras: [{ texto: 'CAFE', altura: 20 }, { texto: '18', altura: 90 }, { texto: '90', altura: 40 }] });
  assert.equal(r.preco, 18.9);
});

test('de/por, kg, leve pague e atacado', () => {
  assert.equal(lerEtiqueta('Picanha de R$ 89,90 por R$ 69,90 /kg').preco, 69.9);
  assert.equal(lerEtiqueta('Picanha de R$ 89,90 por R$ 69,90 /kg').de, 89.9);
  assert.equal(lerEtiqueta('Picanha R$ 69,90 /kg').porKg, true);
  const lp = lerEtiqueta('Iogurte LEVE 3 PAGUE 2 R$ 3,00');
  assert.deepEqual([lp.leve, lp.pague], [3, 2]);
  assert.equal(precoEfetivo(lp, 3), 2);
  const at = lerEtiqueta('Refrigerante R$ 9,99 a partir de 3 un R$ 8,49');
  assert.deepEqual(at.atacado, { min: 3, preco: 8.49 });
  assert.equal(precoEfetivo(at, 4), 8.49);
  assert.equal(precoEfetivo(at, 1), 9.99);
});

test('sem preço', () => {
  assert.equal(lerEtiqueta('sem numeros aqui'), null);
});
