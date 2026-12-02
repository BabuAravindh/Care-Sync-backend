const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { getSetting, setSetting } = require('../services/settings');
const { removeFile, UPLOAD_ROOT } = require('../middleware/upload');
const path = require('path');
const fs = require('fs');

async function buildSettingsResponse() {
  const appName = (await getSetting('app_name')) ?? 'MediCare';
  const logoPath = await getSetting('logo_path');
  const commissionType = (await getSetting('commission_type')) ?? 'percent';
  const commissionValue = Number((await getSetting('commission_value')) ?? '10');
  return {
    appName,
    logoUrl: logoPath ? `/uploads/logo/${logoPath}` : null,
    commissionType,
    commissionValue,
  };
}

exports.getSettings = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await buildSettingsResponse() });
});

exports.updateSettings = asyncHandler(async (req, res) => {
  const { appName, commissionType, commissionValue } = req.body;
  const hasAppName = appName !== undefined && appName !== null && appName !== '';
  const hasCommission = commissionType !== undefined || commissionValue !== undefined;
  const hasLogo = !!req.file;

  if (!hasAppName && !hasCommission && !hasLogo) {
    removeFile(req.file);
    throw new AppError('Nothing to update', 400);
  }

  try {
    if (hasAppName) {
      const trimmed = appName.toString().trim();
      if (trimmed.length < 1 || trimmed.length > 50) {
        throw new AppError('App name must be between 1 and 50 characters', 400);
      }
      await setSetting('app_name', trimmed);
    }

    if (hasCommission) {
      if (commissionType === undefined || commissionValue === undefined) {
        throw new AppError('commissionType and commissionValue must be sent together', 400);
      }
      if (!['percent', 'fixed'].includes(commissionType)) {
        throw new AppError('commissionType must be percent or fixed', 400);
      }
      const value = Number(commissionValue);
      if (Number.isNaN(value)) throw new AppError('commissionValue must be a number', 400);
      if (commissionType === 'percent' && (value < 0 || value > 100)) {
        throw new AppError('commissionValue must be between 0 and 100 for percent', 400);
      }
      if (commissionType === 'fixed' && (value < 0 || value > 100000)) {
        throw new AppError('commissionValue must be between 0 and 100000 for fixed', 400);
      }
      await setSetting('commission_type', commissionType);
      await setSetting('commission_value', String(value));
    }

    if (hasLogo) {
      const oldLogo = await getSetting('logo_path');
      if (oldLogo) {
        fs.unlink(path.join(UPLOAD_ROOT, 'logo', oldLogo), () => {});
      }
      await setSetting('logo_path', req.file.filename);
    }

    res.json({ success: true, data: await buildSettingsResponse() });
  } catch (err) {
    removeFile(req.file);
    throw err;
  }
});
