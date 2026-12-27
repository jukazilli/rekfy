/**
 * Progressive local chunk storage for in-progress recordings.
 * Architectural reference: ScreenREC `apps/web/src/hooks/useVideoStorage.ts`
 * (SHA: f811128318f76f790695444880d1420d3b0aba69, MIT License).
 *
 * Rewritten for incremental chunk persistence during recording:
 * 1. OPFS (Origin Private File System) when supported and writable
 * 2. IndexedDB fallback when OPFS is unavailable (e.g., restricted contexts)
 * 3. In-memory fallback for environments without persistent storage
 */

import type { DraftSummary, StorageBackend } from './types';

const OPFS_DIR = 'rekfy-drafts';
const IDB_NAME = 'rekfy_drafts_v1';
const IDB_VERSION = 1;
const IDB_META_STORE = 'drafts';
const IDB_CHUNK_STORE = 'chunks';

export interface DraftHandle {
  readonly id: string;
  readonly backend: StorageBackend;
  appendChunk: (chunk: Blob, elapsedMs?: number) => Promise<void>;
  updateMeta: (patch: Partial<Pick<DraftSummary, 'title' | 'durationMs'>>) => Promise<void>;
  readBlob: (mimeType: string) => Promise<Blob>;
  close: () => Promise<void>;
  getStats: () => { chunksWritten: number; bytesWritten: number };
}

interface StoredDraftMeta extends DraftSummary {
  readonly chunkCount: number;
}

const memoryDrafts = new Map<string, { meta: StoredDraftMeta; chunks: Blob[] }>();

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function detectOpfs(): Promise<FileSystemDirectoryHandle | null> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.getDirectory !== 'function'
  ) {
    return null;
  }
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_DIR, { create: true });
    // Verify writable access works (some private modes expose getDirectory but fail on write).
    const probe = await dir.getFileHandle('.probe', { create: true });
    const writable = await probe.createWritable();
    await writable.close();
    await dir.removeEntry('.probe');
    return dir;
  } catch {
    return null;
  }
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_META_STORE)) {
        db.createObjectStore(IDB_META_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(IDB_CHUNK_STORE)) {
        const store = db.createObjectStore(IDB_CHUNK_STORE, { keyPath: 'key' });
        store.createIndex('draftId', 'draftId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'));
  });
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function idbTxDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

async function detectIdb(): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const db = await openIdb();
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function getStorageQuota(): Promise<{
  usageBytes: number | null;
  totalBytes: number | null;
}> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== 'function'
  ) {
    return { usageBytes: null, totalBytes: null };
  }
  try {
    const est = await navigator.storage.estimate();
    return {
      usageBytes: typeof est.usage === 'number' ? est.usage : null,
      totalBytes: typeof est.quota === 'number' ? est.quota : null,
    };
  } catch {
    return { usageBytes: null, totalBytes: null };
  }
}

async function writeOpfsMeta(dir: FileSystemDirectoryHandle, meta: StoredDraftMeta): Promise<void> {
  const handle = await dir.getFileHandle('meta.json', { create: true });
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(meta));
  await writable.close();
}

export async function createDraft(
  title: string,
  mimeType: string,
  preferredBackend?: StorageBackend,
): Promise<DraftHandle> {
  const id = makeId();
  const initialMeta: StoredDraftMeta = {
    id,
    title,
    mimeType,
    backend: 'memory',
    bytesWritten: 0,
    chunksWritten: 0,
    chunkCount: 0,
    durationMs: 0,
    createdAt: Date.now(),
  };

  if (preferredBackend !== 'indexeddb' && preferredBackend !== 'memory') {
    const opfsRoot = await detectOpfs();
    if (opfsRoot) {
      const draftDir = await opfsRoot.getDirectoryHandle(id, { create: true });
      const dataFile = await draftDir.getFileHandle('recording.bin', { create: true });
      let meta: StoredDraftMeta = { ...initialMeta, backend: 'opfs' };
      await writeOpfsMeta(draftDir, meta);

      let writeChain = Promise.resolve();
      let appendOffset = 0;
      let activeWritable: FileSystemWritableFileStream | null = null;
      let chunksSinceFlush = 0;
      const FLUSH_INTERVAL_CHUNKS = 15;

      const flushWritable = async () => {
        if (activeWritable) {
          const w = activeWritable;
          activeWritable = null;
          chunksSinceFlush = 0;
          await w.close();
        }
      };

      return {
        id,
        backend: 'opfs',
        appendChunk: (chunk: Blob, elapsedMs?: number) => {
          writeChain = writeChain.then(async () => {
            if (!activeWritable) {
              activeWritable = await dataFile.createWritable({
                keepExistingData: appendOffset > 0,
              });
              if (appendOffset > 0) {
                await activeWritable.seek(appendOffset);
              }
            }
            await activeWritable.write(chunk);
            appendOffset += chunk.size;
            chunksSinceFlush += 1;
            const nextDuration =
              typeof elapsedMs === 'number' && elapsedMs > 0
                ? Math.max(meta.durationMs, Math.floor(elapsedMs))
                : meta.durationMs;
            meta = {
              ...meta,
              bytesWritten: appendOffset,
              chunksWritten: meta.chunksWritten + 1,
              chunkCount: meta.chunkCount + 1,
              durationMs: nextDuration,
            };
            const isFirstChunk = meta.chunksWritten === 1;
            if (chunksSinceFlush >= FLUSH_INTERVAL_CHUNKS) {
              await flushWritable();
              await writeOpfsMeta(draftDir, meta);
            } else if (isFirstChunk) {
              await writeOpfsMeta(draftDir, meta);
            }
          });
          return writeChain;
        },
        updateMeta: (patch) => {
          writeChain = writeChain.then(async () => {
            meta = { ...meta, ...patch };
            await writeOpfsMeta(draftDir, meta);
          });
          return writeChain;
        },
        readBlob: async (fallbackMime: string) => {
          await writeChain;
          await flushWritable();
          const file = await dataFile.getFile();
          return file.slice(0, file.size, fallbackMime || meta.mimeType || 'video/webm');
        },
        close: () => {
          writeChain = writeChain.then(async () => {
            await flushWritable();
            await writeOpfsMeta(draftDir, meta);
          });
          return writeChain;
        },
        getStats: () => ({
          chunksWritten: meta.chunksWritten,
          bytesWritten: meta.bytesWritten,
        }),
      };
    }
  }

  if (preferredBackend !== 'memory' && (await detectIdb())) {
    const db = await openIdb();
    let meta: StoredDraftMeta = { ...initialMeta, backend: 'indexeddb' };
    {
      const tx = db.transaction(IDB_META_STORE, 'readwrite');
      tx.objectStore(IDB_META_STORE).put(meta);
      await idbTxDone(tx);
    }

    let writeChain = Promise.resolve();
    let seq = 0;
    let closed = false;

    return {
      id,
      backend: 'indexeddb',
      appendChunk: (chunk: Blob, elapsedMs?: number) => {
        writeChain = writeChain.then(async () => {
          if (closed) return;
          const index = seq++;
          const nextDuration =
            typeof elapsedMs === 'number' && elapsedMs > 0
              ? Math.max(meta.durationMs, Math.floor(elapsedMs))
              : meta.durationMs;
          meta = {
            ...meta,
            bytesWritten: meta.bytesWritten + chunk.size,
            chunksWritten: meta.chunksWritten + 1,
            chunkCount: seq,
            durationMs: nextDuration,
          };
          const tx = db.transaction([IDB_CHUNK_STORE, IDB_META_STORE], 'readwrite');
          tx.objectStore(IDB_CHUNK_STORE).put({
            key: `${id}:${String(index).padStart(8, '0')}`,
            draftId: id,
            index,
            blob: chunk,
          });
          tx.objectStore(IDB_META_STORE).put(meta);
          await idbTxDone(tx);
        });
        return writeChain;
      },
      updateMeta: (patch) => {
        writeChain = writeChain.then(async () => {
          if (closed) return;
          meta = { ...meta, ...patch };
          const tx = db.transaction(IDB_META_STORE, 'readwrite');
          tx.objectStore(IDB_META_STORE).put(meta);
          await idbTxDone(tx);
        });
        return writeChain;
      },
      readBlob: async (fallbackMime: string) => {
        await writeChain;
        if (closed) {
          const recovered = await loadDraftBlob(meta);
          return recovered ?? new Blob([], { type: fallbackMime || meta.mimeType || 'video/webm' });
        }
        const tx = db.transaction(IDB_CHUNK_STORE, 'readonly');
        const idx = tx.objectStore(IDB_CHUNK_STORE).index('draftId');
        const rows = (await idbRequest(idx.getAll(id))) as Array<{ index: number; blob: Blob }>;
        rows.sort((a, b) => a.index - b.index);
        return new Blob(
          rows.map((r) => r.blob),
          { type: fallbackMime || meta.mimeType || 'video/webm' },
        );
      },
      close: () => {
        writeChain = writeChain.then(async () => {
          if (closed) return;
          closed = true;
          db.close();
        });
        return writeChain;
      },
      getStats: () => ({
        chunksWritten: meta.chunksWritten,
        bytesWritten: meta.bytesWritten,
      }),
    };
  }

  // Fallback: in-memory draft storage.
  let meta: StoredDraftMeta = { ...initialMeta, backend: 'memory' };
  const chunks: Blob[] = [];
  memoryDrafts.set(id, { meta, chunks });

  return {
    id,
    backend: 'memory',
    appendChunk: async (chunk: Blob, elapsedMs?: number) => {
      chunks.push(chunk);
      const nextDuration =
        typeof elapsedMs === 'number' && elapsedMs > 0
          ? Math.max(meta.durationMs, Math.floor(elapsedMs))
          : meta.durationMs;
      meta = {
        ...meta,
        bytesWritten: meta.bytesWritten + chunk.size,
        chunksWritten: meta.chunksWritten + 1,
        chunkCount: chunks.length,
        durationMs: nextDuration,
      };
      memoryDrafts.set(id, { meta, chunks });
    },
    updateMeta: async (patch) => {
      meta = { ...meta, ...patch };
      memoryDrafts.set(id, { meta, chunks });
    },
    readBlob: async (fallbackMime: string) =>
      new Blob(chunks, { type: fallbackMime || meta.mimeType || 'video/webm' }),
    close: async () => {},
    getStats: () => ({
      chunksWritten: meta.chunksWritten,
      bytesWritten: meta.bytesWritten,
    }),
  };
}

export async function listDrafts(): Promise<DraftSummary[]> {
  const results: DraftSummary[] = [];

  const opfsRoot = await detectOpfs();
  if (opfsRoot) {
    try {
      const iter = (opfsRoot as unknown as AsyncIterable<[string, FileSystemHandle]>)[
        Symbol.asyncIterator
      ]();
      while (true) {
        const next = await iter.next();
        if (next.done) break;
        const [, handle] = next.value;
        if (handle.kind !== 'directory') continue;
        try {
          const dir = handle as FileSystemDirectoryHandle;
          const metaHandle = await dir.getFileHandle('meta.json');
          const text = await (await metaHandle.getFile()).text();
          const parsed = JSON.parse(text) as StoredDraftMeta;
          if (parsed.bytesWritten > 0) {
            results.push(parsed);
          }
        } catch {
          // Skip malformed draft directories.
        }
      }
    } catch {
      // Ignore iteration errors in restricted browsers.
    }
  }

  if (await detectIdb()) {
    try {
      const db = await openIdb();
      const tx = db.transaction(IDB_META_STORE, 'readonly');
      const all = (await idbRequest(tx.objectStore(IDB_META_STORE).getAll())) as StoredDraftMeta[];
      db.close();
      for (const item of all) {
        if (item.bytesWritten > 0 && !results.some((r) => r.id === item.id)) {
          results.push(item);
        }
      }
    } catch {
      // Ignore IDB read failure.
    }
  }

  for (const { meta } of memoryDrafts.values()) {
    if (meta.bytesWritten > 0 && !results.some((r) => r.id === meta.id)) {
      results.push(meta);
    }
  }

  return results.sort((a, b) => b.createdAt - a.createdAt);
}

export async function loadDraftBlob(draft: DraftSummary): Promise<Blob | null> {
  if (draft.backend === 'opfs') {
    const opfsRoot = await detectOpfs();
    if (!opfsRoot) return null;
    try {
      const dir = await opfsRoot.getDirectoryHandle(draft.id);
      const fileHandle = await dir.getFileHandle('recording.bin');
      const file = await fileHandle.getFile();
      return file.slice(0, file.size, draft.mimeType || 'video/webm');
    } catch {
      return null;
    }
  }

  if (draft.backend === 'indexeddb' && (await detectIdb())) {
    try {
      const db = await openIdb();
      const tx = db.transaction(IDB_CHUNK_STORE, 'readonly');
      const idx = tx.objectStore(IDB_CHUNK_STORE).index('draftId');
      const rows = (await idbRequest(idx.getAll(draft.id))) as Array<{ index: number; blob: Blob }>;
      db.close();
      if (rows.length === 0) return null;
      rows.sort((a, b) => a.index - b.index);
      return new Blob(
        rows.map((r) => r.blob),
        { type: draft.mimeType || 'video/webm' },
      );
    } catch {
      return null;
    }
  }

  const mem = memoryDrafts.get(draft.id);
  if (!mem) return null;
  return new Blob(mem.chunks, { type: draft.mimeType || 'video/webm' });
}

export async function deleteDraft(draftId: string, backend: StorageBackend): Promise<void> {
  memoryDrafts.delete(draftId);

  if (backend === 'opfs') {
    const opfsRoot = await detectOpfs();
    if (opfsRoot) {
      try {
        await opfsRoot.removeEntry(draftId, { recursive: true });
      } catch {
        // Already removed.
      }
    }
  }

  if (backend === 'indexeddb' && (await detectIdb())) {
    try {
      const db = await openIdb();
      const tx = db.transaction([IDB_META_STORE, IDB_CHUNK_STORE], 'readwrite');
      tx.objectStore(IDB_META_STORE).delete(draftId);
      const idx = tx.objectStore(IDB_CHUNK_STORE).index('draftId');
      const keys = (await idbRequest(idx.getAllKeys(draftId))) as IDBValidKey[];
      for (const key of keys) {
        tx.objectStore(IDB_CHUNK_STORE).delete(key);
      }
      await idbTxDone(tx);
      db.close();
    } catch {
      // Ignore delete error.
    }
  }
}
