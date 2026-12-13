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
4. [docs/04-analise-exemplos-bruno.md](docs/04-analise-exemplos-bruno.md) — análise
   musical dos exemplos cantados (notas, tempo, sílabas, acorde e pausas),
   separando o que foi medido do que é suposição.
5. [docs/05-ui-ux.md](docs/05-ui-ux.md) — contrato visual, estados da prática,
   animações/continuidade, responsividade e acessibilidade do player e do editor.

Resumo da decisão: Vite + React + TypeScript, SPA estática, lição comprimida
(deflate) e serializada na URL (`#/a/…`), WebAudio próprio com piano amostrado
local e fallback sintetizado, sem backend/login/global-state no MVP. Flutter e backend ficam para quando houver
gatilho concreto (doc 02).

## App (`app/`)

MVP implementado: editor do professor (`#/criar`) com biblioteca pesquisável,
blocos recolhíveis e prévia; player do aluno via link
(`#/a/…`) com visão geral e prática focada (partitura/piano deslizante + faixa de voltas),
padrão de 7↓ a 12ª, duração por nota, respiração/acorde entre voltas (um ou dois
ataques, o segundo com o dobro da duração), marcação automática de exercício
concluído e motor de vocalize com testes.
Como rodar/testar: [app/README.md](app/README.md).

## Publicação

O deploy é automático: todo push para `main` dispara o workflow
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), que builda `app/`
e publica em GitHub Pages. Também é possível rodar manualmente via
`workflow_dispatch`. O site fica em
`https://vitor-rc.github.io/aula-de-canto/`. O app usa Vite com `base: './'` e rotas por hash, então funciona
nesse subdiretório sem configuração extra.

