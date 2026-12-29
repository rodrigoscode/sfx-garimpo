import {test} from "node:test";
import assert from "node:assert/strict";
import {buildTagTree, buildUrl, createClient, trackFileName} from "../src/index.js";

test("buildTagTree aninha filhos pelo father<Type>Id sem mutar a entrada", () => {
    const flat = [{id: 1, tag: "a"}, {id: 2, tag: "b", fatherGenreId: 1}, {id: 3, tag: "c", fatherGenreId: 99}];
    const tree = buildTagTree(flat, "Genre");
    assert.deepEqual(tree.map((n) => n.id), [1, 3]);
    assert.deepEqual(tree[0].children.map((n) => n.id), [2]);
    assert.equal(flat[0].children, undefined);
});

test("buildUrl descarta parâmetros vazios e codifica para o proxy", () => {
    const url = buildUrl("https://x.com/", "json/search/sfx/", {term: "rain", genres: undefined, moods: ""});
    assert.equal(url, "https://x.com/json/search/sfx/?term=rain");
    const proxied = buildUrl("https://x.com/", "json/tags/", {sfx_tag: "true"}, "http://p/");
    assert.equal(proxied, "http://p/" + encodeURIComponent("https://x.com/json/tags/?sfx_tag=true"));
});

test("trackFileName usa artista só em música e limpa caracteres inválidos", () => {
    const artists = {mainArtists: [{name: "Ana"}]};
    assert.equal(trackFileName({title: "A/B", isSfx: false, creatives: artists}), "A_B - Ana.mp3");
    assert.equal(trackFileName({title: "Rain", isSfx: true, creatives: artists}), "Rain.mp3");
});

test("search monta a URL certa e normaliza a resposta", async () => {
    let requested;
    const fakeFetch = async (url) => {
        requested = url;
        return {ok: true, json: async () => ({entities: {tracks: {7: {id: 7}}}, meta: {totalPages: 2, totalHits: 20}})};
    };
    const client = createClient({baseUrl: "https://x.com/", fetch: fakeFetch});
    const result = await client.search({sfx: true, term: "door", page: 2, limit: 5});
    assert.equal(requested, "https://x.com/json/search/sfx/?page=2&limit=5&term=door&sort=relevance&order=desc");
    assert.deepEqual(result, {tracks: [{id: 7}], totalPages: 2, totalHits: 20, genres: []});
});

test("previewUrl falha claramente sem lqMp3Url", () => {
    const client = createClient({fetch: async () => ({})});
    assert.throws(() => client.previewUrl({id: 1, stems: {}}), /lqMp3Url/);
});
