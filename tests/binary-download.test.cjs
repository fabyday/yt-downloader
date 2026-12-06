const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { download } = require('../scripts/prepare-binaries.cjs');

test('missing pinned assets explain recovery without falling back to latest', async () => {
  await assert.rejects(download({ url: 'https://example.com/old.zip', sha256: 'a'.repeat(64) }, os.tmpdir(),
    async () => new Response(null, { status: 404 }), ''), /Update URL and SHA-256 together/);
});

test('mirror downloads and cached assets retain exact SHA-256 verification', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'kawai-download-test-'));
  try {
    const data = Buffer.from('test binary');
    const sha256 = crypto.createHash('sha256').update(data).digest('hex');
    const source = { url: 'https://example.com/source.zip', sha256 };
    const file = await download(source, directory, async url => {
      assert.equal(url, `https://mirror.example.com/binaries/${sha256}`);
      return new Response(data);
    }, 'https://mirror.example.com/binaries');
    assert.deepEqual(await fs.readFile(file), data);
    await download(source, directory, () => { throw new Error('Must use cache'); }, '');
    await assert.rejects(download({ ...source, sha256: 'b'.repeat(64) }, directory,
      async () => new Response(data), 'https://mirror.example.com/'), /SHA-256 mismatch/);
    assert.deepEqual(await fs.readdir(directory), [sha256]);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
