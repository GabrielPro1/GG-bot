import { execFile } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';

const execFileAsync = promisify(execFile);
let ytdlModule;
let ytdlClient;
const ALLOWED_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtu.be',
    'www.youtu.be',
]);

export function parseYoutubeUrl(raw) {
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value)
        return null;

    const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    try {
        const url = new URL(candidate);
        if (!['http:', 'https:'].includes(url.protocol))
            return null;
        if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase()))
            return null;
        return candidate;
    }
    catch {
        return null;
    }
}

function buildFileName(title) {
    const base = String(title ?? '')
        .replace(/[\\/:*?"<>|]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60);
    return `${base || 'musica'}.mp3`;
}

async function loadYtdl() {
    if (!ytdlModule) {
        ytdlModule = await import('@distube/ytdl-core');
    }
    if (!ytdlClient) {
        ytdlClient = new ytdlModule.Ytdl();
    }
    return { client: ytdlClient, Quality: ytdlModule.Quality };
}

async function defaultFetchAudio({ ytdl, url, inputPath }) {
    const { client: defaultClient, Quality } = await loadYtdl();
    const client = ytdl ?? defaultClient;
    const info = await client.getInfo(url);
    const stream = client.download(info, {
        quality: Quality.HighestAudio,
        filter: { hasAudio: true, hasVideo: false },
    });
    await pipeline(stream, createWriteStream(inputPath));
    return info;
}

export async function downloadYoutubeMp3({
    url,
    ytdl,
    ffmpegPath = ffmpegStatic,
    runFfmpeg = execFileAsync,
    fetchAudio = defaultFetchAudio,
    fs = { mkdtemp, readFile, rm },
    tempRoot = tmpdir(),
} = {}) {
    const cleanUrl = parseYoutubeUrl(url);
    if (!cleanUrl) {
        throw new Error('Link YouTube non valido');
    }
    if (!ffmpegPath) {
        throw new Error('ffmpeg non disponibile');
    }

    const directory = await fs.mkdtemp(path.join(tempRoot, 'gg-musica-'));
    const inputPath = path.join(directory, 'audio.source');
    const outputPath = path.join(directory, 'audio.mp3');

    try {
        const info = await fetchAudio({ ytdl, url: cleanUrl, inputPath });
        await runFfmpeg(ffmpegPath, [
            '-y',
            '-loglevel', 'error',
            '-i', inputPath,
            '-map', '0:a:0',
            '-vn',
            '-acodec', 'libmp3lame',
            '-q:a', '4',
            outputPath,
        ]);
        const buffer = await fs.readFile(outputPath);
        const title = info?.videoDetails?.title ?? 'musica';
        return {
            buffer,
            title,
            fileName: buildFileName(title),
            cleanup: async () => fs.rm(directory, { recursive: true, force: true }),
        };
    }
    catch (error) {
        await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}
