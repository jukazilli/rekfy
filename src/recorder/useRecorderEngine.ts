/**
 * Adapted from ScreenREC `apps/web/src/hooks/useRecording.ts`
 * SHA: f811128318f76f790695444880d1420d3b0aba69 (MIT License)
 *
 * Explicit state machine with:
 * - Permission requested strictly before 5-second countdown
 * - Clean cancellation releasing every track, AudioContext, and worker
 * - Accurate pause-aware elapsed timer
 * - Progressive chunk storage (OPFS / IndexedDB fallback)
 * - Idempotent event-driven finalization + WebM EBML duration patch
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteDraft,
  createDraft,
  getStorageQuota,
  listDrafts,
  loadDraftBlob,
  type DraftHandle,
} from './chunkStorage';
import {
  RECORDING_CONFIG,
  findSupportedCodec,
  getFileExtensionForMime,
} from './codecs';
import { MediaStreamController, mapMediaError } from './mediaStreams';
import { createCombinedStream, type CombinedStreamHandle } from './streamCombiner';
import type {
  CaptureOptions,
  DraftSummary,
  RecorderErrorInfo,
  RecorderPhase,
  RecordingResult,
  StorageTelemetry,
} from './types';
import { fixWebMDurationBlob } from './webmDuration';

const INITIAL_TELEMETRY: StorageTelemetry = {
  backend: 'memory',
  chunksWritten: 0,
  bytesWritten: 0,
  quotaUsageBytes: null,
  quotaTotalBytes: null,
};

export interface RecorderEngineState {
  readonly phase: RecorderPhase;
  readonly countdown: number;
  readonly elapsedMs: number;
  readonly error: RecorderErrorInfo | null;
  readonly warnings: readonly string[];
  readonly previewStream: MediaStream | null;
  readonly result: RecordingResult | null;
  readonly telemetry: StorageTelemetry;
  readonly recoverableDrafts: readonly DraftSummary[];
  readonly activeMimeType: string | null;
}

export function useRecorderEngine() {
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [countdown, setCountdown] = useState<number>(RECORDING_CONFIG.TIMING.COUNTDOWN_SECONDS);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<RecorderErrorInfo | null>(null);
  const [warnings, setWarnings] = useState<readonly string[]>([]);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [result, setResult] = useState<RecordingResult | null>(null);
  const [telemetry, setTelemetry] = useState<StorageTelemetry>(INITIAL_TELEMETRY);
  const [recoverableDrafts, setRecoverableDrafts] = useState<readonly DraftSummary[]>([]);
  const [activeMimeType, setActiveMimeType] = useState<string | null>(null);

  const phaseRef = useRef<RecorderPhase>('idle');
  const streamCtrlRef = useRef<MediaStreamController>(new MediaStreamController());
  const combinedRef = useRef<CombinedStreamHandle | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const draftRef = useRef<DraftHandle | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const clockTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const segmentStartRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef(0);
  const finalizingRef = useRef(false);
  const activeMimeRef = useRef('video/webm');
  const titleRef = useRef('Nova gravação');
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const clearTimers = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (clockTimerRef.current !== null) {
      clearInterval(clockTimerRef.current);
      clockTimerRef.current = null;
    }
  }, []);

  const releaseCaptureResources = useCallback(() => {
    clearTimers();
    if (combinedRef.current) {
      combinedRef.current.cleanup();
      combinedRef.current = null;
    }
    streamCtrlRef.current.stopAll();
    recorderRef.current = null;
    setPreviewStream(null);
  }, [clearTimers]);

  const revokeResultUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  const refreshDrafts = useCallback(async () => {
    const drafts = await listDrafts();
    setRecoverableDrafts(drafts);
  }, []);

  useEffect(() => {
    void refreshDrafts();
  }, [refreshDrafts]);

  const getCurrentElapsedMs = useCallback(() => {
    if (segmentStartRef.current !== null) {
      return accumulatedMsRef.current + (Date.now() - segmentStartRef.current);
    }
    return accumulatedMsRef.current;
  }, []);

  const finalizeRecording = useCallback(async () => {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    setPhase('finalizing');
    clearTimers();

    if (segmentStartRef.current !== null) {
      accumulatedMsRef.current += Date.now() - segmentStartRef.current;
      segmentStartRef.current = null;
    }
    const finalDurationMs = Math.max(0, accumulatedMsRef.current);
    setElapsedMs(finalDurationMs);

    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        const timeout = setTimeout(done, RECORDING_CONFIG.TIMING.STOP_FALLBACK_TIMEOUT_MS);
        const onStop = () => {
          clearTimeout(timeout);
          recorder.removeEventListener('stop', onStop);
          done();
        };
        recorder.addEventListener('stop', onStop);
        try {
          recorder.requestData();
        } catch {
          // Ignore requestData if unsupported during shutdown.
        }
        try {
          recorder.stop();
        } catch {
          clearTimeout(timeout);
          recorder.removeEventListener('stop', onStop);
          done();
        }
      });
    }

    // Release capture hardware immediately after recorder stops.
    releaseCaptureResources();

    const draft = draftRef.current;
    if (!draft) {
      finalizingRef.current = false;
      setPhase('idle');
      return;
    }

    try {
      await draft.updateMeta({ durationMs: finalDurationMs, title: titleRef.current });
      const rawBlob = await draft.readBlob(activeMimeRef.current);
      if (rawBlob.size === 0) {
        await draft.close().catch(() => {});
        await deleteDraft(draft.id, draft.backend);
        draftRef.current = null;
        setError({
          code: 'STREAM_INACTIVE',
          message: 'Empty recording blob',
          userMessage: 'Nenhum dado de vídeo foi capturado. Tente gravar novamente.',
          recoverable: true,
        });
        setPhase('error');
        finalizingRef.current = false;
        return;
      }

      const patched = await fixWebMDurationBlob(rawBlob, finalDurationMs);
      const mimeType = patched.blob.type || activeMimeRef.current;
      revokeResultUrl();
      const previewUrl = URL.createObjectURL(patched.blob);
      previewUrlRef.current = previewUrl;

      setResult({
        draftId: draft.id,
        title: titleRef.current,
        blob: patched.blob,
        previewUrl,
        mimeType,
        extension: getFileExtensionForMime(mimeType),
        bytes: patched.blob.size,
        durationMs: finalDurationMs,
        durationPatched: patched.patched,
        storageBackend: draft.backend,
      });

      const stats = draft.getStats();
      const quota = await getStorageQuota();
      setTelemetry({
        backend: draft.backend,
        chunksWritten: stats.chunksWritten,
        bytesWritten: stats.bytesWritten,
        quotaUsageBytes: quota.usageBytes,
        quotaTotalBytes: quota.totalBytes,
      });

      await draft.close().catch(() => {});
      draftRef.current = null;
      await refreshDrafts();
      setPhase('review');
    } catch (err) {
      await draft.close().catch(() => {});
      const mapped = mapMediaError(err, 'a finalização da gravação');
      setError({ ...mapped, code: 'STORAGE_FAILED' });
      setPhase('error');
    } finally {
      finalizingRef.current = false;
    }
  }, [clearTimers, refreshDrafts, releaseCaptureResources, revokeResultUrl]);

  const beginActualRecording = useCallback(async () => {
    const combined = combinedRef.current;
    if (!combined) {
      setPhase('idle');
      return;
    }

    const codec = findSupportedCodec();
    if (!codec) {
      releaseCaptureResources();
      setError({
        code: 'CODEC_NOT_SUPPORTED',
        message: 'No supported MediaRecorder codec',
        userMessage: 'Este navegador não suporta gravação de vídeo com os codecs compatíveis.',
        recoverable: false,
      });
      setPhase('error');
      return;
    }

    activeMimeRef.current = codec.mimeType;
    setActiveMimeType(codec.mimeType);

    let draft: DraftHandle;
    try {
      draft = await createDraft(titleRef.current, codec.mimeType);
    } catch (err) {
      releaseCaptureResources();
      setError({
        code: 'STORAGE_FAILED',
        message: err instanceof Error ? err.message : 'Storage init failed',
        userMessage: 'Não foi possível preparar o armazenamento local temporário.',
        recoverable: true,
      });
      setPhase('error');
      return;
    }
    draftRef.current = draft;

    const quota = await getStorageQuota();
    setTelemetry({
      backend: draft.backend,
      chunksWritten: 0,
      bytesWritten: 0,
      quotaUsageBytes: quota.usageBytes,
      quotaTotalBytes: quota.totalBytes,
    });

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(combined.stream, {
        mimeType: codec.mimeType,
        videoBitsPerSecond: codec.videoBitsPerSecond,
        audioBitsPerSecond: RECORDING_CONFIG.AUDIO.BITRATE,
      });
    } catch (err) {
      releaseCaptureResources();
      await draft.close().catch(() => {});
      await deleteDraft(draft.id, draft.backend);
      draftRef.current = null;
      setError({
        code: 'RECORDER_FAILED',
        message: err instanceof Error ? err.message : 'MediaRecorder init failed',
        userMessage: 'Falha ao iniciar o gravador do navegador. Tente outro navegador desktop.',
        recoverable: true,
      });
      setPhase('error');
      return;
    }

    recorderRef.current = recorder;

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        const snapshotElapsedMs = getCurrentElapsedMs();
        void draft
          .appendChunk(event.data, snapshotElapsedMs)
          .then(() => {
            const stats = draft.getStats();
            setTelemetry((prev) => ({
              ...prev,
              backend: draft.backend,
              chunksWritten: stats.chunksWritten,
              bytesWritten: stats.bytesWritten,
            }));
          })
          .catch(() => {
            setError({
              code: 'STORAGE_FAILED',
              message: 'Failed to persist recording chunk',
              userMessage:
                'Espaço local insuficiente ou falha ao gravar bloco temporário. Finalize e baixe sua gravação.',
              recoverable: true,
            });
          });
      }
    };

    recorder.onerror = () => {
      setError({
        code: 'RECORDER_FAILED',
        message: 'MediaRecorder runtime error',
        userMessage: 'Ocorreu um erro durante a gravação. Tentando preservar o conteúdo capturado.',
        recoverable: true,
      });
      void finalizeRecording();
    };

    accumulatedMsRef.current = 0;
    segmentStartRef.current = Date.now();
    setElapsedMs(0);

    recorder.start(RECORDING_CONFIG.TIMING.TIMESLICE_MS);
    setPhase('recording');

    clockTimerRef.current = setInterval(() => {
      setElapsedMs(getCurrentElapsedMs());
    }, 250);
  }, [finalizeRecording, getCurrentElapsedMs, releaseCaptureResources]);

  const startCapture = useCallback(
    async (options: CaptureOptions, defaultTitle = 'Nova gravação') => {
      if (phaseRef.current !== 'idle' && phaseRef.current !== 'error') {
        return;
      }

      setError(null);
      setWarnings([]);
      titleRef.current = defaultTitle;
      finalizingRef.current = false;
      setPhase('requesting_permission');

      const acquired = await streamCtrlRef.current.acquire(options, () => {
        if (phaseRef.current === 'countdown') {
          releaseCaptureResources();
          setPhase('idle');
          return;
        }
        if (phaseRef.current === 'recording' || phaseRef.current === 'paused') {
          void finalizeRecording();
        }
      });

      if (!acquired.ok) {
        setError(acquired.error);
        setPhase('error');
        return;
      }

      setWarnings(acquired.streams.warnings);

      try {
        const combined = await createCombinedStream({
          screenStream: acquired.streams.screenStream,
          micStream: acquired.streams.micStream,
          cameraStream: acquired.streams.cameraStream,
        });
        combinedRef.current = combined;
        setPreviewStream(combined.stream);
      } catch (err) {
        acquired.streams.stopAll();
        setError({
          code: 'RECORDER_FAILED',
          message: err instanceof Error ? err.message : 'Stream combiner error',
          userMessage: 'Falha ao combinar vídeo e áudio para captura.',
          recoverable: true,
        });
        setPhase('error');
        return;
      }

      // Mandatory 5-second countdown strictly AFTER permission is granted.
      let remaining = RECORDING_CONFIG.TIMING.COUNTDOWN_SECONDS;
      setCountdown(remaining);
      setPhase('countdown');

      countdownTimerRef.current = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearTimers();
          void beginActualRecording();
        } else {
          setCountdown(remaining);
        }
      }, 1000);
    },
    [beginActualRecording, clearTimers, finalizeRecording, releaseCaptureResources],
  );

  const cancelCountdown = useCallback(() => {
    if (phaseRef.current !== 'countdown') return;
    releaseCaptureResources();
    setCountdown(RECORDING_CONFIG.TIMING.COUNTDOWN_SECONDS);
    setWarnings([]);
    setPhase('idle');
  }, [releaseCaptureResources]);

  const togglePause = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder) return;

    if (phaseRef.current === 'recording') {
      try {
        recorder.pause();
      } catch {
        return;
      }
      if (segmentStartRef.current !== null) {
        accumulatedMsRef.current += Date.now() - segmentStartRef.current;
        segmentStartRef.current = null;
      }
      setElapsedMs(accumulatedMsRef.current);
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      try {
        recorder.resume();
      } catch {
        return;
      }
      segmentStartRef.current = Date.now();
      setPhase('recording');
    }
  }, []);

  const stopCapture = useCallback(() => {
    if (phaseRef.current === 'recording' || phaseRef.current === 'paused') {
      void finalizeRecording();
    }
  }, [finalizeRecording]);

  const updateTitle = useCallback((newTitle: string) => {
    titleRef.current = newTitle;
    setResult((prev) => (prev ? { ...prev, title: newTitle } : null));
  }, []);

  const discardResult = useCallback(async () => {
    const current = result;
    revokeResultUrl();
    setResult(null);
    setElapsedMs(0);
    setTelemetry(INITIAL_TELEMETRY);
    setWarnings([]);
    setError(null);
    if (current) {
      await deleteDraft(current.draftId, current.storageBackend);
      await refreshDrafts();
    }
    setPhase('idle');
  }, [refreshDrafts, result, revokeResultUrl]);

  const recoverDraft = useCallback(
    async (draft: DraftSummary) => {
      const blob = await loadDraftBlob(draft);
      if (!blob) {
        await deleteDraft(draft.id, draft.backend);
        await refreshDrafts();
        return;
      }
      const patched = await fixWebMDurationBlob(blob, draft.durationMs);
      revokeResultUrl();
      const previewUrl = URL.createObjectURL(patched.blob);
      previewUrlRef.current = previewUrl;
      const mimeType = patched.blob.type || draft.mimeType || 'video/webm';
      titleRef.current = draft.title;
      setResult({
        draftId: draft.id,
        title: draft.title,
        blob: patched.blob,
        previewUrl,
        mimeType,
        extension: getFileExtensionForMime(mimeType),
        bytes: patched.blob.size,
        durationMs: draft.durationMs,
        durationPatched: patched.patched,
        storageBackend: draft.backend,
      });
      setTelemetry({
        backend: draft.backend,
        chunksWritten: draft.chunksWritten,
        bytesWritten: draft.bytesWritten,
        quotaUsageBytes: null,
        quotaTotalBytes: null,
      });
      setPhase('review');
    },
    [refreshDrafts, revokeResultUrl],
  );

  const removeRecoverableDraft = useCallback(
    async (draft: DraftSummary) => {
      await deleteDraft(draft.id, draft.backend);
      await refreshDrafts();
    },
    [refreshDrafts],
  );

  const resetError = useCallback(() => {
    releaseCaptureResources();
    if (draftRef.current && !finalizingRef.current) {
      void draftRef.current.close().catch(() => {});
      draftRef.current = null;
    }
    setError(null);
    setPhase('idle');
  }, [releaseCaptureResources]);

  useEffect(() => {
    return () => {
      releaseCaptureResources();
      if (draftRef.current && !finalizingRef.current) {
        void draftRef.current.close().catch(() => {});
        draftRef.current = null;
      }
      revokeResultUrl();
    };
  }, [releaseCaptureResources, revokeResultUrl]);

  return {
    phase,
    countdown,
    elapsedMs,
    error,
    warnings,
    previewStream,
    result,
    telemetry,
    recoverableDrafts,
    activeMimeType,
    startCapture,
    cancelCountdown,
    togglePause,
    stopCapture,
    updateTitle,
    discardResult,
    recoverDraft,
    removeRecoverableDraft,
    resetError,
  };
}
