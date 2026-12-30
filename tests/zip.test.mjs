import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { writeZipFromDirectory, crc32 } from '../lib/zip.js';

test('zip writer stores UTF-8 names and exact bytes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vss-zip-test-'));
  try {
    const src = join(root, 'src');
    await mkdir(join(src, 'sprites', '01_idle'), { recursive: true });
    await writeFile(join(src, 'atlas.json'), '{"ok":true}\n');
    await writeFile(join(src, 'sprites', '01_idle', '说明.txt'), '透明序列帧');
    const zipPath = join(root, 'out.zip');
    const result = await writeZipFromDirectory(src, zipPath);
    assert.equal(result.files, 2);
    const buf = await readFile(zipPath);
    assert.equal(buf.readUInt32LE(0), 0x04034b50);
    const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    assert.ok(eocd > 0);
    assert.equal(buf.readUInt16LE(eocd + 10), 2);
    let offset = 0;
    const names = [];
    for (let i = 0; i < 2; i += 1) {
      assert.equal(buf.readUInt32LE(offset), 0x04034b50);
      const size = buf.readUInt32LE(offset + 18);
      const nameLen = buf.readUInt16LE(offset + 26);
      const extra = buf.readUInt16LE(offset + 28);
      const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
      const data = buf.subarray(offset + 30 + nameLen + extra, offset + 30 + nameLen + extra + size);
      assert.equal(crc32(data), buf.readUInt32LE(offset + 14));
      names.push(name);
      offset += 30 + nameLen + extra + size;
    }
    assert.deepEqual(names, ['atlas.json', 'sprites/01_idle/说明.txt']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
