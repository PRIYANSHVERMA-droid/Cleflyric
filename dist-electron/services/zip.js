"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeCrc32 = computeCrc32;
exports.extractZipBufferSafe = extractZipBufferSafe;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_zlib_1 = __importDefault(require("node:zlib"));
const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LFH_SIGNATURE = 0x04034b50;
const MAX_EOCD_SEARCH = 0x10000 + 22;
const MAX_ENTRIES = 500;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 150 * 1024 * 1024;
const MAX_SINGLE_FILE_BYTES = 100 * 1024 * 1024;
const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let j = 0; j < 8; j++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[i] = c >>> 0;
    }
    return table;
})();
function computeCrc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}
function normalizeEntryPath(rawName) {
    const normalized = rawName.replace(/\\/g, '/');
    if (!normalized || normalized.includes('\0')) {
        throw new Error(`Invalid archive entry path: ${rawName}`);
    }
    if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
        throw new Error(`Absolute path forbidden in archive: ${rawName}`);
    }
    const segments = normalized.split('/');
    for (const seg of segments) {
        if (seg === '..') {
            throw new Error(`Path traversal forbidden in archive: ${rawName}`);
        }
    }
    return normalized;
}
function findEocdOffset(zip) {
    if (zip.length < 22) {
        throw new Error('Archive is too small to be a valid ZIP file.');
    }
    const minOffset = Math.max(0, zip.length - MAX_EOCD_SEARCH);
    for (let offset = zip.length - 22; offset >= minOffset; offset--) {
        if (zip.readUInt32LE(offset) === EOCD_SIGNATURE) {
            const commentLen = zip.readUInt16LE(offset + 20);
            if (offset + 22 + commentLen === zip.length) {
                return offset;
            }
        }
    }
    throw new Error('ZIP End of Central Directory not found.');
}
async function extractZipBufferSafe(zipBuffer, destDir) {
    const resolvedDest = node_path_1.default.resolve(destDir);
    await node_fs_1.default.promises.mkdir(resolvedDest, { recursive: true });
    const eocdOffset = findEocdOffset(zipBuffer);
    const diskNum = zipBuffer.readUInt16LE(eocdOffset + 4);
    const cdDiskNum = zipBuffer.readUInt16LE(eocdOffset + 6);
    if (diskNum !== 0 || cdDiskNum !== 0) {
        throw new Error('Multi-disk ZIP archives are not supported.');
    }
    const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
    const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
    const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
    if (totalEntries === 0xffffffff || cdOffset === 0xffffffff || cdSize === 0xffffffff) {
        throw new Error('ZIP64 archives are not supported.');
    }
    if (totalEntries > MAX_ENTRIES) {
        throw new Error(`Archive contains too many entries (${totalEntries} > ${MAX_ENTRIES}).`);
    }
    if (cdOffset + cdSize > zipBuffer.length) {
        throw new Error('ZIP Central Directory extends past end of file.');
    }
    const extractedFiles = [];
    let totalBytes = 0;
    let cursor = cdOffset;
    for (let i = 0; i < totalEntries; i++) {
        if (cursor + 46 > zipBuffer.length || zipBuffer.readUInt32LE(cursor) !== CD_SIGNATURE) {
            throw new Error('Corrupt ZIP Central Directory entry.');
        }
        const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
        const expectedCrc = zipBuffer.readUInt32LE(cursor + 16);
        const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
        const uncompressedSize = zipBuffer.readUInt32LE(cursor + 24);
        const fileNameLen = zipBuffer.readUInt16LE(cursor + 28);
        const extraLen = zipBuffer.readUInt16LE(cursor + 30);
        const commentLen = zipBuffer.readUInt16LE(cursor + 32);
        const externalAttrs = zipBuffer.readUInt32LE(cursor + 38);
        const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);
        const nameStart = cursor + 46;
        const nameEnd = nameStart + fileNameLen;
        if (nameEnd > zipBuffer.length) {
            throw new Error('ZIP entry filename extends past end of file.');
        }
        const rawName = zipBuffer.subarray(nameStart, nameEnd).toString('utf-8');
        cursor = nameEnd + extraLen + commentLen;
        // Reject Unix symlinks
        const unixMode = (externalAttrs >>> 16) & 0o170000;
        if (unixMode === 0o120000) {
            throw new Error(`Symbolic links are forbidden in theme archives: ${rawName}`);
        }
        const safeName = normalizeEntryPath(rawName);
        const targetPath = node_path_1.default.resolve(resolvedDest, safeName);
        if (targetPath !== resolvedDest && !targetPath.startsWith(resolvedDest + node_path_1.default.sep)) {
            throw new Error(`Archive entry escapes destination directory: ${rawName}`);
        }
        if (safeName.endsWith('/')) {
            await node_fs_1.default.promises.mkdir(targetPath, { recursive: true });
            continue;
        }
        if (uncompressedSize > MAX_SINGLE_FILE_BYTES) {
            throw new Error(`Archive entry exceeds single-file size limit: ${safeName}`);
        }
        totalBytes += uncompressedSize;
        if (totalBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
            throw new Error('Archive exceeds maximum total uncompressed size limit.');
        }
        if (localHeaderOffset + 30 > zipBuffer.length ||
            zipBuffer.readUInt32LE(localHeaderOffset) !== LFH_SIGNATURE) {
            throw new Error(`Corrupt local file header for entry: ${safeName}`);
        }
        const lfhNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
        const lfhExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
        const dataEnd = dataStart + compressedSize;
        if (dataEnd > zipBuffer.length) {
            throw new Error(`Archive data truncated for entry: ${safeName}`);
        }
        const compressedData = zipBuffer.subarray(dataStart, dataEnd);
        let fileData;
        if (compressionMethod === 0) {
            fileData = Buffer.from(compressedData);
        }
        else if (compressionMethod === 8) {
            fileData = node_zlib_1.default.inflateRawSync(compressedData, {
                maxOutputLength: MAX_SINGLE_FILE_BYTES,
            });
        }
        else {
            throw new Error(`Unsupported ZIP compression method (${compressionMethod}) for: ${safeName}`);
        }
        if (fileData.length !== uncompressedSize) {
            throw new Error(`Uncompressed size mismatch for entry: ${safeName}`);
        }
        const actualCrc = computeCrc32(fileData);
        if (actualCrc !== expectedCrc) {
            throw new Error(`CRC32 checksum mismatch for entry: ${safeName}`);
        }
        await node_fs_1.default.promises.mkdir(node_path_1.default.dirname(targetPath), { recursive: true });
        await node_fs_1.default.promises.writeFile(targetPath, fileData);
        extractedFiles.push(safeName);
    }
    return { files: extractedFiles, totalBytes };
}
