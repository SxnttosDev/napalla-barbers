const router = require('express').Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const env = require('../env');
const s = require('../schemas');
const { limite, cliente, cookieOpts } = require('../middleware');

const hashFalso = bcrypt.hashSync('senha-inexistente', 12);
const DIAS_30 = 30 * 86400000;

function abrirSessao(res, id, status = 200) {
  const token = jwt.sign({ sub: String(id), role: 'cliente' }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '30d' });
  res.status(status).cookie('cliente', token, { ...cookieOpts, maxAge: DIAS_30 }).json({ ok: true });
}

router.post('/cadastro', limite(10, 60), async (req, res, next) => {
  try {
    const d = s.cadastro.parse(req.body);
    const hash = await bcrypt.hash(d.senha, 12);
    const r = db.prepare('INSERT OR IGNORE INTO clientes (nome, telefone, senha_hash) VALUES (?, ?, ?)')
      .run(d.nome, d.telefone, hash);
    if (!r.changes) return res.status(409).json({ erro: 'Este telefone já tem conta. Use "Entrar".' });
    abrirSessao(res, r.lastInsertRowid, 201);
  } catch (e) { next(e); }
});

router.post('/login', limite(10, 15, { skipSuccessfulRequests: true }), async (req, res, next) => {
  try {
    const d = s.entrar.parse(req.body);
    const c = db.prepare('SELECT id, senha_hash FROM clientes WHERE telefone = ?').get(d.telefone);
    const ok = await bcrypt.compare(d.senha, c ? c.senha_hash : hashFalso);
    if (!c || !ok) return res.status(401).json({ erro: 'Telefone ou senha inválidos' });
    abrirSessao(res, c.id);
  } catch (e) { next(e); }
});

router.get('/me', cliente, (req, res) => {
  const c = db.prepare('SELECT nome FROM clientes WHERE id = ?').get(req.clienteId);
  if (!c) return res.status(401).json({ erro: 'Conta não encontrada' });
  res.json(c);
});

router.post('/logout', (req, res) => res.clearCookie('cliente', cookieOpts).json({ ok: true }));

module.exports = router;
