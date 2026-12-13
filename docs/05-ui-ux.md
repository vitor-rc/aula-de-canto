# 05 — UI/UX do player e do editor

> Revisão de interface feita depois do MVP. O objetivo era deixar a prática
> **simples e elegante**, com **animações curtas** e **continuidade** entre
> visão geral, contagem, canto, passagem e conclusão. As decisões abaixo são o
> contrato visual do app; o código vive em `app/src/ui/` e `app/src/index.css`.

## Princípios

1. **Uma ação principal por tela.** No aluno, o rodapé fixo concentra a ação
   (ouvir/parar/concluir); na visão geral, o CTA “Continuar” aponta para o
   próximo exercício incompleto.
2. **A tela explica o estado, não o histórico.** O aluno vê a nota atual, a volta
   atual e a extensão; os detalhes técnicos (notas/volta, duração, bases) ficam
   em chips e numa linha de apoio.
3. **Continuidade antes de espetáculo.** A partitura, o cartão de nota, a faixa
   de voltas e o piano mudam juntos. As animações explicam a mudança de estado
   em 160–240 ms; nada balança ou pisca sem motivo.
4. **Papel, tinta e um acento.** Creme para o fundo, verde para ação/progresso,
   âmbar para o “agora” (nota ativa, respiração, conclusão). Títulos em serif;
   controles em sans.
5. **Mobile primeiro.** O layout foi desenhado em 390×844 e 320×680; tablet e
   desktop reorganizam o mesmo conteúdo, sem criar uma segunda interface.

## Estados da prática

| Estado | Partitura | Cartão central | Piano | Rodapé |
|---|---|---|---|---|
| `idle` | volta atual + vizinhas nas bordas; primeira nota com anel tracejado | nota inicial + grau | interativo; faixa completa; primeira nota marcada | Ouvir e cantar; marcar feito; próximo |
| `count-in` | esmaecida, com disco 3‑2‑1 | “Entra em Dó2” + grau | “Prepare-se” | Parar (neutro) |
| `playing` | nota ativa em âmbar, próxima tracejada; auto-slide da volta | nota atual + grau | tecla ativa em âmbar, próxima em âmbar suave; auto-follow | Parar |
| passagem | desliza para a próxima volta; primeira nota tracejada | “Respire” + próxima nota | próxima tecla em destaque | Parar |
| `interrupted` | última volta | “Pausado” | interativo | Recomeçar |
| `ended` | última volta | “Muito bem!” | interativo | Próximo/Concluir lição (âmbar); Repetir; Feito |

- O **som/exercício** definido pelo professor (ex.: “brrr”, “contagem”) aparece
  como subtítulo do título quando acrescenta informação; quando é só repetição do
  título, fica oculto para não duplicar.
- A **partitura** é uma faixa horizontal com as voltas anterior, atual e próxima;
  a atual fica centralizada (88% da largura) e as vizinhas aparecem parcialmente
  nas bordas. Ao mudar de volta, a faixa desliza suavemente. O aluno também pode
  arrastar/rolar a faixa horizontalmente quando quiser espiar outra volta.
- Fora da execução (inicial, pausado ou concluído), **cada nota da volta atual é
  um botão**: clique, toque ou Enter toca aquela altura pontualmente, com alvo
  ampliado em volta da nota e anel no hover/foco. As voltas vizinhas continuam
  decorativas e não entram na tabulação.
- A faixa de voltas (até 24 voltas) usa um segmento por volta: verde para
  concluídas, âmbar para a atual, creme para as próximas. Acima de 24 voltas,
  vira uma barra contínua. A legenda mostra “volta X de Y” e “nota N de M” (ou
  “pronto”, “respire”, “preparando”, “pausado”, “concluído”).
- A linha de apoio abaixo dos chips guarda só o que não está em outro lugar:
  duração aproximada e, quando a lição usa bases diferentes da extensão cantada,
  a faixa de bases. Contagem de notas e de voltas já está no padrão e na faixa.
- O **piano** mostra uma faixa contínua que cobre a extensão do exercício
  **mais duas oitavas extras de cada lado**, com uma janela deslizante de ~8 a 17
  teclas, conforme a largura. As oitavas extras são limitadas ao teclado MIDI,
  nunca à extensão da lição: notas extremas continuam existindo e recebendo
  auto-follow. Durante a execução, ele rola suavemente apenas quando a nota atual
  chega perto da borda; fora da execução, o aluno pode rolar com dois dedos
  (touchpad) ou arrastar com o dedo. Todas as teclas visíveis são botões de
  preview quando a lição não está tocando — inclusive as bege, fora da
  extensão — e tocam uma nota pontual. O convite “deslize” só aparece quando a
  faixa realmente transborda.
- O foco por teclado no piano desenha o anel **dentro** da tecla (o scroller
  recorta o contorno externo) e o tab stop acompanha a nota onde a lição parou.
  Durante a execução, o piano decorativo fica fora da ordem de tabulação.
- A **nota ativa** tem um ciclo de vida visível: ataque (halo cresce), sustentação
  (halo estável) e saída (halo e anel se apagam). Um anel de progresso ao redor
  da nota avança durante a duração real dela, então notas de 1, 1½ ou 2 tempos
  mostram o tempo proporcional. Perto do fim, o próprio anel se desenrola numa
  linha translúcida, atravessa rapidamente até a próxima nota e se recolhe no
  novo anel de progresso, que já começa a contar a duração seguinte.
- A próxima nota **não** recebe figura pontilhada nem círculo extra: a
  transferência e a própria ordem do padrão já indicam qual vem. O pontilhado
  antigo foi removido para não competir com a animação principal.
- Fora da execução, clicar/tocar uma nota da partitura também toca a animação
  curta de preview, com a mesma linguagem de ataque, sustentação e saída.
- No fim do áudio, o exercício é **marcado como feito automaticamente** (o aluno
  ainda pode desmarcar em “Feito”). Isso mantém a visão geral coerente com o que
  acabou de ser cantado e simplifica o próximo passo.
- O botão “Próximo” no rodapé vira “Concluir lição” no último exercício; no
  estado `ended`, a ação primária é ir para o próximo/concluir.

## Movimento

| Momento | Efeito | Onde |
|---|---|---|
| troca de tela | fade de 200 ms (160 ms ao voltar) | `.screen-swap` |
| troca de exercício | fade + entrada do conteúdo | chave por exercício |
| troca de volta | a partitura desliza para centrar a volta | `.staff-scroll` |
| troca de nota | o nome da nota faz um fade curto (190 ms) | `.now-name` |
| nota ativa | halo com ataque/sustentação/saída + anel de progresso na duração da nota | `.staff-note-halo`, `.staff-note-progress` |
| passagem de foco | anel se desenrola em linha translúcida e se recolhe no anel seguinte | `.staff-transfer-path` |
| contagem | disco entra, número dá um pulo; anel pulsa | `.count-in-*` |
| progresso | segmento atual fica âmbar; concluídos viram verde | `.volta-seg` |
| piano | auto-follow só quando a tecla se aproxima da borda | `.piano-scroll` |
| conclusão | check com pop; CTA âmbar | `.row-number`, `.now-check` |

Tudo é desligado por `prefers-reduced-motion: reduce`, inclusive delays.

## Layout responsivo

- **≤ 560 px:** uma coluna; rodapé com ação principal em largura total e duas
  secundárias na linha de baixo; teclado de 122 px de altura.
- **560–699 px:** uma coluna com os mesmos componentes; o conteúdo respira.
- **≥ 700 px (retrato estreito):** pauta, transporte e piano empilhados, com
  largura limitada (640/620 px) para não esticar a pauta.
- **≥ 900 px (paisagem):** pauta e piano lado a lado, até 1180 px de largura;
  a nota atual e a faixa de voltas formam uma linha de transporte abaixo, antes
  do rodapé fixo. A partitura ganha espaço e as teclas do piano ficam com pan
  horizontal.
- **Paisagem curta (altura ≤ 560 px):** pauta e piano dividem uma faixa de
  136 px a 38vh; o piano vira coluna flex e o teclado nunca cobre o transporte.
  O rodapé fica em uma linha e, abaixo de 700 px de largura, o hint do piano é
  omitido para preservar a altura das teclas.
- **≤ 360 px e altura ≤ 620 px:** o piano sobe para antes da nota/progresso,
  para o teclado inteiro caber acima do rodapé fixo na primeira dobra; o rodapé
  fica opaco.
- O `main` da prática reserva espaço para o rodapé fixo; o editor reserva espaço
  para a barra fixa de link. Nenhum controle fica atrás das barras.

## Modo professor

- A página é dividida em três etapas visíveis: **1 A lição**, **2 Exercícios** e
  **3 Compartilhar**. O resumo mostra a contagem de exercícios, vocalizes e textos.
- Os blocos de exercício são **recolhíveis**: o cabeçalho mostra tipo, título e um
  resumo (categoria do texto ou padrão, extensão e BPM do vocalize). “Recolher
  todos”/“Expandir todos” alterna a lista inteira; novos blocos abrem já expandidos.
- **Biblioteca pesquisável** (`+ Da biblioteca`): busca por nome, categoria ou
  objetivo, filtros por categoria e cartões com a instrução. Serve tanto para
  adicionar um exercício novo quanto para trocar o texto de um bloco existente.
  O catálogo tem 22 exercícios de aquecimento, respiração/apoio, vibração,
  extensão, afinação e dicção.
- Cada bloco pode ser **duplicado** (útil para variações) e reordenado. As setas
  de mover desabilitam nas bordas; remover mostra um aviso com **Desfazer**.
  A barra fixa traz “Prévia” e “Copiar link”, com o aviso de endereço local/link longo.
- **Validação por bloco:** um erro de padrão/extensão aparece junto ao padrão e
  vira o selo “Corrigir” no cabeçalho, mesmo recolhido. A barra fixa conta os
  exercícios com problema e leva ao primeiro ao ser clicada.
- **Preview do professor** usa a contagem preparatória e duas voltas, com botão
  “Parar” e estado `aria-pressed`; o resumo mostra a sequência e a duração.
- A extensão tem botões **Ouvir** para as notas grave/aguda; o select do agudo
  só oferece notas acima da grave. O BPM tem slider + campo numérico (30–240).
- Lição sem exercícios ganha um **estado vazio** com as ações de adicionar, em vez
  do banner de rascunho recuperado; o link só orienta adicionar o primeiro exercício.
- O rascunho continua salvo em `localStorage`; o link do aluno só carrega o
  `exerciseId` do catálogo, não o texto inteiro.

## Acessibilidade

- Alvos de toque principais ≥ 44×44 px; as teclas brancas do piano ficam em
  ~34–44 px de largura e as pretas são mais estreitas (representação de um
  teclado real; a navegação por setas do grupo cobre o teclado).
- O teclado do piano usa **tabindex móvel**: um único ponto de tabulação; setas
  navegam entre as teclas, Home/End vão aos extremos. O anel de foco é desenhado
  por dentro da tecla para não ser recortado pelo scroller; na execução o piano
  decorativo sai da ordem de tabulação. Na partitura, cada nota da volta atual é
  um botão com `aria-label` (“Ouvir Dó2, grau 1”); as vizinhas seguem
  `aria-hidden`.
- A partitura tem `role="img"` com título/descrição; as voltas vizinhas são
  `aria-hidden` e a atual é a imagem principal. O piano não interativo expõe um
  resumo (“nota atual / próxima”) como `role="img"`. O progresso é um
  `progressbar` com labels; a região `aria-live` anuncia abertura, passagem e
  conclusão.
- Contraste mínimo 4,5:1 nos textos pequenos. O âmbar usa tinta escura
  (`--accent-ink`), não branco.
- O rodapé fixo respeita `safe-area-inset-bottom`; o topo, `safe-area-inset-top`.
- A biblioteca do professor é um `dialog` com foco inicial na busca, fecha com
  Escape ou clique no fundo e mantém os filtros como botões `aria-pressed`. Os
  blocos usam `aria-expanded`/`aria-controls` para anunciar o recolhimento.

## Limites conhecidos / próximos passos

- O navegador/gesto “voltar” do celular sai da lição; o retorno à visão geral é
  pelo botão da esquerda. Sincronizar histórico com a tela de prática é uma
  evolução possível (ex.: rota por exercício).
- O volume ainda não é persistido entre recarregamentos.
- As voltas vizinhas aparecem como recortes nas bordas; o conteúdo completo
  aparece ao deslizar. Se a leitura precisar de mais contexto, a faixa pode
  ganhar uma miniatura dedicada no futuro.
- A lição vazia tem estado próprio, mas links válidos sempre têm ao menos um
  exercício (o schema v1 exige).
