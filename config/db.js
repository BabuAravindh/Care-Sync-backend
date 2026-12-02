const { Sequelize } = require('sequelize');

const options = {
  dialect: 'postgres',
  logging: false,
  define: { underscored: true },
  pool: { max: 3, idle: 10000 }, // serverless: keep connections few
};

// Hosted (Neon on Vercel): use DATABASE_URL with SSL.
// Local: fall back to the separate DB_* variables.
const sequelize = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, {
      ...options,
      dialectModule: require('pg'),
      dialectOptions: { ssl: { require: true, rejectUnauthorized: false } },
    })
  : new Sequelize(
      process.env.DB_NAME,
      process.env.DB_USER,
      process.env.DB_PASSWORD,
      {
        ...options,
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
      }
    );

module.exports = sequelize;
