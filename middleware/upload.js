const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const AppError = require('../utils/AppError');

// This file lives in <backend>/middleware/, so uploads/ sits at the backend root: <backend>/uploads
// On Vercel the deployment filesystem is read-only; only /tmp is writable (and it is ephemeral).
const UPLOAD_ROOT = process.env.VERCEL
  ? path.join(require('os').tmpdir(), 'uploads')
  : path.join(__dirname, '..', 'uploads');

function makeUpload({ folder, allowed, maxMB }) {
  const dir = path.join(UPLOAD_ROOT, folder);
  fs.mkdirSync(dir, { recursive: true });
  return multer({
    storage: multer.diskStorage({
      destination: dir,
      filename: (req, file, cb) =>
        cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase()),
    }),
    limits: { fileSize: maxMB * 1024 * 1024 },
    fileFilter: (req, file, cb) =>
      allowed.includes(file.mimetype) ? cb(null, true) : cb(new AppError('Invalid file type', 400)),
  });
}

exports.UPLOAD_ROOT = UPLOAD_ROOT;
exports.certificateUpload = makeUpload({ folder: 'certificates', allowed: ['application/pdf', 'image/jpeg', 'image/png'], maxMB: 5 });
exports.logoUpload = makeUpload({ folder: 'logo', allowed: ['image/png', 'image/jpeg', 'image/webp'], maxMB: 2 });
exports.removeFile = (file) => { if (file) fs.unlink(file.path, () => {}); };
