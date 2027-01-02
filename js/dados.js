// Dados do Zupi no aparelho (IndexedDB). Não existe servidor: o Drive de cada pessoa guarda
// uma cópia (ver drive.js).
//
// "Documentos" (formato de sync.js):
//   'p'          → pessoal: listas não compartilhadas e seus itens, mercados, ordem aprendida,
//                  histórico de compras e de preços, categorias corrigidas, listas vinculadas.
//   'f:<arquivo>' → uma lista compartilhada (arquivo próprio no Drive de quem compartilhou):
//                  coleções listas (só ela) e itens.
import { merge, temNovidade, docVazio, VERSAO } from './sync.js';
import { chave as chaveDe, capitalizar } from './texto.js';
import { categorizar } from './categorias.js';
import { itemDaCompra, totalDe, comItens, comNota, comConferencia, porItem, paraCorrigir, juntar, CORRIGIR, VERSAO_CONF } from './compras.js';
import { corrigirLinha } from './nota.js';
import { somarQtd, ehPeso, emKg, precoDoPacote, precoPorKg, vendidoAPeso, desfazerPacotes, variacao, estimado, valorPrevisto as preverValor } from './peso.js';
import { pesoMedio } from './media.js';
import { lugarDe } from './lugar.js';
import { aprender, perfilVazio, perfilGeral, ordenar } from './ordem.js';

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36));
const copia = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

let docs = {};                // chave → doc
let meta = {};                // chave → { sujo, versao }
let autor = null;
const ouvintes = new Set();

export function definirAutor(nome) { autor = nome || null; }
export function aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
function avisar(info) { for (const fn of ouvintes) try { fn(info); } catch (e) { console.error(e); } }

// ---------------------------------------------------------------- IndexedDB
let _idb;
function idb() {
  if (_idb) return _idb;
  _idb = new Promise((res, rej) => {
    const r = indexedDB.open('zupi', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return _idb;
}
export async function kvGet(k) {
  const d = await idb();
  return new Promise((res, rej) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
export async function kvSet(k, v) {
  const d = await idb();
  return new Promise((res, rej) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}
async function kvDel(k) {
  const d = await idb();
  return new Promise((res) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = () => res(); tx.onerror = () => res(); });
}

const timers = {};
function persistir(k) {
  clearTimeout(timers[k]);
  timers[k] = setTimeout(() => {
    kvSet('doc:' + k, docs[k]).catch(console.error);
    kvSet('meta:' + k, meta[k] || {}).catch(console.error);
  }, 150);
}

export async function carregar() {
  const chaves = (await kvGet('docs')) || ['p'];
  for (const k of chaves) {
    docs[k] = (await kvGet('doc:' + k)) || docVazio();
    meta[k] = (await kvGet('meta:' + k)) || {};
  }
  if (!docs.p) { docs.p = docVazio(); meta.p = {}; }
  for (const k of Object.keys(docs)) acertarCremes(docs[k]);
  reconferir();
}

/**
 * Compras conferidas por uma versão antiga: confere de novo com a nota já lida, sem outra foto. Uma mudança mais nova,
 * deste ou de outro aparelho, continua valendo (ver [discreto] no put).
 */
function reconferir() {
  discreto = true;
  try {
    for (const c of compras()) if (c.conferencia?.nota?.itens && !(c.conferencia.v >= VERSAO_CONF)) {
      try { gravarCompra(comConferencia(c, c.conferencia)); } catch (e) { console.error(e); } // nota estranha: fica como estava
    }
  } finally { discreto = false; }
}

/**
 * Até a versão 1.2.0, todo "creme de..." de comida ia para Higiene. Acerta os que já estavam guardados, menos os
 * que a pessoa pôs lá. Não conta como mudança (_m): cada aparelho acerta o seu e nada mais novo é coberto.
 */
function acertarCremes(d, pessoal = docs.p) {
  const escolhas = Object.fromEntries(Object.values(pessoal?.c.categorias || {}).map(c => [c.id, c.categoria]));
  const itens = [...Object.values(d.c.itens || {}), ...Object.values(d.c.compras || {}).flatMap(c => c.itens || [])];
  for (const i of itens) if (i.categoria === 'higiene' && /\bcreme\b/.test(i.chave)) i.categoria = categorizar(i.nome, escolhas);
}
async function salvarIndice() { await kvSet('docs', Object.keys(docs)); }

// ---------------------------------------------------------------- Escrita básica
let discreto = false; // grava sem passar na frente do que outro aparelho mudou depois
function put(k, col, rec, { remoto = false } = {}) {
  const d = docs[k];
  rec._m = Math.max(discreto ? 0 : Date.now(), (d.c[col]?.[rec.id]?._m || 0) + 1, (d.del[rec.id] || 0) + 1); // vale mesmo se foi apagado agora há pouco
  (d.c[col] ||= {})[rec.id] = rec;
  sujar(k, remoto);
}
function apagar(k, col, id) {
  const d = docs[k];
  if (d.c[col]) delete d.c[col][id];
  d.del[id] = Date.now();
  sujar(k);
}
function sujar(k, remoto = false) {
  if (!remoto) (meta[k] ||= {}).sujo = true;
  persistir(k);
  avisar({ doc: k, remoto });
}
const col = (k, c) => Object.values(docs[k]?.c?.[c] || {});

// ---------------------------------------------------------------- Para o drive.js
export const chavesDeDocs = () => Object.keys(docs);
export const exportarDoc = (k) => copia(docs[k]);
export const metaDoc = (k) => (meta[k] ||= {});
export function salvarMeta(k, m) { meta[k] = { ...(meta[k] || {}), ...m }; persistir(k); }

/** Junta o que veio do Drive com o que está no aparelho. Devolve o resultado (para enviar se tiver novidade). */
export function juntarRemoto(k, remoto) {
  if (!docs[k]) { docs[k] = docVazio(); meta[k] = {}; salvarIndice(); }
  const local = docs[k];
  const junto = merge(local, remoto);
  acertarCremes(junto, k === 'p' ? junto : docs.p);
  if (temNovidade(junto, local)) { docs[k] = junto; persistir(k); avisar({ doc: k, remoto: true }); }
  return { junto, precisaEnviar: temNovidade(junto, remoto) };
}
export const versaoDadosSuportada = VERSAO;

// ---------------------------------------------------------------- Listas
function onde(listaId) {
  for (const k of Object.keys(docs)) if (docs[k].c.listas?.[listaId]) return k;
  return null;
}

export function listas() {
  const out = [];
  for (const k of Object.keys(docs)) {
    for (const l of col(k, 'listas')) out.push({ ...l, doc: k, compartilhada: k !== 'p' });
  }
  return out.sort((a, b) => (a.ordem ?? a.criado ?? 0) - (b.ordem ?? b.criado ?? 0));
}
export function lista(id) { const k = onde(id); return k ? { ...docs[k].c.listas[id], doc: k, compartilhada: k !== 'p' } : null; }

export function criarLista(nome) {
  const l = { id: uuid(), nome: capitalizar(nome) || 'Lista de compras', criado: Date.now(), por: autor };
  put('p', 'listas', l);
  return l.id;
}
export function renomearLista(id, nome) { const k = onde(id); if (!k) return; put(k, 'listas', { ...docs[k].c.listas[id], nome: capitalizar(nome) }); }

/** Apaga a lista deste aparelho. Lista compartilhada: só deixa de ver (o arquivo continua no Drive). */
export async function apagarLista(id) {
  const k = onde(id);
  if (!k) return;
  if (k === 'p') {
    for (const it of itensDa(id)) apagar('p', 'itens', it.id);
    apagar('p', 'listas', id);
  } else {
    const arquivo = k.slice(2);
    const v = docs.p.c.vinculos?.[arquivo];
    if (v) apagar('p', 'vinculos', arquivo);
    delete docs[k]; delete meta[k];
    await kvDel('doc:' + k); await kvDel('meta:' + k); await salvarIndice();
    avisar({ doc: k });
  }
}

export function itensDa(listaId) {
  const k = onde(listaId);
  return k ? col(k, 'itens').filter(i => i.listaId === listaId) : [];
}

// ---------------------------------------------------------------- Itens
const categoriasUsuario = () => Object.fromEntries(col('p', 'categorias').map(c => [c.id, c.categoria]));

export function categoriaDe(nome) { return categorizar(nome, categoriasUsuario()); }

/** "Dez bananas" quando a lista dizia 1 kg: vale a contagem que foi dita. */
const contada = (ja, n) => ehPeso(ja.unidade) && !n.unidade && n.qtd > 1 && !(ja.preco > 0) && !!pesoMedio(ja.nome);

/** Adiciona itens; se o produto já está na lista, soma a quantidade (ou volta a ficar pendente). */
export function adicionarItens(listaId, novos) {
  const k = onde(listaId);
  if (!k) return [];
  const atuais = itensDa(listaId);
  const feitos = [];
  for (const n of novos) {
    const ch = chaveDe(n.nome);
    if (!ch) continue;
    const ja = atuais.find(i => i.chave === ch);
    if (ja) {
      const rec = ja.pego
        ? { ...ja, ...desfazerPacotes(ja), pego: false, pegoEm: null, qtd: n.qtd || 1, unidade: n.unidade || (ehPeso(ja.unidade) ? null : ja.unidade) || null }
        : { ...ja, ...desfazerPacotes(ja), ...(contada(ja, n) ? { qtd: n.qtd, unidade: null } : somarQtd(ja, n)) };
      if (n.preco) { rec.preco = n.preco; rec.porKg = !!n.porKg; rec.pacote = ehPeso(rec.unidade) && !rec.porKg; }
      for (const c of DA_NOTA) delete rec[c];
      comMedia(rec);
      put(k, 'itens', rec); feitos.push(rec); atuais[atuais.indexOf(ja)] = rec;
    } else {
      const rec = {
        id: uuid(), listaId, nome: capitalizar(n.nome), chave: ch, qtd: n.qtd || 1, unidade: n.unidade || null,
        categoria: categoriaDe(n.nome), preco: n.preco || null, porKg: !!n.porKg, pacote: !!n.preco && !n.porKg && ehPeso(n.unidade), pego: false, pegoEm: null,
        criado: Date.now(), por: autor,
      };
      comMedia(rec);
      put(k, 'itens', rec); feitos.push(rec); atuais.push(rec);
    }
  }
  return feitos;
}

function acharItem(id) {
  for (const k of Object.keys(docs)) { const it = docs[k].c.itens?.[id]; if (it) return [k, it]; }
  return [null, null];
}
export function item(id) { return acharItem(id)[1]; }

/** O que veio da nota: deixa de valer quando a pessoa muda o preço ou a quantidade. */
const DA_NOTA = ['valorNota', 'etiqueta', 'naNota', 'unidades'];
const DO_PRECO = DA_NOTA.filter(x => x !== 'naNota'); // a linha que a pessoa apontou continua sendo esse item

/**
 * Gramas de uma unidade deste produto: a média das últimas vezes em que a pessoa soube quantas pegou e quanto pesou
 * ou, sem isso, a da tabela (media.js). Null: não dá para estimar.
 */
export function pesoDaUnidade(nome) {
  const ch = chaveDe(nome), tabela = pesoMedio(nome);
  const peso = (i) => Math.round(emKg(i.qtd, i.unidade) / i.unidades * 1000);
  const vistos = compras().flatMap(c => c.itens).filter(i => i.chave === ch && i.unidades > 0 && emKg(i.qtd, i.unidade))
    // Muito longe da tabela, a contagem é que estava errada (1 banana de 1 kg).
    .filter(i => (tabela ? peso(i) > tabela * 0.4 && peso(i) < tabela * 2.5 : i.unidades > 1)).slice(0, 3);
  if (!vistos.length) return tabela;
  return Math.round(vistos.reduce((s, i) => s + emKg(i.qtd, i.unidade), 0) / vistos.reduce((s, i) => s + i.unidades, 0) * 1000);
}
/** Guarda no item por kg e sem peso a média usada na estimativa (a compra não muda se a média mudar depois). */
function comMedia(rec) {
  delete rec.pesoUn;
  if (estimado(rec) && (!rec.unidade || rec.unidade === 'un')) { const g = pesoDaUnidade(rec.nome); if (g) rec.pesoUn = g; }
  return rec;
}

/** O item com as mudanças. Preço digitado para um item com peso é o do pedaço inteiro (a não ser que seja por kg). */
function comMudancas(it, patch) {
  const rec = { ...it, ...patch };
  if (patch.nome != null) { rec.nome = capitalizar(patch.nome); rec.chave = chaveDe(patch.nome); }
  const mudou = (ks) => ks.some(k => (rec[k] || null) !== (it[k] || null));
  if (patch.valorNota == null && (patch.pacotes || mudou(['qtd', 'unidade', 'preco', 'porKg']))) {
    // Pesou: guarda quantas unidades eram, e a próxima estimativa fica mais certa.
    const unidades = patch.unidades || (estimado(it) && it.pesoUn && ehPeso(rec.unidade) ? it.qtd : null);
    for (const c of DO_PRECO) delete rec[c];
    if (unidades && ehPeso(rec.unidade)) rec.unidades = unidades;
  }
  comMedia(rec);
  if (patch.pacotes) return rec;
  if (it.pacotes) {
    const mudouPreco = rec.preco !== it.preco || !!rec.porKg !== !!it.porKg;
    if (mudouPreco) rec.pacotes = null;
    else if (rec.qtd !== it.qtd || (rec.unidade || null) !== (it.unidade || null)) return { ...rec, ...desfazerPacotes(it) };
  }
  if (rec.preco !== it.preco || !!rec.porKg !== !!it.porKg || ehPeso(rec.unidade) !== ehPeso(it.unidade)) rec.pacote = !!rec.preco && !rec.porKg && ehPeso(rec.unidade);
  return rec;
}

export function atualizarItem(id, patch) {
  const [k, it] = acharItem(id);
  if (!it) return;
  const rec = comMudancas(it, patch);
  if (patch.categoria && patch.categoria !== it.categoria) {
    // Aprende a categoria escolhida para este produto (vale para as próximas vezes).
    put('p', 'categorias', { id: rec.chave, categoria: patch.categoria });
  }
  put(k, 'itens', rec);
  // Preço ou quantidade corrigidos logo depois de terminar: a compra guardada acompanha.
  const c = rec.pego && compraTerminadaDo(rec);
  if (c && Date.now() - c.fim <= CORRIGIR) gravarCompra(porItem(c, rec));
}

export function removerItem(id) { const [k] = acharItem(id); if (k) apagar(k, 'itens', id); }

/** Põe de volta um item como ele estava (desfazer). */
export function restaurarItem(it) { const k = onde(it.listaId); if (k) put(k, 'itens', { ...it }); }

/** Marca/desmarca como pego. Durante uma compra, guarda o momento (é o que ensina a ordem). */
export function marcar(id, pego = true, extra = {}) {
  const [k, it] = acharItem(id);
  if (!it) return;
  put(k, 'itens', { ...it, ...extra, pego, pegoEm: pego ? Date.now() : null, pegoPor: pego ? autor : null });
  aprenderCompraAtual(it.listaId); // aprende na hora, a cada item marcado
}

export function limparPegos(listaId) { for (const it of itensDa(listaId)) if (it.pego) removerItem(it.id); }
export function desmarcarTudo(listaId) { for (const it of itensDa(listaId)) if (it.pego) marcar(it.id, false); }

// ---------------------------------------------------------------- Mercados e ordem
/** Nomes que a pessoa já usou (listas e compras): ajudam a separar itens falados sem pausa. */
export function produtosConhecidos() {
  const nomes = new Set();
  for (const k of Object.keys(docs)) for (const i of col(k, 'itens')) nomes.add(i.nome);
  for (const c of col('p', 'compras')) for (const i of c.itens) nomes.add(i.nome);
  return nomes;
}

/** Último peso deste produto (na lista ou nas compras): { qtd, unidade } ou null. */
export function ultimoPeso(chave) {
  for (const c of compras()) for (const i of c.itens) if (i.chave === chave && ehPeso(i.unidade)) return { qtd: i.qtd, unidade: i.unidade };
  return null;
}

export const mercados = () => col('p', 'mercados').sort((a, b) => (b.usado || 0) - (a.usado || 0));
export const mercado = (id) => docs.p.c.mercados?.[id] || null;
export function criarMercado(nome) {
  const m = { id: uuid(), nome: capitalizar(nome), criado: Date.now(), usado: Date.now() };
  put('p', 'mercados', m);
  return m.id;
}
export function renomearMercado(id, nome) { const m = mercado(id); if (m) put('p', 'mercados', { ...m, nome: capitalizar(nome) }); }
export function apagarMercado(id) { esquecerLugar(id); apagar('p', 'mercados', id); if (docs.p.c.perfis?.[id]) apagar('p', 'perfis', id); }

export function perfil(mercadoId) {
  const p = mercadoId ? docs.p.c.perfis?.[mercadoId] : null;
  if (p && p.compras > 0) return p;
  // Mercado novo (ou nenhum escolhido): usa o que aprendeu em todos os mercados.
  return perfilGeral(col('p', 'perfis'));
}
export const perfilProprio = (mercadoId) => docs.p.c.perfis?.[mercadoId] || { ...perfilVazio(), id: mercadoId };
export function zerarAprendizado(mercadoId) { if (docs.p.c.perfis?.[mercadoId]) apagar('p', 'perfis', mercadoId); }

/** Itens da lista na ordem do caminho do mercado. */
export function itensOrdenados(listaId, mercadoId) {
  return ordenar(itensDa(listaId), perfil(mercadoId));
}

// ---------------------------------------------------------------- Onde fica cada mercado
// Fica só nos ajustes deste aparelho: não vai para o Drive, para a cópia de segurança nem para
// listas compartilhadas. A posição da pessoa não é guardada, só o lugar do mercado.
export const lugares = () => ajuste('lugares', {});
export const lugarDoMercado = (id) => lugares()[id] || null;
export function guardarLugar(id, pos) { definirAjuste('lugares', { ...lugares(), [id]: lugarDe(pos) }); avisar({ doc: null }); }
export function esquecerLugar(id) {
  if (!lugares()[id]) return;
  const { [id]: _, ...resto } = lugares();
  definirAjuste('lugares', resto); avisar({ doc: null });
}
export function esquecerLugares() { definirAjuste('lugares', {}); avisar({ doc: null }); }

// ---------------------------------------------------------------- Compra (modo mercado)
// Sem mercado escolhido, o caminho é aprendido num perfil à parte, que entra no perfil geral.
const SEM_MERCADO = '_sem_mercado';
const idPerfil = (mercadoId) => mercadoId || SEM_MERCADO;

/*
 * Aprendizado a cada item marcado: ao começar a compra, guarda como o perfil do mercado
 * estava ("base"). A cada marcação, o perfil é refeito a partir da base com a sequência
 * de itens pegos até agora; assim nada conta duas vezes, desmarcar desfaz, e cancelar
 * a compra devolve o perfil como era.
 */
function guardarBase(compraId, mercadoId) {
  const pid = idPerfil(mercadoId);
  put('p', 'aprendendo', { id: compraId, perfilId: pid, base: docs.p.c.perfis?.[pid] || null });
}
function devolverBase(compraId) {
  const a = docs.p.c.aprendendo?.[compraId];
  if (!a) return;
  if (a.base) put('p', 'perfis', a.base); else if (docs.p.c.perfis?.[a.perfilId]) apagar('p', 'perfis', a.perfilId);
  apagar('p', 'aprendendo', compraId);
}
function pegosDaCompra(listaId, c) {
  return itensDa(listaId).filter(i => i.pego && naCompra(i, c)).sort((a, b) => a.pegoEm - b.pegoEm);
}
/** Pego nesta compra. Vale também o marcado até um minuto antes dela, se não for da compra anterior. */
function naCompra(it, c) {
  if (!it.pegoEm || it.pegoEm < c.inicio - 60e3) return false;
  return it.pegoEm >= c.inicio || !compras().some(o => o.id !== c.id && o.listaId === it.listaId && ehDaCompra(it, o));
}
const ehDaCompra = (it, c) => c.itens.some(i => i.id === it.id) && it.pegoEm <= Math.max(c.fim, c.corrigida || 0);
/** A compra terminada em que este item da lista entrou, se não tem outra aberta. */
function compraTerminadaDo(it) {
  if (docs[onde(it.listaId)]?.c.listas[it.listaId]?.compra) return null;
  return compras().find(c => c.listaId === it.listaId && ehDaCompra(it, c)) || null;
}
function aprenderCompraAtual(listaId) {
  const k = onde(listaId); if (!k) return;
  const c = docs[k].c.listas[listaId]?.compra;
  if (!c) return;
  if (!docs.p.c.aprendendo?.[c.id]) guardarBase(c.id, c.mercadoId); // compra começada em outro aparelho
  const a = docs.p.c.aprendendo[c.id];
  const pegos = pegosDaCompra(listaId, c);
  const faltam = itensDa(listaId).filter(i => !i.pego).length;
  const base = a.base || { ...perfilVazio(), id: a.perfilId };
  const p = aprender(base, pegos.map(i => ({ chave: i.chave, categoria: i.categoria })), { total: pegos.length + faltam });
  put('p', 'perfis', { ...p, id: a.perfilId });
}

export function comecarCompra(listaId, mercadoId) {
  const k = onde(listaId); if (!k) return;
  const l = docs[k].c.listas[listaId];
  const id = uuid();
  guardarBase(id, mercadoId);
  put(k, 'listas', { ...l, compra: { id, mercadoId, inicio: Date.now(), por: autor } });
  const m = mercado(mercadoId); if (m) put('p', 'mercados', { ...m, usado: Date.now() });
}
export function trocarMercadoDaCompra(listaId, mercadoId) {
  const k = onde(listaId); if (!k) return;
  const l = docs[k].c.listas[listaId];
  if (l.compra) {
    // O que já foi aprendido vai para o mercado certo.
    devolverBase(l.compra.id);
    guardarBase(l.compra.id, mercadoId);
    put(k, 'listas', { ...l, compra: { ...l.compra, mercadoId } });
    aprenderCompraAtual(listaId);
  } else put(k, 'listas', { ...l, mercadoId });
}
export function cancelarCompra(listaId) {
  const k = onde(listaId); if (!k) return;
  const l = docs[k].c.listas[listaId];
  if (l.compra) devolverBase(l.compra.id);
  put(k, 'listas', { ...l, compra: null });
}

/** No histórico, o que é vendido a peso fica por kg, para comparar compras de pesos diferentes. */
function precoParaHistorico(i) {
  const kg = emKg(i.qtd, i.unidade);
  // un: a pessoa disse que custa por unidade uma coisa que costuma ser por kg (limão, abacate).
  if (i.porKg || !precoDoPacote(i)) return { preco: i.preco, porKg: !!i.porKg, ...(!i.porKg && !i.pacotes && pesoMedio(i.nome) ? { un: true } : {}) };
  if (kg && vendidoAPeso(i.nome)) return { preco: precoPorKg(i), porKg: true };
  if (kg) return { preco: i.preco, porKg: false, kg };
  return { preco: i.pacotes ? desfazerPacotes(i).preco : i.preco, porKg: false };
}

/**
 * Termina a compra: guarda preços e a compra no histórico. A ordem já foi aprendida
 * item a item; os itens pegos continuam na lista. Devolve o id da compra.
 */
export function finalizarCompra(listaId) {
  const k = onde(listaId); if (!k) return null;
  const l = docs[k].c.listas[listaId];
  const c = l.compra || { id: uuid(), mercadoId: l.mercadoId || null, inicio: Date.now() };
  const pegos = pegosDaCompra(listaId, c);
  if (l.compra) { aprenderCompraAtual(listaId); apagar('p', 'aprendendo', c.id); }
  const itens = pegos.map(itemDaCompra);
  const compra = {
    id: c.id, listaId, listaNome: l.nome, mercadoId: c.mercadoId || null, inicio: c.inicio, fim: Date.now(), total: totalDe(itens), itens,
    conferencia: null,
  };
  gravarCompra(compra);
  put(k, 'listas', { ...l, compra: null, mercadoId: c.mercadoId || l.mercadoId || null });
  return compra.id;
}

export const compras = () => col('p', 'compras').sort((a, b) => b.fim - a.fim);
export const compra = (id) => docs.p.c.compras?.[id] || null;

/** Grava a compra e os preços dela no histórico, no lugar dos que ela já tinha. Com nota, troca as estimativas pelo peso dela. */
function gravarCompra(c0) {
  const c = comNota(c0);
  if (c !== c0) for (const i of c.itens) if (!c0.itens.includes(i)) refletirNaLista(c, i);
  put('p', 'compras', { ...c });
  const velhos = Object.fromEntries(precosDaCompra(c).map(p => [p.id, p]));
  for (const i of c.itens) if (i.preco > 0) {
    const id = `${c.id}:${i.id}`;
    const novo = { id, compraId: c.id, chave: i.chave, nome: i.nome, mercadoId: c.mercadoId || null, data: c.fim, ...precoParaHistorico(i) };
    const { _m, ...velho } = velhos[id] || {};
    if (JSON.stringify(velho) !== JSON.stringify(novo)) put('p', 'precos', novo);
    delete velhos[id];
  }
  for (const id of Object.keys(velhos)) apagar('p', 'precos', id);
}
/** O item da lista acompanha o da compra terminada, se ainda é o mesmo. */
function refletirNaLista(c, i) {
  const [k, naLista] = acharItem(i.id);
  if (!naLista?.pego || naLista.listaId !== c.listaId || docs[k].c.listas[c.listaId]?.compra || !ehDaCompra(naLista, c)) return;
  const rec = { ...naLista, pacotes: null };
  for (const x of [...DA_NOTA, 'pesoUn']) delete rec[x];
  for (const x of ['qtd', 'unidade', 'preco', 'porKg', 'pacote', 'pacotes', 'pesoUn', ...DA_NOTA]) if (i[x] !== undefined) rec[x] = i[x];
  put(k, 'itens', rec);
}
/** Até a 1.1.0 o preço não dizia de qual compra era, mas tinha exatamente a hora do fim dela. */
const precosDaCompra = (c) => col('p', 'precos').filter(p => (p.compraId ? p.compraId === c.id : p.data === c.fim));

/** Marcar este item agora corrige qual compra terminada? null: nenhuma, começa outra. */
export function compraParaCorrigir(listaId, itemId, mercadoId) {
  const it = item(itemId);
  if (!it || lista(listaId)?.compra) return null;
  return paraCorrigir(compras().find(c => c.listaId === listaId), it, mercadoId);
}
/** Marca o item e põe na compra já terminada. Devolve como desfazer na compra. */
export function marcarNaCompra(compraId, itemId) {
  const antes = copia(compra(compraId));
  marcar(itemId, true);
  gravarCompra({ ...porItem(compra(compraId), item(itemId)), corrigida: Date.now() });
  return () => { if (compra(compraId)) gravarCompra(antes); };
}
/** Começa uma compra com um item que foi marcado agora há pouco. */
export function comecarCompraCom(listaId, itemId, mercadoId) {
  comecarCompra(listaId, mercadoId);
  if (item(itemId)?.pego) marcar(itemId, true);
}

/** Corrige um item de uma compra do histórico (e o da lista, se ainda é o mesmo). */
export function atualizarItemDaCompra(compraId, itemId, patch) {
  const c = compra(compraId), it = c?.itens.find(i => i.id === itemId);
  if (!it) return;
  const novo = comMudancas(it, patch);
  gravarCompra(comItens(c, c.itens.map(i => (i === it ? itemDaCompra(novo) : i))));
  refletirNaLista(compra(compraId), itemDaCompra(compra(compraId).itens.find(i => i.id === itemId)));
}
/** A pessoa apontou a linha da nota que é este item estimado. */
export function ligarNaNota(compraId, itemId, descricao) {
  const c = compra(compraId); if (!c) return;
  gravarCompra(comItens(c, c.itens.map(i => (i.id !== itemId ? i : { ...i, naNota: descricao, naoSao: (i.naoSao || []).filter(d => d !== descricao) }))));
}
/** A pessoa disse que esta linha da nota não é o item. */
export function desligarDaNota(compraId, itemId, descricao) {
  const c = compra(compraId); if (!c) return;
  gravarCompra(comItens(c, c.itens.map(i => (i.id !== itemId ? i : { ...i, naNota: null, naoSao: [...(i.naoSao || []), descricao] }))));
}
/** O preço certo de uma linha que a foto deixou em dúvida. */
export function corrigirNota(compraId, n, unit) {
  const c = compra(compraId); if (!c?.conferencia?.nota?.itens[n]) return;
  gravarCompra(comItens({ ...c, conferencia: { ...c.conferencia, nota: corrigirLinha(c.conferencia.nota, n, { unit }) } }, c.itens));
}
export function tirarDaCompra(compraId, itemId) {
  const c = compra(compraId); if (!c) return;
  gravarCompra(comItens(c, c.itens.filter(i => i.id !== itemId)));
}

/** Junta duas compras que eram uma só; fica o id da primeira. Devolve como desfazer. */
export function juntarCompras(id, outroId) {
  const a = copia(compra(id)), b = copia(compra(outroId));
  if (!a || !b || id === outroId) return null;
  const precos = [...precosDaCompra(a), ...precosDaCompra(b)].map(copia);
  for (const p of precosDaCompra(b)) apagar('p', 'precos', p.id);
  for (const p of precosDaCompra(a)) apagar('p', 'precos', p.id);
  apagar('p', 'compras', outroId);
  gravarCompra(juntar(a, b));
  return () => {
    for (const p of precosDaCompra(compra(id) || a)) apagar('p', 'precos', p.id);
    put('p', 'compras', a); put('p', 'compras', b);
    for (const p of precos) put('p', 'precos', p);
  };
}
/** A pessoa disse que são duas compras: não sugere mais juntar. */
export function separarCompras(id, outroId) {
  const c = compra(id); if (c) put('p', 'compras', { ...c, separadas: [...(c.separadas || []), outroId] });
}

export function salvarConferencia(compraId, conferencia) {
  const c = compra(compraId); if (!c) return;
  gravarCompra(comConferencia(c, conferencia));
}
export function apagarCompra(id) { apagar('p', 'compras', id); }

// ---------------------------------------------------------------- Preços
export function historicoPrecos(chave) {
  return col('p', 'precos').filter(p => p.chave === chave).sort((a, b) => a.data - b.data);
}
export function ultimoPreco(chave, mercadoId = null) {
  const h = historicoPrecos(chave);
  const doMercado = mercadoId ? h.filter(p => p.mercadoId === mercadoId) : [];
  return (doMercado.at(-1) || h.at(-1)) || null;
}
/**
 * Quantos % o preço deste item pego mudou desde a compra anterior (0: igual, sem preço ou sem compra antes).
 * Se ele é de uma compra já terminada, o preço dela está no histórico e não conta como o anterior.
 */
export function variacaoPreco(it, mercadoId = null) {
  if (!it.pego || !(it.preco > 0) || (it.unidade === 'ml' && !it.pacotes)) return 0;
  const dela = compras().find(c => c.listaId === it.listaId && ehDaCompra(it, c));
  const proprios = new Set(dela ? precosDaCompra(dela).map(p => p.id) : []);
  const ate = dela ? dela.fim : it.pegoEm || Infinity, m = dela ? dela.mercadoId : mercadoId;
  const h = historicoPrecos(it.chave).filter(p => p.data < ate && !proprios.has(p.id));
  return variacao(precoParaHistorico(it), (m && h.filter(p => p.mercadoId === m).at(-1)) || h.at(-1));
}

/** Produtos com preço registrado, com o último preço e a variação. */
export function produtosComPreco() {
  const porChave = {};
  for (const p of col('p', 'precos')) (porChave[p.chave] ||= []).push(p);
  return Object.entries(porChave).map(([chave, ps]) => {
    ps.sort((a, b) => a.data - b.data);
    const ult = ps.at(-1), ant = ps.length > 1 ? ps.at(-2) : null;
    return { chave, nome: ult.nome, ultimo: ult, anterior: ant, min: Math.min(...ps.map(x => x.preco)), max: Math.max(...ps.map(x => x.preco)), n: ps.length };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Valor previsto do item: o da etiqueta, ou pelo último preço pago (no mesmo mercado, se tiver). */
export const valorPrevisto = (it, mercadoId) => preverValor(it, it.preco > 0 ? null : ultimoPreco(it.chave, mercadoId), it.qtd > 1 ? pesoDaUnidade(it.nome) : null);
/** Previsto: o que falta pegar e o que já está nesta compra. O comprado em outra semana fica de fora. */
export function totais(listaId, mercadoId) {
  let previsto = 0, carrinho = 0, semPreco = 0, aprox = 0, estimados = 0;
  const c = docs[onde(listaId)]?.c.listas[listaId]?.compra;
  for (const it of itensDa(listaId)) {
    const v = valorPrevisto(it, mercadoId) || 0;
    if (!it.pego || (c && naCompra(it, c))) { if (!v) semPreco++; previsto += v; }
    if (it.pego && (!c || naCompra(it, c))) { carrinho += it.preco > 0 ? v : 0; if (estimado(it)) { aprox += v; estimados++; } }
  }
  return { previsto: Math.round(previsto * 100) / 100, carrinho: Math.round(carrinho * 100) / 100, semPreco, estimado: Math.round(aprox * 100) / 100, estimados };
}

/** Já está no carrinho desta compra? Item pego em outra semana continua na lista, mas não conta. */
export function noCarrinho(it) {
  const c = docs[onde(it.listaId)]?.c.listas[it.listaId]?.compra;
  return !!(c && it.pego && naCompra(it, c));
}

const DIA = 86400e3;
/**
 * Sugestões: produtos comprados antes que não estão na lista, do mais "atrasado" para o menos.
 * Só entra o que já passou da metade do intervalo de costume (comprado hoje não é sugerido hoje).
 */
export function sugestoes(listaId, limite = 8) {
  const naLista = new Set(itensDa(listaId).filter(i => !i.pego).map(i => i.chave));
  const datas = {};
  for (const c of compras()) for (const i of c.itens) (datas[i.chave] ||= { nome: i.nome, datas: [] }).datas.push(c.fim);
  const agora = Date.now();
  return Object.entries(datas)
    .filter(([ch]) => !naLista.has(ch))
    .map(([ch, v]) => {
      const ds = v.datas.sort((a, b) => a - b);
      const intervalo = ds.length > 1 ? (ds.at(-1) - ds[0]) / (ds.length - 1) : 14 * DIA;
      return { chave: ch, nome: v.nome, dias: Math.round((agora - ds.at(-1)) / DIA), atraso: (agora - ds.at(-1)) / Math.max(intervalo, 4 * DIA), vezes: ds.length };
    })
    .filter(s => s.atraso >= 0.5)
    .sort((a, b) => b.atraso - a.atraso)
    .slice(0, limite);
}

// ---------------------------------------------------------------- Listas compartilhadas (arquivos no Drive)
export const vinculos = () => col('p', 'vinculos');

/** Leva uma lista pessoal para um documento próprio (que vira arquivo no Drive). */
export async function moverParaArquivo(listaId, arquivo) {
  const k = 'f:' + arquivo;
  const l = docs.p.c.listas[listaId];
  const doc = docVazio();
  doc.c.listas = { [listaId]: { ...l, arquivo } };
  doc.c.itens = {};
  for (const it of itensDa(listaId)) doc.c.itens[it.id] = it;
  docs[k] = doc; meta[k] = { sujo: true };
  for (const it of Object.values(doc.c.itens)) apagar('p', 'itens', it.id);
  apagar('p', 'listas', listaId);
  put('p', 'vinculos', { id: arquivo, listaId, nome: l.nome, dono: true });
  await salvarIndice(); persistir(k);
  avisar({ doc: k });
  return doc;
}

/** Liga este aparelho a uma lista compartilhada (documento baixado do Drive). */
export async function vincular(arquivo, remoto, versao) {
  const k = 'f:' + arquivo;
  docs[k] = merge(docs[k] || docVazio(), remoto);
  meta[k] = { ...(meta[k] || {}), versao, sujo: false };
  const l = Object.values(docs[k].c.listas || {})[0];
  if (!docs.p.c.vinculos?.[arquivo]) put('p', 'vinculos', { id: arquivo, listaId: l?.id || null, nome: l?.nome || 'Lista', dono: false });
  await salvarIndice(); persistir(k);
  avisar({ doc: k, remoto: true });
  return l?.id || null;
}

/** Copia uma lista recebida por link (sem Drive) para uma lista nova deste aparelho. */
export function importarLista({ nome, itens }) {
  const id = criarLista(nome);
  adicionarItens(id, itens.filter(i => !i.pego).map(i => ({ nome: i.nome, qtd: i.qtd, unidade: i.unidade })));
  return id;
}

// ---------------------------------------------------------------- Ajustes deste aparelho
let ajustes = {};
export async function carregarAjustes() { ajustes = (await kvGet('ajustes')) || {}; return ajustes; }
export const ajuste = (k, padrao = null) => (k in ajustes ? ajustes[k] : padrao);
export function definirAjuste(k, v) { ajustes[k] = v; kvSet('ajustes', ajustes); }

/** Cópia completa (para baixar como arquivo). */
export function exportarTudo() { return { app: 'zupi', v: VERSAO, em: new Date().toISOString(), docs: copia(docs) }; }
export async function importarTudo(pacote) {
  if (pacote?.app !== 'zupi' || !pacote.docs) throw new Error('Esse arquivo não é um backup do Zupi.');
  for (const [k, d] of Object.entries(pacote.docs)) {
    docs[k] = merge(docs[k] || docVazio(), d);
    meta[k] = { ...(meta[k] || {}), sujo: true };
    persistir(k);
  }
  await salvarIndice();
  avisar({ doc: '*' });
}
