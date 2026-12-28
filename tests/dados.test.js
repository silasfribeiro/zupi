// Compra terminada e corrigida depois, com o banco do aparelho simulado na memória.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const kv = new Map();
const pedido = (v) => { const r = { result: v }; queueMicrotask(() => r.onsuccess?.()); return r; };
globalThis.indexedDB = { open: () => pedido({ transaction: () => { const tx = { objectStore: () => ({ get: (k) => pedido(kv.get(k)), put: (v, k) => kv.set(k, structuredClone(v)), delete: (k) => kv.delete(k) }) }; queueMicrotask(() => tx.oncomplete?.()); return tx; } }) };
const D = await import('../js/dados.js');
await D.carregar(); await D.carregarAjustes();

const relogio = Date.now;
let agora = new Date(2026, 0, 10, 9, 0).getTime();
Date.now = () => ++agora;
const passar = (min) => { agora += min * 60e3; };
process.on('exit', () => { Date.now = relogio; });

/** Lista com 3 itens comprados e a compra terminada; o queijo ficou sem preço. */
function terminada() {
  const l = D.criarLista('Teste'), m = D.criarMercado('Mercado');
  const [a, c, q] = D.adicionarItens(l, [{ nome: 'Arroz', qtd: 1 }, { nome: 'Café', qtd: 2 }, { nome: 'Queijo', qtd: 1 }]).map(i => i.id);
  D.comecarCompra(l, m);
  passar(5);
  for (const [id, preco] of [[a, 20], [c, 10], [q, null]]) { D.marcar(id); if (preco) D.atualizarItem(id, { preco }); }
  passar(5);
  return { l, m, a, c, q, compra: D.finalizarCompra(l) };
}
const doTeste = (l) => D.compras().filter(x => x.listaId === l);
const precos = (compra) => D.exportarDoc('p').c.precos && Object.values(D.exportarDoc('p').c.precos).filter(p => p.compraId === compra);

test('pôr o preço depois de terminar vale para a mesma compra', () => {
  const t = terminada();
  passar(50);
  D.atualizarItem(t.q, { preco: 30 });
  assert.equal(D.compra(t.compra).total, 70);
  assert.deepEqual(precos(t.compra).map(p => p.preco).sort(), [10, 20, 30]);
  D.atualizarItem(t.q, { preco: 28 });
  assert.equal(precos(t.compra).length, 3, 'corrigir de novo não repete o preço');
  assert.equal(D.ultimoPreco('queijo').preco, 28);
});

test('desmarcar e marcar de novo não abre outra compra', () => {
  const t = terminada();
  passar(50);
  D.marcar(t.q, false);
  assert.equal(D.compra(t.compra).itens.length, 3, 'desmarcar para comprar de novo não mexe no histórico');
  assert.equal(D.compraParaCorrigir(t.l, t.q, t.m).id, t.compra);
  D.marcarNaCompra(t.compra, t.q);
  D.atualizarItem(t.q, { preco: 30, qtd: 2 });
  assert.equal(doTeste(t.l).length, 1);
  assert.equal(D.lista(t.l).compra, null);
  assert.equal(D.compra(t.compra).total, 100);
  // Uma compra nova logo depois não leva esse item junto.
  D.comecarCompra(t.l, t.m);
  assert.equal(D.totais(t.l, t.m).carrinho, 0);
  D.cancelarCompra(t.l);
});

test('"É outra compra": a terminada volta como era e o item fica na nova', () => {
  const t = terminada();
  passar(50);
  D.marcar(t.a, false);
  const antes = D.compra(t.compra);
  const voltar = D.marcarNaCompra(t.compra, t.a);
  D.atualizarItem(t.a, { preco: 99 });
  voltar(); D.comecarCompraCom(t.l, t.a, t.m);
  assert.deepEqual({ ...D.compra(t.compra), _m: 0 }, { ...antes, _m: 0 });
  D.atualizarItem(t.a, { preco: 25 });
  const nova = D.finalizarCompra(t.l);
  assert.deepEqual(D.compra(nova).itens.map(i => [i.nome, i.preco]), [['Arroz', 25]]);
  assert.equal(D.compra(t.compra).total, 40);
});

test('no dia seguinte, preço novo na lista não muda a compra antiga', () => {
  const t = terminada();
  passar(24 * 60);
  assert.equal(D.compraParaCorrigir(t.l, t.q, t.m), null);
  D.atualizarItem(t.a, { preco: 50 });
  assert.equal(D.compra(t.compra).total, 40);
  // Mas a página da compra corrige sempre.
  D.atualizarItemDaCompra(t.compra, t.a, { preco: 21, qtd: 2 });
  assert.equal(D.compra(t.compra).total, 62);
  D.tirarDaCompra(t.compra, t.c);
  assert.equal(D.compra(t.compra).total, 42);
  assert.equal(precos(t.compra).length, 1);
});

test('juntar as duas compras do jeito que a 1.1.0 gravou, e desfazer', () => {
  const t = terminada();
  passar(50);
  D.marcar(t.q, false);
  D.comecarCompra(t.l, t.m); // era o que ela fazia sozinha
  D.marcar(t.q); D.atualizarItem(t.q, { preco: 30 });
  passar(1);
  const outra = D.finalizarCompra(t.l);
  assert.equal(doTeste(t.l).length, 2);
  const antes = JSON.stringify([D.compra(t.compra), D.compra(outra)].map(c => ({ ...c, _m: 0 })));
  const desfazer = D.juntarCompras(outra, t.compra);
  assert.equal(doTeste(t.l).length, 1);
  assert.deepEqual([D.compra(outra).total, D.compra(outra).itens.length], [70, 3]);
  assert.equal(precos(outra).length, 3);
  assert.equal(precos(t.compra).length, 0);
  desfazer();
  assert.equal(JSON.stringify([D.compra(t.compra), D.compra(outra)].map(c => ({ ...c, _m: 0 }))), antes);
  assert.equal(precos(outra).length + precos(t.compra).length, 3);
});
