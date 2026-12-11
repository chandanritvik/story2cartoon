# @story2cartoon/canvas-mp4

Frame-perfect canvas animation → MP4. Screen-recording a canvas drops frames whenever drawing is slow. Here the browser renders every frame of a **deterministic** `draw(ctx, t)`, streams JPEG batches to Node, and ffmpeg encodes them with x264 and muxes in your soundtrack.

**Browser**
```js
import { renderFrames, encodeWav } from '@story2cartoon/canvas-mp4';

const id = await (await fetch('/export/start?fps=30&w=1920&h=1080', { method: 'POST', body: encodeWav(soundtrackBuffer) })).text();
await renderFrames({
  width: 1920, height: 1080, fps: 30, duration: 95,
  draw: (ctx, t) => renderMyScene(ctx, 1920, 1080, t),
  send: (blob, n) => fetch(`/export/${id}/frames?n=${n}`, { method: 'POST', body: blob }),
  onProgress: (done, total) => console.log(done, '/', total),
});
await fetch(`/export/${id}/finish`, { method: 'POST' });
```

**Node**
```js
import { Mp4Encoder } from '@story2cartoon/canvas-mp4/node';

const enc = new Mp4Encoder({ output: 'movie.mp4', fps: 30, width: 1920, height: 1080, audio: 'soundtrack.wav', crf: 18 });
await enc.write(jpegBatchBuffer, frameCount);   // respects back-pressure
const { output, frames } = await enc.finish();
```

The three HTTP routes are yours to wire into whatever server you use (Express, Fastify, plain `http`). The Python server in the story2cartoon repo is one example.

**Requirements:**
- `ffmpeg` with libx264 on the PATH (or pass the `ffmpeg` path).
- In the browser, `OffscreenCanvas` and `convertToBlob` (Chrome, Edge, Firefox, Safari 16.4+).

## Credits
Part of [Story → Cartoon](../../README.md), a local story-to-animated-film app. Written by **Claude** (Anthropic's AI model, in Claude Code) together with the project owner.

## License
MIT. See [LICENSE](LICENSE).
