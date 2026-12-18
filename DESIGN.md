# Zupi · Design

Usual e muito fácil de usar, mas moderno, sofisticado e minimalista. Quem abre o app pela
primeira vez, com uma mão ocupada no carrinho, entende tudo sem ler instrução.

## Princípios

1. **Padrões que a pessoa já conhece.** Barra de navegação embaixo, cabeçalho com voltar à
   esquerda e menu de três pontos à direita, folhas que sobem de baixo, caixa de seleção para
   marcar item. Nada de gesto escondido como única forma de fazer algo.
2. **Poucos elementos por tela.** Cada tela tem uma ação principal. O resto fica no menu ⋮ ou
   na folha de edição do item.
3. **Tipografia forte e espaço.** O texto organiza a tela: título grande, números em destaque,
   rótulos pequenos e discretos. Use espaço em branco no lugar de bordas e caixas.
4. **Uma cor de destaque só.** Violeta Zupi `#672BFA`: botão principal, item marcado, microfone,
   aba ativa, links. O degradê violeta → ciano é exclusivo do logo.
5. **Alvos grandes no mercado.** Linha de item com pelo menos 64 px de altura, inteira tocável
   para marcar. Microfone com 64 px. Ações perigosas nunca ficam ao lado do toque principal.
6. **Nada de enfeite.** Sem sombras coloridas, brilhos, fundos com degradê ou animações que não
   expliquem algo. Ícones de traço fino, sempre com texto quando a ação não for óbvia.

## Cores

| Papel | Cor |
| --- | --- |
| Fundo | Midnight `#090914` |
| Superfície (folhas, campos) | `#12121F` |
| Linha divisória | branco a 7% |
| Texto | Pure White `#FFFFFF` |
| Texto secundário | `#9A9CB5` |
| Destaque (única) | Electric Violet `#672BFA` (pressionado: `#7C47FB`) |
| Estados | verde `#3DDC97` só para "economizou/ok"; vermelho `#FF5C7A` só para "cobrado a mais/erro"; âmbar `#FFB547` só para "atenção" |

Royal Blue `#315BFA` e Cyan `#35C8F2` aparecem só no logo e no gráfico de preços.

## Tipografia

- Títulos e números: **Sora** 600/700. Título de tela: 28 px. Totais: 22 px.
- Texto: **Plus Jakarta Sans** 400/500/600. Corpo: 16 px. Rótulos: 13 px, cor secundária.
- Rótulos de seção em maiúsculas pequenas (12 px, espaçamento +6%), cor secundária.

## Medidas

- Margem lateral 20 px. Espaço entre blocos 24 px.
- Raio: 14 px em botões e campos, 22 px no topo das folhas. Itens da lista não têm caixa, só divisória.
- Alvos de toque: mínimo 48 px; item da lista 64 px; microfone 64 px.

## Componentes

- **Item da lista:** caixa de seleção redonda (contorno; marcado = violeta cheio com ✓), nome em
  16 px, quantidade em destaque antes do nome, preço à direita. Marcado: texto riscado e esmaecido,
  vai para "No carrinho".
- **Botão principal:** violeta sólido, texto branco 600. **Secundário:** superfície com texto branco.
- **Barra de comando:** campo "Fale ou digite" com câmera dentro, microfone violeta ao lado.
- **Folha:** sobe de baixo, título, conteúdo, botões no fim (Cancelar à esquerda, ação à direita).
- **Aviso (toast):** uma linha, com "Desfazer" em violeta quando der para desfazer.

## Voz do texto

Português do Brasil, frases curtas, verbo no começo: "Começar compra", "Tirar da lista".
Nada de jargão técnico na tela (Drive é "Google Drive"; sincronizar é "Sincronizado").
