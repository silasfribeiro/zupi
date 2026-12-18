// Tela inicial: as listas de compras.
import * as D from '../js/dados.js';
import { ic, esc, money, pedirTexto, folha } from '../js/ui.js';
import { nav, seloSync, ligarSeloSync, ir } from '../js/comum.js';
import { decodificarLista } from '../js/sync.js';

export default function telaListas(el) {
  function desenhar() {
    const ls = D.listas();
    el.innerHTML = `<div class="tela">
      <div class="topo">
        <div class="logo-topo tit"><img src="icons/logo-marca.png" alt=""><span class="marca">Zupi</span></div>
        ${seloSync()}
      </div>
      <div class="listas">${ls.map(cartao).join('') || `<div class="vazio"><img src="icons/logo-marca.png" alt=""><p>Nenhuma lista ainda.</p></div>`}</div>
      <div class="botoes"><button class="btn" id="bNova">${ic('plus')}Nova lista</button></div>
      <p class="small muted" style="text-align:center;margin-top:18px">Recebeu uma lista no WhatsApp? <button class="link" id="bColar">Colar link</button></p>
    </div>${nav('listas')}`;
    ligarSeloSync(el);
    el.querySelectorAll('[data-lista]').forEach(b => b.onclick = () => ir('#/lista/' + b.dataset.lista));
    el.querySelector('#bNova').onclick = async () => {
      const nome = await pedirTexto('Nova lista', { placeholder: 'Ex.: Mercado do mês, Feira, Churrasco', ok: 'Criar' });
      if (nome) ir('#/lista/' + D.criarLista(nome));
    };
    el.querySelector('#bColar').onclick = colarLink;
  }

  function cartao(l) {
    const itens = D.itensDa(l.id);
    const falta = itens.filter(i => !i.pego).length;
    const t = D.totais(l.id, l.compra?.mercadoId || l.mercadoId);
    const merc = D.mercado(l.compra?.mercadoId)?.nome;
    return `<button class="lista-card" data-lista="${l.id}">
      <span class="bolha ${l.compra ? 'ativa' : ''}">${ic(l.compra ? 'cart' : 'list')}</span>
      <span class="info"><b>${esc(l.nome)}</b>
        <small>${falta ? `${falta} ${falta === 1 ? 'item' : 'itens'} para pegar` : itens.length ? 'Tudo pego' : 'Vazia'}
        ${l.compartilhada ? ` · <span class="selo">${ic('users')}compartilhada</span>` : ''}
        ${l.compra ? ` · <span class="selo violeta">no mercado${merc ? ': ' + esc(merc) : ''}</span>` : ''}</small></span>
      <span class="num">${t.previsto ? money(t.previsto) : ''}${t.previsto ? '<small>previsto</small>' : ''}</span>
    </button>`;
  }

  async function colarLink() {
    let txt = '';
    try { txt = await navigator.clipboard.readText(); } catch (_) {}
    const ok = decodificarLista(txt);
    if (ok) { location.hash = txt.slice(txt.indexOf('#')); return; }
    const v = await pedirTexto('Colar link da lista', { placeholder: 'Cole aqui o link recebido', ok: 'Abrir', dica: 'Copie o link que chegou no WhatsApp e cole aqui.' });
    if (!v) return;
    const d = decodificarLista(v);
    if (!d) { folha(`<h2>Link não reconhecido</h2><p class="muted">Esse link não parece ser de uma lista do Zupi.</p><div class="botoes"><button class="btn" data-fechar>Ok</button></div>`); return; }
    location.hash = v.slice(v.indexOf('#'));
  }

  desenhar();
  return { atualizar: desenhar };
}
