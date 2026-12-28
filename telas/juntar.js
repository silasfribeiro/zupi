// Uma ida ao mercado que virou duas compras: mostra o aviso e junta, se a pessoa quiser.
import * as D from '../js/dados.js';
import { ic, esc, toast } from '../js/ui.js';
import { ir } from '../js/comum.js';
import { outraMetade } from '../js/compras.js';

const hora = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const nomes = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' e ' + xs.at(-1));

/** Aviso com os dois botões, ou '' se a compra está inteira. */
export function avisoJuntar(c) {
  const m = outraMetade(c, D.compras());
  if (!m) return '';
  const [antes, depois] = c.fim <= m.outra.fim ? [c, m.outra] : [m.outra, c];
  return `<div class="card" data-juntar="${c.id}" data-outra="${m.outra.id}"><h3>${ic('receipt')} É a mesma compra?</h3>
    <p class="small muted">As compras das ${hora(antes.fim)} e das ${hora(depois.fim)} parecem ser da mesma nota${m.achados.length ? `: ${esc(nomes(m.achados))} ${m.achados.length === 1 ? 'está' : 'estão'} nela` : ''}. Juntando, o mês conta uma vez só.</p>
    <div class="botoes"><button class="btn sec" data-nao>São duas</button><button class="btn" data-sim>Juntar</button></div></div>`;
}

export function ligarAvisoJuntar(raiz) {
  raiz.querySelectorAll('[data-juntar]').forEach(d => {
    const { juntar: id, outra } = d.dataset;
    d.querySelector('[data-nao]').onclick = () => D.separarCompras(id, outra);
    d.querySelector('[data-sim]').onclick = () => {
      const desfazer = D.juntarCompras(id, outra);
      if (!desfazer) return;
      ir('#/compra/' + id);
      toast('Agora é uma compra só.', { acao: 'Desfazer', aoAgir: desfazer, ms: 8000 });
    };
  });
}
