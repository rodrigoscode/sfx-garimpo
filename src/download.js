import {mkdir, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {trackFileName} from "./client.js";

export const downloadTrack = async (client, track, outDir = "downloads") => {
    const bytes = await client.fetchPreview(track);
    await mkdir(outDir, {recursive: true});
    const path = join(outDir, trackFileName(track));
    await writeFile(path, bytes);
    return {path, bytes: bytes.length};
};
