// Reconhecimento de voz do próprio celular (Android: Google; iPhone: Siri), em português.
// Quando não existe (alguns navegadores), a tela usa o microfone do teclado no campo de texto.

const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
export const vozDisponivel = () => !!Rec;

let atual = null;

/** Escuta uma frase. [aoOuvirParcial] recebe o texto enquanto a pessoa fala. Devolve a frase (ou ''). */
export function ouvir(aoOuvirParcial) {
  return new Promise((res, rej) => {
    if (!Rec) return rej(new Error('Este navegador não tem reconhecimento de voz.'));
    parar();
    const r = new Rec();
    r.lang = 'pt-BR'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
    let final = '', ultimo = '';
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
      atual = null;
      if (e.error === 'no-speech' || e.error === 'aborted') return res('');
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') return rej(new Error('Permita o uso do microfone para falar com o Zupi.'));
      rej(new Error('Não consegui ouvir (' + e.error + ').'));
    };
    r.onend = () => { atual = null; res((final || ultimo).trim()); };
    atual = r;
    try { r.start(); } catch (e) { atual = null; rej(e); }
  });
}

export function parar() { try { atual?.stop(); } catch (_) {} atual = null; }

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
