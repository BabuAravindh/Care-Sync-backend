const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');

// Hosted (Vercel): private Vercel Blob store, enabled by BLOB_READ_WRITE_TOKEN.
// Local development: plain files under <backend>/uploads.
const useBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL_ROOT = path.join(__dirname, '..', 'uploads');

const MIME_BY_EXT = {
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp',
};

// file: multer memory-storage file ({ buffer, originalname, mimetype }). Returns the stored pathname.
async function saveFile(folder, file) {
  const pathname = `${folder}/${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`;
  if (useBlob()) {
    const { put } = require('@vercel/blob');
    await put(pathname, file.buffer, { access: 'private', contentType: file.mimetype, addRandomSuffix: false });
  } else {
    const full = path.join(LOCAL_ROOT, pathname);
    await fs.promises.mkdir(path.dirname(full), { recursive: true });
    await fs.promises.writeFile(full, file.buffer);
  }
  return pathname;
}

// Returns { stream (Node Readable), contentType } or null when the file does not exist.
async function readFile(pathname) {
  if (!pathname) return null;
  if (useBlob()) {
    const { get } = require('@vercel/blob');
    const result = await get(pathname, { access: 'private' });
    if (!result || result.statusCode !== 200) return null;
    return { stream: Readable.fromWeb(result.stream), contentType: result.blob.contentType };
  }
  const full = path.join(LOCAL_ROOT, pathname);
  if (!full.startsWith(LOCAL_ROOT) || !fs.existsSync(full)) return null;
  return { stream: fs.createReadStream(full), contentType: MIME_BY_EXT[path.extname(full).toLowerCase()] || 'application/octet-stream' };
}

async function deleteFile(pathname) {
  if (!pathname) return;
  try {
    if (useBlob()) {
      const { del } = require('@vercel/blob');
      await del(pathname);
    } else {
      await fs.promises.unlink(path.join(LOCAL_ROOT, pathname));
    }
  } catch { /* best effort */ }
}

// Pipes a stored file to the response (404 if missing).
async function sendStoredFile(res, pathname, { cache = 'private, no-cache' } = {}) {
  const file = await readFile(pathname);
  if (!file) return false;
  res.setHeader('Content-Type', file.contentType || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', cache);
  file.stream.pipe(res);
  return true;
}

module.exports = { saveFile, readFile, deleteFile, sendStoredFile };
