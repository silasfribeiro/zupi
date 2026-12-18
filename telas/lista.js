// Tela de uma lista: itens na ordem do caminho do mercado, comandos de voz, modo compra,
// preço por foto da etiqueta e compartilhar no WhatsApp.
import * as D from '../js/dados.js';
import * as G from '../js/drive.js';
import { ic, esc, money, qtdTxt, toast, folha, confirmar, pedirTexto, escolher, carregando, paraValor, vibrar } from '../js/ui.js';
import { ir } from '../js/comum.js';
import { interpretar, resumo } from '../js/voz.js';
import { maisParecido, chave as chaveDe } from '../js/texto.js';
import { CATEGORIAS, CAT } from '../js/categorias.js';
import { confianca } from '../js/ordem.js';
import { codificarLista } from '../js/sync.js';
import { lerEtiqueta } from '../js/etiqueta.js';
import { vozDisponivel, ouvir, parar, falar } from '../js/microfone.js';
import { tirarFoto, prepararImagem, lerTexto, miniatura } from '../js/camera.js';
import { conferirNota } from './conferencia.js';

export default function telaLista(el, listaId) {
  let l = D.lista(listaId);
  if (!l) { el.innerHTML = `<div class="tela"><div class="vazio"><p>Lista não encontrada.</p><a class="btn" href="#/listas">Voltar</a></div></div>`; return {}; }
  const novos = new Set();
  let recemPego = null;
  let ultimoTocado = null;

  el.innerHTML = `<div class="tela com-barra">
    <div class="topo">
      <a class="bt-ic" href="#/listas" aria-label="Voltar">${ic('back')}</a>
      <div class="tit" id="tit"></div>
      <button class="bt-ic" id="bMenu" aria-label="Mais opções">${ic('more')}</button>
    </div>
    <div id="conteudo"></div>
  </div>
  <div class="barra-cmd">
    <div class="ouvido" id="ouvido"></div>
    <div class="dentro">
      <div class="campo-cmd">
        <input id="cmd" placeholder="${vozDisponivel() ? 'Fale ou digite: 2 leites e pão' : 'Digite ou use o microfone do teclado'}" enterkeyhint="send" autocomplete="off" autocapitalize="sentences">
        <button class="cam" id="bCam" aria-label="Foto da etiqueta">${ic('camera')}</button>
      </div>
      <button class="mic" id="bMic" aria-label="Falar">${ic('mic')}</button>
    </div>
  </div>`;

  const conteudo = el.querySelector('#conteudo');
  const inp = el.querySelector('#cmd');
  const mercadoAtual = () => l.compra?.mercadoId || l.mercadoId || D.ajuste('ultimoMercado');

  // ---------------------------------------------------------------- Desenho
  function desenhar() {
    l = D.lista(listaId);
    if (!l) { ir('#/listas'); return; }
    if (l.compartilhada) G.listaAberta(l.doc.slice(2));
    const mId = mercadoAtual();
    const merc = D.mercado(mId);
    const itens = D.itensOrdenados(listaId, mId);
    const pend = itens.filter(i => !i.pego);
    const pegos = itens.filter(i => i.pego).sort((a, b) => (b.pegoEm || 0) - (a.pegoEm || 0));
    const t = D.totais(listaId, mId);
    const conf = confianca(D.perfilProprio(mId));

    el.querySelector('#tit').innerHTML = `<h2>${esc(l.nome)}</h2><small>${l.compartilhada ? `${ic('users')} compartilhada · ` : ''}${pend.length} para pegar</small>`;

    const eu = G.primeiroNome();
    const compraOutra = l.compra && l.compra.por && eu && l.compra.por !== eu;
    conteudo.innerHTML = `
      <div class="faixa">
        <button class="chip" id="bMercado">${ic('store')}${merc ? esc(merc.nome) : 'Escolher mercado'} ${ic('down')}</button>
        <span class="dica">${ic('route')}${esc(merc ? conf.texto : 'Ordem padrão de supermercado')}</span>
      </div>
      ${l.compra ? `<div class="compra-ativa"><span class="tx"><b>${compraOutra ? `${esc(l.compra.por)} está no mercado` : 'Comprando agora'}</b><small>${merc ? esc(merc.nome) + ' · ' : ''}desde ${new Date(l.compra.inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></span>
        <button class="btn peq" id="bFim">Finalizar</button></div>`
        : itens.length ? `<button class="btn full" id="bComecar" style="margin-bottom:12px">${ic('cart')}Começar compra</button>` : ''}
      ${itens.length ? `<div class="totais"><div><small>Previsto${t.semPreco ? ` (${t.semPreco} sem preço)` : ''}</small><b>${money(t.previsto)}</b></div><div><small>No carrinho</small><b>${money(t.carrinho)}</b></div></div>` : ''}
      ${sugestoesHtml()}
      <div id="pend">${pend.length ? gruposHtml(pend, mId) : itens.length ? `<div class="vazio"><p><b>Tudo pego</b></p><p class="small">${l.compra ? 'Toque em Finalizar quando passar no caixa.' : 'Desmarque um item para comprar de novo.'}</p></div>` : vazioHtml()}</div>
      ${pegos.length ? `<div class="secao"><span>Itens pegos · ${pegos.length}</span></div>
        <div class="itens">${pegos.map(i => itemHtml(i, mId)).join('')}</div>` : ''}`;
    novos.clear();
    recemPego = null;
  }

  function vazioHtml() {
    return `<div class="vazio"><img src="icons/logo-marca.png" alt=""><p><b>Lista vazia</b></p>
      <p class="small">Toque no microfone e fale, por exemplo:<br><i>"adiciona 2 leites, pão e sabão em pó"</i></p></div>`;
  }

  function sugestoesHtml() {
    const s = D.sugestoes(listaId, 10);
    if (!s.length) return '';
    return `<div class="sugestoes">${s.map(x => `<button class="chip" data-sug="${esc(x.nome)}">${ic('plus')}${esc(x.nome)}</button>`).join('')}</div>`;
  }

  function gruposHtml(pend, mId) {
    let html = '', catAtual = null, aberto = false;
    for (const it of pend) {
      if (it.categoria !== catAtual) {
        if (aberto) html += '</div>';
        catAtual = it.categoria;
        const c = CAT[catAtual] || CAT.outros;
        html += `<div class="grupo">${esc(c.nome)}</div><div class="itens">`;
        aberto = true;
      }
      html += itemHtml(it, mId);
    }
    return html + (aberto ? '</div>' : '');
  }

  function itemHtml(it, mId) {
    const prev = D.precoPrevisto(it, mId);
    const ult = D.ultimoPreco(it.chave, mId);
    let tendencia = '';
    if (it.preco > 0 && ult && ult.preco > 0 && Math.abs(it.preco - ult.preco) >= 0.01) {
      const p = Math.round((it.preco / ult.preco - 1) * 100);
      if (p) tendencia = `<span class="${p > 0 ? 'subiu' : 'desceu'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
    }
    const q = qtdTxt(it.qtd, it.unidade);
    const sub = [
      it.por && l.compartilhada && it.por !== G.primeiroNome() ? `por ${esc(it.por)}` : '',
      it.pego && it.pegoPor && l.compartilhada && it.pegoPor !== G.primeiroNome() ? `pego por ${esc(it.pegoPor)}` : '',
      it.nota ? esc(it.nota) : '',
      tendencia,
    ].filter(Boolean).join(' · ');
    const preco = it.preco > 0
      ? `<span class="preco">${money(it.porKg ? it.preco : it.preco * (it.unidade === 'kg' ? 1 : it.qtd || 1))}${(it.qtd > 1 && !it.porKg) || it.porKg ? `<small>${money(it.preco)}${it.porKg ? '/kg' : ' un'}</small>` : ''}</span>`
      : prev ? `<span class="preco previsto">~${money(prev * (it.porKg ? 1 : it.qtd || 1))}</span>` : '';
    return `<div class="item ${it.pego ? 'pego' : ''} ${novos.has(it.id) ? 'novo' : ''} ${recemPego === it.id ? 'recem' : ''}" data-id="${it.id}">
      <span class="marcador">${ic('check')}</span>
      <span class="nome"><b>${q ? `<span class="q">${esc(q)}</span> ` : ''}${esc(it.nome)}</b>${sub ? `<small>${sub}</small>` : ''}</span>
      ${preco}
      <button class="mais" data-editar="${it.id}" aria-label="Editar">${ic('edit')}</button>
    </div>`;
  }

  // ---------------------------------------------------------------- Toques
  conteudo.addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-editar]');
    if (ed) { editarItem(ed.dataset.editar); return; }
    const row = e.target.closest('.item');
    if (row) { alternar(row.dataset.id); return; }
    const sug = e.target.closest('[data-sug]');
    if (sug) { const f = D.adicionarItens(listaId, [{ nome: sug.dataset.sug, qtd: 1 }]); f.forEach(x => novos.add(x.id)); vibrar(); return; }
    const id = e.target.closest('button,a')?.id;
    if (id === 'bMercado') escolherMercado();
    if (id === 'bComecar') comecar();
    if (id === 'bFim') finalizar();
  });

  function alternar(id) {
    const it = D.item(id);
    if (!it) return;
    vibrar(it.pego ? 8 : 18);
    if (!it.pego && !l.compra) {
      // Primeiro item pego: começa a compra (é ela que ensina o caminho do mercado).
      const m = mercadoAtual();
      D.comecarCompra(listaId, m || null);
      if (!m) toast('Em qual mercado você está? Assim o Zupi aprende o caminho.', { acao: 'Escolher', aoAgir: escolherMercado });
    }
    ultimoTocado = id;
    recemPego = it.pego ? null : id;
    D.marcar(id, !it.pego);
    if (!it.pego) perguntarPreco(id);
  }

  /** Ao marcar um item: sempre pergunta quanto custou (digitar ou foto da etiqueta). */
  function perguntarPreco(id) {
    const it = D.item(id);
    if (!it) return;
    const ult = D.ultimoPreco(it.chave, mercadoAtual());
    const { el: f, fechar } = folha(`<h2>${esc(it.nome)}</h2>
      <p class="muted" style="margin-top:0">Quanto custou${it.qtd > 1 && !it.porKg ? ' cada um' : ''}?</p>
      <div class="linha2"><input class="campo" id="qV" inputmode="decimal" placeholder="R$ 0,00" autocomplete="off">
        <button class="btn sec" id="qFoto" style="flex:0 0 auto">${ic('camera')}Foto</button></div>
      ${ult ? `<div class="cats"><button id="qUlt">Mesmo da última vez: ${money(ult.preco)}${ult.porKg ? '/kg' : ''}</button></div>` : ''}
      <label class="check-linha"><input type="checkbox" id="qKg" ${(it.porKg || ult?.porKg) ? 'checked' : ''}> Preço por kg (vendido a peso)</label>
      <div class="botoes"><button class="btn sec" data-fechar>Pular</button><button class="btn" id="qOk">Salvar</button></div>`);
    const campo = f.querySelector('#qV');
    setTimeout(() => campo.focus(), 250);
    const usar = (preco, porKg) => { campo.value = preco.toFixed(2).replace('.', ','); f.querySelector('#qKg').checked = !!porKg; };
    f.querySelector('#qUlt')?.addEventListener('click', () => usar(ult.preco, ult.porKg));
    f.querySelector('#qFoto').onclick = async () => { const r = await fotografarEtiqueta(); if (r?.preco) usar(r.preco, r.porKg); };
    const salvar = () => {
      const v = paraValor(campo.value);
      if (!v) { campo.focus(); return; }
      D.atualizarItem(id, { preco: v, porKg: f.querySelector('#qKg').checked });
      fechar();
    };
    f.querySelector('#qOk').onclick = salvar;
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') salvar(); });
  }

  async function escolherMercado() {
    const ms = D.mercados();
    const atual = mercadoAtual();
    const v = await escolher('Em qual mercado?', [
      ...ms.map(m => ({ valor: m.id, texto: m.nome, sub: confianca(D.perfilProprio(m.id)).texto, icone: ic('store'), atual: m.id === atual })),
      { valor: '__novo', texto: 'Novo mercado', sub: 'O Zupi aprende o caminho de cada mercado separado', icone: ic('plus') },
    ]);
    if (!v) return;
    let id = v;
    if (v === '__novo') {
      const nome = await pedirTexto('Nome do mercado', { placeholder: 'Ex.: Assaí da Av. Brasil', ok: 'Salvar' });
      if (!nome) return;
      id = D.criarMercado(nome);
    }
    D.definirAjuste('ultimoMercado', id);
    D.trocarMercadoDaCompra(listaId, id);
  }

  async function comecar() {
    let m = mercadoAtual();
    if (!D.mercado(m)) { await escolherMercado(); m = mercadoAtual(); if (!D.mercado(m)) return; }
    D.comecarCompra(listaId, m);
    toast('Boa compra! Marque os itens conforme pegar.');
  }

  async function finalizar() {
    const itens = D.itensDa(listaId);
    const pegos = itens.filter(i => i.pego);
    const faltam = itens.length - pegos.length;
    const t = D.totais(listaId, mercadoAtual());
    const { el: f, fechar } = folha(`<h2>Terminar a compra</h2>
      <p class="muted">${pegos.length} ${pegos.length === 1 ? 'item pego' : 'itens pegos'} · ${money(t.carrinho)} no carrinho${faltam ? ` · ${faltam} não ${faltam === 1 ? 'pego fica' : 'pegos ficam'} na lista` : ''}</p>
      <p class="small muted" style="margin-top:8px">Os itens pegos continuam na lista, na parte de baixo. Para comprar de novo, é só desmarcar.</p>
      <div class="opcoes" style="margin-top:14px">
        <button class="opcao" id="bNota"><span class="op-ic">${ic('receipt')}</span><span class="op-tx"><b>Conferir com a nota fiscal</b><small>Tire uma foto do cupom: o Zupi aponta cobranças erradas</small></span></button>
        <button class="opcao" id="bSem"><span class="op-ic">${ic('check')}</span><span class="op-tx"><b>Terminar sem conferir</b></span></button>
        <button class="opcao" id="bCancelar"><span class="op-ic">${ic('undo')}</span><span class="op-tx"><b>Cancelar a compra</b><small>Não guarda nada no histórico</small></span></button>
      </div>`);
    const terminar = (nota) => {
      const id = D.finalizarCompra(listaId);
      fechar();
      if (nota) conferirNota(id); else { toast('Compra guardada no histórico.'); }
    };
    f.querySelector('#bNota').onclick = () => terminar(true);
    f.querySelector('#bSem').onclick = () => terminar(false);
    f.querySelector('#bCancelar').onclick = async () => { fechar(); if (await confirmar('Cancelar a compra?', 'Os itens continuam marcados, mas esta compra não ensina o caminho nem vai para o histórico.', { ok: 'Cancelar compra' })) D.cancelarCompra(listaId); };
  }

  // ---------------------------------------------------------------- Editar item
  function editarItem(id) {
    const it = D.item(id);
    if (!it) return;
    const hist = D.historicoPrecos(it.chave).slice(-5).reverse();
    const { el: f, fechar } = folha(`<h2>Editar item</h2>
      <label class="rot">Nome</label><input class="campo" id="eNome" value="${esc(it.nome)}" autocapitalize="sentences">
      <div class="linha2">
        <div><label class="rot">Quantidade</label><input class="campo" id="eQtd" inputmode="decimal" value="${String(it.qtd || 1).replace('.', ',')}"></div>
        <div><label class="rot">Unidade</label><select class="campo" id="eUn">${['', 'un', 'kg', 'g', 'L', 'ml', 'pct', 'cx', 'dz', 'lata', 'garrafa', 'fardo', 'bandeja'].map(u => `<option value="${u}" ${(it.unidade || '') === u ? 'selected' : ''}>${u || '—'}</option>`).join('')}</select></div>
      </div>
      <label class="rot">Preço ${it.porKg ? 'por kg' : 'unitário'}</label>
      <div class="linha2"><input class="campo" id="ePreco" inputmode="decimal" placeholder="R$ 0,00" value="${it.preco ? String(it.preco.toFixed(2)).replace('.', ',') : ''}">
        <button class="btn sec" id="eFoto" style="flex:0 0 auto">${ic('camera')}Etiqueta</button></div>
      <label class="check-linha"><input type="checkbox" id="eKg" ${it.porKg ? 'checked' : ''}> Preço por kg (vendido a peso)</label>
      ${hist.length ? `<p class="small muted" style="margin-top:8px">${ic('trend')} Últimos preços: ${hist.map(h => `${money(h.preco)} <span style="opacity:.7">(${new Date(h.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}${h.mercadoId && D.mercado(h.mercadoId) ? ' · ' + esc(D.mercado(h.mercadoId).nome) : ''})</span>`).join(', ')}</p>` : ''}
      <label class="rot">Observação</label><input class="campo" id="eNota" value="${esc(it.nota || '')}" placeholder="Ex.: marca Ypê, o maior">
      <label class="rot">Corredor (o Zupi lembra para as próximas vezes)</label>
      <div class="cats">${CATEGORIAS.map(c => `<button data-cat="${c.id}" class="${c.id === it.categoria ? 'on' : ''}">${esc(c.nome)}</button>`).join('')}</div>
      <div class="botoes"><button class="btn sec" id="eApagar">${ic('trash')}Apagar</button><button class="btn" id="eSalvar">Salvar</button></div>`);
    let cat = it.categoria;
    f.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { cat = b.dataset.cat; f.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x === b)); });
    f.querySelector('#eApagar').onclick = () => { fechar(); D.removerItem(id); toast(`${it.nome} apagado`, { acao: 'Desfazer', aoAgir: () => D.adicionarItens(listaId, [it]) }); };
    f.querySelector('#eFoto').onclick = async () => {
      const r = await fotografarEtiqueta();
      if (r?.preco) { f.querySelector('#ePreco').value = r.preco.toFixed(2).replace('.', ','); f.querySelector('#eKg').checked = !!r.porKg; }
    };
    f.querySelector('#eSalvar').onclick = () => {
      const nome = f.querySelector('#eNome').value.trim() || it.nome;
      const qtd = paraValor(f.querySelector('#eQtd').value) || 1;
      D.atualizarItem(id, {
        ...(chaveDe(nome) !== it.chave || nome !== it.nome ? { nome } : {}),
        qtd, unidade: f.querySelector('#eUn').value || null, preco: paraValor(f.querySelector('#ePreco').value),
        porKg: f.querySelector('#eKg').checked, nota: f.querySelector('#eNota').value.trim() || null, categoria: cat,
      });
      fechar();
    };
  }

  // ---------------------------------------------------------------- Preço por foto
  /** Foto da etiqueta → { preco, porKg, ... } (a pessoa confirma ou corrige). */
  async function fotografarEtiqueta() {
    const arq = await tirarFoto();
    if (!arq) return null;
    const c = carregando('Lendo a etiqueta…');
    try {
      const img = await prepararImagem(arq, 1400);
      const r = await lerTexto(img, { modo: 'etiqueta', progresso: (t, p) => c.texto(t, p) });
      c.fechar();
      const etq = lerEtiqueta(r);
      return await confirmarPreco(etq, miniatura(img));
    } catch (e) { c.fechar(); toast(e.message); return null; }
  }

  function confirmarPreco(etq, foto) {
    return new Promise((res) => {
      const alt = etq?.alternativas?.slice(0, 4) || [];
      const { el: f, fechar } = folha(`<h2>${etq ? 'Preço encontrado' : 'Não achei o preço'}</h2>
        <img class="foto-mini" src="${foto}" alt="">
        ${etq?.de ? `<p class="small"><span class="selo verde">Promoção</span> de ${money(etq.de)} por ${money(etq.preco)}</p>` : ''}
        ${etq?.leve ? `<p class="small"><span class="selo verde">leve ${etq.leve} pague ${etq.pague}</span></p>` : ''}
        ${etq?.atacado ? `<p class="small"><span class="selo">a partir de ${etq.atacado.min} un: ${money(etq.atacado.preco)}</span></p>` : ''}
        ${etq?.clube ? `<p class="small muted">A etiqueta fala de preço de clube/cartão: confira qual vale para você.</p>` : ''}
        <label class="rot">Preço ${etq?.porKg ? 'por kg' : ''}</label>
        <input class="campo" id="pV" inputmode="decimal" value="${etq ? etq.preco.toFixed(2).replace('.', ',') : ''}" placeholder="R$ 0,00">
        ${alt.length ? `<div class="cats">${alt.map(v => `<button data-v="${v}">${money(v)}</button>`).join('')}</div>` : ''}
        <label class="check-linha"><input type="checkbox" id="pKg" ${etq?.porKg ? 'checked' : ''}> Preço por kg</label>
        <div class="botoes"><button class="btn sec" data-fechar>Cancelar</button><button class="btn" id="pOk">Usar este preço</button></div>`,
        { aoFechar: (v) => res(v || null) });
      f.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { f.querySelector('#pV').value = Number(b.dataset.v).toFixed(2).replace('.', ','); });
      f.querySelector('#pOk').onclick = () => {
        const v = paraValor(f.querySelector('#pV').value);
        if (!v) return;
        fechar({ ...(etq || {}), preco: v, porKg: f.querySelector('#pKg').checked });
      };
    });
  }

  el.querySelector('#bCam').onclick = async () => {
    const r = await fotografarEtiqueta();
    if (!r) return;
    // Para qual item? O último tocado vem primeiro, depois os que faltam pegar.
    const itens = D.itensOrdenados(listaId, mercadoAtual());
    const ordem = [...itens.filter(i => i.id === ultimoTocado), ...itens.filter(i => !i.pego && i.id !== ultimoTocado), ...itens.filter(i => i.pego && i.id !== ultimoTocado)];
    const v = await escolher(`${money(r.preco)}${r.porKg ? '/kg' : ''}: de qual item?`, [
      ...ordem.slice(0, 30).map(i => ({ valor: i.id, texto: i.nome, sub: i.pego ? 'já pego' : (CAT[i.categoria]?.nome || '') })),
      { valor: '__novo', texto: 'Outro produto (não está na lista)', icone: ic('plus') },
    ]);
    if (!v) return;
    let id = v;
    if (v === '__novo') {
      const nome = await pedirTexto('Qual produto?', { placeholder: 'Ex.: Azeite', ok: 'Adicionar' });
      if (!nome) return;
      id = D.adicionarItens(listaId, [{ nome, qtd: 1 }])[0]?.id;
    }
    if (!id) return;
    D.atualizarItem(id, { preco: r.preco, porKg: !!r.porKg });
    const it = D.item(id);
    if (it && !it.pego && l.compra) D.marcar(id, true);
    toast(`${it?.nome}: ${money(r.preco)}${r.porKg ? '/kg' : ''}`);
  };

  // ---------------------------------------------------------------- Voz e texto
  function executar(frase) {
    const cmd = interpretar(frase);
    const itens = D.itensDa(listaId);
    let msg = resumo(cmd), desfazer = null;
    switch (cmd.acao) {
      case 'adicionar': {
        if (!cmd.itens.length) { msg = 'Não entendi o item.'; break; }
        const antes = itens.map(i => ({ ...i }));
        const feitos = D.adicionarItens(listaId, cmd.itens);
        feitos.forEach(x => novos.add(x.id));
        desfazer = () => feitos.forEach(x => { const a = antes.find(y => y.id === x.id); if (a) D.atualizarItem(a.id, a); else D.removerItem(x.id); });
        break;
      }
      case 'remover': {
        const tirados = [];
        for (const n of cmd.itens) { const it = maisParecido(n.nome, itens); if (it) { tirados.push(it); D.removerItem(it.id); } }
        if (!tirados.length) { msg = `Não achei ${cmd.itens.map(i => i.nome).join(', ')} na lista.`; break; }
        msg = `Removido: ${tirados.map(i => i.nome).join(', ')}`;
        desfazer = () => D.adicionarItens(listaId, tirados);
        break;
      }
      case 'marcar': case 'desmarcar': {
        const pego = cmd.acao === 'marcar';
        const feitos = [], faltou = [];
        for (const n of cmd.itens) {
          const it = maisParecido(n.nome, itens.filter(i => i.pego !== pego)) || maisParecido(n.nome, itens);
          if (!it) { faltou.push(n); continue; }
          if (pego && !l.compra) D.comecarCompra(listaId, mercadoAtual() || null);
          if (n.preco) D.atualizarItem(it.id, { preco: n.preco, porKg: !!n.porKg });
          D.marcar(it.id, pego); feitos.push(it); ultimoTocado = it.id;
        }
        if (faltou.length && pego) {
          msg = `${faltou.map(i => i.nome).join(', ')} não ${faltou.length === 1 ? 'está' : 'estão'} na lista.`;
          toast(msg, { acao: 'Adicionar pego', aoAgir: () => D.adicionarItens(listaId, faltou).forEach(x => D.marcar(x.id, true)) });
          if (D.ajuste('falar')) falar(msg);
          return;
        }
        msg = `${pego ? 'Pego' : 'Desmarcado'}: ${feitos.map(i => i.nome).join(', ')}`;
        desfazer = () => feitos.forEach(i => D.marcar(i.id, !pego));
        break;
      }
      case 'preco': {
        const n = cmd.itens[0];
        const it = maisParecido(n.nome, itens);
        if (!it) {
          const [novo] = D.adicionarItens(listaId, [{ nome: n.nome, qtd: 1, preco: n.preco, porKg: n.porKg }]);
          msg = `${novo.nome} adicionado com ${money(n.preco)}`;
          desfazer = () => D.removerItem(novo.id);
        } else {
          const antes = { preco: it.preco, porKg: it.porKg };
          D.atualizarItem(it.id, { preco: n.preco, porKg: n.porKg });
          msg = `${it.nome}: ${money(n.preco)}${n.porKg ? '/kg' : ''}`;
          desfazer = () => D.atualizarItem(it.id, antes);
        }
        break;
      }
      case 'limpar_marcados': D.limparPegos(listaId); break;
      case 'desmarcar_tudo': D.desmarcarTudo(listaId); break;
      default: break;
    }
    toast(msg, desfazer ? { acao: 'Desfazer', aoAgir: desfazer } : {});
    if (D.ajuste('falar')) falar(msg);
  }

  inp.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const v = inp.value.trim();
    if (!v) return;
    executar(v);
    inp.value = '';
  });

  const bMic = el.querySelector('#bMic');
  const ouvido = el.querySelector('#ouvido');
  let ouvindo = false;
  bMic.onclick = async () => {
    if (ouvindo) { parar(); return; }
    if (!vozDisponivel()) { inp.focus(); toast('Toque no microfone do teclado para falar.'); return; }
    ouvindo = true; bMic.classList.add('ouvindo'); vibrar();
    ouvido.textContent = 'Ouvindo…'; ouvido.classList.add('on');
    try {
      const frase = await ouvir((t) => { ouvido.textContent = t; });
      if (frase) executar(frase);
    } catch (e) { toast(e.message); }
    finally { ouvindo = false; bMic.classList.remove('ouvindo'); ouvido.classList.remove('on'); }
  };
  // Veio do microfone do Início: já começa a ouvir.
  if (sessionStorage.getItem('zupi-voz')) { sessionStorage.removeItem('zupi-voz'); setTimeout(() => bMic.click(), 250); }

  // ---------------------------------------------------------------- Menu
  el.querySelector('#bMenu').onclick = async () => {
    const v = await escolher(l.nome, [
      { valor: 'whats', texto: 'Compartilhar no WhatsApp', sub: l.compartilhada ? 'Quem abrir o link edita junto com você' : 'Manda a lista completa num link', icone: ic('whats') },
      { valor: 'renomear', texto: 'Renomear', icone: ic('edit') },
      { valor: 'desmarcar', texto: 'Desmarcar tudo', icone: ic('undo') },
      { valor: 'limpar', texto: 'Tirar os itens pegos', icone: ic('check') },
      { valor: 'apagar', texto: l.compartilhada ? 'Sair desta lista' : 'Apagar lista', icone: ic('trash') },
    ]);
    if (v === 'whats') compartilhar();
    if (v === 'renomear') { const n = await pedirTexto('Nome da lista', { valor: l.nome }); if (n) D.renomearLista(listaId, n); }
    if (v === 'desmarcar') D.desmarcarTudo(listaId);
    if (v === 'limpar') D.limparPegos(listaId);
    if (v === 'apagar') {
      const ok = await confirmar(l.compartilhada ? 'Sair desta lista?' : 'Apagar a lista?',
        l.compartilhada ? 'Ela some deste celular. Quem compartilhou continua com ela.' : 'Os itens serão apagados. O histórico de compras continua.',
        { ok: l.compartilhada ? 'Sair' : 'Apagar', perigo: true });
      if (ok) { await D.apagarLista(listaId); ir('#/listas'); }
    }
  };

  async function compartilhar() {
    const base = location.origin + location.pathname;
    const pronto = (arquivo) => {
      l = D.lista(listaId);
      const link = base + codificarLista({ nome: l.nome, itens: D.itensOrdenados(listaId, mercadoAtual()), arquivo });
      const texto = `${l.nome} — lista no Zupi${arquivo ? ' (dá para editar junto)' : ''}:\n${link}`;
      const { el: f, fechar } = folha(`<h2>Compartilhar lista</h2>
        <p class="muted small">${arquivo ? 'Quem abrir o link e entrar com a conta Google vê e edita a mesma lista, em tempo real.' : 'O link leva a lista completa. Para editar junto em tempo real, entre com o Google em Ajustes.'}</p>
        <div class="opcoes">
          <button class="opcao" id="sW"><span class="op-ic">${ic('whats')}</span><span class="op-tx"><b>Enviar no WhatsApp</b></span></button>
          <button class="opcao" id="sC"><span class="op-ic">${ic('link')}</span><span class="op-tx"><b>Copiar link</b></span></button>
          ${arquivo ? `<button class="opcao" id="sP"><span class="op-ic">${ic('x')}</span><span class="op-tx"><b>Parar de compartilhar</b><small>Quem tem o link perde o acesso</small></span></button>` : ''}
        </div>`);
      f.querySelector('#sW').onclick = () => { fechar(); window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank'); };
      f.querySelector('#sC').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch (_) { prompt('Copie o link:', link); } fechar(); };
      f.querySelector('#sP')?.addEventListener('click', async () => {
        fechar();
        if (!await confirmar('Parar de compartilhar?', 'Quem recebeu o link não consegue mais ver nem editar a lista.', { ok: 'Parar', perigo: true })) return;
        try { await G.pararDeCompartilhar(arquivo); toast('Lista não está mais compartilhada.'); } catch (e) { toast(e.message); }
      });
    };
    if (l.compartilhada) return pronto(l.doc.slice(2));
    if (!G.googleConfigurado() || !G.conectado()) {
      const v = await escolher('Compartilhar lista', [
        ...(G.googleConfigurado() ? [{ valor: 'google', texto: 'Editar junto, em tempo real', sub: 'Entre com o Google: a lista fica no seu Drive', icone: ic('users') }] : []),
        { valor: 'copia', texto: 'Mandar uma cópia', sub: 'A pessoa recebe a lista completa, mas cada um edita a sua', icone: ic('copy') },
      ]);
      if (v === 'google') { G.entrarComGoogle({ acao: 'conectar', volta: location.hash }); return; }
      if (v === 'copia') pronto(null);
      return;
    }
    if (!G.tokenValido()) { G.entrarComGoogle({ volta: location.hash }); return; }
    const c = carregando('Preparando a lista para compartilhar…');
    try { const arquivo = await G.compartilharLista(listaId); c.fechar(); pronto(arquivo); }
    catch (e) { c.fechar(); toast(e.message); }
  }

  desenhar();
  return { atualizar: desenhar, sair: () => { parar(); G.listaAberta(null); } };
}
