# sfx-garimpo para agentes

Busca e baixa prévias MP3 (lqMp3, baixa qualidade) de efeitos sonoros e músicas do Epidemic Sound. Node 24 (`mise.toml`), sem dependências.

## Duas portas de entrada

- **MCP** (`src/mcp.js`, registrado em `.mcp.json`): ferramentas `search_sfx`, `search_music`, `list_tags`, `get_track`, `find_similar`, `download`. É a via preferida quando o servidor `sfx-garimpo` está conectado.
- **CLI com `--json`** (`node src/cli.js ... --json`): a mesma saída enxuta das ferramentas MCP, para quando só há shell.

O fluxo de busca e escolha está na skill `.claude/skills/buscar-sfx/SKILL.md`.

## O que não é óbvio

- O endpoint de faixa aceita só o `slug` (`publicSlug`); com o `id` numérico ele responde 404. Toda ferramenta que recebe uma faixa pede `slug`.
- O catálogo é em inglês: traduza o pedido antes de buscar.
- Com filtro de duração, `searchFiltered` (`src/agent.js`) lê páginas de 50 até juntar `limit` resultados que passem no filtro, no máximo `MAX_SCAN_PAGES`. Se não completar, a resposta traz `warning` e `nextPage` para continuar.
- Arquivos com o mesmo título se sobrescrevem na mesma pasta.
- Downloads vão para `outDir`, senão `SFX_GARIMPO_OUT`, senão `downloads/` deste repositório.

## Verificação

```sh
npm test
node src/cli.js search sfx --term "door slam" --limit 3 --json
```
