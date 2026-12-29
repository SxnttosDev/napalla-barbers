// Cópia consistente do SQLite (funciona com o servidor ligado)
require('dotenv').config();
const fs = require('fs');
const Database = require('better-sqlite3');

const origem = process.env.DB_PATH || './data/napalla.db';
const destino = `./backups/napalla-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;

(async () => {
  fs.mkdirSync('./backups', { recursive: true });
  const db = new Database(origem, { readonly: true, fileMustExist: true });
  try {
    await db.backup(destino);
    console.log(`Backup salvo em ${destino}`);
  } finally {
    db.close();
  }
})().catch((e) => { console.error('Falha no backup:', e.message); process.exit(1); });
