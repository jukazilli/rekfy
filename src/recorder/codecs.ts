/**
 * Adapted from ScreenREC `apps/web/src/config/recording.ts`
 * SHA: f811128318f76f790695444880d1420d3b0aba69 (MIT License)
 *
 * Rekfy adjustments:
 * - Mandatory 5-second countdown post-permission (ADR 002)
 * - ERP-legible bitrates suited for 10–30 min tutorials uploaded to Google Drive
 * - Native MP4 probe fallback when supported by the browser
 */

export const RECORDING_CONFIG = {
  VIDEO: {
    SCREEN: {
      MAX_WIDTH: 1920,
      MAX_HEIGHT: 1080,
      IDEAL_FRAMERATE: 30,
      MAX_FRAMERATE: 30,
    },
    CAMERA: {
      IDEAL_WIDTH: 640,
      IDEAL_HEIGHT: 480,
      FRAMERATE: 24,
    },
    BITRATES: {
      VP9_OPUS: 3_500_000,
      VP8_OPUS: 4_000_000,
      VP8: 4_000_000,
      WEBM_FALLBACK: 3_000_000,
      MP4_FALLBACK: 4_000_000,
    },
  },
  AUDIO: {
    SAMPLE_RATE: 48_000,
    BITRATE: 128_000,
    ECHO_CANCELLATION: true,
    NOISE_SUPPRESSION: true,
    AUTO_GAIN_CONTROL: true,
  },
  AUDIO_MIXING: {
    COMPRESSOR: {
      THRESHOLD: -12,
      KNEE: 12,
      RATIO: 3,
      ATTACK: 0.003,
      RELEASE: 0.25,
    },
    GAIN: {
      SCREEN: 0.85,
      MICROPHONE: 0.9,
    },
  },
  TIMING: {
    COUNTDOWN_SECONDS: 5,
    TIMESLICE_MS: 1000,
    STOP_FALLBACK_TIMEOUT_MS: 3000,
  },
} as const;

export interface CodecCandidate {
  readonly mimeType: string;
  readonly videoBitsPerSecond: number;
  readonly extension: 'webm' | 'mp4';
}

export const SUPPORTED_CODECS: readonly CodecCandidate[] = [
  // Prefer native MP4 (H.264/AAC) when supported: faster Google Drive processing
  // and native playback across iOS/Safari downloads.
  {
    mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    videoBitsPerSecond: RECORDING_CONFIG.VIDEO.BITRATES.MP4_FALLBACK,
    extension: 'mp4',
  },
  {
    mimeType: 'video/mp4;codecs=avc1,mp4a.40.2',
    videoBitsPerSecond: RECORDING_CONFIG.VIDEO.BITRATES.MP4_FALLBACK,
    extension: 'mp4',
  },
  {
    mimeType: 'video/mp4',
    videoBitsPerSecond: RECORDING_CONFIG.VIDEO.BITRATES.MP4_FALLBACK,
    extension: 'mp4',
  },
  {
    mimeType: 'video/webm;codecs=vp9,opus',
    videoBitsPerSecond: RECORDING_CONFIG.VIDEO.BITRATES.VP9_OPUS,
    extension: 'webm',
  },
  {
    mimeType: 'video/webm;codecs=vp8,opus',
    videoBitsPerSecond: RECORDING_CONFIG.VIDEO.BITRATES.VP8_OPUS,
    extension: 'webm',
  },
  {
    mimeType: 'video/webm;codecs=vp8',
    videoBitsPerSecond: RECORDING_CONFIG.VIDEO.BITRATES.VP8,
    extension: 'webm',
  },
  {
    mimeType: 'video/webm',
    videoBitsPerSecond: RECORDING_CONFIG.VIDEO.BITRATES.WEBM_FALLBACK,
    extension: 'webm',
  },
];

export function findSupportedCodec(
  isSupported: (mime: string) => boolean = (mime) =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime),
): CodecCandidate | null {
  for (const candidate of SUPPORTED_CODECS) {
    if (isSupported(candidate.mimeType)) {
      return candidate;
    }
  }
  return null;
}

export function getFileExtensionForMime(mimeType: string): 'webm' | 'mp4' {
  return mimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
}

export function getScreenCaptureConstraints(includeSystemAudio: boolean): DisplayMediaStreamOptions {
  return {
    video: {
      width: { ideal: RECORDING_CONFIG.VIDEO.SCREEN.MAX_WIDTH },
      height: { ideal: RECORDING_CONFIG.VIDEO.SCREEN.MAX_HEIGHT },
      frameRate: {
        ideal: RECORDING_CONFIG.VIDEO.SCREEN.IDEAL_FRAMERATE,
        max: RECORDING_CONFIG.VIDEO.SCREEN.MAX_FRAMERATE,
      },
    },
    audio: includeSystemAudio
      ? {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        }
      : false,
  };
}

export function getCameraCaptureConstraints(): MediaStreamConstraints {
  return {
    video: {
      width: { ideal: RECORDING_CONFIG.VIDEO.CAMERA.IDEAL_WIDTH },
      height: { ideal: RECORDING_CONFIG.VIDEO.CAMERA.IDEAL_HEIGHT },
      facingMode: 'user',
      frameRate: {
        ideal: RECORDING_CONFIG.VIDEO.CAMERA.FRAMERATE,
        max: RECORDING_CONFIG.VIDEO.CAMERA.FRAMERATE,
      },
    },
    audio: false,
  };
}

export function getMicrophoneCaptureConstraints(): MediaStreamConstraints {
  return {
    audio: {
      echoCancellation: RECORDING_CONFIG.AUDIO.ECHO_CANCELLATION,
      noiseSuppression: RECORDING_CONFIG.AUDIO.NOISE_SUPPRESSION,
      autoGainControl: RECORDING_CONFIG.AUDIO.AUTO_GAIN_CONTROL,
      sampleRate: RECORDING_CONFIG.AUDIO.SAMPLE_RATE,
    },
    video: false,
  };
}
