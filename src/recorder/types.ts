export type RecorderPhase =
  | 'idle'
  | 'requesting_permission'
  | 'countdown'
  | 'recording'
  | 'paused'
  | 'finalizing'
  | 'review'
  | 'error';

export type RecorderErrorCode =
  | 'PERMISSION_DENIED'
  | 'DEVICE_NOT_FOUND'
  | 'STREAM_INACTIVE'
  | 'CODEC_NOT_SUPPORTED'
  | 'RECORDER_FAILED'
  | 'STORAGE_FAILED'
  | 'UNKNOWN';

export interface RecorderErrorInfo {
  readonly code: RecorderErrorCode;
  readonly message: string;
  readonly userMessage: string;
  readonly recoverable: boolean;
}

export type StorageBackend = 'opfs' | 'indexeddb' | 'memory';

export interface CaptureOptions {
  readonly includeMic: boolean;
  readonly includeSystemAudio: boolean;
  readonly includeCamera: boolean;
}

export interface StorageTelemetry {
  readonly backend: StorageBackend;
  readonly chunksWritten: number;
  readonly bytesWritten: number;
  readonly quotaUsageBytes: number | null;
  readonly quotaTotalBytes: number | null;
}

export interface DraftSummary {
  readonly id: string;
  readonly title: string;
  readonly mimeType: string;
  readonly backend: StorageBackend;
  readonly bytesWritten: number;
  readonly chunksWritten: number;
  readonly durationMs: number;
  readonly createdAt: number;
}

export interface RecordingResult {
  readonly draftId: string;
  readonly title: string;
  readonly blob: Blob;
  readonly previewUrl: string;
  readonly mimeType: string;
  readonly extension: string;
  readonly bytes: number;
  readonly durationMs: number;
  readonly durationPatched: boolean;
  readonly storageBackend: StorageBackend;
}
