# Zupi · Lista de compras por voz

Lista de compras por voz que aprende o caminho do seu mercado.

- **Lista por voz:** "adiciona 2 leites e sabão em pó", "risca o arroz", "o café custou 18,90".
- **Ordem que se aprende sozinha:** durante a compra, o Zupi guarda em que ordem os itens são pegos e,
  com o tempo, ordena a lista no caminho de cada mercado. Aprende por corredor (categoria), então um
  produto novo já cai no lugar certo, e guarda a ordem de cada mercado separado.
- **Vários itens de uma vez:** "arroz feijão 2 leites queijo 400 gramas" vira quatro itens, mesmo sem pausa.
- **Completa o que você digita:** "fei" sugere Feijão, começando pelo que você costuma comprar.
- **Itens a peso:** queijo, frios e carnes guardam o peso; se não for falado, o Zupi pergunta.
- **Pesado só no caixa:** "10 bananas a 6,79 o quilo" entra com um valor estimado pelo peso médio; a nota põe o peso e o valor certos.
- **Mercado pela localização:** depois de dizer uma vez "Estou aqui", o Zupi reconhece o mercado sozinho.
- **Preço por foto:** fotografe a etiqueta e o Zupi lê o preço (também "de/por", preço por kg,
  "leve 3 pague 2", atacado).
- **Conferência da nota:** no fim da compra, a foto do cupom é comparada com o que foi marcado:
  item cobrado a mais, cobrado duas vezes, que não veio, e descontos.
- **Lista compartilhada em tempo real:** cada pessoa na própria conta Google; o link vai pelo WhatsApp.

Não existe servidor nem banco online: os dados ficam no aparelho (IndexedDB) e no Google Drive de cada
pessoa. Funciona no Android (app instalado, que abre este site em tela cheia) e no iPhone
(Safari › Compartilhar › Adicionar à Tela de Início), também sem internet.

## Estrutura

- `index.html`, `style.css`, `sw.js`, `manifest.webmanifest`: o app web (PWA), publicado no GitHub Pages
- `js/`: lógica. Puros e testados: `texto.js`, `voz.js`, `categorias.js`, `ordem.js`, `etiqueta.js`, `nota.js`, `sync.js`, `cupom.js`, `peso.js`, `media.js`, `lugar.js`, `compras.js`, `sugerir.js`.
  Navegador: `dados.js` (IndexedDB), `drive.js` (Google), `camera.js` (foto, OCR e QR), `microfone.js`, `localizacao.js`, `ui.js`
- `telas/`: telas do app
- `tests/`: testes (`node --test tests/`)
- `android/`: app Android (Trusted Web Activity). O APK é gerado no GitHub Actions e publicado na release `apk`
- `config.js`: chaves públicas do Google (login e Drive)

## Compras terminadas

Marcar de novo, até 4 horas depois, um item que estava na compra (ou, até 20 minutos, um que faltou marcar)
corrige a compra terminada em vez de começar outra. Preço e quantidade mudados na lista nesse prazo também
vão para ela, e na página da compra dá para corrigir qualquer item, sem prazo. Se a nota de uma compra tem os
itens de outra do mesmo mercado e dia, o Zupi oferece juntar as duas. A mesma nota conta uma vez no mês.

## Google Cloud (login e Drive)

ID do cliente OAuth do tipo **Aplicativo da Web** com a origem `https://silasfribeiro.github.io` e o
redirecionamento `https://silasfribeiro.github.io/zupi/`; chave de API restrita ao site e à Google
Picker API; Google Drive API e Google Picker API ativadas. Escopo: `drive.file`. Os valores vão em
`config.js`. Política de privacidade: `privacidade.html`.

## App Android

A chave de assinatura fica fora do repositório. O workflow `App Android` lê os segredos
`ZUPI_KEYSTORE_B64` (arquivo .p12 em base64) e `ZUPI_KEYSTORE_PASSWORD`. A impressão digital do
certificado precisa estar em `https://silasfribeiro.github.io/.well-known/assetlinks.json`
(repositório silasfribeiro.github.io) para o app abrir em tela cheia.

A localização dentro do app depende do `ServicoZupi` (Location Delegation): sem ele, o Chrome nega a
localização para o site aberto pelo app, sem perguntar nada. Mudou algo em `android/`? As pessoas precisam
baixar e instalar o APK novo; o resto se atualiza sozinho.
