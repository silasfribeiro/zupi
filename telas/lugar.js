// Folha "Você está no mercado agora?": guarda onde ele fica, para o Zupi reconhecer sozinho depois.
import * as D from '../js/dados.js';
import { ic, esc, folha, toast, carregando } from '../js/ui.js';
import { localizacaoDisponivel, localizacaoRecusada, guardarMercadoAqui } from '../js/localizacao.js';

const RECUSAS = 2; // depois de dois "Agora não" para o mesmo mercado, não pergunta mais sozinho

/** Pergunta só quando falta o lugar do mercado e a pessoa não desligou a localização. */
export function perguntarLugar(id) {
  const m = D.mercado(id);
  const nao = D.ajuste('lugarNao', {});
  if (!m || !localizacaoDisponivel() || localizacaoRecusada() || D.lugarDoMercado(id) || (nao[id] || 0) >= RECUSAS) return;
  const { el: f, fechar } = folha(`<h2>Você está no ${esc(m.nome)} agora?</h2>
    <p class="muted">O Zupi guarda onde ele fica e, nas próximas vezes, já escolhe este mercado sozinho.</p>
    <p class="small muted" style="margin-top:8px">${ic('pin')} O lugar fica só neste celular. O celular vai pedir para usar a localização.</p>
    <div class="botoes"><button class="btn sec" id="lNao">Agora não</button><button class="btn" id="lSim">Estou aqui</button></div>`);
  f.querySelector('#lNao').onclick = () => { D.definirAjuste('lugarNao', { ...nao, [id]: (nao[id] || 0) + 1 }); fechar(); };
  f.querySelector('#lSim').onclick = () => { fechar(); guardarLugarComAviso(id); };
}

export async function guardarLugarComAviso(id) {
  const c = carregando('Vendo onde você está…');
  try {
    await guardarMercadoAqui(id);
    c.fechar();
    toast(`Pronto! O Zupi vai reconhecer o ${D.mercado(id)?.nome || 'mercado'}.`);
  } catch (e) {
    c.fechar();
    toast(e.message, e.permissao ? { acao: 'Ver o app', aoAgir: () => { location.href = 'android.html'; }, ms: 9000 } : { ms: 6000 });
  }
}
