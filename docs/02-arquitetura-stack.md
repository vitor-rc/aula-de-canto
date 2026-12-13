# 02 — Arquitetura e stack (decisão do primeiro momento)

> Depende de [01-visao-escopo.md](01-visao-escopo.md). Status: **MVP implementado
> em `app/`** — editor, player via URL em duas telas (visão geral + prática),
> extensão configurável, padrão de 7↓ a 12ª, duração por nota, respiração/acorde
> entre voltas (um ou dois ataques), count-in, scheduler WebAudio e piano amostrado
> com fallback sintetizado, com testes de domínio/scheduler/piano/geometria
> musical/renderização.
> Build/lint/testes são verificados a cada alteração. O aceite de áudio num
> iPhone/iPad físico continua manual (chave de silencioso, ligação/background,
> carga das amostras). Se uma decisão mudar, atualizar este arquivo em vez de
> espalhar notas.

## Decisão (resumo de 30 segundos)

**Web app estático, sem backend, sem login, sem lib de state global.**
Vite + React + TypeScript, SPA que roda no navegador do celular/desktop.
A lição inteira (exercícios, padrões, extensão, BPM) viaja **codificada na URL**;
o professor gera o link no editor local e manda para o aluno por WhatsApp.
Áudio gerado por WebAudio com scheduler próprio: piano amostrado local
(Splendid Grand Piano, 14 raízes MP) e fallback para voz sintetizada, sem
Tone.js/Sampler lib. Persistência só no aparelho (`localStorage`): um rascunho do
professor e "feito/não feito" do aluno. Preferências persistentes e biblioteca de
presets entram apenas quando houver necessidade observada.

```mermaid
flowchart LR
  EDIT["Editor do professor\n(React, /criar)"] -->|LessonJSON v1| ENC["encodeLesson()\nUTF-8 → deflate → base64url"]
  ENC --> URL["Link #/a/…\n→ WhatsApp → aluno"]
  URL --> DEC["decodeLesson()\ninflate (se preciso) + valida v1"]
  DEC --> PLAYER["Player do aluno\n(lista de exercícios)"]
  PLAYER --> EXPAND["expandBlockPlan()\nnotas + durações + passagens"]
  EXPAND --> SCHED["AudioScheduler\nWebAudio lookahead"]
  SCHED --> PIANO["Piano amostrado\n14 raízes + reverb"]
  SCHED -.fallback.-> SYNTH["Voz síntese\n(oscilador + envelope)"]
  EDIT -.-> LS1[("localStorage\nrascunho atual")]
  PLAYER -.-> LS2[("localStorage\nprogresso")]
```

## Por que web, e por que não Flutter agora

O núcleo do app é **áudio musical agendado com precisão + texto**, distribuído
por um link de WhatsApp para o celular do aluno. Comparando as candidatas para
*este* problema (não em geral):

| Critério | Flutter Web | **React+Vite+TS (escolhido)** | SvelteKit / Next |
|---|---|---|---|
| WebAudio (síntese, scheduler lookahead, samples) | ⚠️ É possível via `js_interop`/`package:web`, mas exige mais código de cola e uma abstração específica para futuro nativo; players de arquivo/stream não resolvem o scheduler. | ✅ WebAudio é a API nativa da web; scheduler em TS é direto e testável. | ✅ Igual ao React (web), mas... |
| Microfone/pitch (fase 2) | ⚠️ Compartilha as diferenças de browser e adiciona interop; não é uma limitação exclusiva do Flutter. | ✅ `getUserMedia` + YIN/autocorrelação é o caminho padrão, ainda com atrito de permissão/Safari. | ✅ |
| Lição na URL + UI web | ⚠️ Rotas funcionam, mas renderização por canvas torna seleção/busca/DOM menos naturais; acessibilidade existe e precisa ser validada. | ✅ `location.hash`/URLSearchParams e HTML semântico são naturais. | ✅ SvelteKit também gera estático; a escolha é ecossistema/equipe, não obrigação de SSR. |
| Aluno abrir no celular pela 1ª vez | ⚠️ Download de vários MB de runtime CanvasKit antes de cantar a primeira nota. | ✅ Bundle inicial pequeno (dezenas–centenas de KB), HTTPS estático. | ✅ Svelte é leve; Next é pesado para isto. |
| Custo neste repo (contexto, não critério durável) | ❌ Exigiria SDK/toolchain e reescrever o MVP existente. | ✅ MVP e toolchain já existem neste diretório. | ⚠️ Reescreveria uma UI já implementada, sem ganho funcional claro. |
| Futuro Android/iOS | ✅ É o forte do Flutter. | ⚠️ Não é nativo: converte-se via **Capacitor** (embrulha este mesmo SPA) quando precisar de loja/push — ver "migração". | ⚠️ Idem. |
| Backend depois? | Neutro | ✅ Este formato de `LessonJSON v1` vira payload de API sem retrabalho; a compressão do link é só transporte. | Neutro |

**Conclusão:** Flutter só se paga quando o app for **nativo de verdade**
(push confiável, áudio em background, lojas). Para provar o conceito didático o
endereço é web; pagar o custo Flutter agora é pagar pelo futuro hipotético com
a parte mais difícil do produto (áudio web) justamente pior resolvida.
SvelteKit/Next resolvem bem, mas trazem infraestrutura de servidor/roteamento
desnecessária para um SPA estático sem backend — complexidade sem retorno no MVP.

`rea-agents`: **não vale aqui.** REA é para engenharia reversa de artefato
pronto (binário nativo, app Electron, bundle JS empacotado): não há artefato —
são transcrições e um demo público já descritos. Gastar contexto/budget
dissecando o bundle de um app de referência seria lento, juridicamente cinzento e não
muda nenhuma decisão acima (o conceito já está nos vídeos). Reservar REA para
se um dia precisar analisar um app binário fechado (ex.: o app de afinação que
o Bruno usa). Não conectar o REA a este repo agora.

## Estado sem backend e sem "global state app" (sem Redux/Zustand/Context)

Resposta direta à dúvida: **no MVP não precisamos nem de backend nem de lib de
estado global.** Precisamos de estado *separado em 3 camadas*, cada uma com
dono claro — é isso que evita o emaranhado depois:

| Camada | O que é | Onde mora | Sobrevive a quê |
|---|---|---|---|
| 1. Lição (fonte da verdade do conteúdo) | `LessonJSON v1` completa, imutável | **URL** (`#/a/…`) | Compartilhável; é o que o professor envia e o aluno executa |
| 2. Estado de UI efêmero | exercício tocando, nota atual do vocalize, aba aberta, rascunho sendo editado | `useState`/`useReducer` no componente/página | Não persiste; some ao recarregar (ok) |
| 3. Persistência no aparelho | rascunho atual do professor e progresso ("feito") do aluno | `localStorage`, chaves namespaced | Recarregamento e reabertura no mesmo aparelho/browser |

Regras para o agente: nada de Context global "para tudo"; estado sobe só quando
dois componentes irmãos precisarem de fato compartilhar ( nesse caso prop ou
um reducer na página, ainda sem lib). Adotar Zustand só se surgirem ≥3 áreas
independentes mexendo no mesmo estado de UI — gatilho explícito, não agora.

## A lição na URL — desenho e limites honestos

Formato: `https://<host>/#/a/<payload>` onde
`payload = "z" + base64url(deflate(UTF-8(JSON)))` de uma `LessonJSON{v:1,…}`.
Links legados sem o prefixo `z` continuam sendo lidos como
`base64url(UTF-8(JSON))` puro; o prefixo distingue os dois transportes. A
compressão usa `fflate` (deflate síncrono, ~8 KB no bundle) e foi adotada quando
a demo com cinco blocos passou de 2.100 caracteres para ~700. Fragmento (`#`) e
não query `?l=`: o payload nunca vai ao servidor (host estático não precisa de
fallback de rota, funciona em GitHub Pages/qualquer pasta), e copiar/colar o link
preserva tudo.

- **Prós:** zero cadastro para o aluno (clicou no WhatsApp, cantou); professor
  gera link na hora; hosting estático grátis; bug report = colar o link;
  nenhuma conta/senha para vazar.
- **Limites aceitos conscientemente no MVP:**
  - **Tamanho.** URLs confortáveis até ~2.000 caracteres (limites práticos de
    browsers/mensageiros). Orçamento: ids do catálogo (`exerciseId`) em vez de
    texto longo dentro do link; medir a URL completa no editor e avisar o professor
    se passar do orçamento. A compressão deflate foi adotada quando a medição da
    demo com cinco blocos pediu (de ~2.140 para ~706 caracteres), mantendo o
    decoder dos links antigos sem prefixo.
  - **Sem revogação nem trava de edição.** Quem tem o link tem a lição para
    sempre, e um aluno esperto pode editar o payload e pôr a extensão onde
    quiser — furando o princípio "professor controla". No teste de conceito
    com alunos de confiança do Bruno isso é aceitável e deve ser dito; é o
    preço explícito de não ter backend. A visão completa do Bruno (liberação
    por aluno, perder acesso ao sair) **exige** backend — fase 3, e o
    `LessonJSON v1` de hoje foi desenhado para virar o payload dessa API.
  - **Sem sincronia:** progresso do aluno não volta ao professor no MVP
    (fica no `localStorage` dele). Rubrica de aceite abaixo assume isso.
- **Versionamento obrigatório desde o dia 1:** `{v:1}` no payload; decoder
  distingue versão futura de conteúdo inválido. Decoders antigos precisam continuar
  disponíveis; mudança de semântica exige nova versão e links antigos como fixtures.
  Campos aditivos podem permanecer em v1 quando têm default legado explícito:
  `rangeMode` ausente = `'base'`, `countInBeats` ausente = `0`, `noteBeats` ausente =
  `beatsPerNote`, `voltaGapBeats` ausente = `0`, `voltaGapChord` ausente = `false` e
  `voltaGapChordHits` ausente = `1` (acorde sustentado).
  O codec só mantém `voltaGapBeats`/`voltaGapChord` quando há passagem e
  `voltaGapChordHits` quando são dois ataques, para não inflar links de exercícios
  que emendam voltas. Compatibilidade: o app atual lê links antigos (sem `z`) e
  novos; o contrário **não** é garantido — um cliente antigo em aba/bundle em cache
  não decodifica o prefixo `z` e pode rejeitar offsets fora de ±12. Como não há
  service worker/PWA, recarregar pega a versão atual; links novos exigem o app atual.
- **Catálogo append-only:** um link referencia `exerciseId`, então editar/remover
  esse conteúdo mudaria uma lição antiga. IDs existentes não são reutilizados nem
  alterados semanticamente; uma revisão pedagógica relevante cria outro ID.

## Motor de áudio do vocalize

Peças isoladas e testáveis, sem React dentro:

1. `expandPattern({pattern, lowMidi, highMidi, rangeMode, stepSemitones, direction})`
   → lista de notas MIDI na ordem de execução. Em `'base'`, as bases vão de
   `lowMidi` a `highMidi`; em `'sounding'`, `getBaseRange()` desloca esses limites
   pelos offsets mínimo/máximo para conter todo o padrão. Em `asc-desc`, volta
   descendo sem repetir o topo. Offsets aceitos: `-24..+24` (paleta principal do
   editor: `7↓` a `12`; a entrada “Outra nota” aceita qualquer semitom, como `+18`
   para oitava e meia cromática). A matemática fica fora do React e tem testes
   golden, incluindo offsets negativos,
   compatibilidade sem `rangeMode` e desenhos maiores que uma oitava.
   `buildPlaybackPlan()` transforma notas + durações por nota + passagem entre
   voltas numa linha do tempo (`note`/`gap`) usada pelo scheduler e pelas telas.
   Cada `gap` carrega o acorde de respiração opcional (tríade maior na base da
   próxima volta), quantos ataques (1 sustentado ou 2), e não entra depois da
   última volta. `planDurationSeconds()` é a fonte única do total mostrado no
   editor/player. A análise da fonte (doc 04) motivou a demo com dois ataques e a
   opção no editor; o default de exercícios novos segue um ataque até confirmação
   do Bruno.
2. `PianoSampler`: piano amostrado local (Splendid Grand Piano, camada MP, domínio
   público — ver `app/public/audio/piano/NOTICE.txt`). São 14 raízes MIDI com passo
   de 6 semitons; `nearestRoot()` escolhe a mais próxima e `playbackRate` transpõe o
   resto. O carregamento é `fetch` + `decodeAudioData`, com cache por raiz, progresso
   e subconjunto apenas das raízes necessárias. Ataque ~4ms, release ~120ms, velocity
   fixa ~82 (uma única camada), acento pequeno na primeira nota, sem pedal/sustain.
   Reverb estéreo sintético de ~1s com mix ~10% e gain master, sem bibliotecas.
   O Player pré-carrega no mount (contexto suspenso), mostra `carregadas/total` e só
   habilita o play quando as raízes necessárias terminam; falha libera o fallback.
3. `AudioScheduler`: toca a linha do tempo do plano (notas e passagens) usando o
   relógio do `AudioContext` com lookahead (~0,12s agendado, timer de 25ms) — nunca
   `setTimeout` como relógio do áudio. Count-in usa `60 / bpm` por clique e entrega
   a contagem regressiva 3-2-1 na UI (4-3-2-1 em links legados); a primeira nota
   entra no tempo seguinte ao “1”. O clique é ruído band-pass ~3 kHz + seno curto,
   com acento no último tempo, deliberadamente distinto do piano. Duração de cada
   nota = `60 / bpm` × `noteBeats[i]` (ou `beatsPerNote`); a passagem usa o mesmo
   relógio, com acorde em ganho menor e leve folga antes da próxima nota. Eventos
   atrasados por volta do background são pulados, não rajados; `setTimeout` só
   reflete callbacks na UI.
4. Fallback sintetizado: se download/decode falhar (ou uma raiz necessária não
   estiver pronta), o exercício inteiro usa oscilador triângulo/seno + envelope
   atual. O fallback é explícito (`lastEngine`/estado do Player) e testado; o app
   nunca fica sem áudio. `AudioContext.resume()` no gesto do primeiro toque —
   exigência do Safari/iOS. O scheduler só inicia com estado `running`; falha chama
   `onError`, e esconder a aba chama `onInterrupt`, não `onEnd`.

Microfone/pitch (fase 2) entra como peça separada (`PitchDetector` YIN sobre
`getUserMedia`, calibration de latência como no demo de referência) sem
tocar no scheduler — mais um motivo para mantê-los desacoplados desde já.

## Estrutura de repo proposta (poucos diretórios, agente navegável)

```
├── README.md                  ← porta de entrada (ler primeiro)
├── docs/
│   ├── 01-visao-escopo.md     ← o que/porquê (do Bruno)
│   ├── 02-arquitetura-stack.md← este arquivo (como)
│   ├── 03-referencias-vocalizes.md← evidências de mercado (extensão/count-in)
│   ├── 04-analise-exemplos-bruno.md← análise musical dos exemplos
│   └── 05-ui-ux.md            ← contrato visual, estados e acessibilidade
└── app/                       ← Vite + React + TS (MVP implementado)
    ├── public/audio/piano/    ← 14 amostras + NOTICE (domínio público)
    ├── public/NOTICE.txt      ← atribuição da clave e das amostras
    └── src/
        ├── domain/            ← tipos Lesson/Block + schema v1 + encode/decode URL
        ├── audio/             ← expandPattern, PianoSampler, AudioScheduler, fallback synth
        ├── content/           ← catálogo de exercícios de texto (exerciseId → texto)
        └── ui/                ← páginas + musicVisual + components (piano, pauta e strip de voltas)
```

Rotas por hash, sem lib de roteador no MVP (são 2–3): `#/` (início/preparo),
`#/criar` (editor do professor), `#/a/<payload>` (player do aluno). Se as rotas
passarem de 5, trocar por router é troca pequena e localizada.

## Interface do aluno (fase visual)

A rota `#/a/<payload>` tem duas telas no mesmo estado local, sem URL extra:

1. **Visão geral:** título da lição, progresso segmentado, “Continuar: próximo
   não feito” e lista compacta agrupada em Vocalizes e Leitura e respiração.
   Linhas mostram número, título, meta curta, check de feito e chevron.
2. **Prática:** cabeçalho com voltar, título, posição e volume em `details`;
   metadados do exercício (incluindo bases quando diferem da faixa cantada);
   partitura de um ciclo do padrão, com figura diferente para nota curta/longa;
   linha da nota atual (nome serifado, grau, nota/volta); piano de uma oitava com
   auto-follow; barra fina de progresso; rodapé fixo com ouvir/parar, repetir no
   fim, marcar feito e próximo. Práticas de texto não têm piano e mostram instrução,
   passos, aviso, marcar feito e próximo.

Estados: `idle` (primeira nota contornada, sem tecla acesa), `count-in` (partitura
esmaecida, overlay 3-2-1, sem nota ativa), `playing` (nota ativa âmbar, próxima
tracejada; na passagem, subestado de respiração com cartão “Respire” e próxima
nota no teclado), `ended` (“Muito bem!”, sem navegação automática) e `interrupted`
(banner ao sair do app e recomeçar). O piano é decorativo/aria-hidden durante a reprodução;
em idle/ended/interrupted as teclas são botões com preview. A pauta é SVG próprio,
com role/title/desc, sem biblioteca de notação.

Tokens: fundo creme, tinta verde-escura, primário esmeralda, âmbar de nota ativa;
serif do sistema só em títulos/nota; movimento com `prefers-reduced-motion`. O
layout vai a duas colunas em paisagem ≥900px. A clave de sol é um path do arquivo
Wikimedia Commons `File:Treble_clef.svg` (autor Tlusťa, domínio público), com
atribuição em `app/public/NOTICE.txt` (e detalhes das amostras em
`app/public/audio/piano/NOTICE.txt`).

## Deploy e operação do MVP

Build estático (`npm run build`) em qualquer host de arquivos (GitHub Pages,
Netlify, Cloudflare Pages, até uma pasta servida localmente). Sem variáveis de
ambiente, sem segredos, sem banco. PWA (instalar na tela inicial do celular,
funcionar offline) é upgrade barato na fase 2 — não bloqueia o teste de conceito.

## Migração futura (para o presente não virar armadilha)

| Quando… | Gatilho concreto | Movimento (sem reescrever o domínio) |
|---|---|---|
| Backend/sync | Bruno precisar revogar acesso, liberar por aluno no servidor, ou ver quem treinou | `LessonJSON v1` vira `POST /lessons`; link vira `#/a/<id-curto>`; editor/player reusam o mesmo formato |
| Nativo Android/iOS | Push de lembrete confiável, áudio em background, publicar nas lojas | **Capacitor** pode embrulhar o SPA e preservar domínio/UI; áudio em background, WebView, push e plugins exigem adaptação/testes nativos. Flutter só se houver razão de UX nativa além disso |
| Pitch/rítmo (fase 2) | Bruno validar que afinação visual engaja (G1) | `PitchDetector` novo ao lado do scheduler; UI de feedback sobre a nota atual que o scheduler já conhece |

## Roadmap mínimo e critério de aceite do teste de conceito

1. **Protótipo do núcleo:** preset 1-2-3-2-1, extensão e BPM ajustáveis, tocar a
   sequência inteira no celular (sem editor completo, sem texto ainda).
2. **Editor do professor:** montar lição (blocos de texto do catálogo +
   vocalizes com preset/editor de cliques), gerar link dentro do orçamento.
3. **Teste real:** Bruno manda o link por WhatsApp para um aluno de verdade;
   o aluno abre no navegador do celular, sem cadastro, e canta o vocalize na
   extensão/BPM definidos. **Aceite:** Bruno consegue trocar o exercício e
   gerar link novo em < 2 minutos, sem gravar áudio nenhum; aluno não precisa
   instalar nada. Se isso passar, o conceito está provado — fase 2.

## Riscos conhecidos

- **Safari/iOS/iPadOS:** `AudioContext` travado até gesto do usuário, decode/carga
  de samples e interrupções de áudio pedem teste físico; `getUserMedia` (fase 2) tem
  fricção de permissão. Mitigar testando num iPhone/iPad desde o protótipo.
- **Amostras indisponíveis:** download/decode pode falhar (rede, codec, cache); o
  fallback sintetizado mantém o exercício audível e o Player mostra o estado.
- **Link gigante demais** (muitos exercícios com texto embutido, `noteBeats` por
  nota): mitigado por catálogo com `exerciseId` + aviso de orçamento da URL
  completa no editor; arrays por nota só são gravados quando alguma nota difere
  da duração padrão.
- **Nome de nota com oitava trocada** (BR vs científica): mitigado com MIDI como
  verdade única e testes golden no `expandPattern` (G6).
- **Aluno edita a URL** para mudar a própria extensão: aceito no MVP, documentado
  acima; só backend resolve (fase 3).

## Decisões registradas (resumo para o agente não relitigar)

1. Web (React+Vite+TS) agora; Flutter/Capacitor só com gatilho nativo real.
2. Sem backend, sem login, sem lib de state global — URL + `useState`/reducers
   locais quando necessário + `localStorage`.
3. Lição = JSON versionado (`v:1`) com deflate + base64url no fragmento (prefixo
   `z`; links antigos sem prefixo continuam válidos); catálogo externo.
4. Áudio = WebAudio próprio: piano amostrado local (Splendid Grand, domínio
   público) com reverb sintético e fallback sintetizado; scheduler por relógio de
   contexto; sem libs de áudio.
5. Extensão é configurável (`sounding` para novos, `base` para links antigos) e
   count-in é configurável (3 para novos, 0 para links antigos; 4 legado mantido).
6. Padrão aceita `7↓` a `12` na paleta, qualquer semitom `-24..+24` na entrada
   avançada e o mesmo intervalo no schema; duração por nota (`noteBeats`) e
   passagem (`voltaGapBeats` + `voltaGapChord` + `voltaGapChordHits`) são
   aditivas, com defaults legados explícitos.
7. Link por lição é suficiente no MVP; perfil/liberação por aluno só com backend.
8. REA fora deste projeto greenfield; as fontes brutas ficam fora do repositório
   publicado — decisões vivem nos docs, não nas transcrições.
