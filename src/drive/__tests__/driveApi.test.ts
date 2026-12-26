import { describe, expect, it, vi } from 'vitest';
import {
  buildDriveEmbedUrl,
  ensureRootFolder,
  ensureTrailFolder,
  normalizeTrailKey,
  publishDriveFile,
  queryResumableOffset,
  runResumableUpload,
} from '../driveApi';

describe('Google Drive API helpers', () => {
  it('normalizes trail keys deterministically', () => {
    expect(normalizeTrailKey('Implantação ERP — Fiscal!')).toBe('implantacao-erp-fiscal');
  });

  it('builds embed URL preserving resourceKey when present', () => {
    expect(buildDriveEmbedUrl('abc123')).toBe('https://drive.google.com/file/d/abc123/preview');
    expect(buildDriveEmbedUrl('abc123', 'rk-xyz')).toBe(
      'https://drive.google.com/file/d/abc123/preview?resourcekey=rk-xyz',
    );
  });

  it('reuses existing root and trail folders idempotently via appProperties', async () => {
    const fetchMock = vi.fn();
    // Root already exists -> must NOT call POST create
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          files: [{ id: 'root-1', name: 'Rekfy', appProperties: { rekfyRole: 'root' } }],
        }),
        { status: 200 },
      ),
    );
    const root = await ensureRootFolder('tok', fetchMock as unknown as typeof fetch);
    expect(root.id).toBe('root-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Trail does not exist -> lookup then POST create
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ files: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'trail-1', name: 'Implantação ERP' }), { status: 200 }),
      );
    const trail = await ensureTrailFolder(
      'tok',
      'root-1',
      'Implantação ERP',
      fetchMock as unknown as typeof fetch,
    );
    expect(trail.id).toBe('trail-1');
    expect(trail.role).toBe('trail');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('handles resumable upload progress, 308 resume offset, and completion', async () => {
    const blob = new Blob([new Uint8Array(1000)], { type: 'video/webm' });
    const session = {
      uploadUri: 'https://www.googleapis.com/upload/drive/v3/files?upload_id=fake',
      totalBytes: 1000,
      fileName: 'aula.webm',
      mimeType: 'video/webm',
      parentFolderId: 'trail-1',
    };

    const fetchMock = vi
      .fn()
      // Query offset after interrupted attempt
      .mockResolvedValueOnce(
        new Response(null, { status: 308, headers: { Range: 'bytes=0-399' } }),
      )
      // Final chunk PUT succeeds
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'file-1',
            name: 'aula.webm',
            mimeType: 'video/webm',
            webViewLink: 'https://drive.google.com/file/d/file-1/view',
            parents: ['trail-1'],
          }),
          { status: 200 },
        ),
      );

    const status = await queryResumableOffset(session, undefined, fetchMock as unknown as typeof fetch);
    expect(status.offset).toBe(400);

    const progressValues: number[] = [];
    const uploaded = await runResumableUpload(session, blob, {
      startOffset: status.offset,
      chunkBytes: 600,
      onProgress: (p) => progressValues.push(p.percent),
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(uploaded.id).toBe('file-1');
    expect(uploaded.embedUrl).toBe('https://drive.google.com/file/d/file-1/preview');
    expect(progressValues).toContain(100);
  });

  it('surfaces Workspace policy blocks (403) when publishing a file', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 403 }));
    const res = await publishDriveFile('tok', 'file-1', fetchMock as unknown as typeof fetch);
    expect(res.ok).toBe(false);
    expect(res.mode).toBe('restricted');
    expect(res.restrictedByPolicy).toBe(true);
  });
});
