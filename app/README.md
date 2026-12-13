# Canto — treino do aluno (app)

Web app estático (Vite + React + TS): o professor monta a lição com padrões de
vocalize (de 7↓ a 12ª), extensão sonora ou das bases, BPM, duração por nota,
respiração entre voltas (pausa e/ou acorde com um ou dois ataques, o segundo
com o dobro da duração) e count-in
(3-2-1 nos exercícios novos),
e gera um link; o aluno abre o link (sem cadastro) e canta junto com o áudio-guia
WebAudio — piano amostrado local com fallback sintetizado. Exercícios de texto
podem vir do catálogo ou ser livres. Decisões em
`../docs/02-arquitetura-stack.md`.

As 14 amostras do piano (Splendid Grand Piano, camada MP, domínio público) estão
em `public/audio/piano/`; fonte, licença e subconjunto em
`public/audio/piano/NOTICE.txt`.

## Interface do aluno

A rota `#/a/<payload>` tem duas telas no mesmo link: visão geral da lição
(progresso segmentado, CTA “Continuar” para o próximo exercício e lista compacta
na ordem da lição) e prática focada (partitura SVG deslizante com as voltas
anterior, atual e próxima, notas da volta atual clicáveis fora da execução, faixa
de voltas, nota atual, piano deslizante com
auto-follow, pan horizontal e teclas ao redor da lição tocáveis, count-in 3-2-1, cartão “Respire” na passagem entre
voltas e rodapé fixo). Práticas de texto mostram categoria, instrução, passos e
aviso, sem piano.

O foco é continuidade: a abertura da prática e a troca de exercício têm uma
transição curta; o cartão de nota, a partitura e a faixa de voltas acompanham a
nota/volta atual; a partitura desliza para centrar a volta e o piano acompanha a
nota com scroll suave. A nota ativa tem ataque, sustentação e saída com anel de
progresso na duração real; no fim, o anel se desenrola numa linha translúcida
até a próxima nota e se recolhe no novo anel. A próxima nota
não recebe mais figura pontilhada. No fim, o exercício é marcado como feito automaticamente
e o rodapé passa a oferecer o próximo exercício (ou “Concluir lição”), com
“Repetir” ao lado. O editor do professor organiza a montagem em três etapas,
tem blocos recolhíveis/duplicáveis, biblioteca pesquisável com 22 exercícios de
texto e prévia na barra fixa. Tudo respeita
`prefers-reduced-motion`.

As claves de sol e fá são paths SVG de domínio público do Wikimedia Commons —
atribuição em `public/NOTICE.txt`. A interface usa tokens creme/verde/âmbar,
tipografia serif do sistema nos títulos e alvos de toque principais com pelo
menos 44 px (as teclas do piano têm largura própria e podem ser deslizadas).

## Rodar

```bash
npm install
npm run dev      # desenvolvimento (http://localhost:5173)
npm run test     # vitest: piano, scheduler, musicVisual, codec/URL e renderização
npm run build    # build estático em dist/ (qualquer host de arquivos)
npm run preview  # serve o build localmente
npm run lint
```

## Rotas (hash, sem servidor)

- `#/` — início (aluno cola link / vê exemplo; professor entra no editor)
- `#/criar` — editor do professor (rascunho em `localStorage`, gera link `#/a/…`)
- `#/a/<payload>` — player do aluno (lição `LessonJSON v1` com deflate + base64url;
  links antigos sem compressão continuam válidos)

## Estrutura

```
src/domain/   tipos Lesson/Block, schema v1, encode/decode da URL, presets, graus, notas BR
src/audio/    expandPattern/linha do tempo (puro), piano amostrado + fallback, scheduler WebAudio
public/audio/piano/  14 samples MP + NOTICE (domínio público)
src/content/  catálogo de 22 exercícios de texto (exerciseId) + lição de exemplo
src/ui/       Player (visão geral + prática), Editor, musicVisual
src/ui/components/  PianoKeyboard, VocalizeStaff, VocalizeStaffStrip e ícones SVG inline
public/NOTICE.txt   atribuição das claves de sol e fá (Wikimedia, PD)
```
