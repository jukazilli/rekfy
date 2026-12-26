# Third-Party Notices — Rekfy

This repository selectively adapts minimal recording-engine modules from the open-source project **ScreenREC**, pinned to an exact Git commit SHA. No Next.js, Express, server-side FFmpeg conversion (`convertToMp4`), analytics, branding, assets, or upstream lockfiles were imported.

## ScreenREC

- **Repository:** https://github.com/heysagnik/screenREC
- **Pinned Commit SHA:** `f811128318f76f790695444880d1420d3b0aba69`
- **License:** MIT License
- **Upstream Files Adapted:**
  - `apps/web/src/config/recording.ts` → `src/recorder/codecs.ts` (adapted with 5 s countdown, ERP-legible bitrates, and native MP4 probe fallback)
  - `apps/web/src/hooks/useMediaStreams.ts` → `src/recorder/mediaStreams.ts` (extracted as framework-agnostic controller with deterministic listener/track cleanup)
  - `apps/web/src/hooks/useRecording.ts` → `src/recorder/useRecorderEngine.ts` (refactored into explicit state machine with 5 s post-permission countdown, accurate pause-aware clock, idempotent event-driven stop, progressive chunk storage, WebM duration patching, and full cleanup)
  - `apps/web/src/utils/workerStreamCombiner.ts` → `src/recorder/streamCombiner.ts` (adapted with explicit `AudioContext.close()` and synchronous worker cleanup)
  - `apps/web/src/utils/backgroundRenderer.worker.ts` → `src/recorder/backgroundRenderer.worker.ts` (adapted for Vite module worker bundling and clean shutdown)
  - `apps/web/src/hooks/useVideoStorage.ts` → `src/recorder/chunkStorage.ts` (architectural reference for OPFS storage; rewritten for progressive in-progress chunk persistence with IndexedDB fallback and draft recovery)

### MIT License (from `LICENSE.md` at `f811128318f76f790695444880d1420d3b0aba69`)

```text
MIT License

Copyright (c) 2025 Sagnik Sahoo

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Contrast Recorder (Reference Only — Not Imported)

- **Repository:** https://github.com/contrastio/recorder
- **Reviewed Commit SHA:** `4cb8e882618cfe65d3aea5e9717982ca3ae16e69`
- **License:** MIT License (Copyright (c) 2023 Contrast)
- Used solely as technical reference for audio mixing and layout ideas during Gate 1 PoC.
