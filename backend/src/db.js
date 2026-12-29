const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcrypt');
const env = require('./env');
const config = require('../config');

fs.mkdirSync(path.dirname(env.DB_PATH), { recursive: true });
const db = new Database(env.DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS barbeiros (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, ativo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS servicos (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, preco REAL NOT NULL CHECK (preco >= 0),
  duracao INTEGER NOT NULL CHECK (duracao > 0), ativo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY, usuario TEXT NOT NULL UNIQUE, senha_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS agendamentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  barbeiro_id INTEGER NOT NULL REFERENCES barbeiros(id),
  data TEXT NOT NULL, hora TEXT NOT NULL,
  cliente_nome TEXT NOT NULL, cliente_telefone TEXT NOT NULL,
  servicos_json TEXT NOT NULL, total REAL NOT NULL, duracao INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Agendado'
    CHECK (status IN ('Agendado','Em Atendimento','Finalizado','Cancelado')),
  confirmado INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL DEFAULT (datetime('now')));
CREATE UNIQUE INDEX IF NOT EXISTS uq_barbeiro_data_hora
  ON agendamentos (barbeiro_id, data, hora) WHERE status <> 'Cancelado';
-- Um registro por bloco de 5 min ocupado: impede sobreposição de serviços longos
CREATE TABLE IF NOT EXISTS slots (
  barbeiro_id INTEGER NOT NULL, data TEXT NOT NULL, minuto INTEGER NOT NULL,
  agendamento_id INTEGER NOT NULL REFERENCES agendamentos(id) ON DELETE CASCADE,
  PRIMARY KEY (barbeiro_id, data, minuto));
CREATE TABLE IF NOT EXISTS clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, telefone TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL, criado_em TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS fotos (
  slot TEXT PRIMARY KEY, tipo TEXT NOT NULL, dados BLOB NOT NULL, versao INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS galeria (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS produtos (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'Cuidados & Estilo');
CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
`);
db.prepare("INSERT OR IGNORE INTO ajustes (chave, valor) VALUES ('pix', ?)").run(config.pix.chave);
// Se PIX_CHAVE foi definida depois, substitui só o texto provisório
db.prepare("UPDATE ajustes SET valor = ? WHERE chave = 'pix' AND valor = ?").run(config.pix.chave, config.pix.placeholder);

// Atualiza bancos criados antes das contas de cliente
if (!db.prepare('PRAGMA table_info(agendamentos)').all().some((c) => c.name === 'cliente_id')) {
  db.exec('ALTER TABLE agendamentos ADD COLUMN cliente_id INTEGER REFERENCES clientes(id)');
}

// Bancos antigos sem a coluna de categoria
if (!db.prepare('PRAGMA table_info(produtos)').all().some((c) => c.name === 'categoria')) {
  db.exec("ALTER TABLE produtos ADD COLUMN categoria TEXT NOT NULL DEFAULT 'Cuidados & Estilo'");
  const mudar = db.prepare('UPDATE produtos SET categoria = ? WHERE nome = ?');
  config.produtos.forEach((p) => mudar.run(p.categoria, p.nome));
}

// Popula uma única vez: o que o admin apagar não volta
function popular(tabela, inserir) {
  if (db.prepare("INSERT OR IGNORE INTO ajustes (chave, valor) VALUES (?, '1')").run(`seed_${tabela}`).changes) inserir();
}
db.transaction(() => {
  popular('galeria', () => {
    const ins = db.prepare('INSERT INTO galeria (nome) VALUES (?)');
    config.galeria.forEach((nome) => ins.run(nome));
  });
  popular('produtos', () => {
    const ins = db.prepare('INSERT INTO produtos (nome, categoria) VALUES (?, ?)');
    config.produtos.forEach((p) => ins.run(p.nome, p.categoria));
  });
})();

const insBarbeiro = db.prepare('INSERT OR IGNORE INTO barbeiros (id, nome) VALUES (@id, @nome)');
const insServico = db.prepare('INSERT OR IGNORE INTO servicos (id, nome, preco, duracao) VALUES (@id, @nome, @preco, @duracao)');
db.transaction(() => {
  config.barbeiros.forEach((b) => insBarbeiro.run(b));
  config.servicos.forEach((s) => insServico.run(s));
})();

// O .env é a fonte da credencial do admin
db.prepare('DELETE FROM admins WHERE usuario <> ?').run(env.ADMIN_USER);
db.prepare(`INSERT INTO admins (usuario, senha_hash) VALUES (?, ?)
  ON CONFLICT(usuario) DO UPDATE SET senha_hash = excluded.senha_hash`)
  .run(env.ADMIN_USER, bcrypt.hashSync(env.ADMIN_PASSWORD, 12));

module.exports = db;
