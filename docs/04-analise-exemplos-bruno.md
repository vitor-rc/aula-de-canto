# 04 — Análise musical dos exemplos do Bruno

> Análise musical dos áudios do professor, não é uma decisão de produto.
> As decisões continuam em [01-visao-escopo.md](01-visao-escopo.md) e
> [03-referencias-vocalizes.md](03-referencias-vocalizes.md). As alturas e o tempo
> foram medidos por análise de pitch/onset do áudio; as palavras vêm do Whisper
> large-v3 e foram conferidas em trechos isolados. Onde a medição e a fala divergem,
> o texto aponta a divergência em vez de escolher uma interpretação.

## Resumo

- Só **dois** áudios têm exemplos efetivamente cantados: **22.03.17** (um padrão
  curto, com crítica à falta de acorde/pausa) e **22.04.19** (uma nota sustentada,
  para pedir duração por nota). Os áudios 17.02, 17.05 e 17.09 são só descrição
  falada; 22.05 é elogio, sem conteúdo musical.
- No 22.03, as alturas são claras: **Sol♯3–Dó4–Ré♯4–Dó4–Sol♯3** (1–3–5–3–1 em
  Lá♭ maior), seguidas de **Lá♯3–Ré4–Fá4** (1–3–5 em Si♭ maior). Ele canta as
  sílabas "um, dois, três…" por cima; a fala diz "1, 2, 3, 2, 1". A melodia
  medida **não** é 1–2–3–2–1 se os números forem graus da escala.
- O tempo medido é **≈82 BPM** (uma nota por tempo, com rubato), sem clique e sem
  BPM declarado. A passagem entre as duas frases tem só **~0,30 s** de silêncio —
  é exatamente o problema que ele aponta.
- O acorde/piano que ele pede **não existe** no exemplo cantado: ele imita
  "tchan, tchan" e fala em "acordes" no plural. A implementação agora oferece um
  ataque sustentado na base da próxima volta e **dois ataques** que fazem a
  transição da base anterior para a próxima, com o segundo durando o dobro do
  primeiro; a demo usa dois, mas o voicing ainda é uma aproximação, não uma
  transcrição.
- Em 22.04, a nota longa dura **~1,0 s**, contra ~0,2–0,4 s das vizinhas; o
  exemplo é livre, sem pulso estável. A vogal/sílaba é ambígua ("tchau"/"pam"),
  com formantes de vogal posterior arredondada; **não** há evidência de "vogal U".

## 22.03.17 — exemplo cantado (≈0:28–0:34)

### Transcrição das notas

| # | início | fim | nota (científica) | MIDI | grau | duração |
|---|---|---|---|---|---|---|
| 1 | 28,75 s | 29,36 s | Sol♯3 | 56 | 1 | 0,61 s |
| 2 | 29,46 s | 30,05 s | Dó4 | 60 | 3 | 0,59 s |
| 3 | 30,17 s | 30,74 s | Ré♯4 | 63 | 5 | 0,57 s |
| 4 | 30,90 s | 31,60 s | Dó4 | 60 | 3 | 0,70 s |
| 5 | 31,73 s | 32,22 s | Sol♯3 | 56 | 1 | 0,49 s |
| — | 32,22 s | 32,52 s | *silêncio* | — | — | 0,30 s |
| 6 | 32,52 s | 33,11 s | Lá♯3 | 58 | 1 (nova frase) | 0,59 s |
| 7 | 33,21 s | 33,80 s | Ré4 | 62 | 3 | 0,59 s |
| 8 | 33,90 s | 34,20 s | Fá4 | 65 | 5 | 0,30 s (cortada pela fala) |

- **Primeira frase:** Lá♭ maior, 1–3–5–3–1. **Segunda frase:** Si♭ maior,
  1–3–5 (ele interrompe para falar do "salto"/"tchan, tchan").
- A transposição entre as frases é de **+2 semitons** (tom inteiro), não de +1.
  Isso contrasta com a fala do 17.09 ("sequência de meio e meio tom") e com o
  default cromático do app. Não dá para concluir que o exercício dele transpõe de
  tom em tom; o exemplo pode ser só ilustrativo.
- As palavras isoladas soam como "um" (nota 1), "nóis/dois" (nota 2) e "três"
  (nota 3). Ou seja, ele está **contando as notas** ("primeira, segunda,
  terceira…"), não necessariamente nomeando graus da escala. Isso explica a
  diferença entre a fala "1, 2, 3, 2, 1" e a melodia 1–3–5–3–1. A intenção
  pedagógica (graus × posições) precisa ser confirmada com ele.

### Tempo e ritmo

- **≈82 BPM** pela média dos intervalos entre notas (0,69–0,83 s; ~0,736 s por
  nota). O detector automático oscila entre ~81 e ~85 BPM por causa do rubato.
- Cada nota ocupa aproximadamente **1 tempo**; a primeira frase inteira dura
  ~3,47 s (~4,7 tempos a 82 BPM). Não há nota final alongada, nem swing.
- Não há contagem preparatória audível no exemplo; ele começa a cantar direto.
- O fraseado é **legato**, com pequenas sobreposições entre notas; a última nota
  da primeira frase não é sustentada para preparar a respiração.

### Vogal/sílaba

- Ele canta sobre as sílabas de contagem ("um, dois, três"), com timbre de vogal
  posterior/arredondada; não é um vocalize em vogal definida.
- O exercício que ele nomeia no 17.02 é **vibração de lábios ("brrr")**. Essa é a
  única sílaba/veículo explicitamente associado a um vocalize.
- "Vogal U" não aparece nos áudios. Pode ser um exemplo genérico do app, mas não
  é uma transcrição do que o Bruno pediu.

### Piano/acorde na passagem

- No exemplo cantado **não há piano**: o trecho é só voz. Ele diz que "não tem os
  acordes", imita **"tchan, tchan"** e fala em "passagem de acordes" (plural).
- O pedido é claro: um sinal harmônico na passagem, que (a) dê tempo de respirar
  e (b) prepare a entrada da próxima volta. A harmonia exata, o número de ataques
  e a duração não são especificados.
- "Tchan, tchan" sugere **dois ataques**, não um único acorde sustentado. O app
  agora toca uma tríade maior com oitava: um ataque na base da próxima volta ou
  dois ataques, primeiro na base da volta que termina e depois na da próxima,
  com o segundo durando o dobro (`voltaGapChordHits`); a demo usa dois. O voicing e o número de ataques ainda
  precisam de confirmação do Bruno.

### Pausas

- O silêncio entre a última nota da primeira frase e a primeira da segunda é de
  **0,30 s** (~0,4 tempo a 82 BPM). Ele reclama exatamente disso: "a pessoa não
  tem tempo de respirar".
- A próxima entrada começa **0,79 s** depois do início da última nota (pouco mais
  de 1 tempo), então não há espaço para uma respiração confortável.
- Não há pausa dentro das frases; o problema é só a passagem entre voltas.

## 22.04.19 — nota sustentada (≈0:21–0:26)

| # | início | fim | nota | MIDI | duração |
|---|---|---|---|---|---|
| 1 | 21,67 s | 21,87 s | Mi3 | 52 | 0,20 s |
| 2 | 21,94 s | 22,13 s | Sol♯3 | 56 | 0,23 s |
| 3 | 22,14 s | 22,42 s | Lá♯3 | 58 | 0,28 s |
| 4 | 22,43 s | 22,86 s | Ré4 | 62 | 0,43 s |
| 5 | 23,43 s | 24,40 s | Ré4 | 62 | **0,98 s** |
| 6 | 24,50 s | 24,66 s | Lá♯3 | 58 | 0,17 s |
| 7 | 24,87 s | 24,99 s | Sol3 | 55 | 0,12 s |
| 8 | 25,05 s | 25,26 s | Ré♯3 | 51 | 0,22 s |
| 9 | 25,58 s | 25,74 s | Lá3 | 57 | 0,17 s |

- Não há pulso estável; é uma demonstração livre. A nota 5 é **~2,5–5×** mais
  longa que as vizinhas e é o exemplo do que ele quer poder configurar.
- O Whisper ouve "tchau" na nota longa e "tcharam pam pam…" na frase; os formantes
  (~F1 520–570 Hz, F2 ~850–890 Hz) apontam para vogal posterior arredondada
  ("ó/ô/au"), não para "i"/"u". A sílaba exata é inconclusiva.
- Não há piano nem pausa; o ponto é a **duração individual da nota**, não a
  respiração. A implementação atual (`noteBeats[]`) cobre esse pedido.

## 17.02, 17.05 e 17.09 — só descrição falada

- **17.02:** padrões falados **1–2–3–2–1** e **1–3–5–8–3–5–3–1**; exercício
  "vibração de lábios"; extensão definida pelo professor; nada de BPM, vogal ou
  exemplo cantado.
- **17.05:** controle de "pitch" e velocidade ("mais rápido, mais lento") pelo
  professor; nenhum BPM; nenhum exemplo cantado.
- **17.09:** "sequência de meio e meio tom, subindo e descendendo"; velocidade
  configurável; nenhum BPM; nenhum exemplo cantado.
- **22.05:** elogio à interface; sem conteúdo musical.

## Comparação com a lição de exemplo do app

> A demo foi revisada em 2026-12-12 depois desta análise; a coluna “Demo atual”
> reflete o app agora.

| Parâmetro | Fonte (Bruno) | Demo atual | Avaliação |
|---|---|---|---|
| Padrão 1 | 1–2–3–2–1 falado no 17.02 | 1–2–3–2–1 | ✅ fiel à fala |
| Padrão 2 | 1–3–5–8–3–5–3–1 falado | 1–3–5–8–3–5–3–1 (8 notas) | ✅ fiel à fala (preset exato) |
| Padrão cantado | 1–3–5–3–1 no 22.03 | 1–3–5–3–1 em “Contagem 1·3·5·3·1” | ✅ representado |
| Tempo | ~82 BPM medido, sem BPM declarado | 80 BPM na demo; 72 BPM é o default pedagógico de exercícios novos | ✅ arredondamento do medido; 72 continua escolha de produto |
| Extensão | não especificada para esses padrões | Dó2–Dó3, Ré2–Ré4 (arpejo/nota longa) e Fá2–Fá3 (BR) | ⚠️ exemplo plausível, mas não é evidência dos áudios |
| Vogal/sílaba | "vibração de lábios (brrr)" explícita | brrr + contagem ("um, dois, três…"); sem “vogal U” | ✅ U saiu da demo |
| Ritmo/duração | notas ~1 tempo, legato, sem alongar a última | exemplos falados/cantados sem última longa; “Nota longa no topo” separado, com o 8º grau em 2 tempos | ✅ recurso demonstrado sem contaminar o exemplo fiel |
| Passagem/piano | pede acorde, imita "tchan, tchan" (dois ataques) | 2 tempos de passagem + **dois ataques** (anterior → próxima) na demo; opção de um ataque ou dois no editor | ✅ direção e gesto agora representados; voicing exato a confirmar |
| Pausa | 0,30 s no exemplo, considerado curto | 2 tempos na demo; 1 tempo no exemplo de nota longa | ✅ resolve; a demo também mostra a alternativa curta |
| Transposição | fala em semitom; exemplo canta +2 semitons | +1 semitom (default inalterado) | ⚠️ ambiguidade a confirmar; não mudamos o default |
| Contagem | não mencionada | 3–2–1 | ⚠️ decisão de produto (doc 03), não fala do Bruno |

## Incertezas que valem uma pergunta ao Bruno

1. **Padrão:** o "1–2–3–2–1" que ele fala é o mesmo que ele canta (1–3–5–3–1)?
   Ele estava contando as posições das notas ou os graus da escala?
2. **Transposição:** o exercício sobe de **meio tom** (como no 17.09 e no app) ou
   de **tom inteiro** (como no exemplo cantado)?
3. **Passagem:** o app agora oferece um ataque sustentado e dois ataques
   (“tchan, tchan”). Qual deve ser o **default**: dois ataques (como na demo) ou
   um ataque? E qual voicing — tríade maior na base seguinte, I–V, outro?
4. **Duração da passagem:** a demo usa 2 tempos e o exemplo de nota longa usa 1.
   O 2 tempos dá ~1,46 s a 82 BPM; qual prefere como default?
5. **Última nota:** os exemplos falados/cantados da demo não alongam a última; o
   recurso de nota longa aparece num exemplo separado. Deve existir um default de
   nota longa para algum tipo de exercício?
6. **Vogal:** “vogal U” saiu da demo; ainda é um exercício real dele ou era só
   exemplo genérico do app?
7. **BPM:** 82 BPM foi o tempo do exemplo cantado; a demo usa 80 e o default de
   exercícios novos continua 72. 72 é o tempo pedagógico desejado para vibração de
   lábios?

## O que foi aplicado no app

- A demo agora tem 1–2–3–2–1, 1–3–5–8–3–5–3–1 (8 notas), o exemplo cantado
  1–3–5–3–1 e um exemplo separado de nota longa.
- O BPM da demo é 80; o default de exercícios novos continua 72.
- A vogal U saiu da demo; ficaram “brrr” e contagem.
- A passagem da demo usa dois ataques (base anterior → base da próxima); o
  editor oferece “Sem acorde”, “Um acorde sustentado” e “Dois ataques (tchan,
  tchan)”.
- A nota longa é uma opção por nota (`noteBeats`), com o exemplo no 8º grau.
- A transposição default continua +1 semitom e o count-in continua 3-2-1, ambos
  aguardando confirmação — não mudamos defaults que a análise não resolve.

## Pendências que dependem do Bruno

- Confirmar o **default** de ataques da passagem (a demo usa dois) e o voicing.
- Confirmar o **default** de duração da passagem (2 tempos) e se a nota longa deve
  ter um atalho/default.
- Confirmar transposição (+1 vs +2) e BPM pedagógico (72 vs 80).
- Dizer se “vogal U” é exercício real ou só exemplo genérico; por ora ele não
  aparece na demo.
