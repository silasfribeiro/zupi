// Lista recebida por link (WhatsApp): mostra a lista na hora e oferece editar junto ou salvar uma cópia.
import * as D from '../js/dados.js';
import * as G from '../js/drive.js';
import { ic, esc, qtdTxt, toast, carregando } from '../js/ui.js';
import { ir } from '../js/comum.js';
import { decodificarLista } from '../js/sync.js';
import { CAT } from '../js/categorias.js';
import { categorizar } from '../js/categorias.js';
import { instalado } from './ajustes.js';

const ehIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export default function telaRecebida(el) {
  const rec = decodificarLista(location.hash);
  if (!rec) { ir('#/'); return {}; }
  const { arquivo } = rec;
  const jaTenho = arquivo && D.chavesDeDocs().includes('f:' + arquivo);
  if (jaTenho) {
    const v = D.vinculos().find(x => x.id === arquivo);
    const l = D.listas().find(x => x.doc === 'f:' + arquivo);
    if (l || v?.listaId) { ir('#/lista/' + (l?.id || v.listaId)); return {}; }
  }
  const iphoneNoSafari = ehIphone() && !instalado();

  el.innerHTML = `<div class="tela">
    <div class="topo"><div class="logo-topo tit"><img src="icons/logo-marca.png" alt=""><span class="marca">Zupi</span></div></div>
    <div class="card grad"><small class="muted">Lista compartilhada com você</small><h2 style="margin-top:2px">${esc(rec.nome)}</h2>
      <p class="small muted">${rec.itens.length} ${rec.itens.length === 1 ? 'item' : 'itens'}${arquivo ? ' · dá para editar junto, em tempo real' : ''}</p></div>
    <div class="itens">${rec.itens.map(i => {
      const c = CAT[i.categoria || categorizar(i.nome)] || CAT.outros;
      const q = qtdTxt(i.qtd, i.unidade);
      return `<div class="item ${i.pego ? 'pego' : ''}"><span class="marcador">${ic('check')}</span><span class="nome"><b>${q ? `<span class="q">${esc(q)}</span> ` : ''}${esc(i.nome)}</b><small>${c.emoji} ${esc(c.nome)}</small></span></div>`;
    }).join('')}</div>
    <div id="acoes" style="margin-top:16px"></div>
  </div>`;

  const acoes = el.querySelector('#acoes');
  const podeJunto = arquivo && G.googleConfigurado();
  if (iphoneNoSafari && podeJunto) {
    acoes.innerHTML = `<div class="aviso-ios"><b>No iPhone, use o app instalado para editar junto:</b><br>
      1. Instale: Safari › Compartilhar › Adicionar à Tela de Início.<br>2. Copie este link (botão abaixo).<br>3. Abra o Zupi, toque em <b>Colar link</b> na tela inicial.</div>
      <button class="btn full" id="bCopiar">${ic('copy')}Copiar link</button>
      <button class="btn sec full" id="bCopia" style="margin-top:10px">Só salvar uma cópia aqui</button>`;
  } else {
    acoes.innerHTML = `${podeJunto ? `<button class="btn full" id="bJunto">${ic('users')}Editar junto${G.tokenValido() ? '' : ' (entrar com Google)'}</button>
      <p class="small muted" style="text-align:center">Vocês dois veem as mudanças na hora. A lista fica no Drive de quem compartilhou.</p>` : ''}
      <button class="btn ${podeJunto ? 'sec' : ''} full" id="bCopia" style="margin-top:10px">${ic('download')}Salvar uma cópia no meu Zupi</button>`;
  }

  el.querySelector('#bCopiar')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.href); toast('Link copiado. Agora abra o app Zupi.'); } catch (_) { prompt('Copie o link:', location.href); }
  });
  el.querySelector('#bCopia')?.addEventListener('click', () => {
    const id = D.importarLista(rec);
    toast('Lista salva no seu Zupi.');
    ir('#/lista/' + id);
  });

  async function editarJunto() {
    if (!G.tokenValido()) {
      sessionStorage.setItem('zupi_entrar_lista', arquivo);
      G.entrarComGoogle({ volta: location.hash, acao: G.conectado() ? null : 'conectar' });
      return;
    }
    const c = carregando('Abrindo a lista…');
    try {
      if (!G.conectado()) await G.conectar();
      if (!await G.temAcesso(arquivo)) {
        c.fechar();
        const ids = await G.escolherArquivo(arquivo);
        if (!ids?.length) { toast('Para editar junto, toque na lista e em "Selecionar".'); return; }
      } else c.fechar();
      const c2 = carregando('Abrindo a lista…');
      const listaId = await G.abrirListaCompartilhada(arquivo).finally(() => c2.fechar());
      toast('Pronto! Vocês estão editando a mesma lista.');
      ir('#/lista/' + listaId);
    } catch (e) {
      try { c.fechar(); } catch (_) {}
      toast(e.status === 404 ? 'Essa lista não existe mais ou não está mais compartilhada.' : e.message);
    }
  }
  el.querySelector('#bJunto')?.addEventListener('click', editarJunto);

  // Voltou do Google: continua sozinho.
  if (sessionStorage.getItem('zupi_entrar_lista') === arquivo && G.tokenValido()) {
    sessionStorage.removeItem('zupi_entrar_lista');
    setTimeout(editarJunto, 300);
  }
  return {};
}
