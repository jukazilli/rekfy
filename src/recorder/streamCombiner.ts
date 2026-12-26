/**
 * Adapted from ScreenREC `apps/web/src/utils/workerStreamCombiner.ts`
 * SHA: f811128318f76f790695444880d1420d3b0aba69 (MIT License)
 *
 * Rekfy fixes:
 * - Direct passthrough when only screen is captured (no canvas overhead)
 * - Guaranteed AudioContext.close() on cleanup (eliminates resource leaks)
 * - Guaranteed Worker.terminate() on cleanup (no dangling timers/threads)
 */

import { RECORDING_CONFIG } from './codecs';

export interface CombinerOptions {
  readonly screenStream: MediaStream;
  readonly micStream: MediaStream | null;
  readonly cameraStream: MediaStream | null;
}

export interface CombinedStreamHandle {
  readonly stream: MediaStream;
  readonly cleanup: () => void;
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function mixAudioStreams(
  screenStream: MediaStream,
  micStream: MediaStream | null,
): { track: MediaStreamTrack | null; close: () => void } {
  const hasScreenAudio = screenStream.getAudioTracks().length > 0;
  const hasMicAudio = (micStream?.getAudioTracks().length ?? 0) > 0;

  if (!hasScreenAudio && !hasMicAudio) {
    return { track: null, close: () => {} };
  }

  // Single audio source: pass through directly without AudioContext overhead.
  if (hasScreenAudio && !hasMicAudio) {
    return { track: screenStream.getAudioTracks()[0] ?? null, close: () => {} };
  }
  if (!hasScreenAudio && hasMicAudio && micStream) {
    return { track: micStream.getAudioTracks()[0] ?? null, close: () => {} };
  }

  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    const fallback = screenStream.getAudioTracks()[0] ?? micStream?.getAudioTracks()[0] ?? null;
    return { track: fallback, close: () => {} };
  }

  const audioCtx = new AudioCtx({ sampleRate: RECORDING_CONFIG.AUDIO.SAMPLE_RATE });
  const destination = audioCtx.createMediaStreamDestination();
  const compressor = audioCtx.createDynamicsCompressor();
  compressor.threshold.value = RECORDING_CONFIG.AUDIO_MIXING.COMPRESSOR.THRESHOLD;
  compressor.knee.value = RECORDING_CONFIG.AUDIO_MIXING.COMPRESSOR.KNEE;
  compressor.ratio.value = RECORDING_CONFIG.AUDIO_MIXING.COMPRESSOR.RATIO;
  compressor.attack.value = RECORDING_CONFIG.AUDIO_MIXING.COMPRESSOR.ATTACK;
  compressor.release.value = RECORDING_CONFIG.AUDIO_MIXING.COMPRESSOR.RELEASE;

  const connectSource = (sourceStream: MediaStream, gainValue: number) => {
    const tracks = sourceStream.getAudioTracks();
    if (tracks.length === 0) return;
    const source = audioCtx.createMediaStreamSource(new MediaStream(tracks));
    const gainNode = audioCtx.createGain();
    gainNode.gain.value = gainValue;
    source.connect(gainNode).connect(compressor);
  };

  connectSource(screenStream, RECORDING_CONFIG.AUDIO_MIXING.GAIN.SCREEN);
  if (micStream) {
    connectSource(micStream, RECORDING_CONFIG.AUDIO_MIXING.GAIN.MICROPHONE);
  }
  compressor.connect(destination);

  const mixedTrack = destination.stream.getAudioTracks()[0] ?? null;

  return {
    track: mixedTrack,
    close: () => {
      if (mixedTrack) {
        try {
          mixedTrack.stop();
        } catch {
          // Ignore already stopped track.
        }
      }
      void audioCtx.close().catch(() => {});
    },
  };
}

function drawCircularCamera(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  canvasWidth: number,
  canvasHeight: number,
): void {
  const srcW = video.videoWidth || 1;
  const srcH = video.videoHeight || 1;
  const size = Math.round(Math.min(canvasWidth, canvasHeight) * 0.22);
  const pad = Math.round(Math.min(canvasWidth, canvasHeight) * 0.035);
  const x = canvasWidth - size - pad;
  const y = canvasHeight - size - pad;
  const radius = size / 2;
  const cx = x + radius;
  const cy = y + radius;
  const crop = Math.min(srcW, srcH);
  const sx = (srcW - crop) / 2;
  const sy = (srcH - crop) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx + radius, cy - radius);
  ctx.scale(-1, 1);
  ctx.drawImage(video, sx, sy, crop, crop, 0, 0, size, size);
  ctx.restore();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, Math.round(size * 0.025));
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
}

export async function createCombinedStream(
  options: CombinerOptions,
): Promise<CombinedStreamHandle> {
  const { screenStream, micStream, cameraStream } = options;
  const audio = mixAudioStreams(screenStream, micStream);

  // Direct passthrough when webcam overlay is disabled.
  if (!cameraStream) {
    const result = new MediaStream();
    const videoTrack = screenStream.getVideoTracks()[0];
    if (videoTrack) result.addTrack(videoTrack);
    if (audio.track) result.addTrack(audio.track);

    let cleaned = false;
    return {
      stream: result,
      cleanup: () => {
        if (cleaned) return;
        cleaned = true;
        audio.close();
      },
    };
  }

  // PiP Canvas compositing with background-safe worker tick timer.
  const screenTrack = screenStream.getVideoTracks()[0];
  const settings = screenTrack?.getSettings();
  const width = Math.max(2, (settings?.width ?? 1280) & ~1);
  const height = Math.max(2, (settings?.height ?? 720) & ~1);
  const fps = Math.min(Math.max(settings?.frameRate ?? 24, 15), 30);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    audio.close();
    throw new Error('Não foi possível inicializar o contexto 2D para composição da webcam.');
  }

  const screenVideo = document.createElement('video');
  const cameraVideo = document.createElement('video');
  for (const video of [screenVideo, cameraVideo]) {
    video.muted = true;
    video.autoplay = true;
    video.playsInline = true;
  }
  screenVideo.srcObject = screenStream;
  cameraVideo.srcObject = cameraStream;
  await Promise.all([
    screenVideo.play().catch(() => {}),
    cameraVideo.play().catch(() => {}),
  ]);

  let cleaned = false;
  const renderFrame = () => {
    if (cleaned) return;
    ctx.fillStyle = '#0d1520';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (screenVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      const sw = screenVideo.videoWidth || 1;
      const sh = screenVideo.videoHeight || 1;
      const scale = Math.min(canvas.width / sw, canvas.height / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      ctx.drawImage(screenVideo, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
    }

    if (cameraVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      drawCircularCamera(ctx, cameraVideo, canvas.width, canvas.height);
    }
  };

  renderFrame();

  let worker: Worker | null = null;
  let fallbackTimer: ReturnType<typeof setInterval> | null = null;

  if (typeof Worker !== 'undefined') {
    try {
      worker = new Worker(new URL('./backgroundRenderer.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (e: MessageEvent<{ type: string }>) => {
        if (e.data.type === 'tick') renderFrame();
      };
      worker.postMessage({ type: 'start', fps });
    } catch {
      fallbackTimer = setInterval(renderFrame, Math.round(1000 / fps));
    }
  } else {
    fallbackTimer = setInterval(renderFrame, Math.round(1000 / fps));
  }

  const capturedStream = canvas.captureStream(fps);
  if (audio.track) capturedStream.addTrack(audio.track);

  return {
    stream: capturedStream,
    cleanup: () => {
      if (cleaned) return;
      cleaned = true;
      if (fallbackTimer !== null) {
        clearInterval(fallbackTimer);
        fallbackTimer = null;
      }
      if (worker) {
        try {
          worker.postMessage({ type: 'stop' });
        } catch {
          // Ignore postMessage failure on shutdown.
        }
        worker.terminate();
        worker = null;
      }
      screenVideo.pause();
      screenVideo.srcObject = null;
      cameraVideo.pause();
      cameraVideo.srcObject = null;
      for (const track of capturedStream.getTracks()) {
        if (track !== audio.track) {
          try {
            track.stop();
          } catch {
            // Ignore already stopped track.
          }
        }
      }
      audio.close();
    },
  };
}
