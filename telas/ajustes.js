// Ajustes: conta Google (Drive), mercados e ordem aprendida, voz, instalar o app, backup.
import * as D from '../js/dados.js';
import * as G from '../js/drive.js';
import { ic, esc, toast, folha, confirmar, pedirTexto, carregando } from '../js/ui.js';
import { nav, ir } from '../js/comum.js';
import { CAT } from '../js/categorias.js';
import { confianca } from '../js/ordem.js';
import { tamanhoDicionario } from '../js/categorias.js';
import { localizacaoDisponivel, localizacaoLigada, definirLocalizacao } from '../js/localizacao.js';
import { perguntarLugar, guardarLugarComAviso } from './lugar.js';

const VERSAO_APP = '1.1.1';
const ehIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const instalado = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || document.referrer.startsWith('android-app://');

export default function telaAjustes(el) {
  function desenhar() {
    const conta = G.contaGoogle();
    const s = G.statusSync();
    const nLugares = Object.keys(D.lugares()).length;
    el.innerHTML = `<div class="tela">
      <div class="topo"><div class="tit"><h1>Ajustes</h1></div></div>

      <div class="card">
        <h3>${ic(G.conectado() ? 'cloud' : 'cloudOff')} Conta Google</h3>
        ${!G.googleConfigurado() ? `<p class="small muted">O login com Google ainda não foi configurado neste site. As listas ficam salvas só neste celular.</p>`
          : G.conectado() ? `<p class="small">Conectado como <b>${esc(conta.nome || conta.email)}</b>${conta.nome ? `<br><span class="muted">${esc(conta.email)}</span>` : ''}</p>
            <p class="small muted">Listas, mercados, ordem aprendida, histórico e preços ficam no seu Google Drive (pasta <b>Zupi</b>). ${s.fase === 'ok' ? 'Tudo sincronizado.' : esc(s.msg || '')}</p>
            <div class="botoes"><button class="btn sec" id="bSair">${ic('logout')}Sair</button><button class="btn" id="bSync">${ic('sync')}Sincronizar</button></div>`
          : `<p class="small">Entre com sua conta Google para guardar tudo no <b>seu</b> Google Drive, usar em outro celular e editar listas junto com outra pessoa, em tempo real.</p>
            <p class="small muted">O Zupi não tem servidor: só enxerga os arquivos que ele mesmo cria no seu Drive.</p>
            ${ehIphone() && !instalado() ? `<div class="aviso-ios"><b>No iPhone, instale o app antes de entrar</b> (veja abaixo). O app da tela de início guarda os dados separados do Safari.</div>` : ''}
            <button class="btn full" id="bEntrar">Entrar com Google</button>`}
      </div>

      <button class="lista-card" id="bMercados" style="margin-bottom:14px;border:0"><span class="bolha">${ic('store')}</span>
        <span class="info"><b>Mercados e caminho aprendido</b><small>${D.mercados().length} ${D.mercados().length === 1 ? 'mercado' : 'mercados'}</small></span>${ic('back', 'gira180')}</button>

      <div class="card">
        <h3>${ic('mic')} Voz</h3>
        <label class="check-linha" style="margin-top:6px"><input type="checkbox" id="cFalar" ${D.ajuste('falar') ? 'checked' : ''}> Responder falando ("Adicionado: leite")</label>
        <p class="small muted">Pode falar vários itens seguidos: "arroz feijão 2 leites queijo 400 gramas". Exemplos: "adiciona 2 leites e sabão em pó" · "risca o arroz" · "o café custou 18,90" · "tira o detergente" · "limpa os marcados"</p>
      </div>

      ${localizacaoDisponivel() ? `<div class="card">
        <h3>${ic('pin')} Localização</h3>
        <label class="check-linha" style="margin-top:6px"><input type="checkbox" id="cLocal" ${localizacaoLigada() ? 'checked' : ''}> Reconhecer o mercado em que eu estou</label>
        <p class="small muted">${nLugares ? `${nLugares} ${nLugares === 1 ? 'mercado com lugar guardado' : 'mercados com lugar guardado'}.` : 'Quando estiver no mercado, abra ele em Mercados e toque em "Estou neste mercado agora".'} O lugar dos mercados fica só neste celular, e a sua posição não é guardada.</p>
        ${nLugares ? `<button class="btn sec" id="bEsquecer" style="margin-top:12px">Esquecer os lugares</button>` : ''}
      </div>` : ''}

      <div class="card">
        <h3>${ic('phone')} Instalar o Zupi</h3>
        ${instalado() ? `<p class="small muted">O Zupi já está instalado neste celular.</p>`
          : ehIphone() ? `<p class="small">No iPhone: abra este site no <b>Safari</b>, toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.</p>`
          : `<p class="small">No Android, baixe o app (ele se atualiza sozinho).</p><a class="btn full" href="android.html">${ic('download')}App para Android</a>`}
      </div>

      <div class="card">
        <h3>${ic('download')} Cópia de segurança</h3>
        <p class="small muted">${G.conectado() ? 'O Drive já guarda uma cópia por mês. ' : ''}Você também pode baixar um arquivo com tudo.</p>
        <div class="botoes"><button class="btn sec" id="bImp">${ic('upload')}Restaurar</button><button class="btn sec" id="bExp">${ic('download')}Baixar</button></div>
      </div>

      <p class="small muted" style="text-align:center">Zupi ${VERSAO_APP} · conhece ${tamanhoDicionario()} produtos<br>Seus dados ficam no seu celular e no seu Google Drive.</p>
    </div>${nav('ajustes')}`;

    el.querySelector('#bEntrar')?.addEventListener('click', () => G.entrarComGoogle({ acao: 'conectar', volta: '#/ajustes', escolherConta: true }));
    el.querySelector('#bSync')?.addEventListener('click', async () => {
      if (!G.tokenValido()) { G.entrarComGoogle({ volta: '#/ajustes' }); return; }
      await G.sincronizar(); toast(G.statusSync().fase === 'ok' ? 'Tudo sincronizado.' : G.statusSync().msg);
    });
    el.querySelector('#bSair')?.addEventListener('click', async () => {
      if (!await confirmar('Sair da conta Google?', 'As listas continuam neste celular. Elas param de sincronizar até você entrar de novo.', { ok: 'Sair' })) return;
      await G.sair(); desenhar();
    });
    el.querySelector('#bMercados').onclick = () => ir('#/mercados');
    el.querySelector('#cFalar').onchange = (e) => D.definirAjuste('falar', e.target.checked);
    el.querySelector('#cLocal')?.addEventListener('change', (e) => definirLocalizacao(e.target.checked));
    el.querySelector('#bEsquecer')?.addEventListener('click', async () => {
      if (await confirmar('Esquecer os lugares?', 'Os mercados e o caminho aprendido continuam. O Zupi só deixa de saber onde eles ficam.', { ok: 'Esquecer' })) D.esquecerLugares();
    });
    el.querySelector('#bExp').onclick = () => {
      const blob = new Blob([JSON.stringify(D.exportarTudo())], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `zupi-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
    el.querySelector('#bImp').onclick = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = async () => {
        try { await D.importarTudo(JSON.parse(await inp.files[0].text())); toast('Cópia restaurada (somada ao que já estava aqui).'); }
        catch (e) { toast(e.message || 'Arquivo inválido.'); }
      };
      inp.click();
    };
  }
  desenhar();
  const sair = G.aoMudarStatus(() => desenhar());
  return { atualizar: desenhar, sair };
}

export function telaMercados(el) {
  function desenhar() {
    const ms = D.mercados();
    el.innerHTML = `<div class="tela">
      <div class="topo"><a class="bt-ic" href="#/ajustes">${ic('back')}</a><div class="tit"><h2>Mercados</h2><small>O caminho de cada mercado, aprendido nas suas compras</small></div></div>
      ${ms.map(m => `<button class="lista-card" data-m="${m.id}"><span class="bolha">${ic('store')}</span>
        <span class="info"><b>${esc(m.nome)}</b><small>${esc(confianca(D.perfilProprio(m.id)).texto)}</small></span>${D.lugarDoMercado(m.id) ? ic('pin') : ''}</button>`).join('')
        || `<div class="vazio"><p>Nenhum mercado ainda.</p><p class="small">Escolha o mercado ao começar uma compra numa lista.</p></div>`}
      <button class="btn sec full" id="bNovo" style="margin-top:20px">${ic('plus')}Novo mercado</button>
      <div class="card" style="margin-top:14px"><h3>${ic('route')} Como o Zupi aprende</h3>
        <p class="small muted">Durante a compra, ele guarda a ordem em que você marca os itens. Depois de cada compra, ajusta a posição de cada corredor (bebidas, limpeza…) e de cada produto naquele mercado. Produto novo já entra no corredor certo. Se o mercado mudar a arrumação, o Zupi se ajusta nas próximas compras.</p></div>
    </div>`;
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => detalhe(b.dataset.m));
    el.querySelector('#bNovo').onclick = async () => { const n = await pedirTexto('Nome do mercado', { placeholder: 'Ex.: Atacadão', ok: 'Salvar' }); if (n) perguntarLugar(D.criarMercado(n)); };
  }

  function detalhe(id) {
    const m = D.mercado(id);
    const p = D.perfilProprio(id);
    const lugar = D.lugarDoMercado(id);
    const cats = Object.entries(p.cat || {}).sort((a, b) => a[1].pos - b[1].pos);
    const { el: f, fechar } = folha(`<h2>${esc(m.nome)}</h2><p class="small muted">${esc(confianca(p).texto)}</p>
      ${cats.length ? `<div class="secao">Caminho dos corredores</div><div class="trilha">${cats.map(([c, v], i) =>
        `<div class="passo"><i>${i + 1}</i><span>${esc(CAT[c]?.nome || c)}</span></div>`).join('')}</div>`
        : `<p class="small">Ainda sem compras neste mercado. Na primeira compra (com 3 itens ou mais), o Zupi começa a aprender.</p>`}
      <div class="opcoes" style="margin-top:14px">
        <button class="opcao" id="mRen"><span class="op-ic">${ic('edit')}</span><span class="op-tx"><b>Renomear</b></span></button>
        ${localizacaoDisponivel() ? `<button class="opcao" id="mAqui"><span class="op-ic">${ic('pin')}</span><span class="op-tx"><b>Estou neste mercado agora</b><small>${lugar ? 'Atualiza o lugar guardado' : 'Guarda o lugar, para o Zupi reconhecer sozinho'}</small></span></button>` : ''}
        ${lugar ? `<button class="opcao" id="mEsquecer"><span class="op-ic">${ic('x')}</span><span class="op-tx"><b>Esquecer o lugar</b></span></button>` : ''}
        ${cats.length ? `<button class="opcao" id="mZerar"><span class="op-ic">${ic('undo')}</span><span class="op-tx"><b>Recomeçar o aprendizado</b><small>Para quando o mercado mudou tudo de lugar</small></span></button>` : ''}
        <button class="opcao" id="mApagar"><span class="op-ic">${ic('trash')}</span><span class="op-tx"><b>Apagar mercado</b></span></button>
      </div>`);
    f.querySelector('#mRen').onclick = async () => { fechar(); const n = await pedirTexto('Nome do mercado', { valor: m.nome }); if (n) D.renomearMercado(id, n); };
    f.querySelector('#mAqui')?.addEventListener('click', () => { fechar(); guardarLugarComAviso(id); });
    f.querySelector('#mEsquecer')?.addEventListener('click', () => { fechar(); D.esquecerLugar(id); toast('Lugar esquecido.'); });
    f.querySelector('#mZerar')?.addEventListener('click', async () => { fechar(); if (await confirmar('Recomeçar o aprendizado?', 'O Zupi esquece o caminho deste mercado e volta a aprender nas próximas compras.', { ok: 'Recomeçar', perigo: true })) D.zerarAprendizado(id); });
    f.querySelector('#mApagar').onclick = async () => { fechar(); if (await confirmar('Apagar o mercado?', 'O caminho aprendido dele também é apagado.', { ok: 'Apagar', perigo: true })) D.apagarMercado(id); };
  }

  desenhar();
  return { atualizar: desenhar };
}
