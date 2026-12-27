/**
 * Pure TypeScript EBML WebM Duration patcher (zero external dependencies).
 *
 * Chromium's MediaRecorder frequently writes WebM containers without the
 * `Duration` (0x4489) element in Segment > Info, causing seek/duration issues
 * in `<video>`, local players, and Google Drive preview.
 *
 * Non-WebM blobs (e.g., native MP4) are returned untouched.
 */

const ID_EBML = 0x1a45dfa3;
const ID_SEGMENT = 0x18538067;
const ID_INFO = 0x1549a966;
const ID_TIMECODE_SCALE = 0x2ad7b1;
const ID_DURATION = 0x4489;
const ID_CLUSTER = 0x1f43b675;

const DEFAULT_TIMECODE_SCALE = 1_000_000; // 1 ms in nanoseconds
const WEBM_HEADER_SCAN_BYTES = 65_536;

interface VintResult {
  readonly value: number;
  readonly length: number;
  readonly unknown: boolean;
}

function readElementId(bytes: Uint8Array, offset: number): { id: number; length: number } | null {
  const first = bytes[offset];
  if (first === undefined || first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while (length <= 4 && (first & mask) === 0) {
    mask >>= 1;
    length++;
  }
  if (length > 4 || offset + length > bytes.length) return null;

  let id = 0;
  for (let i = 0; i < length; i++) {
    id = id * 256 + (bytes[offset + i] ?? 0);
  }
  return { id, length };
}

function readVintSize(bytes: Uint8Array, offset: number): VintResult | null {
  const first = bytes[offset];
  if (first === undefined || first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length++;
  }
  if (length > 8 || offset + length > bytes.length) return null;

  const firstData = first & (mask - 1);
  let value = firstData;
  let allOnes = firstData === mask - 1;

  for (let i = 1; i < length; i++) {
    const b = bytes[offset + i] ?? 0;
    if (b !== 0xff) allOnes = false;
    value = value * 256 + b;
  }

  return { value, length, unknown: allOnes };
}

function encodeVintSizeFixed(value: number, width: number): Uint8Array | null {
  if (width < 1 || width > 8) return null;
  const max = Math.pow(2, width * 7) - 2; // Reserve all-1s for unknown size.
  if (value < 0 || value > max) return null;

  const out = new Uint8Array(width);
  let remaining = value;
  for (let i = width - 1; i >= 0; i--) {
    out[i] = remaining % 256;
    remaining = Math.floor(remaining / 256);
  }
  const marker = 1 << (8 - width);
  out[0] = (out[0] ?? 0) | marker;
  return out;
}

function readUintBE(bytes: Uint8Array, offset: number, length: number): number {
  let value = 0;
  for (let i = 0; i < length; i++) {
    value = value * 256 + (bytes[offset + i] ?? 0);
  }
  return value;
}

function isWebMHeader(bytes: Uint8Array): boolean {
  const id = readElementId(bytes, 0);
  return id !== null && id.id === ID_EBML;
}

function makeDurationElement(durationValue: number): Uint8Array {
  const el = new Uint8Array(11);
  el[0] = 0x44;
  el[1] = 0x89;
  el[2] = 0x88; // VINT size = 8 (float64)
  const view = new DataView(el.buffer);
  view.setFloat64(3, durationValue, false);
  return el;
}

export interface PatchDurationResult {
  readonly buffer: Uint8Array;
  readonly patched: boolean;
}

/**
 * Patches or injects the EBML Duration field inside Segment > Info.
 * Only parses and copies the header slice provided (typically <= 64 KB),
 * making it safe for multi-hundred-megabyte WebM recordings.
 */
function patchWebMDurationHeader(head: Uint8Array, durationMs: number): PatchDurationResult {
  if (!Number.isFinite(durationMs) || durationMs <= 0 || head.length < 32) {
    return { buffer: head, patched: false };
  }
  if (!isWebMHeader(head)) {
    return { buffer: head, patched: false };
  }

  const ebmlId = readElementId(head, 0);
  if (!ebmlId) return { buffer: head, patched: false };
  const ebmlSize = readVintSize(head, ebmlId.length);
  if (!ebmlSize || ebmlSize.unknown) return { buffer: head, patched: false };

  const segmentOffset = ebmlId.length + ebmlSize.length + ebmlSize.value;
  const segId = readElementId(head, segmentOffset);
  if (!segId || segId.id !== ID_SEGMENT) return { buffer: head, patched: false };

  const segSizeOffset = segmentOffset + segId.length;
  const segSize = readVintSize(head, segSizeOffset);
  if (!segSize) return { buffer: head, patched: false };

  const segDataOffset = segSizeOffset + segSize.length;
  const segEnd = segSize.unknown
    ? head.length
    : Math.min(head.length, segDataOffset + segSize.value);

  // Scan top-level children of Segment to locate Info (0x1549A966).
  let pos = segDataOffset;
  let infoOffset = -1;
  while (pos < segEnd) {
    const childId = readElementId(head, pos);
    if (!childId) break;
    if (childId.id === ID_INFO) {
      infoOffset = pos;
      break;
    }
    if (childId.id === ID_CLUSTER) break; // Info always precedes Clusters.
    const childSize = readVintSize(head, pos + childId.length);
    if (!childSize || childSize.unknown) break;
    pos = pos + childId.length + childSize.length + childSize.value;
  }

  if (infoOffset === -1) return { buffer: head, patched: false };

  const infoId = readElementId(head, infoOffset);
  if (!infoId) return { buffer: head, patched: false };
  const infoSizeOffset = infoOffset + infoId.length;
  const infoSize = readVintSize(head, infoSizeOffset);
  if (!infoSize) return { buffer: head, patched: false };

  const infoDataOffset = infoSizeOffset + infoSize.length;
  // Never truncate a finite Info section if the header slice ended before Info.
  if (!infoSize.unknown && infoDataOffset + infoSize.value > head.length) {
    return { buffer: head, patched: false };
  }
  const infoEnd = infoSize.unknown
    ? segEnd
    : Math.min(segEnd, infoDataOffset + infoSize.value);

  let timecodeScale = DEFAULT_TIMECODE_SCALE;
  let durationDataOffset = -1;
  let durationDataLen = 0;
  let infoChildrenEnd = infoDataOffset;

  let cursor = infoDataOffset;
  while (cursor < infoEnd) {
    const elId = readElementId(head, cursor);
    if (!elId) break;
    // Stop when unknown-size Info hits next Segment-level sibling.
    if (
      infoSize.unknown &&
      (elId.id === ID_CLUSTER || elId.id === 0x1654ae6b || elId.id === 0x1c53bb6b)
    ) {
      break;
    }
    const elSize = readVintSize(head, cursor + elId.length);
    if (!elSize || elSize.unknown) break;
    const dataOffset = cursor + elId.length + elSize.length;
    const next = dataOffset + elSize.value;
    if (next > head.length) break;

    if (elId.id === ID_TIMECODE_SCALE && elSize.value >= 1 && elSize.value <= 8) {
      const parsed = readUintBE(head, dataOffset, elSize.value);
      if (parsed > 0) timecodeScale = parsed;
    } else if (elId.id === ID_DURATION && (elSize.value === 4 || elSize.value === 8)) {
      durationDataOffset = dataOffset;
      durationDataLen = elSize.value;
    }

    cursor = next;
    infoChildrenEnd = next;
  }

  const durationValue = durationMs * (1_000_000 / timecodeScale);

  // Case 1: Duration element already present — overwrite in place (zero shift).
  if (durationDataOffset !== -1) {
    const copy = head.slice();
    const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
    if (durationDataLen === 8) {
      view.setFloat64(durationDataOffset, durationValue, false);
    } else {
      view.setFloat32(durationDataOffset, durationValue, false);
    }
    return { buffer: copy, patched: true };
  }

  // Case 2: Insert new 11-byte Duration element at the end of Info children.
  const durationEl = makeDurationElement(durationValue);
  const delta = durationEl.length;

  // Prepare updated Info size (if finite).
  let newInfoSizeBytes: Uint8Array | null = null;
  let newInfoSizeLen = infoSize.length;
  if (!infoSize.unknown) {
    const targetInfoSize = infoSize.value + delta;
    newInfoSizeBytes = encodeVintSizeFixed(targetInfoSize, infoSize.length);
    if (!newInfoSizeBytes) {
      newInfoSizeLen = Math.min(8, infoSize.length + 1);
      newInfoSizeBytes = encodeVintSizeFixed(targetInfoSize, newInfoSizeLen);
      if (!newInfoSizeBytes) return { buffer: head, patched: false };
    }
  }

  const infoSizeGrowth = newInfoSizeLen - infoSize.length;
  const totalGrowth = delta + infoSizeGrowth;

  // Prepare updated Segment size (if finite).
  let newSegSizeBytes: Uint8Array | null = null;
  if (!segSize.unknown) {
    newSegSizeBytes = encodeVintSizeFixed(segSize.value + totalGrowth, segSize.length);
    if (!newSegSizeBytes) return { buffer: head, patched: false };
  }

  const out = new Uint8Array(head.length + totalGrowth);
  // Copy up to Info size bytes.
  out.set(head.subarray(0, infoSizeOffset), 0);
  if (newSegSizeBytes) {
    out.set(newSegSizeBytes, segSizeOffset);
  }
  if (newInfoSizeBytes) {
    out.set(newInfoSizeBytes, infoSizeOffset);
  } else {
    out.set(head.subarray(infoSizeOffset, infoDataOffset), infoSizeOffset);
  }

  const infoDataDest = infoSizeOffset + newInfoSizeLen;
  out.set(head.subarray(infoDataOffset, infoChildrenEnd), infoDataDest);
  out.set(durationEl, infoDataDest + (infoChildrenEnd - infoDataOffset));
  out.set(
    head.subarray(infoChildrenEnd),
    infoDataDest + (infoChildrenEnd - infoDataOffset) + delta,
  );

  return { buffer: out, patched: true };
}

export function patchWebMDurationBytes(input: Uint8Array, durationMs: number): PatchDurationResult {
  return patchWebMDurationHeader(input, durationMs);
}

export async function fixWebMDurationBlob(
  blob: Blob,
  durationMs: number,
): Promise<{ blob: Blob; patched: boolean }> {
  if (!blob.type.toLowerCase().includes('webm') || durationMs <= 0) {
    return { blob, patched: false };
  }
  try {
    const scanLen = Math.min(blob.size, WEBM_HEADER_SCAN_BYTES);
    const headBytes = new Uint8Array(await blob.slice(0, scanLen).arrayBuffer());
    const patched = patchWebMDurationHeader(headBytes, durationMs);
    if (!patched.patched) {
      return { blob, patched: false };
    }
    const headCopy = new Uint8Array(patched.buffer.byteLength);
    headCopy.set(patched.buffer);
    const parts: BlobPart[] = [headCopy.buffer];
    if (blob.size > scanLen) {
      parts.push(blob.slice(scanLen));
    }
    return {
      blob: new Blob(parts, { type: blob.type || 'video/webm' }),
      patched: true,
    };
  } catch {
    return { blob, patched: false };
  }
}
