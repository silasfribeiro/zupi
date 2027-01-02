// Login com a conta Google e sincronização pelo Google Drive de cada pessoa. Não existe
// servidor nem banco online do Zupi.
//
// Permissão pedida: drive.file: o Zupi só enxerga os arquivos que ele mesmo criou ou que a
// pessoa escolheu na janela do Google. O resto do Drive fica invisível para o app.
//
// Arquivos (pasta "Zupi" no Drive):
//   zupi-dados.json       → listas pessoais, mercados, ordem aprendida, histórico, preços
//   Zupi · <lista>.json   → cada lista compartilhada (quem recebe o link edita o mesmo arquivo)
//   Zupi · backups/       → uma cópia por mês
//
// Tempo real: com uma lista compartilhada aberta na tela, o app confere o arquivo a cada
// 3 segundos (só a "versão", que é leve) e envia as mudanças menos de 1 segundo depois.
import * as D from './dados.js';

const cfgApp = window.APP_CONFIG || {};
const CLIENT_ID = cfgApp.GOOGLE_CLIENT_ID || '';
const API_KEY = cfgApp.GOOGLE_API_KEY || '';
const APP_ID = cfgApp.GOOGLE_APP_ID || '';
const ESCOPOS = 'https://www.googleapis.com/auth/drive.file openid email profile';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const NOME_DADOS = 'zupi-dados.json';

export const googleConfigurado = () => CLIENT_ID.endsWith('.apps.googleusercontent.com');

// ---------------------------------------------------------------- Status
let status = { fase: 'local', msg: '' }; // local | ok | sincronizando | entrar | erro | offline
const ouvintes = new Set();
export const statusSync = () => status;
export function aoMudarStatus(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
function setStatus(fase, msg = '') {
  if (status.fase === fase && status.msg === msg) return;
  status = { fase, msg, quando: Date.now() };
  for (const fn of ouvintes) try { fn(status); } catch (_) {}
}

let cfg = null; // { pastaId, dadosId, email, nome, ultimoBackup, pastaBackupId }
export const conectado = () => !!cfg?.dadosId;
export const contaGoogle = () => ({ email: emailGoogle(), nome: nomeCompleto() });

// ---------------------------------------------------------------- Login (redirecionamento: funciona no iPhone e no app Android)
const TOKEN_KEY = 'zupi_google_token';
function lerToken() { try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch (_) { return null; } }
export function tokenValido() { const t = lerToken(); return !!(t && t.exp > Date.now() + 60_000); }
const token = () => lerToken()?.t;
export const emailGoogle = () => lerToken()?.email || cfg?.email || '';
const nomeCompleto = () => lerToken()?.nome || cfg?.nome || '';
export function primeiroNome() {
  const n = nomeCompleto();
  if (n) return n.split(' ')[0];
  const e = emailGoogle();
  return e ? e.split('@')[0] : '';
}

/** Chame ao abrir o app: se voltou do Google com o acesso, guarda e devolve para onde estava. */
export async function tratarRetornoDoGoogle() {
  const h = location.hash;
  if (!/access_token=|error=/.test(h)) return null;
  const p = new URLSearchParams(h.replace(/^#/, ''));
  let st = {};
  try { st = JSON.parse(decodeURIComponent(escape(atob(p.get('state') || '')))); } catch (_) {}
  const volta = st.volta || '#/';
  history.replaceState(null, '', location.pathname + location.search + volta);
  if (p.get('error')) {
    if (st.silencioso) { localStorage.setItem('zupi_renovar_falhou', String(Date.now())); return { volta, silencioso: true }; }
    return { erro: p.get('error'), volta };
  }
  localStorage.removeItem('zupi_renovar_falhou');
  const t = { t: p.get('access_token'), exp: Date.now() + (Number(p.get('expires_in')) || 3600) * 1000 };
  localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
  try {
    const u = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + t.t } })).json();
    t.email = u.email; t.nome = u.name;
    localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
  } catch (_) {}
  D.definirAutor(primeiroNome());
  return { ok: true, volta, acao: st.acao || null };
}

/** Vai para a tela do Google e volta para [volta]. [acao] é lembrada para depois (ex.: "conectar"). */
export function entrarComGoogle({ volta = location.hash || '#/', acao = null, escolherConta = false, silencioso = false } = {}) {
  const q = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: location.origin + location.pathname,
    response_type: 'token',
    scope: ESCOPOS,
    include_granted_scopes: 'true',
    state: btoa(unescape(encodeURIComponent(JSON.stringify({ volta, acao, silencioso })))),
  });
  const email = emailGoogle();
  if (email && !escolherConta) q.set('login_hint', email);
  if (escolherConta) q.set('prompt', 'select_account');
  else if (silencioso) q.set('prompt', 'none');
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
}

/** O acesso vale 1 hora. Ao abrir ou voltar para o app, renova sozinho (sem mostrar nada) se puder. */
export function renovarAcessoSeVenceu() {
  if (!conectado() || tokenValido() || !navigator.onLine || !lerToken()) return false;
  const agora = Date.now();
  if (agora - Number(localStorage.getItem('zupi_renovar_falhou') || 0) < 6 * 3600e3) return false;
  if (agora - Number(sessionStorage.getItem('zupi_renovar_tentou') || 0) < 2 * 60e3) return false;
  if (document.querySelector('.modal-bg, .ouvindo') || document.activeElement?.matches('input, textarea')) return false; // não interrompe quem está escrevendo
  sessionStorage.setItem('zupi_renovar_tentou', String(agora));
  entrarComGoogle({ volta: location.hash || '#/', silencioso: true });
  return true;
}

export async function sair() {
  const t = token();
  localStorage.removeItem(TOKEN_KEY);
  if (t) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST' }).catch(() => {});
  cfg = null; await D.kvSet('drive', null);
  setStatus('local');
}

// ---------------------------------------------------------------- Drive (REST)
export class SemLogin extends Error {}
async function api(url, opts = {}) {
  if (!tokenValido()) throw new SemLogin('Entre com a conta Google para sincronizar.');
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token(), ...(opts.headers || {}) } });
  if (r.status === 401) { localStorage.removeItem(TOKEN_KEY); throw new SemLogin('O acesso ao Google expirou. Toque para entrar de novo.'); }
  if (!r.ok) {
    let det = ''; try { det = (await r.json()).error?.message || ''; } catch (_) {}
    const e = new Error(`Google Drive respondeu ${r.status}${det ? ': ' + det : ''}`); e.status = r.status; throw e;
  }
  return r;
}
const meta = async (id, campos = 'id,name,version') => (await api(`${API}/files/${id}?fields=${campos}`)).json();
const baixar = async (id) => (await api(`${API}/files/${id}?alt=media`)).json();
async function enviar(id, conteudo) {
  const r = await api(`${UPLOAD}/files/${id}?uploadType=media&fields=version`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(conteudo),
  });
  return (await r.json()).version;
}
async function criarArquivo(nome, conteudo, pai) {
  const f = 'zupi' + Math.random().toString(36).slice(2);
  const md = { name: nome, mimeType: 'application/json', ...(pai ? { parents: [pai] } : {}) };
  const corpo = `--${f}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(md)}\r\n` +
    `--${f}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(conteudo)}\r\n--${f}--`;
  const r = await api(`${UPLOAD}/files?uploadType=multipart&fields=id,version`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${f}` }, body: corpo,
  });
  return r.json();
}
async function criarPasta(nome, pai) {
  const r = await api(`${API}/files?fields=id`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nome, mimeType: 'application/vnd.google-apps.folder', ...(pai ? { parents: [pai] } : {}) }),
  });
  return (await r.json()).id;
}
async function procurar(nome) {
  const q = encodeURIComponent(`name = '${nome.replace(/'/g, "\\'")}' and trashed = false`);
  const r = await (await api(`${API}/files?q=${q}&fields=files(id,name,version)&orderBy=modifiedTime desc`)).json();
  return r.files || [];
}

// ---------------------------------------------------------------- Ligar a conta
/**
 * Liga o Zupi ao Drive desta conta: se já existe zupi-dados.json (outro celular), junta com o
 * que está aqui; senão, cria. Nada se perde: os dados dos dois lados são somados.
 */
export async function conectar() {
  setStatus('sincronizando', 'Ligando ao Google Drive…');
  const [achado] = await procurar(NOME_DADOS);
  let pastaId = null, dadosId, versao;
  if (achado) {
    dadosId = achado.id; versao = null; // força baixar e juntar
  } else {
    pastaId = await criarPasta('Zupi');
    const f = await criarArquivo(NOME_DADOS, D.exportarDoc('p'), pastaId);
    dadosId = f.id; versao = f.version;
  }
  cfg = { pastaId, dadosId, email: emailGoogle(), nome: nomeCompleto() };
  D.salvarMeta('p', { versao, sujo: !achado ? false : true });
  await D.kvSet('drive', cfg);
  await sincronizarDoc('p', dadosId);
  // Listas compartilhadas guardadas nos dados pessoais (de outro celular desta conta)
  for (const v of D.vinculos()) if (!D.chavesDeDocs().includes('f:' + v.id)) await abrirListaCompartilhada(v.id).catch(() => {});
  iniciar();
  setStatus('ok');
}

// ---------------------------------------------------------------- Sincronizar
const rodando = {};
async function sincronizarDoc(k, arquivo) {
  if (rodando[k]) return rodando[k];
  rodando[k] = (async () => {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const m = await meta(arquivo, 'version');
      const md = D.metaDoc(k);
      let precisaEnviar = !!md.sujo;
      if (String(m.version) !== String(md.versao)) {
        const remoto = await baixar(arquivo);
        if ((remoto?.v || 1) > D.versaoDadosSuportada) throw new Error('Existe uma versão nova do Zupi. Feche e abra o app para atualizar.');
        const r = D.juntarRemoto(k, remoto);
        precisaEnviar = r.precisaEnviar;
        D.salvarMeta(k, { versao: m.version });
      }
      if (precisaEnviar) {
        const m2 = await meta(arquivo, 'version');
        if (String(m2.version) !== String(D.metaDoc(k).versao)) continue; // alguém mudou enquanto juntava: junta de novo
        D.salvarMeta(k, { sujo: false });
        const v = await enviar(arquivo, D.exportarDoc(k));
        D.salvarMeta(k, { versao: v });
      }
      break;
    }
  })().finally(() => { rodando[k] = null; });
  return rodando[k];
}

const arquivoDe = (k) => (k === 'p' ? cfg?.dadosId : k.slice(2));

export async function sincronizar(apenas = null) {
  if (!conectado()) return;
  if (!navigator.onLine) { setStatus('offline', 'Sem internet. Tudo fica salvo no celular.'); return; }
  if (!tokenValido()) {
    if (document.visibilityState === 'visible' && renovarAcessoSeVenceu()) return;
    setStatus('entrar', 'Toque para sincronizar'); return;
  }
  const chaves = apenas ? [apenas] : D.chavesDeDocs();
  if (!apenas) setStatus('sincronizando');
  try {
    for (const k of chaves) {
      try { await sincronizarDoc(k, arquivoDe(k)); }
      catch (e) {
        if (e instanceof SemLogin) throw e;
        if (k !== 'p' && (e.status === 404 || e.status === 403)) { marcarSemAcesso(k, e); continue; }
        throw e;
      }
    }
    if (!apenas) { await backupMensal(); }
    setStatus('ok');
  } catch (e) {
    console.error(e);
    if (e instanceof SemLogin) setStatus('entrar', e.message);
    else if (!navigator.onLine) setStatus('offline', 'Sem internet. Tudo fica salvo no celular.');
    else setStatus('erro', e.message);
  }
}
const semAcesso = new Set();
function marcarSemAcesso(k) { semAcesso.add(k); }
export const listaSemAcesso = (arquivo) => semAcesso.has('f:' + arquivo);

async function backupMensal() {
  const mes = new Date().toISOString().slice(0, 7);
  if (cfg.ultimoBackup === mes) return;
  if (!cfg.pastaBackupId) cfg.pastaBackupId = await criarPasta('Zupi · backups', cfg.pastaId || undefined);
  await criarArquivo(`Zupi backup ${mes}.json`, D.exportarTudo(), cfg.pastaBackupId);
  cfg.ultimoBackup = mes;
  await D.kvSet('drive', cfg);
}

// ---------------------------------------------------------------- Agenda (tempo real)
let listaNaTela = null;           // id do arquivo da lista compartilhada aberta agora
export function listaAberta(arquivo) { listaNaTela = arquivo || null; if (arquivo) agendarDoc('f:' + arquivo, 200); }

const timers = {};
function agendarDoc(k, ms) {
  if (!conectado()) return;
  clearTimeout(timers[k]);
  timers[k] = setTimeout(() => sincronizar(k), ms);
}

let iniciado = false;
export async function iniciar() {
  if (!cfg) cfg = (await D.kvGet('drive')) || null;
  D.definirAutor(primeiroNome() || null);
  if (iniciado || !cfg) { if (cfg && !tokenValido()) setStatus('entrar', 'Toque para sincronizar'); return; }
  iniciado = true;
  D.aoMudar(({ doc, remoto }) => {
    if (remoto || !doc || doc === '*') return;
    agendarDoc(doc, doc === 'p' ? 4000 : 700); // lista compartilhada: envia logo
  });
  // Lista compartilhada aberta: confere a cada 3 s. O resto: a cada 2 min.
  setInterval(() => {
    if (document.visibilityState !== 'visible' || !listaNaTela || !tokenValido() || !navigator.onLine) return;
    sincronizar('f:' + listaNaTela).catch(() => {});
  }, 3000);
  setInterval(() => { if (document.visibilityState === 'visible') sincronizar().catch(() => {}); }, 2 * 60e3);
  let escondidoEm = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { escondidoEm = Date.now(); return; }
    if (escondidoEm && Date.now() - escondidoEm > 3 * 60e3 && renovarAcessoSeVenceu()) return;
    sincronizar().catch(() => {});
  });
  window.addEventListener('online', () => sincronizar().catch(() => {}));
  setStatus(tokenValido() ? 'ok' : 'entrar', tokenValido() ? '' : 'Toque para sincronizar');
  sincronizar().catch(() => {});
}

// ---------------------------------------------------------------- Compartilhar lista
/**
 * Transforma a lista em compartilhada: cria um arquivo só dela no Drive e libera edição para
 * quem tiver o link. Devolve o id do arquivo. A lista sai dos dados pessoais e passa a morar
 * nesse arquivo (este celular continua vendo e editando igual).
 */
export async function compartilharLista(listaId) {
  const l = D.lista(listaId);
  if (!l) throw new Error('Lista não encontrada.');
  if (l.compartilhada) return l.doc.slice(2);
  if (!cfg.pastaId) {
    const [p] = await procurar('Zupi');
    cfg.pastaId = p?.id || await criarPasta('Zupi');
    await D.kvSet('drive', cfg);
  }
  const f = await criarArquivo(`Zupi · ${l.nome}.json`, { v: 1, c: {}, del: {} }, cfg.pastaId);
  await api(`${API}/files/${f.id}/permissions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'anyone', role: 'writer', allowFileDiscovery: false }),
  });
  await D.moverParaArquivo(listaId, f.id);
  D.salvarMeta('f:' + f.id, { versao: f.version, sujo: true });
  await sincronizar('f:' + f.id);
  agendarDoc('p', 500);
  return f.id;
}

/** Para de compartilhar: tira o acesso de quem tem o link (a lista continua aqui). */
export async function pararDeCompartilhar(arquivo) {
  const r = await (await api(`${API}/files/${arquivo}/permissions?fields=permissions(id,type,role,emailAddress)`)).json();
  for (const p of r.permissions || []) if (p.role !== 'owner') {
    await api(`${API}/files/${arquivo}/permissions/${p.id}`, { method: 'DELETE' }).catch(() => {});
  }
}

/** Quem tem acesso ao arquivo (para mostrar "compartilhada com Ana"). */
export async function pessoasDaLista(arquivo) {
  try {
    const r = await (await api(`${API}/files/${arquivo}?fields=owners(displayName,emailAddress),lastModifyingUser(displayName)`)).json();
    return r;
  } catch (_) { return null; }
}

/** Abre (e liga a este celular) uma lista compartilhada pelo id do arquivo. */
export async function abrirListaCompartilhada(arquivo) {
  const m = await meta(arquivo, 'id,version');
  const remoto = await baixar(arquivo);
  const listaId = await D.vincular(arquivo, remoto, m.version);
  semAcesso.delete('f:' + arquivo);
  return listaId;
}

export async function temAcesso(arquivo) {
  try { await meta(arquivo, 'id'); return true; } catch (e) { if (e instanceof SemLogin) throw e; return false; }
}

function carregarScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = () => rej(new Error('Não consegui carregar o Google. Confira a internet.'));
    document.head.appendChild(s);
  });
}

/**
 * Com a permissão drive.file, quem recebe precisa "abrir" o arquivo uma vez pela janela do
 * Google. A janela já mostra só o arquivo da lista: é tocar nele e em "Selecionar".
 */
export async function escolherArquivo(arquivo) {
  await carregarScript('https://apis.google.com/js/api.js');
  await new Promise((res) => window.gapi.load('picker', res));
  const g = window.google.picker;
  return new Promise((res) => {
    const view = new g.DocsView(g.ViewId.DOCS).setFileIds(arquivo).setMode(g.DocsViewMode.LIST);
    new g.PickerBuilder()
      .addView(view)
      .setOAuthToken(token())
      .setDeveloperKey(API_KEY)
      .setAppId(APP_ID)
      .setTitle('Toque na lista do Zupi e em "Selecionar"')
      .setCallback((d) => {
        if (d.action === g.Action.PICKED) res((d.docs || []).map(x => x.id));
        else if (d.action === g.Action.CANCEL) res(null);
      })
      .build()
      .setVisible(true);
  });
}
