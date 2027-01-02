import { test } from 'node:test';
import assert from 'node:assert/strict';
import { porItem, comItens, conferirItens, paraCorrigir, juntar, juntarItens, outraMetade, mesmaNota, valores, CORRIGIR, ESQUECIDO } from '../js/compras.js';

// Tudo inventado: uma compra sem o preço do queijo e outra, uma hora depois, só com o queijo e a nota.
const H = 3600e3, T = new Date(2026, 0, 10, 10, 0).getTime();
const it = (id, nome, qtd, preco, pegoEm, mais = {}) => ({ id, nome, chave: nome.toLowerCase(), qtd, unidade: null, preco, porKg: false, pacote: false, categoria: 'outros', pegoEm, ...mais });
const linha = (descricao, qtd, unit) => ({ descricao, qtd, unit, total: qtd * unit, unidade: 'un', codigo: null });
const nota = { itens: [linha('ARROZ BRANCO 5KG', 1, 20), linha('CAFE TORRADO 500G', 2, 10), linha('QUEIJO MINAS', 1, 30)], total: 70, aPagar: 70, descontos: [], descontoTotal: 0 };
const com = (c, qr = null) => ({ ...c, conferencia: { em: c.fim, nota, qr, resultado: conferirItens(c.itens, nota) } });
const A = () => comItens({ id: 'A', listaId: 'L', mercadoId: 'M', inicio: T - H, fim: T }, [it('1', 'Arroz', 1, 20, T - 50), it('2', 'Café', 2, 10, T - 40), it('3', 'Queijo', 1, null, T - 30)]);
const B = () => com(comItens({ id: 'B', listaId: 'L', mercadoId: 'M', inicio: T + H, fim: T + H + 9 }, [it('3', 'Queijo', 1, 30, T + H)]));

test('a nota que divide em duas compras é reconhecida pelos dois lados', () => {
  assert.equal(B().conferencia.resultado.linhas.filter(l => l.tipo === 'nao_marcado').length, 2);
  for (const [c, o] of [[A(), B()], [B(), A()]]) {
    const m = outraMetade(c, [A(), B()]);
    assert.equal(m.outra.id, o.id);
    assert.deepEqual(m.achados, ['Arroz', 'Café']);
  }
});

test('juntar: todos os itens uma vez, preço preenchido, conferência refeita', () => {
  for (const [c, o] of [[A(), B()], [B(), A()]]) {
    const j = juntar(c, o);
    assert.equal(j.id, c.id);
    assert.equal(j.fim, T);
    assert.deepEqual(j.itens.map(i => [i.nome, i.preco, i.pegoEm]), [['Arroz', 20, T - 50], ['Café', 10, T - 40], ['Queijo', 30, T - 30]]);
    assert.equal(j.total, 70);
    assert.ok(j.conferencia.resultado.linhas.every(l => l.tipo === 'ok'));
    assert.equal(outraMetade(j, [j]), null);
  }
});

test('no item repetido, sem preço não apaga o preço que já tinha', () => {
  const a = comItens(A(), [it('3', 'Queijo', 1, 30, T)]), b = { ...B(), itens: [it('3', 'Queijo', 2, null, T + H)] };
  assert.equal(juntarItens(a, b)[0].preco, 30);
});

test('não sugere juntar compras que são mesmo duas', () => {
  const b = B(), a = A();
  assert.equal(outraMetade(b, [{ ...a, fim: T - 24 * H }]), null, 'outro dia');
  assert.equal(outraMetade(b, [{ ...a, mercadoId: 'N' }]), null, 'outro mercado');
  assert.equal(outraMetade(b, [comItens(a, [it('9', 'Sabão', 1, 5, T)])]), null, 'nada da nota');
  assert.equal(outraMetade({ ...b, separadas: ['A'] }, [a]), null, 'a pessoa disse que são duas');
  assert.equal(outraMetade(a, [{ ...b, separadas: ['A'] }]), null, 'dito do outro lado');
  assert.equal(outraMetade(b, [com(a, { chave: '1' })].map(x => ({ ...x, conferencia: { ...x.conferencia, resultado: { ...x.conferencia.resultado, aPagar: 12 } } }))), null, 'cada uma tem a sua nota');
  assert.equal(outraMetade(a, [comItens(a, a.itens)]), null, 'ela mesma');
});

test('a mesma nota em duas compras conta uma vez', () => {
  const a = com(A()), b = B();
  assert.ok(mesmaNota(a, b));
  assert.deepEqual([...valores([b, a]).values()], [70, 0]);
  assert.ok(!mesmaNota(com(A(), { chave: '1' }), com(B(), { chave: '2' })));
  assert.ok(mesmaNota(com(A(), { chave: '1' }), com({ ...B(), fim: T + 48 * H }, { chave: '1' })));
  assert.deepEqual([...valores([A(), comItens(B(), B().itens)]).values()], [40, 70], 'sem nota nas duas, soma normal');
});

test('marcar de novo corrige a compra terminada só no prazo e no mesmo mercado', () => {
  const a = A(), queijo = { id: '3', chave: 'queijo' }, novo = { id: '8', chave: 'sal' };
  assert.equal(paraCorrigir(a, queijo, 'M', T + H), a);
  assert.equal(paraCorrigir(a, queijo, null, T + H), a);
  assert.equal(paraCorrigir(a, queijo, 'N', T + H), null);
  assert.equal(paraCorrigir(a, queijo, 'M', T + CORRIGIR + 1), null);
  assert.equal(paraCorrigir(a, novo, 'M', T + ESQUECIDO - 1), a);
  assert.equal(paraCorrigir(a, novo, 'M', T + ESQUECIDO + 1), null);
  assert.equal(paraCorrigir(undefined, queijo, 'M', T), null);
});

test('trocar um item refaz total e conferência e mantém a ordem', () => {
  const c = porItem(com(A()), it('2', 'Café', 1, 10, T + H));
  assert.equal(c.total, 30);
  assert.equal(c.itens[1].pegoEm, T - 40);
  assert.equal(c.conferencia.resultado.linhas.find(l => l.item?.id === '2').tipo, 'quantidade');
});

// ---------------------------------------------------------------- Estimado trocado pela nota
import { comNota } from '../js/compras.js';
import { estimado, valorDe } from '../js/peso.js';
const kg = (descricao, qtd, unit, total) => ({ descricao, qtd, unit, total, unidade: 'kg', codigo: null });
const comEssa = (itens, linhas, descontos = []) => {
  const nota = { itens: linhas, total: 0, aPagar: 0, descontos, descontoTotal: 0 };
  return comNota(comItens({ id: 'E', fim: T, conferencia: { nota } }, itens));
};
const banana = (mais) => it('b', 'Banana', 10, 6.79, T, { porKg: true, pesoUn: 120, ...mais });

test('a nota troca a estimativa pelo peso e pelo valor cobrado', () => {
  const c = comEssa([banana()], [kg('BANANA NANICA KG', 1.234, 6.79, 8.37)]), i = c.itens[0];
  assert.ok(!estimado(i));
  assert.deepEqual([i.qtd, i.unidade, i.preco, i.porKg, i.unidades, i.pesoUn], [1.234, 'kg', 6.79, true, 10, undefined]);
  assert.equal(valorDe(i), 8.37, 'os centavos são os do caixa');
  assert.equal(c.total, 8.37);
  assert.equal(c.conferencia.resultado.linhas[0].tipo, 'ok');
  assert.equal(comNota(c), c, 'conferir de novo não muda nada');
});

test('preço por kg maior que o da placa: troca e avisa', () => {
  const c = comEssa([banana()], [kg('BANANA NANICA KG', 1, 7.99, 7.99)]);
  assert.equal(valorDe(c.itens[0]), 7.99);
  const l = c.conferencia.resultado.linhas[0];
  assert.equal(l.tipo, 'a_mais');
  assert.match(l.texto, /6,79\/kg, cobrado R\$ 7,99\/kg/);
  assert.equal(l.diferenca, 1.2);
});

test('pesada em duas vezes e com desconto', () => {
  const c = comEssa([banana()], [kg('BANANA NANICA KG', 0.5, 6.79, 3.4), kg('BANANA NANICA KG', 0.7, 6.79, 4.75)], [{ valor: 1, item: 1 }]);
  assert.equal(c.itens[0].qtd, 1.2);
  assert.equal(valorDe(c.itens[0]), 7.15);
});

test('nome que não bate: só casa pelo preço por kg se for o único', () => {
  const outro = it('o', 'Fruta do pomar', 4, 9.9, T, { porKg: true, pesoUn: 150 });
  const um = comEssa([outro], [kg('PROD HORTI 221', 0.61, 9.9, 6.04), kg('CEBOLA KG', 1, 4, 4)]);
  assert.equal(valorDe(um.itens[0]), 6.04);
  const dois = comEssa([outro], [kg('PROD HORTI 221', 0.61, 9.9, 6.04), kg('PROD HORTI 222', 0.7, 9.9, 6.93)]);
  assert.ok(estimado(dois.itens[0]), 'na dúvida, fica a estimativa');
  const longe = comEssa([outro], [kg('PROD HORTI 221', 8, 9.9, 79.2)]);
  assert.ok(estimado(longe.itens[0]), 'peso impossível para 4 unidades');
  const apontado = comEssa([{ ...outro, naNota: 'PROD HORTI 222' }], [kg('PROD HORTI 221', 0.61, 9.9, 6.04), kg('PROD HORTI 222', 0.7, 9.9, 6.93)]);
  assert.equal(valorDe(apontado.itens[0]), 6.93, 'a pessoa apontou a linha');
});

test('conta que não fecha, item corrigido à mão e item que não veio ficam como estão', () => {
  assert.ok(estimado(comEssa([banana()], [kg('BANANA NANICA KG', 7.234, 6.79, 8.37)]).itens[0]));
  const aMao = banana({ qtd: 1.5, unidade: 'kg', pesoUn: undefined });
  assert.equal(comEssa([aMao], [kg('BANANA NANICA KG', 1.234, 6.79, 8.37)]).itens[0].qtd, 1.5);
  assert.ok(estimado(comEssa([banana()], [kg('CEBOLA KG', 1, 4, 4)]).itens[0]));
});

test('vendido por unidade na nota: entra como unidade', () => {
  const c = comEssa([it('a', 'Abacaxi', 2, 5, T, { porKg: true, pesoUn: 1350 })], [linha('ABACAXI UN', 2, 7)]);
  assert.deepEqual([c.itens[0].porKg, c.itens[0].qtd, valorDe(c.itens[0])], [false, 2, 14]);
});

test('preço por kg marcado como se fosse de cada um: a linha por peso da nota acerta', () => {
  const it = { id: 'x', nome: 'Laranja', chave: 'laranja', qtd: 8, preco: 4.9 };
  const nota = { itens: [{ descricao: 'LAR PERA KG', qtd: 1.35, unit: 4.9, total: 6.62, unidade: 'kg', codigo: null }], total: 6.62, aPagar: 6.62, descontos: [] };
  const c = comNota(comItens({ conferencia: { nota } }, [it]));
  assert.deepEqual([c.itens[0].qtd, c.itens[0].unidade, c.itens[0].unidades, c.total], [1.35, 'kg', 8, 6.62]);
  // Vendida por unidade e cobrada por unidade: nada muda
  const un = { ...nota, itens: [{ ...nota.itens[0], qtd: 8, unidade: 'un', total: 39.2 }] };
  assert.equal(comNota(comItens({ conferencia: { nota: un } }, [it])).itens[0].qtd, 8);
});
