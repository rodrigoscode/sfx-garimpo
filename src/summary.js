export const summarizeTrack = (track) => {
    const artist = track.creatives?.mainArtists?.[0]?.name;
    return {
        id: track.id,
        slug: track.publicSlug ?? null,
        title: track.title,
        ...(artist && !track.isSfx ? {artist} : {}),
        kind: track.isSfx ? "sfx" : "music",
        durationSec: Math.round((track.durationMs ?? (track.length ?? 0) * 1000) / 100) / 10,
        genres: (track.genres ?? []).map((genre) => genre.slug).filter(Boolean),
        moods: (track.moods ?? []).map((mood) => mood.slug ?? mood.tag).filter(Boolean),
        ...(track.bpm ? {bpm: track.bpm} : {}),
        previewUrl: track.stems?.full?.lqMp3Url ?? null,
    };
};

export const filterByDuration = (tracks, {minDurationSec, maxDurationSec} = {}) =>
    tracks.filter((track) => {
        const seconds = (track.durationMs ?? (track.length ?? 0) * 1000) / 1000;
        if (minDurationSec !== undefined && seconds < minDurationSec) return false;
        if (maxDurationSec !== undefined && seconds > maxDurationSec) return false;
        return true;
    });

export const summarizeTags = (nodes) =>
    nodes.map((node) => ({
        slug: node.slug ?? node.tag,
        name: node.displayTag ?? node.tag,
        ...(node.children?.length ? {children: summarizeTags(node.children)} : {}),
    }));
