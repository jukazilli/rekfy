import { describe, expect, it, vi } from 'vitest';
import { findSupportedCodec, RECORDING_CONFIG } from '../codecs';
import { MediaStreamController } from '../mediaStreams';
import { createDraft, deleteDraft, listDrafts, loadDraftBlob } from '../chunkStorage';

function createFakeTrack(kind: 'video' | 'audio') {
  const listeners = new Map<string, Set<() => void>>();
  const track = {
    kind,
    readyState: 'live',
    contentHint: '',
    stop: vi.fn(() => {
      track.readyState = 'ended';
    }),
    addEventListener: vi.fn((event: string, cb: () => void) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(cb);
    }),
    removeEventListener: vi.fn((event: string, cb: () => void) => {
      listeners.get(event)?.delete(cb);
    }),
    triggerEnded: () => {
      track.readyState = 'ended';
      listeners.get('ended')?.forEach((cb) => cb());
    },
  };
  return track;
}

function createFakeStream(videoTracks: unknown[], audioTracks: unknown[]) {
  return {
    getVideoTracks: () => videoTracks,
    getAudioTracks: () => audioTracks,
    getTracks: () => [...videoTracks, ...audioTracks],
  } as unknown as MediaStream;
}

describe('codecs config', () => {
  it('enforces mandatory 5-second countdown', () => {
    expect(RECORDING_CONFIG.TIMING.COUNTDOWN_SECONDS).toBe(5);
  });

  it('prefers native MP4 when supported and falls back to WebM cleanly', () => {
    const mp4Preferred = findSupportedCodec((m) => m === 'video/mp4' || m.includes('vp9'));
    expect(mp4Preferred?.mimeType).toBe('video/mp4');
    expect(mp4Preferred?.extension).toBe('mp4');

    const vp9Fallback = findSupportedCodec((m) => m.includes('vp9'));
    expect(vp9Fallback?.mimeType).toBe('video/webm;codecs=vp9,opus');
    expect(vp9Fallback?.extension).toBe('webm');

    expect(findSupportedCodec(() => false)).toBeNull();
  });
});

describe('MediaStreamController', () => {
  it('releases all tracks and removes listeners deterministically on stopAll', async () => {
    const screenVideo = createFakeTrack('video');
    const screenAudio = createFakeTrack('audio');
    const micAudio = createFakeTrack('audio');
    const camVideo = createFakeTrack('video');

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getDisplayMedia: vi.fn().mockResolvedValue(createFakeStream([screenVideo], [screenAudio])),
        getUserMedia: vi.fn().mockImplementation((constraints: MediaStreamConstraints) => {
          if (constraints.audio) return Promise.resolve(createFakeStream([], [micAudio]));
          return Promise.resolve(createFakeStream([camVideo], []));
        }),
      },
    });

    const onEnded = vi.fn();
    const ctrl = new MediaStreamController();
    const res = await ctrl.acquire(
      { includeMic: true, includeSystemAudio: true, includeCamera: true },
      onEnded,
    );
    expect(res.ok).toBe(true);
    expect(screenVideo.contentHint).toBe('detail');

    ctrl.stopAll();
    expect(screenVideo.stop).toHaveBeenCalledTimes(1);
    expect(screenAudio.stop).toHaveBeenCalledTimes(1);
    expect(micAudio.stop).toHaveBeenCalledTimes(1);
    expect(camVideo.stop).toHaveBeenCalledTimes(1);
    expect(screenVideo.removeEventListener).toHaveBeenCalledWith('ended', expect.any(Function));
  });

  it('handles screen permission denial gracefully', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getDisplayMedia: vi
          .fn()
          .mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError')),
        getUserMedia: vi.fn(),
      },
    });

    const ctrl = new MediaStreamController();
    const res = await ctrl.acquire(
      { includeMic: false, includeSystemAudio: false, includeCamera: false },
      vi.fn(),
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('PERMISSION_DENIED');
      expect(res.error.recoverable).toBe(true);
    }
  });

  it('fires onScreenEnded callback when browser stops sharing', async () => {
    const screenVideo = createFakeTrack('video');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getDisplayMedia: vi.fn().mockResolvedValue(createFakeStream([screenVideo], [])),
        getUserMedia: vi.fn(),
      },
    });

    const onEnded = vi.fn();
    const ctrl = new MediaStreamController();
    const res = await ctrl.acquire(
      { includeMic: false, includeSystemAudio: false, includeCamera: false },
      onEnded,
    );
    expect(res.ok).toBe(true);

    screenVideo.triggerEnded();
    expect(onEnded).toHaveBeenCalledTimes(1);
    ctrl.stopAll();
  });
});

describe('chunkStorage progressive persistence (memory fallback in jsdom)', () => {
  it('persists chunks incrementally with progressive durationMs, recovers draft, closes and deletes cleanly', async () => {
    const draft = await createDraft('Teste chunk', 'video/webm', 'memory');
    await draft.appendChunk(new Blob([new Uint8Array([1, 2, 3])], { type: 'video/webm' }), 1100);
    await draft.appendChunk(new Blob([new Uint8Array([4, 5, 6, 7])], { type: 'video/webm' }), 2450);

    expect(draft.getStats()).toEqual({ chunksWritten: 2, bytesWritten: 7 });

    const drafts = await listDrafts();
    const found = drafts.find((d) => d.id === draft.id);
    expect(found).toBeDefined();
    expect(found?.durationMs).toBe(2450);

    await draft.updateMeta({ durationMs: 2500 });
    const updatedDrafts = await listDrafts();
    expect(updatedDrafts.find((d) => d.id === draft.id)?.durationMs).toBe(2500);

    const recovered = await loadDraftBlob(found!);
    expect(recovered?.size).toBe(7);

    await draft.close();

    await deleteDraft(draft.id, draft.backend);
    const afterDelete = await listDrafts();
    expect(afterDelete.some((d) => d.id === draft.id)).toBe(false);
  });
});
