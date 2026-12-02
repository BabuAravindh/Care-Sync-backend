module.exports = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message;
  if (err.name === 'SequelizeUniqueConstraintError') { status = 409; message = 'This item already exists'; }
  else if (err.name === 'MulterError') { status = 400; message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message; }
  else if (!err.status) { console.error(err); message = 'Something went wrong'; }
  res.status(status).json({ success: false, message });
};
