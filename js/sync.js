// Juntar dados de dois aparelhos (ou duas pessoas) sem perder nada, e o link de compartilhar.
// Módulo puro, testado em tests/sync.test.js.
//
// Formato: { v, c: { colecao: { id: registro } }, del: { id: quando } }.
// Cada registro tem _m (quando mudou, em ms). Ao juntar, vence o registro mais novo.
// Apagar grava uma "lápide" em del: o registro some se a lápide for mais nova que ele.

export const VERSAO = 1;

export const docVazio = () => ({ v: VERSAO, c: {}, del: {} });

export function merge(a, b) {
  const out = { v: Math.max(a?.v || VERSAO, b?.v || VERSAO), c: {}, del: { ...(a?.del || {}) } };
  for (const [id, t] of Object.entries(b?.del || {})) out.del[id] = Math.max(out.del[id] || 0, t);
  const cols = new Set([...Object.keys(a?.c || {}), ...Object.keys(b?.c || {})]);
  for (const col of cols) {
    const ra = a?.c?.[col] || {}, rb = b?.c?.[col] || {};
    const res = {};
    for (const id of new Set([...Object.keys(ra), ...Object.keys(rb)])) {
      const x = ra[id], y = rb[id];
      const r = !x ? y : !y ? x : ((y._m || 0) > (x._m || 0) ? y : x);
      if (out.del[id] != null && out.del[id] >= (r._m || 0)) continue;
      res[id] = r;
    }
    out.c[col] = res;
  }
  // Lápides com mais de 60 dias já chegaram em todo mundo.
  const limite = Date.now() - 60 * 86400e3;
  for (const [id, t] of Object.entries(out.del)) if (t < limite) delete out.del[id];
  return out;
}

/** [junto] tem algo que [base] não tem (para saber se precisa salvar/enviar)? */
export function temNovidade(junto, base) {
  for (const [col, regs] of Object.entries(junto?.c || {})) {
    const rb = base?.c?.[col] || {};
    for (const [id, r] of Object.entries(regs)) if (!rb[id] || (rb[id]._m || 0) < (r._m || 0)) return true;
    for (const id of Object.keys(rb)) if (!regs[id]) return true;
  }
  for (const col of Object.keys(base?.c || {})) if (!junto?.c?.[col] && Object.keys(base.c[col]).length) return true;
  return false;
}

// ---------------------------------------------------------------- Link de compartilhar
// O link leva a lista inteira (nome e itens) dentro dele, para abrir na hora no celular de
// quem recebe, mesmo antes de entrar com o Google. O id do arquivo no Drive (quando a lista
// está sincronizada) permite editar junto, em tempo real.

const b64url = {
  enc(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(s) {
    const t = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(t + '==='.slice((t.length + 3) % 4));
    return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  },
};

/** Monta o caminho "#/l/<arquivo>/<lista>" que vai no link. */
export function codificarLista({ nome, itens, arquivo = null }) {
  const enxuto = (a) => { while (a.length > 2 && (a.at(-1) === '' || a.at(-1) === 0)) a.pop(); return a; };
  const pacote = { n: nome, i: (itens || []).map(x => enxuto([x.nome, x.qtd ?? 1, x.unidade || '', x.pego ? 1 : 0, x.categoria || ''])) };
  return `#/l/${arquivo || '-'}/${b64url.enc(JSON.stringify(pacote))}`;
}

/** Lê o que vem depois de "#/l/". Devolve { arquivo, nome, itens } ou null. */
export function decodificarLista(hash) {
  const m = String(hash ?? '').match(/#?\/?l\/([\w-]+)\/([\w-]+)/);
  if (!m) return null;
  try {
    const p = JSON.parse(b64url.dec(m[2]));
    return {
      arquivo: m[1] === '-' ? null : m[1],
      nome: String(p.n || 'Lista'),
      itens: (p.i || []).map(a => ({ nome: String(a[0]), qtd: Number(a[1]) || 1, unidade: a[2] || null, pego: !!a[3], categoria: a[4] || null })),
    };
  } catch (_) { return null; }
}
