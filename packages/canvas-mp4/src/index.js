// Browser side: render a deterministic canvas animation frame by frame and stream JPEG batches
// to an encoder. No frame is ever dropped, however slow the drawing is.

/**
 * @param {object} o
 * @param {number} o.width
 * @param {number} o.height
 * @param {number} o.fps
 * @param {number} o.duration seconds
 * @param {(ctx: CanvasRenderingContext2D, t: number, frame: number) => void} o.draw  must depend only on t
 * @param {(batch: Blob, frames: number) => Promise<void>} o.send  receives concatenated JPEGs
 * @param {number} [o.batch=10] frames per batch
 * @param {number} [o.quality=0.93] JPEG quality
 * @param {(done: number, total: number) => void} [o.onProgress]
 * @param {AbortSignal} [o.signal]
 */
export async function renderFrames({ width, height, fps, duration, draw, send, batch = 10, quality = 0.93, onProgress, signal }) {
  const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext('2d');
  const total = Math.ceil(duration * fps);
  let pending = null, frames = [];
  for (let i = 0; i < total; i++) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    draw(ctx, i / fps, i);
    frames.push(await canvas.convertToBlob({ type: 'image/jpeg', quality }));
    if (frames.length === batch || i === total - 1) {
      if (pending) await pending; // keep at most one upload in flight
      const blob = new Blob(frames), n = frames.length;
      frames = [];
      pending = send(blob, n);
      onProgress?.(i + 1, total);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  if (pending) await pending;
  return total;
}

/** 16-bit PCM WAV from an AudioBuffer (e.g. an OfflineAudioContext render), for the soundtrack. */
export function encodeWav(buffer) {
  const ch = buffer.numberOfChannels, n = buffer.length, sr = buffer.sampleRate;
  const ab = new ArrayBuffer(44 + n * ch * 2), dv = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, sr, true);
  dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  const chans = []; for (let c = 0; c < ch; c++) chans.push(buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, chans[c][i])); dv.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  return ab;
}
