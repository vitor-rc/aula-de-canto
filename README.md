# App Estudos de Canto

App para o aluno do Bruno (professor de canto) treinar em casa: exercícios de
respiração/dicção e **vocalizes na extensão/BPM definidos pelo professor** —
o aluno só abre o link e canta junto.

## Leia nesta ordem

1. [docs/01-visao-escopo.md](docs/01-visao-escopo.md) — objetivo, princípio
   "professor controla", escopo MVP × fases, modelo de domínio, decisões G1–G10.
2. [docs/02-arquitetura-stack.md](docs/02-arquitetura-stack.md) — decisão de
   stack (web estática sem backend), lição na URL, motor de áudio, roadmap.
3. [docs/03-referencias-vocalizes.md](docs/03-referencias-vocalizes.md) — referências
   de mercado para extensão cantada × bases e count-in.

Resumo da decisão: Vite + React + TypeScript, SPA estática, lição serializada
na URL (`#/a/…`), WebAudio próprio com piano amostrado local e fallback sintetizado,
sem backend/login/global-state no MVP. Flutter e backend ficam para quando houver
gatilho concreto (doc 02).

## App (`app/`)

MVP implementado: editor do professor (`#/criar`), player do aluno via link
(`#/a/…`) com visão geral e prática focada (partitura/piano), e motor de vocalize
com testes. Como rodar/testar: [app/README.md](app/README.md).

## Publicação

O deploy é automático: todo push para `main` dispara o workflow
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), que builda `app/`
e publica em GitHub Pages. Também é possível rodar manualmente via
`workflow_dispatch`. O site fica em
`https://<usuario>.github.io/aula-de-canto/` (substitua `<usuario>` pelo dono do
repositório). O app usa Vite com `base: './'` e rotas por hash, então funciona
nesse subdiretório sem configuração extra.

## Fontes brutas (não editar)

- `ideias-bruno/` — áudios do Bruno + transcrições Whisper (referência principal).
- `downloads/` — vídeos/transcrições de apps de vocalize e do Guilherme Vareschini
  (inspiração). Decisões e escopo vivem nos docs acima, não nelas.
