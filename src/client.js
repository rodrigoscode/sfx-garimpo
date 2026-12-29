import {buildTagTree} from "./tags.js";

const DEFAULT_BASE_URL = "https://www.epidemicsound.com/";

export const buildUrl = (baseUrl, path, params = {}, proxy = "") => {
    const url = new URL(path, baseUrl);
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== "") url.searchParams.append(key, value);
    }
    return proxy ? proxy + encodeURIComponent(url.toString()) : url.toString();
};

export const trackFileName = (track) => {
    const artist = track.creatives?.mainArtists?.[0]?.name;
    const name = track.isSfx || !artist ? track.title : `${track.title} - ${artist}`;
    return name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim() + ".mp3";
};

export const createClient = ({baseUrl = DEFAULT_BASE_URL, proxy = "", fetch: fetchImpl = globalThis.fetch} = {}) => {
    const getJson = async (path, params) => {
        const url = buildUrl(baseUrl, path, params, proxy);
        const response = await fetchImpl(url);
        if (!response.ok) throw new Error(`${response.status} ${response.statusText} em ${url}`);
        return response.json();
    };

    const getTags = async ({sfx = false} = {}) => {
        const data = await getJson("json/tags/", {sfx_tag: String(sfx)});
        return {
            genres: buildTagTree(data.genres ?? [], "Genre"),
            moods: buildTagTree(data.moods ?? [], "Mood"),
        };
    };

    const search = async ({sfx = false, term, genre, mood, page = 1, limit = 15, sort = "relevance", order = "desc"} = {}) => {
        const data = await getJson(`json/search/${sfx ? "sfx" : "tracks"}/`, {
            page, limit, term, genres: genre, moods: mood, sort, order,
        });
        return {
            tracks: Object.values(data.entities?.tracks ?? {}),
            totalPages: data.meta?.totalPages ?? 0,
            totalHits: data.meta?.totalHits ?? 0,
            genres: data.meta?.aggregations?.genres ?? [],
        };
    };

    const getTrack = (idOrSlug) => getJson(`json/track/${encodeURIComponent(idOrSlug)}`);

    // WHY: o Epidemic não tem endpoint aberto de "similares"; o IkSound busca pelo mesmo gênero e mood
    const findSimilar = async (track, limit = 8) => {
        const genre = track.genres?.[0]?.slug;
        if (!genre) return [];
        const {tracks} = await search({sfx: track.isSfx, genre, mood: track.moods?.[0]?.slug, limit: limit + 1});
        return tracks.filter((other) => other.id !== track.id).slice(0, limit);
    };

    const previewUrl = (track) => {
        const url = track.stems?.full?.lqMp3Url;
        if (!url) throw new Error(`a faixa ${track.id} não tem prévia lqMp3Url`);
        return url;
    };

    const fetchPreview = async (track) => {
        const url = previewUrl(track);
        const response = await fetchImpl(proxy ? proxy + encodeURIComponent(url) : url);
        if (!response.ok) throw new Error(`${response.status} ao baixar ${url}`);
        return new Uint8Array(await response.arrayBuffer());
    };

    return {getTags, search, getTrack, findSimilar, previewUrl, fetchPreview};
};
