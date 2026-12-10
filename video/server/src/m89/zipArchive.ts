/**
 * M8.9 — Zero-Dependency Standards-Compliant ZIP Writer & Validator (PKZIP 2.0 + Deflate)
 *
 * Used for:
 *  - Office Open XML PPTX (.pptx)
 *  - Portable Interactive Web & Standalone Offline bundles (.zip)
 *  - Structured Experience Packages (.zip)
 *  - Source & Asset Packages (.zip)
 *
 * Includes strict Zip-Slip protection on both creation and inspection.
 */
import crypto from "node:crypto";
import zlib from "node:zlib";
import { assertSafeRelativeArchivePath, assertSizeWithinLimit, DEFAULT_MAX_ARTIFACT_BYTES } from "./security.js";

export interface ZipInputEntry {
  path: string;
  content: Buffer | string;
  compress?: boolean;
}

export interface InspectedZipEntry {
  path: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  crc32: number;
  content: Buffer;
  sha256: string;
}

// Precompute standard IEEE 802.3 CRC-32 table
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildZipArchive(entries: ZipInputEntry[], maxTotalBytes = DEFAULT_MAX_ARTIFACT_BYTES): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  let totalUncompressed = 0;

  const seen = new Set<string>();

  for (const entry of entries) {
    const safePath = assertSafeRelativeArchivePath(entry.path);
    if (seen.has(safePath)) {
      throw new Error(`ZIP_DUPLICATE_ENTRY: Duplicate path "${safePath}"`);
    }
    seen.add(safePath);

    const raw = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content, "utf8");
    totalUncompressed += raw.length;
    assertSizeWithinLimit(totalUncompressed, maxTotalBytes);

    const crc = computeCrc32(raw);
    const shouldCompress = entry.compress !== false && raw.length > 64;
    const payload = shouldCompress ? zlib.deflateRawSync(raw, { level: 6 }) : raw;
    const method = shouldCompress ? 8 : 0;
    const nameBuf = Buffer.from(safePath, "utf8");

    // Local File Header (30 bytes + filename)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0); // signature
    lfh.writeUInt16LE(20, 4); // version needed (2.0)
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10); // mod time
    lfh.writeUInt16LE(0x5421, 12); // mod date
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // extra len

    localParts.push(lfh, nameBuf, payload);

    // Central Directory Header (46 bytes + filename)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4); // version made by
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(0x0800, 8); // UTF-8 flag
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0x5421, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30); // extra len
    cdh.writeUInt16LE(0, 32); // comment len
    cdh.writeUInt16LE(0, 34); // disk start
    cdh.writeUInt16LE(0, 36); // internal attrs
    cdh.writeUInt32LE(0, 38); // external attrs
    cdh.writeUInt32LE(offset, 42); // relative offset of local header

    centralParts.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  const archive = Buffer.concat([...localParts, centralBuf, eocd]);
  assertSizeWithinLimit(archive.length, maxTotalBytes);
  return archive;
}

/**
 * Independently parses & verifies a ZIP archive (CRC-32, Zip-Slip path checks, sizes).
 */
export function inspectZipArchive(zipBuf: Buffer, maxUncompressedBytes = DEFAULT_MAX_ARTIFACT_BYTES): InspectedZipEntry[] {
  if (zipBuf.length < 22) {
    throw new Error("ZIP_CORRUPT: Buffer too small to be a valid ZIP archive.");
  }

  // Locate EOCD signature from the end
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65557); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("ZIP_CORRUPT: End of Central Directory (EOCD) signature not found.");
  }

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);
  const entries: InspectedZipEntry[] = [];
  let cursor = cdOffset;
  let totalUncompressed = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > zipBuf.length || zipBuf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error(`ZIP_CORRUPT: Invalid Central Directory Header at entry ${i}.`);
    }
    const method = zipBuf.readUInt16LE(cursor + 10);
    const expectedCrc = zipBuf.readUInt32LE(cursor + 16);
    const compSize = zipBuf.readUInt32LE(cursor + 20);
    const uncompSize = zipBuf.readUInt32LE(cursor + 24);
    const nameLen = zipBuf.readUInt16LE(cursor + 28);
    const extraLen = zipBuf.readUInt16LE(cursor + 30);
    const commentLen = zipBuf.readUInt16LE(cursor + 32);
    const localOffset = zipBuf.readUInt32LE(cursor + 42);

    const rawName = zipBuf.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
    const safeName = assertSafeRelativeArchivePath(rawName);
    cursor += 46 + nameLen + extraLen + commentLen;

    if (localOffset + 30 > zipBuf.length || zipBuf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`ZIP_CORRUPT: Invalid Local File Header for "${safeName}".`);
    }
    const lNameLen = zipBuf.readUInt16LE(localOffset + 26);
    const lExtraLen = zipBuf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compSlice = zipBuf.subarray(dataStart, dataStart + compSize);

    let content: Buffer;
    if (method === 0) {
      content = Buffer.from(compSlice);
    } else if (method === 8) {
      content = zlib.inflateRawSync(compSlice);
    } else {
      throw new Error(`ZIP_UNSUPPORTED_METHOD: Compression method ${method} on "${safeName}".`);
    }

    if (content.length !== uncompSize) {
      throw new Error(`ZIP_SIZE_MISMATCH: Entry "${safeName}" expected ${uncompSize} bytes, got ${content.length}.`);
    }
    totalUncompressed += content.length;
    assertSizeWithinLimit(totalUncompressed, maxUncompressedBytes);

    const actualCrc = computeCrc32(content);
    if (actualCrc !== expectedCrc) {
      throw new Error(`ZIP_CRC_MISMATCH: CRC-32 mismatch on "${safeName}".`);
    }

    entries.push({
      path: safeName,
      compressionMethod: method,
      compressedSize: compSize,
      uncompressedSize: uncompSize,
      crc32: actualCrc,
      content,
      sha256: crypto.createHash("sha256").update(content).digest("hex"),
    });
  }

  return entries;
}
