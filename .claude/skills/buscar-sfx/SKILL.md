---
name: buscar-sfx
description: Procura e baixa efeitos sonoros (SFX) ou músicas de referência do catálogo do Epidemic Sound com o sfx-garimpo. Use quando alguém pedir um som, efeito sonoro, SFX, foley, ruído, ambiência, trilha ou música de fundo ("preciso de um som de porta batendo", "baixa uns passos na neve", "acha uma trilha tensa"), ou quiser trocar um efeito que quase serviu por um parecido.
---

# Buscar e baixar SFX

As prévias são MP3 em baixa qualidade.

## Ferramentas

Prefira as ferramentas MCP do servidor `sfx-garimpo`. Sem elas, use o CLI com `--json`, que devolve o mesmo formato:

| MCP | CLI |
| --- | --- |
| `search_sfx` / `search_music` | `node src/cli.js search sfx\|music --term "..." --limit 5 --max-duration 3 --json` |
| `list_tags` | `node src/cli.js tags sfx --json` |
| `get_track` | `node src/cli.js track <slug> --json` |
| `find_similar` | `node src/cli.js similar <slug> --json` |
| `download` | `node src/cli.js download <slug>... --out <pasta> --json` |

O CLI roda a partir da raiz do repositório sfx-garimpo.

## Fluxo

1. **Entenda o som.** O que é, em que cena, duração aproximada, um golpe ou um loop. Só pergunte se a resposta mudar a busca; senão, escolha um padrão razoável e diga qual foi.
2. **Traduza para inglês, em termos de catálogo.** Os títulos seguem `Categoria, Subcategoria, Ação`: "porta de madeira batendo" vira `door wood slam`; "chuva na janela" vira `rain window`. Prefira substantivo + ação a frases.
3. **Busque.** O filtro de duração já percorre várias páginas até completar o `limit`. Se a resposta trouxer `warning`, diga ao usuário quantos vieram e continue com `page: nextPage` ou afrouxe o filtro. Se vierem poucos resultados, tente sinônimos (`slam`/`bang`/`shut`) ou um gênero de `list_tags` (`genre: "doors--wood"`). `topGenres` na resposta indica a categoria certa.
4. **Escolha 1 a 5 candidatos** pelo título, pela duração e pelo gênero. Mostre a lista curta (título, duração, slug) antes de baixar muitos arquivos; para um pedido único e claro, baixe direto o melhor.
5. **Baixe** com `download` passando os `slug` (o `id` numérico dá 404). Use uma pasta absoluta do projeto do usuário quando houver uma (ex.: `<projeto>/assets/sfx`).
6. **Confira** cada arquivo com `ffprobe -v error -show_entries format=duration -of csv=p=0 <arquivo>` e entregue os caminhos e as durações.

## Quando o resultado quase serviu

Use `find_similar` com o slug dele, ou refine o termo com o vocabulário do título encontrado.
