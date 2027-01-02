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

test('previsto e carrinho não contam o que foi comprado em outra semana', () => {
  const t = terminada();
  assert.equal(D.totais(t.l, t.m).previsto, 0, 'nada para pegar');
  passar(7 * 24 * 60);
  const [f] = D.adicionarItens(t.l, [{ nome: 'Feijão', qtd: 1, preco: 8 }]);
  assert.equal(D.totais(t.l, t.m).previsto, 8);
  D.comecarCompra(t.l, t.m);
  assert.equal(D.noCarrinho(D.item(t.a)), false);
  D.marcar(f.id);
  assert.equal(D.noCarrinho(D.item(f.id)), true);
  assert.deepEqual(D.totais(t.l, t.m), { previsto: 8, carrinho: 8, semPreco: 0, estimado: 0, estimados: 0 });
  D.finalizarCompra(t.l);
});

test('desfazer põe o item de volta como estava', () => {
  const l = D.criarLista('Desfazer');
  const [i] = D.adicionarItens(l, [{ nome: 'Azeite', qtd: 2 }]);
  D.atualizarItem(i.id, { nota: 'extra virgem' });
  const antes = { ...D.item(i.id) };
  D.removerItem(i.id);
  assert.equal(D.item(i.id), null);
  D.restaurarItem(antes);
  assert.equal(D.item(i.id).nota, 'extra virgem');
  assert.equal(D.item(i.id).qtd, 2);
});

test('não sugere hoje o que foi comprado hoje', () => {
  const l = D.criarLista('Sugestões'), m = D.criarMercado('Perto');
  for (let n = 0; n < 2; n++) {
    const [i] = D.adicionarItens(l, [{ nome: 'Granola', qtd: 1 }]);
    D.comecarCompra(l, m); D.marcar(i.id); D.finalizarCompra(l); passar(5);
  }
  assert.ok(!D.sugestoes(l, 50).some(s => s.nome === 'Granola'));
  passar(5 * 24 * 60);
  assert.ok(D.sugestoes(l, 50).some(s => s.nome === 'Granola'));
});

test('variação de preço: na compra, depois dela e só com compra anterior', () => {
  const l = D.criarLista('Variação'), m = D.criarMercado('Variação');
  const nomes = ['Sardinha', 'Aveia', 'Presunto', 'Ervilha'];
  const ids = D.adicionarItens(l, nomes.map(nome => ({ nome, qtd: 1 }))).map(i => i.id);
  const ir = (dados) => {
    D.comecarCompra(l, m); passar(5);
    dados.forEach((d, n) => { if (d) { D.marcar(ids[n]); D.atualizarItem(ids[n], d); } });
  };
  const ver = () => ids.map(id => D.variacaoPreco(D.item(id), m));
  ir([{ preco: 5 }, { preco: 10 }, { preco: 20, qtd: 400, unidade: 'g' }, null]);
  assert.deepEqual(ver(), [0, 0, 0, 0], 'primeira compra: nada para comparar');
  D.finalizarCompra(l);
  assert.deepEqual(ver(), [0, 0, 0, 0], 'o preço da própria compra não é o anterior');

  passar(7 * 24 * 60);
  ids.forEach(id => D.marcar(id, false));
  ir([{ preco: 5.5, qtd: 3 }, { preco: 9 }, { preco: 12, qtd: 200, unidade: 'g' }, { preco: 4 }]);
  const certo = [10, -10, 20, 0]; // 3 sardinhas a 5,50; presunto de 50 para 60 o quilo; ervilha é a primeira vez
  assert.deepEqual(ver(), certo, 'durante a compra');
  D.finalizarCompra(l);
  assert.deepEqual(ver(), certo, 'depois da compra continua');
  passar(24 * 60);
  const [n] = D.adicionarItens(l, [{ nome: 'Chia', qtd: 1 }]);
  D.comecarCompra(l, m); D.marcar(n.id);
  assert.deepEqual(ver(), certo, 'com outra compra aberta também');
  D.cancelarCompra(l);
});

test('creme de comida guardado em Higiene é acertado, sem contar como mudança', async () => {
  const l = D.criarLista('Cremes');
  const [ric, pele, meu] = D.adicionarItens(l, ['Creme de ricota', 'Creme para as mãos', 'Creme de avelã'].map(nome => ({ nome, qtd: 1 }))).map(i => i.id);
  D.atualizarItem(meu, { categoria: 'higiene' }); // escolha da pessoa
  const doc = D.exportarDoc('p');
  doc.c.itens[ric].categoria = 'higiene';
  doc.c.itens[ric]._m += 10; // veio de outro celular, na versão antiga
  const r = D.juntarRemoto('p', doc);
  assert.equal(D.item(ric).categoria, 'frios');
  assert.equal(D.item(ric)._m, doc.c.itens[ric]._m);
  assert.equal(r.precisaEnviar, false);
  assert.equal(D.item(pele).categoria, 'higiene');
  assert.equal(D.item(meu).categoria, 'higiene');
  // A escolha feita em outro aparelho chega junto com o item
  const outro = D.exportarDoc('p');
  outro.c.itens.novo = { ...outro.c.itens[ric], id: 'novo', nome: 'Creme de queijo', chave: 'creme de queijo', categoria: 'higiene' };
  outro.c.categorias['creme de queijo'] = { id: 'creme de queijo', categoria: 'higiene', _m: 1 };
  D.juntarRemoto('p', outro);
  assert.equal(D.item('novo').categoria, 'higiene');
  // Já estava no aparelho quando o app abriu
  doc.c.compras = { velha: { id: 'velha', _m: 1, itens: [{ nome: 'Creme de ricota', chave: 'creme de ricota', categoria: 'higiene' }] } };
  kv.set('docs', ['p']); kv.set('doc:p', doc); kv.set('meta:p', {});
  await D.carregar();
  assert.equal(D.item(ric).categoria, 'frios');
  assert.equal(D.compra('velha').itens[0].categoria, 'frios');
  assert.equal(D.item(meu).categoria, 'higiene');
});

test('pesado só no caixa: estima, não suja o histórico e aprende com o peso real', () => {
  const l = D.criarLista('Estimado'), m = D.criarMercado('Estimado');
  const [b, a] = D.adicionarItens(l, [{ nome: 'Banana', qtd: 10 }, { nome: 'Uva', qtd: 2 }]).map(i => i.id);
  D.comecarCompra(l, m); passar(5);
  D.marcar(b); D.atualizarItem(b, { preco: 6.79, porKg: true });
  D.marcar(a); D.atualizarItem(a, { preco: 15, porKg: true });
  assert.equal(D.item(b).pesoUn, 140);
  assert.deepEqual(D.totais(l, m), { previsto: 24.51, carrinho: 24.51, semPreco: 0, estimado: 24.51, estimados: 2 });
  assert.equal(D.ultimoPeso('banana'), null);
  const c = D.finalizarCompra(l);
  assert.equal(D.compra(c).total, 24.51);
  const h = D.historicoPrecos('banana').at(-1);
  assert.deepEqual([h.preco, h.porKg, h.kg], [6.79, true, undefined], 'só o preço por kg, que é real');
  // A nota chega
  const nota = { itens: [{ descricao: 'BANANA NANICA KG', qtd: 1.5, unit: 6.79, total: 10.19, unidade: 'kg', codigo: null }, { descricao: 'PROD 77', qtd: 0.8, unit: 15, total: 12, unidade: 'kg', codigo: null }], total: 22.19, aPagar: 22.19, descontos: [], descontoTotal: 0 };
  D.salvarConferencia(c, { em: agora, nota, resultado: null, qr: null, texto: '' });
  assert.equal(D.compra(c).total, 22.19);
  assert.deepEqual([D.item(b).qtd, D.item(b).unidade, D.item(b).unidades], [1.5, 'kg', 10], 'o item da lista acompanha');
  assert.equal(D.historicoPrecos('banana').length, 1);
  assert.equal(D.pesoDaUnidade('Banana'), 150, 'na próxima, usa o peso de verdade');
  assert.equal(D.variacaoPreco(D.item(b), m), 0);
  // Corrigir à mão vale mais que a nota
  D.atualizarItemDaCompra(c, b, { qtd: 2, unidade: 'kg', preco: 6.79, porKg: true });
  assert.equal(D.compra(c).itens.find(i => i.id === b).valorNota, undefined);
  assert.equal(D.item(b).qtd, 2);
  // Na próxima semana: volta a ser contada, com a variação pelo preço por kg
  passar(7 * 24 * 60);
  const [n] = D.adicionarItens(l, [{ nome: 'Banana', qtd: 5 }]);
  assert.deepEqual([n.qtd, n.unidade, n.valorNota], [5, null, undefined]);
  D.comecarCompra(l, m); D.marcar(b); D.atualizarItem(b, { preco: 7.47, porKg: true });
  assert.equal(D.variacaoPreco(D.item(b), m), 10);
  D.atualizarItem(b, { qtd: 900, unidade: 'g' });
  assert.deepEqual([D.item(b).unidades, D.totais(l, m).estimados], [5, 0], 'pesou: deixa de ser estimado');
  D.cancelarCompra(l);
});

test('linha da nota apontada pela pessoa', () => {
  const l = D.criarLista('Apontar'), m = D.criarMercado('Apontar');
  const [x] = D.adicionarItens(l, [{ nome: 'Pera', qtd: 4 }]);
  D.comecarCompra(l, m); D.marcar(x.id); D.atualizarItem(x.id, { preco: 9.9, porKg: true });
  const c = D.finalizarCompra(l), li = (descricao, qtd) => ({ descricao, qtd, unit: 9.9, total: Math.round(qtd * 990) / 100, unidade: 'kg', codigo: null });
  D.salvarConferencia(c, { em: agora, nota: { itens: [li('FR 01', 0.7), li('FR 02', 0.5)], total: 11.88, aPagar: 11.88, descontos: [] }, qr: null });
  assert.equal(D.compra(c).itens[0].valorNota, undefined);
  D.ligarNaNota(c, x.id, 'FR 02');
  assert.deepEqual([D.compra(c).itens[0].qtd, D.compra(c).total], [0.5, 4.95]);
});

test('limão vendido por unidade continua por unidade', () => {
  const l = D.criarLista('Limão'), m = D.criarMercado('Limão');
  const [x] = D.adicionarItens(l, [{ nome: 'Limão', qtd: 3 }]);
  D.comecarCompra(l, m); D.marcar(x.id); D.atualizarItem(x.id, { preco: 0.8, porKg: false }); D.finalizarCompra(l);
  assert.equal(D.ultimoPreco('limao', m).un, true);
});

test('compra conferida por uma versão antiga é conferida de novo ao abrir, sem outra foto', async () => {
  const l = D.criarLista('Antiga'), m = D.criarMercado('Antiga');
  const [s, b] = D.adicionarItens(l, [{ nome: 'Suco', qtd: 3 }, { nome: 'Banana', qtd: 1 }]).map(i => i.id);
  D.comecarCompra(l, m);
  D.marcar(s); D.atualizarItem(s, { preco: 6.35 }); D.marcar(b); D.atualizarItem(b, { preco: 5, porKg: true });
  const c = D.finalizarCompra(l);
  const un = (descricao, qtd, unit, total, unidade) => ({ descricao, qtd, unit, total, unidade, codigo: null });
  const nota = { itens: [un('ZIBRA UVA', 3, 6.35, 19.05, 'un'), un('BANANA KG', 1.3, 5, 6.5, 'kg')], total: 25.55, aPagar: 25.55, descontos: [], descontoTotal: 0, somaItens: 25.55 };
  await new Promise(r => setTimeout(r, 250));
  const doc = structuredClone(kv.get('doc:p'));
  const velha = doc.c.compras[c];
  velha.conferencia = { em: agora, nota, resultado: { linhas: [], problemas: 1, aPagar: 25.55 }, qr: null };
  const antes = velha._m;
  kv.set('doc:p', doc);
  await D.carregar();
  const nova = D.compra(c), linha = (id) => D.compra(c).conferencia.resultado.linhas.find(x => x.item?.id === id);
  assert.equal(nova.total, 25.55);
  assert.deepEqual([D.item(b).qtd, D.item(b).unidade, D.item(b).unidades], [1.3, 'kg', undefined], 'o peso volta para a lista; "1×" não é contagem');
  assert.equal(nova._m, antes + 1, 'não passa na frente de uma mudança mais nova de outro aparelho');
  assert.ok(linha(s).peloValor);
  D.desligarDaNota(c, s, 'ZIBRA UVA');
  assert.equal(linha(s).tipo, 'nao_veio');
  D.ligarNaNota(c, s, 'ZIBRA UVA');
  assert.deepEqual([linha(s).tipo, linha(s).peloValor], ['ok', undefined]);
  // Corrigir o preço não solta a linha que a pessoa apontou
  D.atualizarItemDaCompra(c, s, { preco: 6.3 });
  assert.notEqual(linha(s).tipo, 'nao_veio');
});
