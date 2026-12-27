import { describe, expect, it } from 'vitest'
import { COMPRESS_ABOVE_BYTES, looksLikeVideo, MAX_UPLOAD_BYTES, needsCompression, original, planCompression, prepareVideo, SAFE_BYTES, uploadType } from './video'

const phone = { width: 1080, height: 1920, fps: 60, audioBitrate: 48_000 }
const sizeOf = (p: { videoBitrate: number; audioBitrate: number }, s: number) => ((p.videoBitrate + p.audioBitrate) * s) / 8
const fake = (size: number, type: string, name = 'a.mp4') => { const f = new File(['x'], name, { type }); Object.defineProperty(f, 'size', { value: size }); return f }

describe('planCompression', () => {
  it('bleibt bei jeder Dauer sicher unter 45 MB', () => {
    for (let s = 5; s <= 3 * 3600; s += 7) {
      const p = planCompression({ ...phone, duration: s })
      if (p) expect(sizeOf(p, s)).toBeLessThan(SAFE_BYTES * 0.86)
    }
  })
  it('behält bei 10 Minuten 480p, Hochformat und höchstens 30 Bilder', () => {
    expect(planCompression({ ...phone, duration: 600 })).toMatchObject({ width: 480, height: 854, fps: 30, audioBitrate: 48_000 })
  })
  it('senkt Auflösung und Bildrate bei langen Videos', () => {
    const p = planCompression({ ...phone, width: 1920, height: 1080, duration: 1200 })!
    expect(p.height).toBe(360)
    expect(p.fps).toBe(24)
  })
  it('vergrößert kleine Videos nicht und liefert gerade Maße', () => {
    const p = planCompression({ ...phone, width: 321, height: 241, fps: 15, duration: 30 })!
    expect(p.width).toBeLessThanOrEqual(322)
    expect([p.width % 2, p.height % 2, p.fps]).toEqual([0, 0, 15])
  })
  it('lässt den Ton weg, wenn er zu viel Platz bräuchte', () => {
    expect(planCompression({ ...phone, audioBitrate: 96_000, duration: 1500 })!.audioBitrate).toBe(0)
  })
  it('meldet zu lange oder unlesbare Videos', () => {
    expect(planCompression({ ...phone, duration: 2 * 3600 })).toBeNull()
    expect(planCompression({ ...phone, duration: 0 })).toBeNull()
    expect(planCompression({ ...phone, duration: Number.NaN })).toBeNull()
  })
})

describe('Dateitypen', () => {
  it('erkennt Typen mit Codec-Zusatz und fehlende Typen', () => {
    expect(uploadType('video/webm;codecs=vp9,opus')).toBe('video/webm')
    expect(uploadType('', 'IMG_1.MOV')).toBe('video/quicktime')
    expect(uploadType('video/avi', 'a.avi')).toBeNull()
    expect(looksLikeVideo('image/png', 'a.png')).toBe(false)
  })
  it('verkleinert nur große oder nicht hochladbare Dateien', () => {
    expect(needsCompression({ size: COMPRESS_ABOVE_BYTES, type: 'video/mp4' })).toBe(false)
    expect(needsCompression({ size: COMPRESS_ABOVE_BYTES + 1, type: 'video/mp4' })).toBe(true)
    expect(needsCompression({ size: 10, type: 'video/mp2t' })).toBe(true)
  })
})

describe('prepareVideo ohne WebCodecs', () => {
  it('nimmt das Original bis 50 MB', async () => {
    const f = fake(MAX_UPLOAD_BYTES, 'video/mp4')
    expect(await prepareVideo(f)).toEqual({ file: f, compressed: false })
    expect(original(fake(5, '', 'a.mov'))!.type).toBe('video/quicktime')
  })
  it('erklärt, was bei größeren Dateien zu tun ist', async () => {
    await expect(prepareVideo(fake(MAX_UPLOAD_BYTES + 1, 'video/mp4'))).rejects.toMatchObject({ code: 'too_large', message: expect.stringContaining('720p') })
    await expect(prepareVideo(fake(100, 'video/avi', 'a.avi'))).rejects.toMatchObject({ code: 'unsupported_type' })
  })
  it('meldet einen Abbruch als Abbruch', async () => {
    await expect(prepareVideo(fake(MAX_UPLOAD_BYTES, 'video/mp4'), { signal: AbortSignal.abort() })).rejects.toMatchObject({ code: 'aborted' })
  })
})
