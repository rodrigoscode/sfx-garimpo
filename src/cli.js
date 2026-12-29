#!/usr/bin/env node
import {parseArgs} from "node:util";
import {createClient} from "./client.js";
import {createTools, defaultOutDir, downloadMany, searchFiltered} from "./agent.js";

const USAGE = `uso:
  sfx-garimpo tags <music|sfx>
  sfx-garimpo search <music|sfx> [--term X] [--genre slug] [--mood slug] [--page N] [--limit N]
                                 [--min-duration S] [--max-duration S]
  sfx-garimpo track <slug>
  sfx-garimpo similar <slug>
  sfx-garimpo download <slug>... [--out pasta]
  sfx-garimpo grab <music|sfx> [mesmos filtros do search] [--out pasta]

opções gerais:
  --json    saída JSON enxuta (id, slug, título, duração, gêneros, prévia), pensada para agentes
  --raw     resposta crua do Epidemic Sound
  --proxy URL`;

const {positionals, values} = parseArgs({
    allowPositionals: true,
    options: {
        term: {type: "string"}, genre: {type: "string"}, mood: {type: "string"},
        page: {type: "string", default: "1"}, limit: {type: "string", default: "15"},
        "min-duration": {type: "string"}, "max-duration": {type: "string"},
        out: {type: "string"}, proxy: {type: "string", default: ""},
        json: {type: "boolean", default: false}, raw: {type: "boolean", default: false},
        help: {type: "boolean", short: "h"},
    },
});

const [command, ...args] = positionals;
const client = createClient({proxy: values.proxy});
const tools = Object.fromEntries(createTools({env: process.env}).map((tool) => [tool.name, tool]));
const printJson = (value) => console.log(JSON.stringify(value, null, 2));
const optionalNumber = (value) => (value === undefined ? undefined : Number(value));

const asSfx = (kind) => {
    if (kind === "sfx") return true;
    if (kind === "music") return false;
    throw new Error(`tipo inválido "${kind}", use music ou sfx`);
};

const printTree = (nodes, depth = 0) => {
    for (const node of nodes) {
        console.log(`${"  ".repeat(depth)}- ${node.displayTag ?? node.tag} (${node.slug ?? node.tag})`);
        printTree(node.children, depth + 1);
    }
};

const describe = (track) => {
    const artist = track.creatives?.mainArtists?.[0]?.name;
    const seconds = (track.durationMs ?? (track.length ?? 0) * 1000) / 1000;
    return `${track.id}\t${track.publicSlug ?? ""}\t${track.title}${artist && !track.isSfx ? " - " + artist : ""}\t${seconds.toFixed(1)}s`;
};

const filters = () => ({
    term: values.term, genre: values.genre, mood: values.mood,
    page: Number(values.page), limit: Number(values.limit),
    minDurationSec: optionalNumber(values["min-duration"]), maxDurationSec: optionalNumber(values["max-duration"]),
});

const searchTracks = async (kind) => {
    const result = await searchFiltered(client, {sfx: asSfx(kind), ...filters()});
    if (result.warning) console.error(`aviso: ${result.warning}`);
    return result;
};

const commands = {
    async tags(kind) {
        if (values.json) return printJson(await tools.list_tags.run(client, {kind}));
        const tags = await client.getTags({sfx: asSfx(kind)});
        if (values.raw) return printJson(tags);
        console.log("# Gêneros");
        printTree(tags.genres);
        if (tags.moods.length) {
            console.log("# Moods");
            printTree(tags.moods);
        }
    },
    async search(kind) {
        if (values.json) {
            const result = await tools[asSfx(kind) ? "search_sfx" : "search_music"].run(client, filters());
            if (result.warning) console.error(`aviso: ${result.warning}`);
            return printJson(result);
        }
        const result = await searchTracks(kind);
        if (values.raw) return printJson(result);
        console.log(`${result.totalHits} resultados, ${result.scannedPages} página(s) lida(s) a partir da ${values.page}${result.nextPage ? `, próxima: --page ${result.nextPage}` : ""}`);
        result.tracks.forEach((track) => console.log(describe(track)));
    },
    async track(id) {
        if (values.json) return printJson(await tools.get_track.run(client, {slug: id}));
        const track = await client.getTrack(id);
        if (values.raw) return printJson(track);
        console.log(describe(track));
        console.log(`prévia: ${client.previewUrl(track)}`);
    },
    async similar(id) {
        if (values.json) return printJson(await tools.find_similar.run(client, {slug: id}));
        const similar = await client.findSimilar(await client.getTrack(id));
        if (values.raw) return printJson(similar);
        similar.forEach((track) => console.log(describe(track)));
    },
    async download(...slugs) {
        const result = await tools.download.run(client, {slugs, outDir: values.out});
        if (values.json || values.raw) return printJson(result);
        result.files.forEach(({path, bytes}) => console.log(`${path} (${bytes} bytes)`));
    },
    async grab(kind) {
        const {tracks} = await searchTracks(kind);
        if (!tracks.length) {
            console.error("erro: nenhum resultado para baixar");
            process.exit(1);
        }
        const result = await downloadMany(client, tracks, values.out ?? defaultOutDir(process.env));
        if (values.json || values.raw) return printJson(result);
        result.files.forEach(({path, bytes}) => console.log(`${path} (${bytes} bytes)`));
    },
};

if (values.help || !commands[command] || !args.length) {
    console.log(USAGE);
    process.exit(values.help ? 0 : 1);
}

commands[command](...args).catch((error) => {
    console.error(`erro: ${error.message}`);
    process.exit(1);
});
