/**
 * POST /v1/tts: text -> Deepgram Aura-2 speech, streamed through.
 *
 * Format: raw linear16 PCM, 24 kHz, mono, little-endian, no container. Why:
 * - it streams (Deepgram streams linear16/mulaw/alaw only; mp3 is REST-buffered);
 * - AVAudioEngine plays it with no decoder: wrap chunks in AVAudioPCMBuffer
 *   (Int16 interleaved, 24 kHz, 1 ch) and schedule them on an AVAudioPlayerNode;
 * - 24 kHz matches the voice-processing I/O rate used for echo cancellation.
 * About 48 KB per second of speech, fine for 1–3 sentence turns.
 */
import type { Env } from "../env";
import { HttpError, UpstreamError } from "../lib/errors";
import { parseBody } from "../lib/http";
import { TtsRequestSchema } from "../schemas";

export const DEEPGRAM_SPEAK_URL = "https://api.deepgram.com/v1/speak";
export const TTS_VOICE = "aura-2-thalia-en";
export const TTS_SAMPLE_RATE = 24_000;
const TTS_TIMEOUT_MS = 15_000;

export async function handleTts(request: Request, env: Env): Promise<Response> {
  const key = env.DEEPGRAM_API_KEY;
  // Checked before parsing so the phone learns quickly to use the Apple voice fallback.
  if (key === undefined || key.length === 0) {
    throw new HttpError(503, "tts_unavailable", "Voice output is not configured; use the on-device voice.");
  }
  const body = await parseBody(request, TtsRequestSchema, 16_000);

  const url = new URL(DEEPGRAM_SPEAK_URL);
  url.searchParams.set("model", TTS_VOICE);
  url.searchParams.set("encoding", "linear16");
  url.searchParams.set("sample_rate", String(TTS_SAMPLE_RATE));
  url.searchParams.set("container", "none");
  // Keep answer text out of Deepgram's Model Improvement Program: the consent screen promises no training.
  url.searchParams.set("mip_opt_out", "true");

  const timeout = AbortSignal.timeout(TTS_TIMEOUT_MS);
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Token ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: body.text }),
      signal: AbortSignal.any([request.signal, timeout]),
    });
  } catch {
    console.warn("upstream tts fetch failed", { timeout: timeout.aborted });
    throw new UpstreamError("voice", 0, timeout.aborted);
  }
  if (!upstream.ok || upstream.body === null) {
    console.warn("upstream tts failed", { status: upstream.status });
    // Drain without reading into memory we keep; the body is never forwarded.
    await upstream.body?.cancel();
    throw new UpstreamError("voice", upstream.status);
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": "audio/L16; rate=24000; channels=1",
      "X-Audio-Encoding": "linear16",
      "X-Audio-Sample-Rate": String(TTS_SAMPLE_RATE),
      "X-Audio-Channels": "1",
      "Cache-Control": "no-store",
    },
  });
}
