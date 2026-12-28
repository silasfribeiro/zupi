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
