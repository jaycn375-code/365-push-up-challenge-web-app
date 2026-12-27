import { ApiError } from '@/api/types'

/** Obergrenze des Servers (50 MiB). */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024
/** Ein verkleinertes Video muss darunter bleiben. */
export const SAFE_BYTES = 45_000_000
/** Kleinere Dateien gehen unverändert auf die Reise. */
export const COMPRESS_ABOVE_BYTES = 12_000_000
/** Zielgröße mit Luft nach oben, weil Encoder die Bitrate nur ungefähr treffen. */
const TARGET_BYTES = 38_000_000
const MAX_VIDEO_BITRATE = 1_000_000
const MIN_VIDEO_BITRATE = 90_000
const STALL_MS = 45_000

const BY_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', qt: 'video/quicktime', '3gp': 'video/3gpp', '3g2': 'video/3gpp2', mkv: 'video/x-matroska', m4v: 'video/x-m4v',
}
const SERVER_TYPES = new Set(Object.values(BY_EXTENSION))

/** Vom Server akzeptierter Typ einer Datei, sonst null. Manche Geräte liefern keinen oder einen Typ mit Codec-Zusatz. */
export function uploadType(type: string, name = ''): string | null {
  const plain = type.split(';')[0]!.trim().toLowerCase()
  if (SERVER_TYPES.has(plain)) return plain
  return BY_EXTENSION[name.split('.').pop()?.toLowerCase() ?? ''] ?? null
}
export const looksLikeVideo = (type: string, name = '') => type.startsWith('video/') || uploadType(type, name) !== null

export interface Source { duration: number; width: number; height: number; fps: number; audioBitrate: number }
export interface Plan { width: number; height: number; fps: number; videoBitrate: number; audioBitrate: number }

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

/**
 * Leitet Auflösung und Bitrate aus der Dauer ab, sodass das Ergebnis in `targetBytes` passt.
 * null = zu lang, um noch erkennbar zu bleiben.
 */
export function planCompression(s: Source, targetBytes = TARGET_BYTES): Plan | null {
  if (!(s.duration > 0) || !(s.width > 0) || !(s.height > 0)) return null
  const total = (targetBytes * 8 * 0.97) / s.duration // 3 % für den Container
  const audioBitrate = s.audioBitrate <= total * 0.25 ? s.audioBitrate : 0
  const videoBitrate = Math.floor(Math.min(MAX_VIDEO_BITRATE, total - audioBitrate))
  if (videoBitrate < MIN_VIDEO_BITRATE) return null
  const short = videoBitrate >= 400_000 ? 480 : videoBitrate >= 150_000 ? 360 : 270
  const scale = Math.min(1, short / Math.min(s.width, s.height))
  const maxFps = videoBitrate >= 400_000 ? 30 : 24
  return {
    width: even(s.width * scale), height: even(s.height * scale),
    fps: s.fps > 0 ? Math.min(maxFps, Math.max(1, Math.round(s.fps))) : maxFps,
    videoBitrate, audioBitrate,
  }
}

export interface PrepareOptions { onProgress?: (fraction: number) => void; signal?: AbortSignal }
export interface Prepared { file: Blob; compressed: boolean }

export const needsCompression = (file: { size: number; type: string; name?: string }) =>
  file.size > COMPRESS_ABOVE_BYTES || uploadType(file.type, file.name) === null

/** Original mit sauberem Typ. Kopiert keine Daten. */
export function original(file: File): Blob | null {
  const type = uploadType(file.type, file.name)
  if (!type || file.size > MAX_UPLOAD_BYTES) return null
  return file.type === type ? file : new File([file], file.name, { type })
}

const aborted = () => new ApiError('Abgebrochen.', 'aborted')

/** Macht ein Video uploadfertig: verkleinert große Dateien, sonst oder im Notfall bleibt das Original. */
export async function prepareVideo(file: File, opts: PrepareOptions = {}): Promise<Prepared> {
  const fallback = original(file)
  if (fallback && !needsCompression(file)) return { file: fallback, compressed: false }
  let tooLong = false
  try {
    const small = await compress(file, opts)
    if (!small) tooLong = true
    else if (small.size <= MAX_UPLOAD_BYTES && (!fallback || small.size < fallback.size)) return { file: small, compressed: true }
  } catch (e) {
    if (opts.signal?.aborted) throw aborted()
    console.warn('Video konnte nicht verkleinert werden.', e)
  }
  if (opts.signal?.aborted) throw aborted()
  if (fallback) return { file: fallback, compressed: false }
  if (file.size <= MAX_UPLOAD_BYTES) throw new ApiError('Dieses Videoformat wird nicht unterstützt. Nimm das Video mit der Kamera-App auf oder speichere es als MP4.', 'unsupported_type')
  throw new ApiError(tooLong
    ? 'Das Video ist zu lang, um es unter 50 MB zu bringen. Schneide Pausen heraus und wähle es dann noch einmal.'
    : 'Das Video ist größer als 50 MB und dieser Browser kann es nicht verkleinern. Stell deine Kamera auf 720p mit 30 Bildern pro Sekunde oder schneide das Video kürzer. Oft hilft auch ein aktueller Chrome oder Safari.', 'too_large')
}

/** Verkleinert über WebCodecs. Die Quelle wird stückweise gelesen, nur das kleine Ergebnis liegt im Speicher. */
async function compress(file: File, { onProgress, signal }: PrepareOptions): Promise<Blob | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') throw new Error('WebCodecs fehlt')
  const mb = await import('mediabunny')
  if (signal?.aborted) throw aborted()
  const { Quality } = mb
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) throw new Error('Quelle nicht dekodierbar')
    const audio = await input.getPrimaryAudioTrack()
    const src: Source = {
      duration: (await input.getDurationFromMetadata()) ?? (await input.computeDuration()),
      width: await track.getDisplayWidth(), height: await track.getDisplayHeight(),
      fps: (await track.computePacketStats(90)).averagePacketRate, audioBitrate: 0,
    }
    const draft = planCompression(src)
    if (!draft) return null

    // H.264 in MP4 läuft überall; sonst VP9/VP8 in WebM.
    const probe = { width: draft.width, height: draft.height, quality: new Quality({ bitrate: draft.videoBitrate }) }
    const video = await mb.getFirstEncodableVideoCodec(['avc', 'vp9', 'vp8'], probe)
    if (!video) throw new Error('Kein Video-Encoder')
    const mp4 = video === 'avc'
    let sound: { codec: 'aac' | 'opus'; bitrate: number } | null = null
    if (audio && (await audio.canDecode())) {
      // Manche Systeme kodieren AAC erst ab 96 kbit/s.
      const options: { codec: 'aac' | 'opus'; bitrate: number }[] = [...(mp4 ? [48_000, 64_000, 96_000].map((bitrate) => ({ codec: 'aac' as const, bitrate })) : []), { codec: 'opus', bitrate: 32_000 }]
      for (const o of options) if (await mb.canEncodeAudio(o.codec, { numberOfChannels: 1, sampleRate: 48_000, quality: new Quality({ bitrate: o.bitrate }) })) { sound = o; break }
    }
    src.audioBitrate = sound?.bitrate ?? 0

    let target = TARGET_BYTES
    for (let attempt = 0; ; attempt++) {
      const plan = planCompression(src, target)
      if (!plan) return null
      const out = new mb.BufferTarget()
      const conversion = await mb.Conversion.init({
        input, tracks: 'primary', showWarnings: false, tags: {},
        output: new mb.Output({ target: out, format: mp4 ? new mb.Mp4OutputFormat() : new mb.WebMOutputFormat() }),
        video: { width: plan.width, height: plan.height, fit: 'fill', frameRate: plan.fps, codec: video, quality: new Quality({ bitrate: plan.videoBitrate }), forceTranscode: true },
        audio: sound && plan.audioBitrate ? { codec: sound.codec, numberOfChannels: 1, sampleRate: 48_000, quality: new Quality({ bitrate: sound.bitrate }), forceTranscode: true } : { discard: true },
      })
      if (!conversion.isValid || !conversion.utilizedTracks.includes(track)) throw new Error('Video nicht umwandelbar')

      let beat = Date.now()
      const stop = () => void conversion.cancel()
      // Hängende Hardware-Encoder sollen niemanden aussperren. Im Hintergrund pausiert der Browser von selbst.
      const watchdog = setInterval(() => { if (document.hidden) beat = Date.now(); else if (Date.now() - beat > STALL_MS) stop() }, 5000)
      conversion.onProgress = (p) => { beat = Date.now(); onProgress?.(Math.min(1, p)) }
      if (signal?.aborted) { clearInterval(watchdog); await conversion.cancel(); throw aborted() }
      signal?.addEventListener('abort', stop, { once: true })
      try { await conversion.execute() } finally { clearInterval(watchdog); signal?.removeEventListener('abort', stop) }

      const blob = new Blob([out.buffer!], { type: mp4 ? 'video/mp4' : 'video/webm' })
      if (blob.size <= SAFE_BYTES || attempt === 1) return blob
      target *= (0.85 * TARGET_BYTES) / blob.size // Encoder hat überzogen: einmal knapper
    }
  } finally {
    input.dispose()
  }
}
