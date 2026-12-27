import * as MP4 from 'mp4-muxer'
import * as WebM from 'webm-muxer'

function bitrate(canvas: HTMLCanvasElement, fps: number, offline: boolean) {
  const rate = canvas.width * canvas.height * fps * (offline ? 0.30 : 0.20)
  return Math.round(Math.max(3e6, Math.min(rate, offline ? 110e6 : 75e6)))
}

// The AVC level must fit *both* the frame and the macroblock rate, including portrait shots.
function avcLevel(width: number, height: number, fps: number) {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16)
  if (blocks <= 8192 && blocks * fps <= 245760) return '28'
  if (blocks <= 8704 && blocks * fps <= 522240) return '2a'
  if (blocks <= 36864 && blocks * fps <= 983040) return '33'
  return '34'
}

function codecs(canvas: HTMLCanvasElement, fps: number): VideoEncoderConfig[] {
  const { width, height } = canvas
  const base = {
    width, height, framerate: fps, bitrate: bitrate(canvas, fps, true),
    latencyMode: 'quality' as const,
  }
  const level = avcLevel(width, height, fps)
  return [
    { ...base, codec: 'avc1.6400' + level, avc: { format: 'avc' } },
    { ...base, codec: 'avc1.4d00' + level, avc: { format: 'avc' } },
    { ...base, codec: 'vp09.00.51.08' },
    { ...base, codec: 'vp8' },
  ]
}

function muxVideo({codec, width, height, framerate: frameRate}: VideoEncoderConfig, duration: number) {
  const mp4 = codec.startsWith('avc1')
  const mux = mp4
    ? new MP4.Muxer({
        target: new MP4.ArrayBufferTarget(), fastStart: 'in-memory',
        video: { codec: 'avc', width, height, frameRate },
      })
    : new WebM.Muxer({
        target: new WebM.ArrayBufferTarget(),
        video: { codec: codec === 'vp8' ? 'V_VP8' : 'V_VP9', width, height, frameRate },
      })
  return {
    add(chunk: EncodedVideoChunk, metadata?: EncodedVideoChunkMetadata) {
      mux.addVideoChunk(chunk, metadata)
    },
    finish() {
      mux.finalize()
      const data = mux.target.buffer
      if (!mp4) {
        // webm-muxer 5 writes the start of the last frame as Segment.Duration.
        // Correct its 8-byte EBML Duration (milliseconds) to include the entire final frame.
        const header = new DataView(data)
        for (let i = 0; i + 11 <= Math.min(data.byteLength, 1024); ++i) {
          if (header.getUint16(i) === 0x4489 && header.getUint8(i + 2) === 0x88) {
            header.setFloat64(i + 3, duration * 1000)
            break
          }
        }
      }
      return new Blob([data], { type: mp4 ? 'video/mp4' : 'video/webm' })
    },
  }
}

function checkAbort(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('已取消导出', 'AbortError')
}

const yieldToBrowser = () => new Promise<void>(resolve => setTimeout(resolve, 4))

/**
 * Offline export. The caller locks the drawing buffer size and suspends other renders.
 * Each sample is rendered at an absolute scene time, independent of playback speed and GPU load.
 */
export async function renderFilm(
  canvas: HTMLCanvasElement,
  fps: number,
  duration: number,
  render: (time: number) => void,
  progress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  checkAbort(signal)
  if (!('VideoEncoder' in window) || !('VideoFrame' in window)) {
    throw new Error('逐帧导出需要 WebCodecs。请用新版 Chrome 在本机地址或 HTTPS 打开。')
  }
  if (canvas.width % 2 || canvas.height % 2 || !canvas.width || !canvas.height) {
    throw new Error('视频宽高须为正偶数，请重新选择分辨率。')
  }
  if (!Number.isInteger(fps) || fps <= 0 || !Number.isFinite(duration) || duration <= 0) {
    throw new Error('帧率和片长须大于零，帧率须为整数。')
  }
  const count = Math.max(1, Math.round(duration * fps))
  const stamp = (index: number) => Math.round(index * 1e6 / fps)
  for (const config of codecs(canvas, fps)) {
    checkAbort(signal)
    const support = await VideoEncoder.isConfigSupported(config).catch(() => null)
    if (!support?.supported) continue
    checkAbort(signal)
    let written = 0
    let failure: unknown
    const writer = muxVideo(config, count / fps)
    const encoder = new VideoEncoder({
      output(chunk, metadata) {
        if (failure) return
        try {
          writer.add(chunk, metadata)
          written++
        } catch (error) { failure = error }
      },
      error(error) { failure = error },
    })
    const close = () => { if (encoder.state !== 'closed') encoder.close() }
    signal.addEventListener('abort', close, {once: true})
    try {
      // Some hardware advertises AVC support but rejects configuration or the first frames.
      try { encoder.configure(config) } catch (error) { failure = error }
      let lastYield = performance.now()
      progress(0)
      for (let i = 0; i < count && !failure; ++i) {
        // Keep only a few GPU-backed frames queued, especially when exporting at 4K.
        while (encoder.encodeQueueSize >= 4 && !failure && !signal.aborted) {
          await yieldToBrowser()
        }
        checkAbort(signal)
        if (failure) break
        render(i / fps)
        checkAbort(signal)
        // Copy before returning control, even with preserveDrawingBuffer disabled.
        const frame = new VideoFrame(canvas, {
          timestamp: stamp(i), duration: stamp(i + 1) - stamp(i), alpha: 'discard',
        })
        try {
          encoder.encode(frame, {keyFrame: i % (2 * fps) === 0})
        } catch (error) { failure = error }
        finally { frame.close() }
        if (performance.now() - lastYield >= 32) {
          progress((i + 1) / (count + 1))
          await yieldToBrowser()
          lastYield = performance.now()
        }
      }
      checkAbort(signal)
      if (!failure) {
        try { await encoder.flush() } catch (error) { failure = error }
      }
      checkAbort(signal)
      if (failure || written !== count) {
        console.warn('视频编码未完成，尝试下一种编码', config.codec, failure ?? written)
        continue
      }
      const movie = writer.finish()
      progress(1)
      return movie
    } finally {
      signal.removeEventListener('abort', close)
      close()
    }
  }
  throw new Error('浏览器无法编码此规格，请降低分辨率或帧率后重试。')
}

/** Real-time capture includes live camera movement and edits, without the HTML controls. */
export function startRecording(canvas: HTMLCanvasElement, fps: number): {stop: () => Promise<Blob>} {
  if (!canvas.captureStream || !('MediaRecorder' in window)) {
    throw new Error('当前浏览器不支持实时录制，请改用新版 Chrome。')
  }
  const stream = canvas.captureStream(fps)
  const release = () => stream.getTracks().forEach(track => track.stop())
  const chunks: Blob[] = []
  const level = avcLevel(canvas.width, canvas.height, fps)
  const types = [
    'video/mp4;codecs=avc1.6400' + level, 'video/mp4',
    'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', '',
  ]
  for (const mimeType of types) {
    if (mimeType && !MediaRecorder.isTypeSupported(mimeType)) continue
    const options = mimeType ? { mimeType, videoBitsPerSecond: bitrate(canvas, fps, false) } : {}
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, options)
      recorder.start(1000)
    } catch { continue }
    const movie = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onerror = () => {
        release()
        reject(new Error('实时录制中断，请降低分辨率后重试。'))
      }
      recorder.onstop = () => {
        release()
        if (!chunks.length) return reject(new Error('没有录到画面，请延长录制时间。'))
        const type = (chunks[0].type || recorder.mimeType || mimeType).split(';')[0]
        resolve(new Blob(chunks, {type}))
      }
    })
    // A device can fail before the operator presses stop. Preserve the error for that call.
    void movie.catch(() => {})
    return {
      stop() {
        if (recorder.state !== 'inactive') recorder.stop()
        return movie
      },
    }
  }
  release()
  throw new Error('无法启动录制，请检查浏览器支持或降低分辨率。')
}
