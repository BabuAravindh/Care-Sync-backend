const multer = require('multer');
const AppError = require('../utils/AppError');

// Files are kept in memory and then stored by services/storage.js (Vercel Blob in production).
// Note: Vercel serverless functions reject request bodies over ~4.5 MB, so keep limits below that.
function makeUpload({ allowed, maxMB }) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxMB * 1024 * 1024 },
    fileFilter: (req, file, cb) =>
      allowed.includes(file.mimetype) ? cb(null, true) : cb(new AppError('Invalid file type', 400)),
  });
}

exports.certificateUpload = makeUpload({ allowed: ['application/pdf', 'image/jpeg', 'image/png'], maxMB: 4 });
exports.logoUpload = makeUpload({ allowed: ['image/png', 'image/jpeg', 'image/webp'], maxMB: 2 });
