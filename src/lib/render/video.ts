import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpegStatic from "ffmpeg-static";
import { env } from "../env";

const run = promisify(execFile);

/** Seconds on screen. A word stays long enough to hear it, pause, and hear it again. */
export const TIMING = { cover: 2.2, word: 3.0, end: 3.0, firstSay: 0.35, secondSay: 1.75 };

export function ffmpegBin(): string {
  const bin = env.ffmpegPath || (ffmpegStatic as unknown as string | null);
  if (!bin) throw new Error("No ffmpeg found. Set FFMPEG_PATH.");
  return bin;
}

/**
 * Builds a "listen and repeat" reel: the cover, one slide per word with the
 * app's recording played twice, then the closing slide. Slides are the 9:16
 * renders, so the reel looks exactly like the TikTok carousel.
 */
export async function renderReel(slides: string[], audio: string[], out: string): Promise<void> {
  if (slides.length !== audio.length + 2) throw new Error("A reel needs a cover, one slide per word and an end slide.");
  const durations = [TIMING.cover, ...audio.map(() => TIMING.word), TIMING.end];
  const total = durations.reduce((a, b) => a + b, 0);
  const args: string[] = ["-y", "-hide_banner", "-loglevel", "error"];
  slides.forEach((s, i) => args.push("-loop", "1", "-framerate", "30", "-t", durations[i].toFixed(2), "-i", s));
  const cues: { file: string; at: number }[] = [];
  audio.forEach((file, i) => {
    const start = TIMING.cover + i * TIMING.word;
    cues.push({ file, at: start + TIMING.firstSay }, { file, at: start + TIMING.secondSay });
  });
  cues.forEach((c) => args.push("-i", c.file));

  const v = slides.map((_, i) => `[${i}:v]`).join("");
  const delayed = cues.map((c, i) => {
    const ms = Math.round(c.at * 1000);
    return `[${slides.length + i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[a${i}]`;
  });
  const mix = `${cues.map((_, i) => `[a${i}]`).join("")}amix=inputs=${cues.length}:normalize=0:dropout_transition=0,apad[aout]`;
  const filter = [`${v}concat=n=${slides.length}:v=1:a=0,fps=30,format=yuv420p[vout]`, ...delayed, mix].join(";");

  args.push(
    "-filter_complex", filter,
    "-map", "[vout]", "-map", "[aout]",
    "-t", total.toFixed(2),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30",
    "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
    "-movflags", "+faststart",
    out,
  );
  await run(ffmpegBin(), args, { timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
}
