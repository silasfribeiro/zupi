// Reconhecimento de voz do próprio celular (Android: Google; iPhone: Siri), em português.
// Quando não existe (alguns navegadores), a tela usa o microfone do teclado no campo de texto.

const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
export const vozDisponivel = () => !!Rec;

let atual = null; // { r, soltar }

/** Escuta uma frase. [aoOuvirParcial] recebe o texto enquanto a pessoa fala. Devolve a frase (ou ''). */
export function ouvir(aoOuvirParcial) {
  return new Promise((res, rej) => {
    if (!Rec) return rej(new Error('Este navegador não tem reconhecimento de voz.'));
    parar();
    const r = new Rec();
    r.lang = 'pt-BR'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
    let final = '', ultimo = '';
    const esta = { r, soltar: () => { if (atual === esta) atual = null; res((final || ultimo).trim()); } };
    r.onresult = (e) => {
      let txt = '';
      for (let i = 0; i < e.results.length; i++) {
        txt += e.results[i][0].transcript;
        if (e.results[i].isFinal) final = txt;
      }
      ultimo = txt;
      aoOuvirParcial?.(txt);
    };
    r.onerror = (e) => {
      if (atual === esta) atual = null;
      if (e.error === 'no-speech' || e.error === 'aborted') return res('');
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') return rej(new Error('Permita o uso do microfone para falar com o Zupi.'));
      // A voz vira texto pela internet: com sinal fraco no mercado, só digitando.
      if (e.error === 'network') return rej(Object.assign(new Error('Sem internet para entender a voz. Digite o item.'), { digitar: true }));
      rej(new Error('Não consegui ouvir (' + e.error + ').'));
    };
    r.onend = esta.soltar;
    atual = esta;
    try { r.start(); } catch (e) { atual = null; rej(e); }
  });
}

/** Para de ouvir. Se o celular não responder (acontece com sinal fraco), solta o microfone do mesmo jeito. */
export function parar() {
  const a = atual;
  if (!a) return;
  atual = null;
  try { a.r.stop(); } catch (_) {}
  setTimeout(a.soltar, 1200);
}

/** Fala uma frase curta (confirmação), se a pessoa ligou essa opção. */
export function falar(texto) {
  try {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'pt-BR'; u.rate = 1.05;
    const v = speechSynthesis.getVoices().find(x => /pt[-_]BR/i.test(x.lang));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (_) {}
}
