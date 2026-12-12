# Canto — treino do aluno (app)

Web app estático (Vite + React + TS): o professor monta a lição com padrões de
vocalize, extensão sonora ou das bases, BPM e count-in (3-2-1 nos exercícios novos),
e gera um link; o aluno abre o link (sem cadastro) e canta junto com o áudio-guia
WebAudio — piano amostrado local com fallback sintetizado. Exercícios de texto
podem vir do catálogo ou ser livres. Decisões em
`../docs/02-arquitetura-stack.md`.

As 14 amostras do piano (Splendid Grand Piano, camada MP, domínio público) estão
em `public/audio/piano/`; fonte, licença e subconjunto em
`public/audio/piano/NOTICE.txt`.

## Interface do aluno

A rota `#/a/<payload>` tem duas telas no mesmo link: visão geral da lição
(progresso segmentado e lista compacta na ordem da lição) e prática focada
(partitura SVG de um ciclo, nota atual, piano de uma oitava com auto-follow,
count-in 3-2-1 e rodapé fixo). Práticas de texto mostram categoria, instrução,
passos e aviso, sem piano. As claves de sol e fá são paths SVG de domínio
público do Wikimedia Commons — atribuição em `public/NOTICE.txt`. A interface
usa tokens creme/verde/âmbar, tipografia serif do sistema nos títulos e respeita
`prefers-reduced-motion`.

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
- `#/a/<payload>` — player do aluno (lição `LessonJSON v1` em base64url na URL)

## Estrutura

```
src/domain/   tipos Lesson/Block, schema v1, encode/decode da URL, presets, notas BR
src/audio/    expandPattern (puro), piano amostrado + fallback, scheduler WebAudio lookahead
public/audio/piano/  14 samples MP + NOTICE (domínio público)
src/content/  catálogo de exercícios de texto (exerciseId) + lição de exemplo
src/ui/       Player (visão geral + prática), Editor, musicVisual
src/ui/components/  PianoKeyboard, VocalizeStaff e ícones SVG inline
public/NOTICE.txt   atribuição das claves de sol e fá (Wikimedia, PD)
```
