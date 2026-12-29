# sfx-garimpo

A lógica de busca e download do IkSound, sem a interface: lista os gêneros e moods, busca músicas e efeitos e baixa as prévias gratuitas em baixa qualidade (`lqMp3Url`) do Epidemic Sound.

Precisa do Node 18 ou mais novo (por causa do `fetch`). O `mise.toml` desta pasta fixa o Node 24.

## CLI

```sh
node src/cli.js tags sfx                                   # árvore de gêneros dos efeitos
node src/cli.js tags music                                 # gêneros e moods de música
node src/cli.js search sfx --term door --limit 5
node src/cli.js search sfx --term "glass break" --limit 5 --max-duration 3
node src/cli.js search music --genre ambient --mood dreamy
node src/cli.js track <slug>                               # detalhes e URL da prévia
node src/cli.js similar <slug>
node src/cli.js download <slug> [<slug>...] --out downloads
node src/cli.js grab sfx --term rain --limit 10            # busca e baixa todos os resultados
npm test
```

`--json` dá uma saída enxuta (id, slug, título, duração, gêneros, prévia), a mesma das ferramentas MCP. `--raw` dá a resposta crua do Epidemic Sound. `--proxy URL` passa as chamadas por um proxy de CORS.

## Para agentes de IA (Claude Code e outros clientes MCP)

`src/mcp.js` é um servidor MCP por stdio, sem dependências, com as ferramentas `search_sfx`, `search_music`, `list_tags`, `get_track`, `find_similar` e `download`.

- **Neste repositório:** o `.mcp.json` já registra o servidor; o Claude Code pergunta se você aprova na primeira vez. A skill `.claude/skills/buscar-sfx` ensina o fluxo (traduzir, buscar, escolher, baixar, conferir).
- **Em outro projeto (Claude Code):**
  ```sh
  claude mcp add sfx-garimpo --scope user -e SFX_GARIMPO_OUT=/caminho/sfx -- node /caminho/sfx-garimpo/src/mcp.js
  ```
- **Outros clientes MCP:** comando `node /caminho/sfx-garimpo/src/mcp.js`; variáveis opcionais `SFX_GARIMPO_OUT` (pasta padrão de download) e `SFX_GARIMPO_PROXY`.

Detalhes para quem mexe no código: `AGENTS.md`.

## Como biblioteca

```js
import {createClient, downloadTrack} from "./src/index.js";
const client = createClient();
const {tracks} = await client.search({sfx: true, term: "door"});
await downloadTrack(client, tracks[0], "downloads");
```
