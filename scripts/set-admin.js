'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const CREDENTIALS_FILE = path.join(DATA_DIR, 'admin-credentials.json');

const [, , usernameArg, passwordArg] = process.argv;
const username = (usernameArg || '').trim();
const password = passwordArg || '';

if (!username || password.length < 8) {
  console.error('Uso: node scripts/set-admin.js <usuario> <contraseña (mín. 8 caracteres)>');
  process.exit(1);
}

fs.mkdirSync(DATA_DIR, { recursive: true });
const salt = crypto.randomBytes(16).toString('hex');
const hash = crypto.scryptSync(password, salt, 64).toString('hex');

fs.writeFileSync(
  CREDENTIALS_FILE,
  JSON.stringify({ username, salt, hash, updatedAt: new Date().toISOString() }, null, 2),
  { mode: 0o600 }
);

console.log(`Credenciales de admin guardadas de forma segura en ${CREDENTIALS_FILE}`);
