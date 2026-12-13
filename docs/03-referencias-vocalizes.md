# 03 — Referências de extensão e preparação em vocalizes

> Pesquisa de apoio às decisões G9/G10/G11 do [01-visao-escopo.md](01-visao-escopo.md).
> Não é revisão sistemática nem recomendação clínica. O comportamento do app deve
> ser validado com os exercícios reais do Bruno.

## Extensão: bases das voltas × notas cantadas

As duas representações são úteis, mas não são intercambiáveis:

- **Extensão sonora (`sounding`)**: todas as notas do padrão ficam dentro do grave
  e do agudo configurados. É o default para exercícios novos.
- **Bases das voltas (`base`)**: os limites valem para a tônica de cada repetição;
  arpejos, oitavas e outros desenhos podem ultrapassar essas notas. É o default de
  links antigos, cuja matemática original já era essa.

Exemplo em **notação científica**: num padrão com offset de oitava, bases C3–C5
podem produzir C6; extensão sonora C3–C5 limita a última base a C4. Na notação
brasileira adotada pelo app, essas notas são Dó2–Dó4, Dó5 e Dó3, respectivamente.
Por isso editor e player mostram a faixa realmente cantada e também a faixa das
bases quando elas diferem.

Evidências de mercado que favorecem a extensão sonora como default de novos
exercícios:

- Demo público de app de vocalize consultado em 2026-12-11
  (página “vocalize”): “Sua voz — Faixa C4 a G5” e transposição “dentro da extensão
  de cada aluno”. A transcrição local do tutorial
  do Guilherme descreve início/fim da tessitura do vocalize; a leitura absoluta é
  consistente, embora a tela não torne isso uma prova documental.
- [Kanth](https://kanth.nathanielschool.com/): o exercício percorre “your range”
  e começa/termina dentro dela, meio tom por vez.
- [Voxwarm](https://apps.apple.com/by/app/voxwarm-vocal-warm-up/id6796622537):
  descreve transposição dentro do “span”, sem pedir notas fora da faixa informada.
- [Vocal Driller](https://www.bedroomproducer.io/vocal-driller): separa “RANGE”
  (grave/agudo do cantor) de “KEY” (onde o exercício se posiciona nessa faixa).
- [Singing Carrots](https://singingcarrots.com/docs/pitch-training-practice-virtual-piano-interface/):
  distingue limitar à própria extensão da nota inicial e mostra a nota mais aguda
  do exercício.
- [Patrick Q. Kelly — Vocal Exercises](https://patrickqkelly.com/index.php/iphone/vocal-exercises):
  separa nota inicial e extensão do exercício; também oferece respiração entre
  repetições.

“Extensão” e “tessitura” não são tratados como sinônimos perfeitos na literatura;
a interface evita “tessitura” no seletor e sempre qualifica **cantadas** ou **bases**.

## Count-in e pausa

Há suporte de mercado para uma contagem preparatória curta, não um valor universal:

- Voxwarm descreve frase inicial, pausa e count-in.
- [Vocal Workout of the Day](https://apps.apple.com/us/app/vocal-workout-of-the-day/id1474322758)
  informa count-in e nota inicial nos exercícios.
- [Clearsing](https://clearsing.app/exercises/song-sakura/) usa dois cliques em um
  exemplo; apps de call-and-response podem usar contagens adicionais.

O app adota **3 tempos para exercícios novos** (contagem 3-2-1), configurável para
0/2/3, e **0 para links antigos**; links que já tinham 4 continuam em 4 (4-3-2-1) e
aparecem como opção legada no editor. O clique é curto e percussivo (ruído
band-pass ~3 kHz + seno curto, acento no último tempo), distinto do piano; a
primeira nota entra no tempo seguinte ao “1”.

A **respiração entre voltas** já é uma opção em Singing Carrots e Patrick Kelly e
foi pedida pelo Bruno no teste do protótipo (áudio 22.03.17): sem a passagem, o
aluno não tem tempo de respirar entre uma transposição e a seguinte. O app adota
**2 tempos de passagem com acorde** nos exercícios novos (`voltaGapBeats` +
`voltaGapChord`); links antigos emendam (0/false) e o professor pode escolher
1/2/3/4 tempos, desligar o acorde ou usar **dois ataques**
(`voltaGapChordHits=2`, o “tchan, tchan” imitado pelo Bruno). Com um ataque, a
passagem sustenta a tríade da base da próxima volta; com dois, toca a base da
volta que termina e depois a da próxima, com o segundo ataque durando o dobro
do primeiro. Progressões/cadências mais elaboradas
ficam para quando a necessidade aparecer.

## Limites

A amostra é pequena e majoritariamente em inglês. O demo público de referência não
expõe toda a configuração do professor, e a transcrição do vídeo não substitui uma
especificação. Não se inferiu segurança vocal clínica a partir dessas fontes.
