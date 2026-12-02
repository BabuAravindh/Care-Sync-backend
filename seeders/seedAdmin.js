require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize, User } = require('../models');

(async () => {
  await sequelize.sync();
  const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
  const existing = await User.findOne({ where: { email } });
  if (!existing) {
    await User.create({
      name: 'Admin', email, role: 'admin',
      passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10),
    });
  }
  console.log(existing ? 'Admin already exists' : 'Admin created');
  process.exit(0);
})();
