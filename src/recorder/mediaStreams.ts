/**
 * Adapted from ScreenREC `apps/web/src/hooks/useMediaStreams.ts`
 * SHA: f811128318f76f790695444880d1420d3b0aba69 (MIT License)
 *
 * Refactored as a framework-agnostic controller with deterministic track
 * and event-listener cleanup.
 */

import {
  getCameraCaptureConstraints,
  getMicrophoneCaptureConstraints,
  getScreenCaptureConstraints,
} from './codecs';
import type { CaptureOptions, RecorderErrorInfo } from './types';

function stopStreamTracks(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore tracks already released by the browser.
    }
  }
}

export function mapMediaError(error: unknown, sourceLabel: string): RecorderErrorInfo {
  if (error instanceof DOMException || (error instanceof Error && 'name' in error)) {
    const name = error.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'AbortError') {
      return {
        code: 'PERMISSION_DENIED',
        message: error.message,
        userMessage: `Permissão negada ou cancelada para ${sourceLabel}. Você pode tentar novamente.`,
        recoverable: true,
      };
    }
    if (name === 'NotFoundError' || name === 'NotReadableError' || name === 'OverconstrainedError') {
      return {
        code: 'DEVICE_NOT_FOUND',
        message: error.message,
        userMessage: `Não foi possível acessar ${sourceLabel}. Verifique se o dispositivo está disponível.`,
        recoverable: true,
      };
    }
  }
  const message = error instanceof Error ? error.message : 'Falha desconhecida ao acessar mídia.';
  return {
    code: 'UNKNOWN',
    message,
    userMessage: `Erro ao iniciar ${sourceLabel}: ${message}`,
    recoverable: true,
  };
}

export interface AcquiredStreams {
  readonly screenStream: MediaStream;
  readonly micStream: MediaStream | null;
  readonly cameraStream: MediaStream | null;
  readonly systemAudioAvailable: boolean;
  readonly warnings: readonly string[];
  readonly stopAll: () => void;
}

export class MediaStreamController {
  private screenStream: MediaStream | null = null;
  private micStream: MediaStream | null = null;
  private cameraStream: MediaStream | null = null;
  private cleanups: Array<() => void> = [];

  async acquire(
    options: CaptureOptions,
    onScreenEnded: () => void,
  ): Promise<{ ok: true; streams: AcquiredStreams } | { ok: false; error: RecorderErrorInfo }> {
    this.stopAll();

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      return {
        ok: false,
        error: {
          code: 'CODEC_NOT_SUPPORTED',
          message: 'getDisplayMedia unavailable',
          userMessage: 'Este navegador não suporta captura de tela web. Use Chrome ou Edge no desktop.',
          recoverable: false,
        },
      };
    }

    let screenStream: MediaStream;
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia(
        getScreenCaptureConstraints(options.includeSystemAudio),
      );
    } catch (error) {
      return { ok: false, error: mapMediaError(error, 'a captura de tela') };
    }

    const screenVideoTrack = screenStream.getVideoTracks()[0];
    if (!screenVideoTrack || screenVideoTrack.readyState === 'ended') {
      stopStreamTracks(screenStream);
      return {
        ok: false,
        error: {
          code: 'STREAM_INACTIVE',
          message: 'Screen stream has no active video track',
          userMessage: 'A fonte selecionada não possui trilha de vídeo ativa.',
          recoverable: true,
        },
      };
    }

    if ('contentHint' in screenVideoTrack) {
      try {
        screenVideoTrack.contentHint = 'detail';
      } catch {
        // Optional hint ignored when unsupported.
      }
    }

    this.screenStream = screenStream;
    const endedHandler = () => onScreenEnded();
    screenVideoTrack.addEventListener('ended', endedHandler);
    this.cleanups.push(() => screenVideoTrack.removeEventListener('ended', endedHandler));

    const warnings: string[] = [];
    const systemAudioAvailable = screenStream.getAudioTracks().length > 0;
    if (options.includeSystemAudio && !systemAudioAvailable) {
      warnings.push(
        'Áudio do sistema não foi compartilhado pela fonte escolhida (comum em janelas ou macOS).',
      );
    }

    if (options.includeMic) {
      try {
        this.micStream = await navigator.mediaDevices.getUserMedia(getMicrophoneCaptureConstraints());
      } catch (error) {
        const mapped = mapMediaError(error, 'o microfone');
        warnings.push(`${mapped.userMessage} A gravação continuará sem microfone.`);
      }
    }

    if (options.includeCamera) {
      try {
        this.cameraStream = await navigator.mediaDevices.getUserMedia(getCameraCaptureConstraints());
      } catch (error) {
        const mapped = mapMediaError(error, 'a webcam');
        warnings.push(`${mapped.userMessage} A gravação continuará sem webcam.`);
      }
    }

    return {
      ok: true,
      streams: {
        screenStream: this.screenStream,
        micStream: this.micStream,
        cameraStream: this.cameraStream,
        systemAudioAvailable,
        warnings,
        stopAll: () => this.stopAll(),
      },
    };
  }

  stopAll(): void {
    for (const fn of this.cleanups) {
      try {
        fn();
      } catch {
        // Ignore cleanup errors.
      }
    }
    this.cleanups = [];

    stopStreamTracks(this.screenStream);
    stopStreamTracks(this.micStream);
    stopStreamTracks(this.cameraStream);

    this.screenStream = null;
    this.micStream = null;
    this.cameraStream = null;
  }
}
