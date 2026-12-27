import { describe, expect, it, vi } from 'vitest';
import {
  buildDriveEmbedUrl,
  checkDriveFolderStatus,
  deleteEmptyDriveFolder,
  ensureRootFolder,
  ensureTrailFolder,
  getGoogleAccountRef,
  moveDriveFile,
  normalizeTrailKey,
  publishDriveFile,
  queryResumableOffset,
  renameDriveItem,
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

  it('supports ADR 011 Drive account info, rename, move, empty folder guard and status check', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: { emailAddress: 'ana@empresa.com', permissionId: 'perm-1' },
            storageQuota: {
              limit: String(15_000_000_000),
              usage: String(14_620_000_000),
              usageInDrive: String(12_000_000_000),
              usageInDriveTrash: String(100_000_000),
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: { emailAddress: 'corp@empresa.com', permissionId: 'perm-2' },
            storageQuota: {
              usage: String(5_000_000_000),
              usageInDrive: String(4_000_000_000),
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'item-1', name: 'Novo nome' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'file-1', parents: ['dest-1'] }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ files: [{ id: 'child-1' }] }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id: 'folder-1', name: 'ERP', trashed: false, parents: ['root-1'] }),
          { status: 200 },
        ),
      );

    const acct = await getGoogleAccountRef('tok', fetchMock as unknown as typeof fetch);
    expect(acct.accountRef).toBe('perm-1');
    expect(acct.email).toBe('ana@empresa.com');
    expect(acct.quota?.percentUsed).toBe(97);
    expect(acct.quota?.availableBytes).toBe(380_000_000);
    expect(acct.quota?.unlimited).toBe(false);

    const acctUnlimited = await getGoogleAccountRef('tok', fetchMock as unknown as typeof fetch);
    expect(acctUnlimited.quota?.unlimited).toBe(true);
    expect(acctUnlimited.quota?.availableBytes).toBeNull();

    const renamed = await renameDriveItem('tok', 'item-1', 'Novo nome', fetchMock as unknown as typeof fetch);
    expect(renamed.name).toBe('Novo nome');

    const moved = await moveDriveFile('tok', 'file-1', 'dest-1', 'old-1', fetchMock as unknown as typeof fetch);
    expect(moved.parents).toEqual(['dest-1']);

    const delNonEmpty = await deleteEmptyDriveFolder('tok', 'folder-1', fetchMock as unknown as typeof fetch);
    expect(delNonEmpty).toEqual({ ok: false, reason: 'not_empty' });

    const status = await checkDriveFolderStatus('tok', 'folder-1', fetchMock as unknown as typeof fetch);
    expect(status.exists).toBe(true);
    expect(status.name).toBe('ERP');
  });
});
