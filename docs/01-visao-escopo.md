# 01 — Visão e escopo do app de Estudos de Canto

> Fonte principal: áudios do Bruno transcritos em `ideias-bruno/transcricoes/whisper-large-v3-mlx/*.txt`
> (3 áudios, 2026-12-11). Inspiração secundária: `downloads/transcricoes/*.txt`
> (demos de apps de vocalize e do Guilherme Vareschini). Este doc destila essas fontes;
> a decisão de stack está em [02-arquitetura-stack.md](02-arquitetura-stack.md).

## Objetivo central (nas palavras do Bruno)

Facilitar o aluno a estudar: todos os exercícios dele, **nas extensões dele, do jeito
dele**, organizados e fáceis, "na palma da mão" no celular. A desculpa para não
estudar pode ser muitas, mas não a falta de um material organizado, fácil e simples.

## O princípio que diferencia dos apps de vocalize existentes

Apps de vocalize gratuitos já existem: o aluno escolhe a extensão, o app toca o
pianinho subindo de tom, sem checar nada. Isso **não** resolve o problema do Bruno.

O pulo do gato é o **controle do professor, não do aluno**:

- Bruno (professor) define, por aluno e por exercício: o **padrão** (ex.: 1-2-3-2-1),
  a **extensão** (nota grave → nota aguda), a **velocidade** (BPM) e a **ordem**.
- O aluno abre o app/link e vê **somente os exercícios dele**, prontos. Ele não
  escolhe tom — se autorregular, pode pôr grave/agudo demais e se machucar.
- Na semana seguinte, Bruno troca o exercício no perfil/plano do aluno (remove o
  antigo, libera o novo) do painel dele.

> "Eu não quero que o aluno abra lá e tenha todos os vocalizes que o Bruno costuma
> passar para os alunos dele, e aí ele autorregula." — Bruno, áudio 17.05.58

## Atores e fluxos

```mermaid
flowchart LR
  PROF["Bruno (professor)\nmodo editor"] -->|monta padrão + extensão + BPM\npor exercício| EDITOR["Editor de lição"]
  EDITOR -->|gera link da lição| LINK["URL da lição\n(WhatsApp)"]
  LINK --> ALUNO["Aluno\n(player, somente leitura)"]
  ALUNO -->|toca exercício| AUDIO["Áudio do vocalize\nna extensão dele"]
  ALUNO -.->|marca exercício feito\n(só no aparelho dele, MVP)| PROG["Progresso local"]
```

Fluxo do professor: cadastra/libera exercícios → aluno vê só os liberados →
semana nova, troca o que está liberado. Fluxo do aluno: abre → lista dos
"áudios de exercícios" dele → clica, canta junto, terminou, vai para o próximo.

## O que entra / o que não entra

| | Item | Fase |
|---|---|---|
| ✅ | **Vocalizes com padrão + extensão + BPM definidos pelo professor**, aluno só toca | MVP (núcleo) |
| ✅ | **Exercícios de texto** (respiração, dicção, rotação de língua, LaxVox...): catálogo ou texto livre, liberado por aluno | MVP |
| ✅ | Professor usa presets ou monta o padrão na lição e ajusta extensão/BPM | MVP; biblioteca própria reutilizável fica para necessidade observada |
| ⏳ | Vídeo curto de 30s acoplado a um exercício de texto (opcional; texto sozinho resolve) | Fase 2 |
| ⏳ | Feedback visual de afinação com microfone (nota no tom / quase / fora; estilo "Guitar Hero de voz" de apps de referência, ex.: "Thing O Matter") — Bruno: *"não me faz muita diferença… momento dois"* | Fase 2 |
| ⏳ | Jogos musicais: ritmo (repetir tap na bolinha), afinação gamificada com níveis | Fase 2 |
| ⏳ | Streak/sequência de dias, lembrete "só 15 minutos hoje" (estilo Duolingo) | Fase 3 |
| ⏳ | Sincronização de lições/notas, notificações, cadastro/login com liberação e revogação de acesso | Fase 3+ (backend) |
| ❌ | Gestão: pagamentos, lembrete de pagamento, agenda, fluxo de caixa | **Fora** |
| ❌ | Resumo por IA de aulas gravadas, gravar/enviar aula | **Fora** |
| ❌ | Plataforma de curso online / videoaulas como produto (módulos para vender curso) | **Fora** |
| ❌ | Aluno escolher extensão/padrão livremente | **Fora por princípio** (ver acima) |

## App de referência — o que aproveitar do conceito, o que ignorar

Dos demos públicos de apps de vocalize e dos vídeos transcritos:

- **Aproveitar (conceito):** professor toca/clica o padrão uma vez → sistema
  transpõe sozinho para a extensão de cada aluno (sobe meio tom a cada volta) →
  aluno canta junto. Editor de padrão com notinhas arrastáveis quando a duração
  sai imprecisa; importar MIDI ou tocar em teclado MIDI/computador são meios,
  não o produto.
- **Ignorar:** tudo de gestão (preço R$ 197/mês+, cobranças, agenda, 10 GB/aluno),
  e o feedback de afinação como requisito do MVP (é o headline comercial deles;
  para o Bruno é fase 2).

## Modelo de domínio (mínimo do MVP)

```mermaid
flowchart TD
  L["Lesson (lição/plano enviado ao aluno)\n{ v:1, title, student?, blocks[] }"]
  L --> T["TextBlock\n{ type:'text', exerciseId?, title, instruction }"]
  L --> V["VocalizeBlock\n{ type:'vocalize', title, pattern[], lowMidi, highMidi,\n  rangeMode, stepSemitones, bpm, beatsPerNote, countInBeats, direction }"]
  T -.->|exerciseId referencia| CAT["Catálogo de exercícios\n(textos versionados no repo)"]
```

- `Lesson`: a unidade enviada ao aluno. Hoje é serializada na URL (ver doc 02);
  amanhã pode virar o corpo de uma API sem mudar o formato.
- `pattern`: sequência de **offsets em semitons** a partir da nota-base da volta.
  No editor atual, os botões representam **graus da escala maior**, convertidos
  para semitons no formato salvo: `1-2-3-2-1` → `[0,2,4,2,0]` e
  `1-3-5-8-5-3-1` → `[0,4,7,12,7,4,0]`. Também há preset para a sequência
  `1-3-5-8-3-5-3-1` transcrita do Bruno. Isso é independente da transposição
  cromática **entre voltas** (G2).
- `lowMidi`/`highMidi`: limites definidos pelo professor, interpretados conforme
  `rangeMode`: em `'base'`, limitam a primeira/última nota-base e o padrão pode
  ultrapassá-los; em `'sounding'`, limitam a nota mais grave/aguda realmente
  cantada, e as bases são derivadas de `base + offsets`. O default para exercícios
  novos é `'sounding'`; links antigos sem o campo usam `'base'` para não mudar de
  significado. **Internamente só MIDI number**; nome da nota e oitava são camada
  de exibição (Dó2 = C3 científico = MIDI 48 na notação adotada).
- `countInBeats`: cliques de preparação antes da primeira nota. Exercícios novos
  usam 3 (contagem 3-2-1); links antigos sem o campo usam 0, e links que já tinham
  4 continuam com 4 (contagem 4-3-2-1) para não quebrar o seletor nem o áudio.
- Catálogo: textos longos de respiração/dicção/LaxVox moram num arquivo de
  conteúdo no repo, referenciados por `exerciseId`. Na URL vai só o id + título/
  instrução curta do bloco — isso mantém o link curto (ver limites no doc 02).

## Glossário rápido

- **Vocalize**: exercício cantado sobre vogal/som (ex.: vibração de lábios) que
  percorre um padrão de notas subindo/descendo de tom.
- **Padrão**: a fórmula melódica de uma volta (1-2-3-2-1, 1-3-5-8-3-5-3-1…).
- **Volta**: uma repetição do padrão numa nota-base; a extensão inteira é a
  sequência de voltas transpostas.
- **Extensão/tessitura**: do grave ao agudo que o professor liberou para aquele
  aluno naquele exercício.
- **LaxVox**: exercício com tubo de ressonância (texto + instrução, sem áudio guiado).

## Perguntas de grill — padrões/decisões a confirmar com o Bruno

Cada uma tem um **default proposto** para o agente não bloquear; mudar a resposta
muda só o ponto indicado.

| # | Pergunta | Default proposto | Se mudar |
|---|---|---|---|
| G1 | Feedback de afinação por microfone entra no MVP? | **Não** (Bruno: "momento dois"). MVP é só áudio-guia, sem permissão de microfone. | MVP dobra: `getUserMedia` + detector de pitch (YIN/autocorrelação), calibração de latência, atrito no iOS Safari. |
| G2 | A transposição **entre voltas** é cromática ou por degraus da escala? | **Cromática** — app de referência: "sobe meio tom a cada volta"; `stepSemitones=1`. Os intervalos internos do padrão continuam sendo definidos separadamente, hoje por graus da escala maior no editor. | Trocar apenas o gerador das bases das voltas; não mudar os offsets do padrão. |
| G3 | Como Bruno cria um padrão novo no MVP? | Presets prontos (1-2-3-2-1, 1-3-5-8…) + editor simples de clicar notas numa faixa de 1 oitava, com preview. Importar MIDI = fase 2 (Bruno: "desenhar na plataforma é mais fácil; MIDI é uma vez só"). | MVP atrasado por parser MIDI + quantização de tempos. |
| G4 | A extensão sobe e **desce** (sobe até o topo, volta descendo) ou só sobe e reinicia? | Campo `direction: 'asc-desc'` como default. | Só muda o gerador de sequência de voltas. |
| G5 | Timbre do áudio-guia: piano amostrado ou síntese simples (seno/triângulo)? | **Piano amostrado** (Splendid Grand Piano, camada MP, domínio público; 14 raízes locais em `app/public/audio/piano/`), com **fallback para a síntese WebAudio** se download/decode falhar. Sem Tone.js/Sampler lib. | Trocar a fonte de samples ou o mapeamento de raízes; o scheduler e os links não mudam. |
| G6 | Nome das notas na tela: notação brasileira (Dó) ou científica (C)? | **Dó/Ré…** com oitava pequena (Dó3), público brasileiro; MIDI é a fonte da verdade por baixo. | Só camada de formatação. |
| G7 | Modo professor protegido por login? | Não no MVP — quem abre o editor local gera link, igual a qualquer gerador de link. Aceitável no teste de conceito. | Exige backend/conta (fase 3). |
| G8 | Bruno edita a lição pelo celular ou pelo computador? | Editor usável nos dois, mas pensado desktop-first (montar padrão é tarefa de bancada). | Priorizar touch/teclado virtual no editor. |
| G9 | A extensão limita as bases ou todas as notas cantadas? | **Configurável por exercício** (`rangeMode`), pois os dois usos existem. Novo vocalize: `'sounding'`; links antigos: `'base'`. Player/editor sempre mostram a extensão cantada e, se diferente, as bases. | Afeta `getBaseRange()`, validação, payload, rótulos e resumo das faixas; não exige outra versão de URL porque o default legado é explícito. |
| G10 | Há preparação antes de cantar? | **3 cliques (3-2-1)** em exercícios novos, configurável para 0/2/3. Links antigos sem `countInBeats`: 0; links com 4 continuam 4 (4-3-2-1) e aparecem como opção legada. O clique é percussivo e distinto do piano; a primeira nota entra no tempo seguinte ao “1”. Pausa entre voltas não entra sem necessidade observada. | O scheduler já usa o mesmo relógio para cliques e notas; ajustar o campo não muda o domínio. |
