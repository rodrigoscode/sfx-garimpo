import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createMcpHandler, createTools, filterByDuration, summarizeTrack} from "../src/index.js";
import {MAX_SCAN_PAGES, searchFiltered} from "../src/agent.js";

const door = {
    id: 7, publicSlug: "abc", title: "Door, Slam", isSfx: true, durationMs: 2003,
    creatives: {mainArtists: [{name: "Ana"}]}, genres: [{slug: "doors--wood"}], moods: [],
    stems: {full: {lqMp3Url: "https://cdn/x.mp3"}},
};

const fakeClient = {
    search: async () => ({tracks: [door, {...door, id: 8, durationMs: 9000}], totalHits: 2, totalPages: 1, genres: [{key: "doors", count: 2}]}),
    getTrack: async (slug) => ({...door, publicSlug: slug}),
    getTags: async () => ({genres: [{slug: "doors", displayTag: "Doors", children: [{slug: "doors--wood", displayTag: "Wood", children: []}]}], moods: []}),
    findSimilar: async () => [],
    fetchPreview: async () => new Uint8Array([1, 2, 3]),
};

test("summarizeTrack devolve só o que um agente precisa para escolher", () => {
    assert.deepEqual(summarizeTrack(door), {
        id: 7, slug: "abc", title: "Door, Slam", kind: "sfx", durationSec: 2,
        genres: ["doors--wood"], moods: [], previewUrl: "https://cdn/x.mp3",
    });
});

test("filterByDuration respeita mínimo e máximo em segundos", () => {
    const tracks = [{durationMs: 500}, {durationMs: 3000}, {length: 10}];
    assert.equal(filterByDuration(tracks, {minDurationSec: 1, maxDurationSec: 5}).length, 1);
    assert.equal(filterByDuration(tracks, {}).length, 3);
});

test("handler MCP negocia versão, lista ferramentas e ignora notificações", async () => {
    const handle = createMcpHandler({client: fakeClient, tools: createTools()});
    const init = await handle({jsonrpc: "2.0", id: 1, method: "initialize", params: {protocolVersion: "2025-06-18"}});
    assert.equal(init.result.protocolVersion, "2025-06-18");
    assert.equal(await handle({jsonrpc: "2.0", method: "notifications/initialized"}), null);
    const list = await handle({jsonrpc: "2.0", id: 2, method: "tools/list"});
    assert.deepEqual(list.result.tools.map((t) => t.name), ["search_sfx", "search_music", "list_tags", "get_track", "find_similar", "download"]);
    const unknown = await handle({jsonrpc: "2.0", id: 3, method: "resources/list"});
    assert.equal(unknown.error.code, -32601);
});

test("search_sfx via MCP aplica o filtro de duração", async () => {
    const handle = createMcpHandler({client: fakeClient, tools: createTools()});
    const reply = await handle({jsonrpc: "2.0", id: 4, method: "tools/call", params: {name: "search_sfx", arguments: {term: "door", maxDurationSec: 5}}});
    assert.deepEqual(reply.result.structuredContent.tracks.map((t) => t.id), [7]);
});

test("erro de ferramenta volta como isError, não derruba o servidor", async () => {
    const broken = {...fakeClient, getTrack: async () => { throw new Error("404"); }};
    const handle = createMcpHandler({client: broken, tools: createTools()});
    const reply = await handle({jsonrpc: "2.0", id: 5, method: "tools/call", params: {name: "get_track", arguments: {slug: "x"}}});
    assert.equal(reply.result.isError, true);
    assert.match(reply.result.content[0].text, /404/);
});

test("download grava na pasta pedida e devolve o caminho", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sfx-"));
    try {
        const [download] = createTools().filter((t) => t.name === "download");
        const result = await download.run(fakeClient, {slugs: ["abc"], outDir: dir});
        assert.equal(result.files[0].path, join(dir, "Door, Slam.mp3"));
        assert.deepEqual([...await readFile(result.files[0].path)], [1, 2, 3]);
    } finally {
        await rm(dir, {recursive: true});
    }
});

const pagedClient = (pages) => {
    const calls = [];
    return {
        calls,
        search: async ({page, limit}) => {
            calls.push({page, limit});
            return {tracks: pages[page - 1] ?? [], totalHits: pages.flat().length, totalPages: pages.length, genres: []};
        },
    };
};
const sfx = (id, seconds) => ({id, durationMs: seconds * 1000});

test("searchFiltered segue para as próximas páginas até juntar limit resultados que passem no filtro", async () => {
    const client = pagedClient([[sfx(1, 17), sfx(2, 9.4), sfx(3, 6.6)], [sfx(4, 3), sfx(5, 20)], [sfx(6, 2), sfx(7, 1)]]);
    const result = await searchFiltered(client, {sfx: true, term: "keyboard", limit: 2, maxDurationSec: 5});
    assert.deepEqual(result.tracks.map((t) => t.id), [4, 6]);
    assert.equal(result.scannedPages, 3);
    assert.equal(result.warning, undefined);
    assert.ok(client.calls.every((call) => call.limit === 50));
});

test("searchFiltered avisa quando os resultados acabam antes de completar o limit", async () => {
    const client = pagedClient([[sfx(1, 17)], [sfx(2, 9)]]);
    const result = await searchFiltered(client, {sfx: true, limit: 3, maxDurationSec: 5});
    assert.deepEqual(result.tracks, []);
    assert.equal(result.nextPage, null);
    assert.match(result.warning, /só 0 de 3.*os resultados acabaram/);
});

test("searchFiltered para em MAX_SCAN_PAGES e diz de onde continuar", async () => {
    const client = pagedClient(Array.from({length: MAX_SCAN_PAGES + 5}, (_, i) => [sfx(i, 60)]));
    const result = await searchFiltered(client, {sfx: true, limit: 1, maxDurationSec: 5});
    assert.equal(client.calls.length, MAX_SCAN_PAGES);
    assert.equal(result.nextPage, MAX_SCAN_PAGES + 1);
    assert.match(result.warning, new RegExp(`page=${MAX_SCAN_PAGES + 1}`));
});

test("searchFiltered sem filtro faz uma chamada só, com o limit pedido", async () => {
    const client = pagedClient([[sfx(1, 17), sfx(2, 9)], [sfx(3, 1)]]);
    const result = await searchFiltered(client, {sfx: true, limit: 2});
    assert.deepEqual(client.calls, [{page: 1, limit: 2}]);
    assert.equal(result.nextPage, 2);
});
