import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pesoMedio } from '../js/media.js';
import { estimado, kgEstimado, valorDe, valorPrevisto } from '../js/peso.js';

test('peso médio de uma unidade', () => {
  assert.equal(pesoMedio('Bananas'), 140);
  assert.equal(pesoMedio('Banana prata'), 105);
  assert.equal(pesoMedio('Maçã verde'), 150);
  assert.equal(pesoMedio('Mamão'), 800);
  assert.equal(pesoMedio('Mamão papaia'), 450);
  assert.equal(pesoMedio('Batata doce roxa'), 250);
  assert.equal(pesoMedio('Pães franceses'), 50);
});

test('sem média confiável: nada de chute', () => {
  for (const n of ['Tomate cereja', 'Batata palha', 'Molho de tomate', 'Suco de laranja', 'Banana da terra', 'Uva', 'Melancia', 'Alface', 'Queijo', 'Doce de banana', 'Cebola em pó', 'Bife (contra, patinho ou baby)', '']) assert.equal(pesoMedio(n), null, n);
});

test('valor estimado: unidades × peso médio × preço por kg', () => {
  const banana = { qtd: 10, unidade: null, preco: 6.79, porKg: true, pesoUn: 140 };
  assert.ok(estimado(banana));
  assert.equal(kgEstimado(banana), 1.4);
  assert.equal(valorDe(banana).toFixed(2), '9.51');
  assert.equal(kgEstimado({ ...banana, pesoUn: null }), 1, 'sem média, um quilo');
  assert.ok(!estimado({ ...banana, qtd: 1.3, unidade: 'kg' }));
  assert.ok(!estimado({ ...banana, preco: null }));
  assert.ok(!estimado({ ...banana, porKg: false }));
});

test('previsto: "10 bananas" usa a média; "1×", que é o padrão, um quilo', () => {
  const ult = { preco: 6.79, porKg: true };
  assert.equal(valorPrevisto({ qtd: 10 }, ult, 140).toFixed(2), '9.51');
  assert.equal(valorPrevisto({ qtd: 1 }, ult, 140), 6.79);
});
