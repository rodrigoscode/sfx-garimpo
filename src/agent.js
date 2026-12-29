import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {downloadTrack} from "./download.js";
import {filterByDuration, summarizeTags, summarizeTrack} from "./summary.js";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));

export const defaultOutDir = (env = {}) => resolve(env.SFX_GARIMPO_OUT || resolve(REPO_ROOT, "downloads"));

const searchSchema = {
    type: "object",
    properties: {
        term: {type: "string", description: "Palavras-chave em inglês (o catálogo é em inglês), ex.: \"door slam\", \"rain on window\"."},
        genre: {type: "string", description: "Slug de gênero vindo de list_tags, ex.: \"doors--wood\"."},
        mood: {type: "string", description: "Slug de mood (só música), vindo de list_tags."},
        minDurationSec: {type: "number", description: "Descarta resultados mais curtos que isso."},
        maxDurationSec: {type: "number", description: "Descarta resultados mais longos que isso."},
        page: {type: "integer", minimum: 1, default: 1, description: "Página da API onde a busca começa; para continuar, use o nextPage da resposta anterior."},
        limit: {type: "integer", minimum: 1, maximum: 50, default: 10},
    },
    additionalProperties: false,
};

const slugSchema = {type: "string", description: "campo slug de um resultado de busca (o id numérico não serve para o endpoint de faixa)."};

export const downloadMany = async (client, tracks, outDir) => {
    const files = [];
    for (const track of tracks) {
        const {path, bytes} = await downloadTrack(client, track, outDir);
        files.push({slug: track.publicSlug, title: track.title, path, bytes, durationSec: summarizeTrack(track).durationSec});
    }
    return {outDir, files};
};

export const MAX_SCAN_PAGES = 10;
const FILTER_PAGE_SIZE = 50;

export const searchFiltered = async (client, {sfx, term, genre, mood, page = 1, limit = 10, minDurationSec, maxDurationSec}) => {
    const duration = {minDurationSec, maxDurationSec};
    const filtering = minDurationSec !== undefined || maxDurationSec !== undefined;
    const pageSize = filtering ? FILTER_PAGE_SIZE : limit;
    const tracks = [];
    let current = page;
    let first;
    let scanned = 0;
    let seen = 0;

    while (tracks.length < limit && scanned < MAX_SCAN_PAGES) {
        const result = await client.search({sfx, term, genre, mood, page: current, limit: pageSize});
        first ??= result;
        scanned += 1;
        seen += result.tracks.length;
        tracks.push(...filterByDuration(result.tracks, duration));
        current += 1;
        if (!result.tracks.length || current > result.totalPages) {
            current = null;
            break;
        }
    }

    const found = tracks.slice(0, limit);
    const range = `${minDurationSec ?? 0}–${maxDurationSec ?? "∞"}s`;
    const warning = filtering && found.length < limit
        ? `só ${found.length} de ${limit} pedidos passaram no filtro de duração ${range}, entre ${seen} resultados vistos em ${scanned} página(s)${current ? `; continue com page=${current}` : "; os resultados acabaram"}`
        : undefined;

    return {
        tracks: found,
        totalHits: first.totalHits,
        totalPages: first.totalPages,
        nextPage: current,
        scannedPages: scanned,
        genres: first.genres,
        ...(warning ? {warning} : {}),
    };
};

const search = (sfx) => async (client, args) => {
    const result = await searchFiltered(client, {...args, sfx});
    return {
        totalHits: result.totalHits,
        nextPage: result.nextPage,
        tracks: result.tracks.map(summarizeTrack),
        topGenres: result.genres.slice(0, 8).map((genre) => ({slug: genre.key, count: genre.count})),
        ...(result.warning ? {warning: result.warning} : {}),
    };
};

export const createTools = ({env = {}} = {}) => [
    {
        name: "search_sfx",
        description: "Busca efeitos sonoros no catálogo do Epidemic Sound. Devolve id, slug, título, duração, gêneros e URL da prévia de cada resultado. Use termos em inglês; se vier pouco resultado, tente sinônimos ou um gênero de list_tags.",
        inputSchema: searchSchema,
        run: search(true),
    },
    {
        name: "search_music",
        description: "Busca músicas no catálogo do Epidemic Sound, por termo, gênero e mood. Mesmo formato de resposta de search_sfx.",
        inputSchema: searchSchema,
        run: search(false),
    },
    {
        name: "list_tags",
        description: "Lista a árvore de gêneros (e moods, para música) com os slugs aceitos em genre/mood. Útil quando o pedido é vago (\"som de cozinha\") e é preciso achar a categoria certa.",
        inputSchema: {
            type: "object",
            properties: {kind: {type: "string", enum: ["sfx", "music"]}},
            required: ["kind"],
            additionalProperties: false,
        },
        run: async (client, {kind}) => {
            const tags = await client.getTags({sfx: kind === "sfx"});
            return {genres: summarizeTags(tags.genres), moods: summarizeTags(tags.moods)};
        },
    },
    {
        name: "get_track",
        description: "Detalhes de uma faixa ou efeito pelo slug.",
        inputSchema: {type: "object", properties: {slug: slugSchema}, required: ["slug"], additionalProperties: false},
        run: async (client, {slug}) => summarizeTrack(await client.getTrack(slug)),
    },
    {
        name: "find_similar",
        description: "Acha faixas ou efeitos parecidos (mesmo gênero e mood) com um resultado que quase serviu.",
        inputSchema: {
            type: "object",
            properties: {slug: slugSchema, limit: {type: "integer", minimum: 1, maximum: 30, default: 8}},
            required: ["slug"],
            additionalProperties: false,
        },
        run: async (client, {slug, limit = 8}) => {
            const similar = await client.findSimilar(await client.getTrack(slug), limit);
            return {tracks: similar.map(summarizeTrack)};
        },
    },
    {
        name: "download",
        description: "Baixa a prévia MP3 de um ou mais resultados para uma pasta local e devolve o caminho de cada arquivo.",
        inputSchema: {
            type: "object",
            properties: {
                slugs: {type: "array", items: slugSchema, minItems: 1, maxItems: 30},
                outDir: {type: "string", description: "Pasta de destino (absoluta, de preferência). Padrão: SFX_GARIMPO_OUT ou downloads/ do sfx-garimpo."},
            },
            required: ["slugs"],
            additionalProperties: false,
        },
        run: async (client, {slugs, outDir}) => {
            const tracks = [];
            for (const slug of slugs) tracks.push(await client.getTrack(slug));
            return downloadMany(client, tracks, outDir ? resolve(outDir) : defaultOutDir(env));
        },
    },
];
