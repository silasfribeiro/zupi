// Compras do histórico: valor de cada uma, correção depois de terminada e a mesma ida ao mercado que
// ficou dividida em duas. Puro (sem tela nem banco), para os testes.
import { conferir } from './nota.js';
import { valorDe } from './peso.js';

const r2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

/** Até quando marcar de novo um item corrige a compra terminada, em vez de começar outra. */
export const CORRIGIR = 4 * 3600e3;
/** O mesmo para um item que não estava na compra (esqueceu de marcar): prazo curto, porque já pode ser outro mercado. */
export const ESQUECIDO = 20 * 60e3;

/** Como o item da lista fica guardado na compra. */
export const itemDaCompra = (i) => ({
  id: i.id, nome: i.nome, chave: i.chave, qtd: i.qtd || 1, unidade: i.unidade, preco: i.preco || null, porKg: !!i.porKg, pacote: !!i.pacote,
  ...(i.pacotes ? { pacotes: i.pacotes } : {}), categoria: i.categoria, pegoEm: i.pegoEm,
});

export const totalDe = (itens) => r2(itens.reduce((s, i) => s + valorDe(i), 0));

/** Compara os itens da compra com a nota. */
export const conferirItens = (itens, nota) =>
  conferir(itens.map(i => ({ id: i.id, nome: i.nome, qtd: i.qtd, preco: i.preco, unidade: i.unidade, porKg: i.porKg, pacote: i.pacote })), nota);

/** A compra com outros itens: refaz o total e, se tiver nota, a conferência. */
export function comItens(c, itens) {
  return { ...c, itens, total: totalDe(itens), conferencia: c.conferencia?.nota ? { ...c.conferencia, resultado: conferirItens(itens, c.conferencia.nota) } : c.conferencia || null };
}

/** O mesmo item da lista (ou o mesmo produto) dentro da compra. */
export const posicaoNaCompra = (c, item) => {
  const i = c.itens.findIndex(x => x.id === item.id);
  return i >= 0 ? i : c.itens.findIndex(x => x.chave === item.chave);
};

/** Põe ou troca o item na compra terminada. O lugar dele na ordem em que foi pego não muda. */
export function porItem(c, item) {
  const n = posicaoNaCompra(c, item), novo = itemDaCompra(item);
  if (n >= 0) novo.pegoEm = c.itens[n].pegoEm || novo.pegoEm;
  return comItens(c, n >= 0 ? c.itens.map((x, i) => (i === n ? novo : x)) : [...c.itens, novo]);
}

/** A compra terminada que marcar este item agora corrige, ou null (aí começa outra). [ultima]: a mais nova da lista. */
export function paraCorrigir(ultima, item, mercadoId, agora = Date.now()) {
  if (!ultima || (mercadoId && ultima.mercadoId && mercadoId !== ultima.mercadoId)) return null;
  const passou = agora - ultima.fim;
  return passou <= (posicaoNaCompra(ultima, item) >= 0 ? CORRIGIR : ESQUECIDO) ? ultima : null;
}

const dia = (t) => new Date(t).toDateString();
const mesmoMercado = (a, b) => !a.mercadoId || !b.mercadoId || a.mercadoId === b.mercadoId;

/** As duas compras têm a foto da mesma nota? Pela chave do QR; sem ela, pelo valor pago no mesmo dia e mercado. */
export function mesmaNota(a, b) {
  const x = a.conferencia, y = b.conferencia;
  if (!x?.nota || !y?.nota) return false;
  if (x.qr?.chave && y.qr?.chave) return x.qr.chave === y.qr.chave;
  return x.resultado?.aPagar > 0 && x.resultado.aPagar === y.resultado?.aPagar && dia(a.fim) === dia(b.fim) && mesmoMercado(a, b);
}

/** Quanto a compra custou: o que a nota cobra ou, sem nota, o que foi marcado. */
export const valorCompra = (c) => c.conferencia?.resultado?.aPagar || c.total || 0;

/** Compra → valor que entra nos gastos. A mesma nota em duas compras conta uma vez só. */
export function valores(compras) {
  const vistas = [], out = new Map();
  for (const c of compras) {
    const repetida = c.conferencia?.nota && vistas.some(v => mesmaNota(v, c));
    if (c.conferencia?.nota) vistas.push(c);
    out.set(c, repetida ? 0 : valorCompra(c));
  }
  return out;
}

/** Itens das duas compras numa só. No repetido vale o marcado por último, a não ser que só o outro tenha preço. */
export function juntarItens(a, b) {
  const [velha, nova] = a.fim <= b.fim ? [a, b] : [b, a];
  let junta = velha;
  for (const i of nova.itens) {
    const ja = velha.itens[posicaoNaCompra(velha, i)];
    if (ja?.preco && !i.preco) continue;
    junta = porItem({ itens: junta.itens }, i);
  }
  return junta.itens;
}

/** Junta [b] em [a], que continua com o id dela. Fica a data da primeira e a conferência mais nova. */
export function juntar(a, b) {
  const [velha, nova] = a.fim <= b.fim ? [a, b] : [b, a];
  const conferencia = [a, b].map(c => c.conferencia).filter(c => c?.nota).sort((x, y) => (y.em || 0) - (x.em || 0))[0] || null;
  return comItens({
    ...a, inicio: Math.min(a.inicio || a.fim, b.inicio || b.fim), fim: velha.fim,
    corrigida: Math.max(nova.fim, a.corrigida || 0, b.corrigida || 0),
    mercadoId: a.mercadoId || b.mercadoId || null, conferencia,
  }, juntarItens(a, b));
}

/**
 * A outra compra do mesmo mercado e dia que tem o resto da nota de [c] (ou que tem a nota que inclui [c]).
 * Devolve { outra, achados: [nomes] } ou null.
 */
export function outraMetade(c, compras) {
  if (!c) return null;
  let melhor = null;
  for (const o of compras) {
    if (o.id === c.id || dia(o.fim) !== dia(c.fim) || !mesmoMercado(o, c)) continue;
    if (c.separadas?.includes(o.id) || o.separadas?.includes(c.id)) continue;
    const mesma = mesmaNota(c, o);
    if (c.conferencia?.nota && o.conferencia?.nota && !mesma) continue; // cada uma tem a sua nota
    const [com, sem] = c.conferencia?.nota ? [c, o] : [o, c];
    const nota = com.conferencia?.nota;
    if (!nota) continue;
    const quantos = (r, tipo) => r.linhas.filter(l => l.tipo === tipo);
    const so = conferirItens(com.itens, nota), junto = conferirItens(juntarItens(com, sem), nota);
    const achou = quantos(so, 'nao_marcado').length - quantos(junto, 'nao_marcado').length;
    const sobrou = quantos(junto, 'nao_veio').length - quantos(so, 'nao_veio').length;
    if (!mesma && !(achou > 0 && achou > sobrou)) continue;
    const daOutra = new Set(sem.itens.map(i => i.id)), tinha = new Set(com.itens.map(i => i.id));
    const achados = junto.linhas.filter(l => l.item && l.tipo !== 'nao_veio' && daOutra.has(l.item.id) && !tinha.has(l.item.id)).map(l => l.item.nome);
    if (!melhor || achou > melhor.achou) melhor = { outra: o, achados, achou };
  }
  return melhor && { outra: melhor.outra, achados: melhor.achados };
}
