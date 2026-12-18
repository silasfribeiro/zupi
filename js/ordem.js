// Ordem que se aprende sozinha: a cada compra, o Zupi guarda em que ordem os itens foram
// pegos e ajusta a posição de cada categoria (corredor) e de cada produto naquele mercado.
// Módulo puro, testado em tests/ordem.test.js.
//
// Posição = número de 0 (começo do percurso) a 1 (fim). Cada compra puxa a posição guardada
// na direção da posição observada (média móvel): as primeiras compras pesam muito, depois
// o ajuste fica mais suave, mas compras recentes sempre contam (o mercado pode mudar).
import { CAT, CATEGORIAS } from './categorias.js';

export const MIN_ITENS = 3;           // compra com menos itens pegos não ensina nada
export const ITEM_PROPRIO = 2;        // a partir de quantas compras o produto usa a própria posição
const PASSO_MIN = 0.3;

export const perfilVazio = () => ({ compras: 0, cat: {}, item: {} });

function atualizar(reg, observado) {
  const n = reg?.n || 0;
  const passo = Math.max(PASSO_MIN, 1 / (n + 1));
  const pos = n === 0 ? observado : reg.pos + passo * (observado - reg.pos);
  return { pos: Math.round(pos * 1e4) / 1e4, n: n + 1 };
}

/**
 * Ensina a ordem de uma compra. [sequencia]: itens na ordem em que foram pegos,
 * cada um { chave, categoria }. [total]: quantos itens a compra tem ao todo (pegos e ainda
 * por pegar). Com ele dá para aprender a cada item marcado, no meio da compra: a posição
 * de cada item é medida contra o percurso inteiro. Devolve um perfil novo.
 */
export function aprender(perfil, sequencia, { total = 0 } = {}) {
  const p = { compras: perfil?.compras || 0, cat: { ...(perfil?.cat || {}) }, item: { ...(perfil?.item || {}) } };
  const seq = [];
  const vistos = new Set();
  for (const s of sequencia || []) {   // item pego duas vezes conta só a primeira
    if (!s?.chave || vistos.has(s.chave)) continue;
    vistos.add(s.chave); seq.push(s);
  }
  const tam = Math.max(seq.length, total || 0);
  if (!seq.length || tam < MIN_ITENS) return p;
  const ult = tam - 1;
  const porCat = {};
  seq.forEach((s, i) => {
    const r = i / ult;
    p.item[s.chave] = atualizar(p.item[s.chave], r);
    (porCat[s.categoria || 'outros'] ||= []).push(r);
  });
  // A posição do corredor é a mediana dos itens dele: um item pego "na volta" não puxa o corredor todo.
  for (const [c, rs] of Object.entries(porCat)) {
    const o = rs.slice().sort((a, b) => a - b);
    const m = o.length % 2 ? o[(o.length - 1) / 2] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2;
    p.cat[c] = atualizar(p.cat[c], m);
  }
  p.compras += 1;
  return p;
}

/** Posição padrão de uma categoria (ordem típica de supermercado). */
export const posicaoPadrao = (categoria) => (CAT[categoria]?.ordem ?? CATEGORIAS.length - 1) / (CATEGORIAS.length - 1);

/** Posição prevista de um item no percurso (0 a 1). */
export function posicao(perfil, chaveItem, categoria) {
  const it = perfil?.item?.[chaveItem];
  const c = perfil?.cat?.[categoria];
  if (it && it.n >= ITEM_PROPRIO) return it.pos;
  const base = c ? c.pos : posicaoPadrao(categoria);
  if (it && it.n === 1) return (it.pos + base) / 2; // uma compra só: meio a meio com o corredor
  return base;
}

/**
 * Junta os perfis de vários mercados num perfil "geral" (usado num mercado novo, que ainda
 * não tem dados): média ponderada pelo número de compras.
 */
export function perfilGeral(perfis) {
  const g = perfilVazio();
  const somar = (alvo, origem) => {
    for (const [k, v] of Object.entries(origem || {})) {
      const a = alvo[k] || { s: 0, n: 0 };
      a.s += v.pos * v.n; a.n += v.n; alvo[k] = a;
    }
  };
  const cats = {}, itens = {};
  for (const p of perfis || []) { somar(cats, p?.cat); somar(itens, p?.item); g.compras += p?.compras || 0; }
  for (const [k, v] of Object.entries(cats)) g.cat[k] = { pos: v.s / v.n, n: v.n };
  for (const [k, v] of Object.entries(itens)) g.item[k] = { pos: v.s / v.n, n: v.n };
  return g;
}

/** Ordena itens ({ chave, categoria, nome }) no caminho do mercado. Não altera a lista recebida. */
export function ordenar(itens, perfil) {
  return (itens || [])
    .map((x, i) => ({ x, i, p: posicao(perfil, x.chave, x.categoria) }))
    .sort((a, b) => a.p - b.p ||
      (CAT[a.x.categoria]?.ordem ?? 99) - (CAT[b.x.categoria]?.ordem ?? 99) ||
      String(a.x.nome).localeCompare(String(b.x.nome), 'pt-BR') || a.i - b.i)
    .map(o => o.x);
}

/** Quão confiante está a ordem deste mercado (para mostrar "aprendendo" / "ordem pronta"). */
export function confianca(perfil) {
  const n = perfil?.compras || 0;
  if (n === 0) return { nivel: 0, texto: 'Ordem padrão de supermercado' };
  if (n < 3) return { nivel: 1, texto: `Aprendendo a ordem (${n} ${n === 1 ? 'compra' : 'compras'})` };
  return { nivel: 2, texto: `Ordem aprendida em ${n} compras` };
}
