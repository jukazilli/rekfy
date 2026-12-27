// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fixWebMDurationBlob, patchWebMDurationBytes } from '../webmDuration';

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((acc, arr) => acc + arr.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const arr of arrays) {
    out.set(arr, pos);
    pos += arr.length;
  }
  return out;
}

function makeSyntheticWebM(options: {
  includeDuration?: boolean;
  existingDurationMs?: number;
  unknownSegmentSize?: boolean;
}): Uint8Array {
  // Minimal EBML header: 1A 45 DF A3, size 0x87 (7 bytes), DocType "webm" (42 82 84 77 65 62 6D)
  const ebmlHeader = new Uint8Array([
    0x1a, 0x45, 0xdf, 0xa3, 0x87, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d,
  ]);
  // TimecodeScale = 1_000_000 (0x0F4240)
  const timecodeScale = new Uint8Array([0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40]);
  const infoChildrenParts = [timecodeScale];
  if (options.includeDuration) {
    const durEl = new Uint8Array(11);
    durEl[0] = 0x44;
    durEl[1] = 0x89;
    durEl[2] = 0x88;
    new DataView(durEl.buffer).setFloat64(3, options.existingDurationMs ?? 0, false);
    infoChildrenParts.push(durEl);
  }
  const infoChildren = concat(...infoChildrenParts);
  const info = concat(
    new Uint8Array([0x15, 0x49, 0xa9, 0x66, 0x80 | infoChildren.length]),
    infoChildren,
  );
  // Minimal dummy Cluster payload
  const cluster = new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x84, 0xe7, 0x81, 0x00, 0x00]);
  const segBody = concat(info, cluster);
  const segSize = options.unknownSegmentSize
    ? new Uint8Array([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff])
    : new Uint8Array([0x80 | segBody.length]);

  return concat(ebmlHeader, new Uint8Array([0x18, 0x53, 0x80, 0x67]), segSize, segBody);
}

function readDurationFloat64(bytes: Uint8Array): number | null {
  for (let i = 0; i < bytes.length - 11; i++) {
    if (bytes[i] === 0x44 && bytes[i + 1] === 0x89 && bytes[i + 2] === 0x88) {
      return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getFloat64(i + 3, false);
    }
  }
  return null;
}

describe('patchWebMDurationBytes', () => {
  it('injects Duration when missing in a WebM with unknown Segment size', () => {
    const input = makeSyntheticWebM({ includeDuration: false, unknownSegmentSize: true });
    expect(readDurationFloat64(input)).toBeNull();

    const result = patchWebMDurationBytes(input, 12_345);
    expect(result.patched).toBe(true);
    expect(result.buffer.length).toBe(input.length + 11);
    expect(readDurationFloat64(result.buffer)).toBeCloseTo(12_345, 3);
  });

  it('overwrites existing Duration in-place without changing buffer size', () => {
    const input = makeSyntheticWebM({
      includeDuration: true,
      existingDurationMs: 500,
      unknownSegmentSize: true,
    });
    const result = patchWebMDurationBytes(input, 60_500);
    expect(result.patched).toBe(true);
    expect(result.buffer.length).toBe(input.length);
    expect(readDurationFloat64(result.buffer)).toBeCloseTo(60_500, 3);
  });

  it('updates finite Segment size when injecting Duration', () => {
    const input = makeSyntheticWebM({ includeDuration: false, unknownSegmentSize: false });
    const result = patchWebMDurationBytes(input, 8_000);
    expect(result.patched).toBe(true);
    expect(result.buffer.length).toBe(input.length + 11);
    expect(readDurationFloat64(result.buffer)).toBeCloseTo(8_000, 3);
  });

  it('returns non-WebM (e.g., MP4) bytes untouched', () => {
    const mp4Like = new Uint8Array(64);
    mp4Like.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32], 0);
    const result = patchWebMDurationBytes(mp4Like, 10_000);
    expect(result.patched).toBe(false);
    expect(result.buffer).toBe(mp4Like);
  });

  it('patches WebM Blob > 64 KB using header-only slice without altering tail bytes', async () => {
    const header = makeSyntheticWebM({ includeDuration: false, unknownSegmentSize: true });
    const tail = new Uint8Array(150_000);
    for (let i = 0; i < tail.length; i++) {
      tail[i] = (i * 31 + 7) & 0xff;
    }
    const inputBytes = concat(header, tail);
    const inputBlob = new Blob([inputBytes.buffer as ArrayBuffer], { type: 'video/webm' });

    const { blob: patchedBlob, patched } = await fixWebMDurationBlob(inputBlob, 45_678);
    expect(patched).toBe(true);
    expect(patchedBlob.size).toBe(inputBlob.size + 11);

    const outBytes = new Uint8Array(await patchedBlob.arrayBuffer());
    expect(readDurationFloat64(outBytes.subarray(0, 1024))).toBeCloseTo(45_678, 3);
    // Verify bytes past the 64 KB scan window match the original payload verbatim.
    expect(outBytes.subarray(65_536 + 11)).toEqual(inputBytes.subarray(65_536));
  });
});
