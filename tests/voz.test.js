import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretar, resumo } from '../js/voz.js';

test('adiciona 2 leites e sabão em pó', () => {
  const c = interpretar('adiciona 2 leites e sabão em pó');
  assert.equal(c.acao, 'adicionar');
  assert.deepEqual(c.itens.map(i => [i.nome, i.qtd]), [['Leite', 2], ['Sabão em pó', 1]]);
});

test('sem verbo vira adicionar, com quantidades por extenso', () => {
  const c = interpretar('dois pães, uma manteiga e meia dúzia de ovos');
  assert.equal(c.acao, 'adicionar');
  assert.deepEqual(c.itens.map(i => [i.nome, i.qtd]), [['Pão', 2], ['Manteiga', 1], ['Ovo', 6]]);
});

test('unidades', () => {
  const c = interpretar('coloca 1 kg de carne moída e dois litros de leite');
  assert.deepEqual(c.itens.map(i => [i.nome, i.qtd, i.unidade]), [['Carne moída', 1, 'kg'], ['Leite', 2, 'L']]);
  const d = interpretar('um quilo e meio de batata');
  assert.deepEqual(d.itens.map(i => [i.nome, i.qtd, i.unidade]), [['Batata', 1.5, 'kg']]);
});

test('risca o arroz', () => {
  const c = interpretar('risca o arroz');
  assert.equal(c.acao, 'marcar');
  assert.equal(c.itens[0].nome, 'Arroz');
});

test('peguei o café por 18,90', () => {
  const c = interpretar('peguei o café por 18,90');
  assert.equal(c.acao, 'marcar');
  assert.equal(c.itens[0].nome.toLowerCase(), 'cafe');
  assert.equal(c.itens[0].preco, 18.9);
});

test('remover e desmarcar', () => {
  assert.equal(interpretar('tira o detergente').acao, 'remover');
  assert.equal(interpretar('desmarca o leite').acao, 'desmarcar');
  assert.equal(interpretar('limpa os marcados').acao, 'limpar_marcados');
  assert.deepEqual(interpretar('peguei 2 tapiocas').itens.map(i => [i.nome, i.qtd]), [['Tapioca', 2]]);
  assert.deepEqual(interpretar('2 tapiocas por 9,89').itens.map(i => [i.nome, i.qtd, i.preco]), [['Tapioca', 2, 9.89]]);
});

test('preço falado', () => {
  let c = interpretar('o arroz custou 25,90');
  assert.equal(c.acao, 'preco'); assert.equal(c.itens[0].preco, 25.9);
  c = interpretar('arroz vinte e cinco e noventa reais');
  assert.equal(c.acao, 'preco'); assert.equal(c.itens[0].preco, 25.9);
  c = interpretar('banana 6,99 o quilo');
  assert.equal(c.acao, 'preco'); assert.equal(c.itens[0].porKg, true);
});

test('resumo', () => {
  assert.equal(resumo(interpretar('adiciona 2 leites e sabão em pó')), 'Adicionado: 2 Leite e Sabão em pó');
});

const itens = (frase, op) => interpretar(frase, op).itens.map(i => `${i.qtd !== 1 || i.unidade ? i.qtd + (i.unidade || 'x') + ' ' : ''}${i.nome}`);

test('vários itens falados sem pausa viram itens separados', () => {
  assert.deepEqual(itens('arroz feijão leite café açúcar'), ['Arroz', 'Feijão', 'Leite', 'Café', 'Açúcar']);
  assert.deepEqual(itens('adiciona arroz feijão dois leites três pães e detergente'), ['Arroz', 'Feijão', '2x Leite', '3x Pão', 'Detergente']);
  assert.deepEqual(itens('coloca arroz coloca feijão'), ['Arroz', 'Feijão']);
  assert.deepEqual(itens('o arroz o feijão a carne'), ['Arroz', 'Feijão', 'Carne']);
});

test('nomes compostos ficam inteiros', () => {
  assert.deepEqual(itens('pão de queijo creme de leite leite condensado'), ['Pão de queijo', 'Creme de leite', 'Leite condensado']);
  assert.deepEqual(itens('arroz camil leite integral batata doce papel higiênico neve'), ['Arroz camil', 'Leite integral', 'Batata doce', 'Papel higiênico neve']);
  assert.deepEqual(itens('queijo mussarela refrigerante guaraná macarrão espaguete'), ['Queijo mussarela', 'Refrigerante guaraná', 'Macarrão espaguete']);
  assert.deepEqual(itens('leite sem lactose iogurte de morango suco de uva'), ['Leite sem lactose', 'Iogurte de morango', 'Suco de uva']);
  assert.deepEqual(itens('biscoito água e sal pasta de dente'), ['Biscoito água e sal', 'Pasta de dente']);
  assert.deepEqual(itens('queijo minas'), ['Queijo minas']);
});

test('número que é do nome não vira quantidade', () => {
  assert.deepEqual(itens('café três corações pizza quatro queijos coca zero'), ['Café 3 corações', 'Pizza 4 queijos', 'Coca zero']);
  assert.deepEqual(itens('coca cola 2 litros papel higiênico 12 rolos shampoo 2 em 1'), ['Coca cola 2 litros', 'Papel higiênico 12 rolos', 'Shampoo 2 em 1']);
});

test('peso antes ou depois do nome fica no item certo', () => {
  assert.deepEqual(itens('queijo 400 gramas'), ['400g Queijo']);
  assert.deepEqual(itens('queijo 400g'), ['400g Queijo']);
  assert.deepEqual(itens('queijo quatrocentos'), ['400g Queijo']);
  assert.deepEqual(itens('queijo meio quilo'), ['0.5kg Queijo']);
  assert.deepEqual(itens('queijo 400 gramas presunto duzentas gramas mortadela'), ['400g Queijo', '200g Presunto', 'Mortadela']);
  assert.deepEqual(itens('400 gramas de queijo meio quilo de carne moída'), ['400g Queijo', '0.5kg Carne moída']);
  assert.deepEqual(itens('1 kg carne moída 2 kg batata'), ['1kg Carne moída', '2kg Batata']);
  assert.deepEqual(itens('arroz 5 kg feijão 2 leites'), ['5kg Arroz', 'Feijão', '2x Leite']);
  assert.deepEqual(itens('2 arroz 5 kg feijão'), ['2x Arroz 5 kg', 'Feijão']);
});

test('peso com preço falado', () => {
  let c = interpretar('queijo 400 gramas 24 reais');
  assert.equal(c.acao, 'preco');
  assert.deepEqual(c.itens[0], { nome: 'Queijo', qtd: 400, unidade: 'g', preco: 24, porKg: false });
  c = interpretar('peguei 400 gramas de queijo por 24 reais');
  assert.equal(c.acao, 'marcar'); assert.equal(c.itens[0].qtd, 400); assert.equal(c.itens[0].preco, 24);
});

test('produtos já usados ajudam a separar, menos os que foram salvos grudados', () => {
  assert.deepEqual(itens('arroz tadinho leite'), ['Arroz tadinho', 'Leite']);
  assert.deepEqual(itens('arroz tadinho leite', { conhecidos: ['Tadinho'] }), ['Arroz', 'Tadinho', 'Leite']);
  assert.deepEqual(itens('arroz feijão leite', { conhecidos: ['Arroz feijão leite'] }), ['Arroz', 'Feijão', 'Leite']);
});

test('riscar ou tirar: nome comprido que está na lista vale inteiro', () => {
  assert.deepEqual(itens('tira arroz feijão leite', { naLista: ['Arroz feijão leite'] }), ['Arroz feijão leite']);
  assert.deepEqual(itens('risca o arroz feijão', { naLista: ['Arroz', 'Feijão'] }), ['Arroz', 'Feijão']);
});

test('produto que começa com verbo é item, e não ordem', () => {
  assert.deepEqual(interpretar('tira manchas').itens.map(i => i.nome), ['Tira mancha']);
  assert.equal(interpretar('tira manchas').acao, 'adicionar');
  assert.equal(interpretar('tira o arroz').acao, 'remover');
});

test('unidades e preço por kg na mesma frase', () => {
  for (const f of ['peguei dez bananas a 6,79 o quilo', 'peguei 10 bananas 6 e 79 o quilo', 'peguei dez bananas por 6,79 o kg']) {
    const c = interpretar(f);
    assert.equal(c.acao, 'marcar', f);
    assert.deepEqual([c.itens[0].nome.toLowerCase(), c.itens[0].qtd, c.itens[0].unidade, c.itens[0].preco, c.itens[0].porKg], ['banana', 10, null, 6.79, true], f);
  }
});
