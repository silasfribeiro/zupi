import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emKg, vendidoAPeso, faltaPeso, lerPeso, somarQtd, valorDe, valorPrevisto, somarPacotes, pacotesDe, precoPorKg, desfazerPacotes } from '../js/peso.js';

test('o que é vendido a peso', () => {
  for (const n of ['Queijo', 'Queijo mussarela', 'Presunto', 'Peito de peru', 'Carne moída', 'Frango', 'Linguiça toscana']) assert.ok(vendidoAPeso(n), n);
  for (const n of ['Pão de queijo', 'Queijo ralado', 'Requeijão', 'Pizza calabresa', 'Caldo de carne', 'Banana', 'Arroz']) assert.ok(!vendidoAPeso(n), n);
});

test('só pergunta o peso quando falta', () => {
  assert.ok(faltaPeso({ nome: 'Queijo', qtd: 1, unidade: null }));
  assert.ok(!faltaPeso({ nome: 'Queijo', qtd: 400, unidade: 'g' }));
  assert.ok(!faltaPeso({ nome: 'Queijo', qtd: 2, unidade: null }));
  assert.ok(!faltaPeso({ nome: 'Leite', qtd: 1, unidade: null }));
});

test('ler o peso', () => {
  const casos = { '400 gramas': [400, 'g'], '400g': [400, 'g'], '400': [400, 'g'], '1,5': [1.5, 'kg'], '0,385 kg': [0.385, 'kg'],
    'meio quilo': [500, 'g'], 'um quilo e meio': [1.5, 'kg'], 'quatrocentos gramas': [400, 'g'], '1 kg': [1, 'kg'] };
  for (const [t, [qtd, unidade]] of Object.entries(casos)) assert.deepEqual(lerPeso(t), { qtd, unidade }, t);
  assert.equal(lerPeso('bastante'), null);
  assert.equal(lerPeso(''), null);
});

test('valor: por kg vezes o peso, pacote inteiro ou por unidade', () => {
  assert.equal(emKg(400, 'g'), 0.4);
  assert.equal(valorDe({ preco: 60, porKg: true, qtd: 400, unidade: 'g' }), 24);
  assert.equal(valorDe({ preco: 24, qtd: 400, unidade: 'g' }), 24);
  assert.equal(valorDe({ preco: 25, qtd: 5, unidade: 'kg', pacote: true }), 25);
  assert.equal(valorDe({ preco: 5, qtd: 2, unidade: 'kg' }), 10); // marcado antes desta versão: preço de cada quilo
  assert.equal(valorDe({ preco: 5, qtd: 3 }), 15);
  assert.equal(valorDe({ preco: 6.99, porKg: true, qtd: 1 }), 6.99);
});

test('valor previsto se ajusta ao peso', () => {
  const it = { preco: null, qtd: 800, unidade: 'g' };
  assert.equal(valorPrevisto(it, { preco: 60, porKg: true }), 48);
  assert.equal(valorPrevisto(it, { preco: 24, porKg: false, kg: 0.4 }), 48);
  assert.equal(valorPrevisto({ preco: null, qtd: 2 }, { preco: 5 }), 10);
  assert.equal(valorPrevisto(it, null), null);
});

test('pedir de novo soma o peso', () => {
  assert.deepEqual(somarQtd({ qtd: 300, unidade: 'g' }, { qtd: 200, unidade: 'g' }), { qtd: 500, unidade: 'g' });
  assert.deepEqual(somarQtd({ qtd: 300, unidade: 'g' }, { qtd: 1, unidade: 'kg' }), { qtd: 1.3, unidade: 'kg' });
  assert.deepEqual(somarQtd({ qtd: 400, unidade: 'g' }, { qtd: 1, unidade: null }), { qtd: 400, unidade: 'g' });
  assert.deepEqual(somarQtd({ qtd: 1, unidade: null }, { qtd: 400, unidade: 'g' }), { qtd: 400, unidade: 'g' });
  assert.deepEqual(somarQtd({ qtd: 2, unidade: null }, { qtd: 1, unidade: null }), { qtd: 3, unidade: null });
});

test('vários pacotes no mesmo item: soma peso e preço, histórico por kg', () => {
  const queijos = [{ qtd: 272, unidade: 'g', total: 10.04, porKg: 36.9 }, { qtd: 248, unidade: 'g', total: 9.15, porKg: 36.9 }];
  const s = somarPacotes(queijos);
  assert.deepEqual([s.qtd, s.unidade, s.preco, s.pacote], [520, 'g', 19.19, true]);
  assert.equal(valorDe(s), 19.19);
  assert.equal(precoPorKg(s), 36.9);
  assert.deepEqual(pacotesDe(s), queijos);
  assert.equal(somarPacotes([...queijos, { qtd: 1, unidade: 'kg', total: 36.9 }]).qtd, 1.52);
  assert.equal(somarPacotes([]), null);
});

test('pacotes sem peso: preços diferentes do mesmo produto', () => {
  const s = somarPacotes([{ qtd: 1, unidade: null, total: 10 }, { qtd: 2, unidade: null, total: 24 }]);
  assert.deepEqual([s.qtd, s.unidade, s.preco], [3, null, 34]);
  assert.equal(valorDe(s), 34);
  assert.equal(precoPorKg(s), null);
  assert.equal(desfazerPacotes(s).preco, 11.33);
});

test('o primeiro pacote sai do preço que o item já tinha', () => {
  assert.deepEqual(pacotesDe({ qtd: 400, unidade: 'g', preco: 60, porKg: true }), [{ qtd: 400, unidade: 'g', total: 24, porKg: 60 }]);
  assert.deepEqual(pacotesDe({ qtd: 2, unidade: null, preco: 9.89 }), [{ qtd: 2, unidade: null, total: 19.78, porKg: null }]);
  assert.deepEqual(pacotesDe({ qtd: 1, preco: null }), []);
});

test('mais e menos: passo de acordo com a unidade', async () => {
  const { mudarQtd } = await import('../js/peso.js');
  assert.equal(mudarQtd({ qtd: 1 }, 1), 2);
  assert.equal(mudarQtd({ qtd: 1 }, -1), null);
  assert.equal(mudarQtd({ qtd: 300, unidade: 'g' }, 1), 400);
  assert.equal(mudarQtd({ qtd: 385, unidade: 'g' }, 1), 400);
  assert.equal(mudarQtd({ qtd: 385, unidade: 'g' }, -1), 300);
  assert.equal(mudarQtd({ qtd: 100, unidade: 'g' }, -1), null);
  assert.equal(mudarQtd({ qtd: 1.5, unidade: 'kg' }, -1), 1);
  assert.equal(mudarQtd({ qtd: 1, unidade: 'kg' }, 1), 1.5);
});

test('variação de preço: por unidade ou por kg, nunca pelo total', async () => {
  const { variacao } = await import('../js/peso.js');
  assert.equal(variacao({ preco: 11 }, { preco: 10 }), 10);
  assert.equal(variacao({ preco: 9 }, { preco: 10 }), -10);
  assert.equal(variacao({ preco: 10 }, { preco: 10 }), 0);
  assert.equal(variacao({ preco: 10 }, null), 0, 'sem compra anterior');
  assert.equal(variacao({ preco: 55, porKg: true }, { preco: 50, porKg: true }), 10);
  assert.equal(variacao({ preco: 12, kg: 0.5 }, { preco: 20, kg: 1 }), 20, 'pacotes de pesos diferentes');
  assert.equal(variacao({ preco: 12 }, { preco: 50, porKg: true }), 0, 'um a peso e o outro não');
});
