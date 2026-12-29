const router = require('express').Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const env = require('../env');
const s = require('../schemas');
const { erro, agora } = require('../agenda');
const { limite, admin, cookieOpts } = require('../middleware');

const hashFalso = bcrypt.hashSync('senha-inexistente', 12);

router.post('/login', limite(5, 15, { skipSuccessfulRequests: true }), async (req, res, next) => {
  try {
    const { usuario, senha } = s.login.parse(req.body);
    const u = db.prepare('SELECT * FROM admins WHERE usuario = ?').get(usuario);
    const ok = await bcrypt.compare(senha, u ? u.senha_hash : hashFalso);
    if (!u || !ok) return res.status(401).json({ erro: 'Usuário ou senha inválidos' });
    const token = jwt.sign({ sub: String(u.id), role: 'admin' }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '12h' });
    res.cookie('token', token, { ...cookieOpts, maxAge: 12 * 3600000 }).json({ ok: true });
  } catch (e) { next(e); }
});

router.use(admin); // tudo abaixo exige login

router.get('/me', (req, res) => res.json({ ok: true }));
router.post('/logout', (req, res) => res.clearCookie('token', cookieOpts).json({ ok: true }));
router.get('/barbeiros', (req, res) => res.json(db.prepare('SELECT * FROM barbeiros ORDER BY id').all()));
router.get('/servicos', (req, res) => res.json(db.prepare('SELECT * FROM servicos ORDER BY id').all()));

const flag = (v) => (v === undefined ? null : Number(v));
const achou = (r) => { if (!r.changes) throw erro(404, 'Registro não encontrado'); };
const avisar = (req, data, barbeiroId) => req.app.get('notificar')(data, barbeiroId);

router.patch('/barbeiros/:id', (req, res) => {
  const d = s.barbeiro.parse(req.body);
  achou(db.prepare('UPDATE barbeiros SET nome = COALESCE(?, nome), ativo = COALESCE(?, ativo) WHERE id = ?')
    .run(d.nome ?? null, flag(d.ativo), s.id.parse(req.params.id)));
  avisar(req);
  res.json({ ok: true });
});

router.post('/servicos', (req, res) => {
  const d = s.novoServico.parse(req.body);
  const r = db.prepare('INSERT INTO servicos (nome, preco, duracao) VALUES (?, ?, ?)').run(d.nome, d.preco, d.duracao);
  avisar(req);
  res.status(201).json({ id: r.lastInsertRowid, ...d });
});

router.patch('/servicos/:id', (req, res) => {
  const d = s.editarServico.parse(req.body);
  achou(db.prepare(`UPDATE servicos SET nome = COALESCE(?, nome), preco = COALESCE(?, preco),
    duracao = COALESCE(?, duracao), ativo = COALESCE(?, ativo) WHERE id = ?`)
    .run(d.nome ?? null, d.preco ?? null, d.duracao ?? null, flag(d.ativo), s.id.parse(req.params.id)));
  avisar(req);
  res.json({ ok: true });
});

router.get('/agendamentos', (req, res) => {
  const data = s.data.parse(req.query.data);
  const linhas = db.prepare(`SELECT a.*, b.nome AS barbeiro FROM agendamentos a
    JOIN barbeiros b ON b.id = a.barbeiro_id WHERE a.data = ? ORDER BY a.hora, b.id`).all(data);
  res.json(linhas.map(({ servicos_json, ...l }) => ({ ...l, servicos: JSON.parse(servicos_json) })));
});

function ativo(req) {
  const a = db.prepare('SELECT id, data, barbeiro_id, status FROM agendamentos WHERE id = ?')
    .get(s.id.parse(req.params.id));
  if (!a) throw erro(404, 'Agendamento não encontrado');
  if (a.status === 'Cancelado') throw erro(409, 'Agendamento cancelado');
  return a;
}

router.patch('/agendamentos/:id/confirmar', (req, res) => {
  const a = ativo(req);
  db.prepare('UPDATE agendamentos SET confirmado = 1 WHERE id = ?').run(a.id);
  avisar(req, a.data, a.barbeiro_id);
  res.json({ ok: true });
});

const cancelar = db.transaction((id) => {
  db.prepare("UPDATE agendamentos SET status = 'Cancelado' WHERE id = ?").run(id);
  db.prepare('DELETE FROM slots WHERE agendamento_id = ?').run(id);
});

router.patch('/agendamentos/:id/cancelar', (req, res) => {
  const a = ativo(req);
  if (a.status === 'Finalizado') throw erro(409, 'Atendimento já finalizado');
  cancelar(a.id);
  avisar(req, a.data, a.barbeiro_id);
  res.json({ ok: true });
});

router.patch('/agendamentos/:id/status', (req, res) => {
  const { status } = s.status.parse(req.body);
  const a = ativo(req);
  db.prepare('UPDATE agendamentos SET status = ? WHERE id = ?').run(status, a.id);
  avisar(req, a.data, a.barbeiro_id);
  res.json({ ok: true });
});

router.patch('/pix', (req, res) => {
  const { chave } = s.pix.parse(req.body);
  db.prepare("UPDATE ajustes SET valor = ? WHERE chave = 'pix'").run(chave);
  avisar(req);
  res.json({ ok: true });
});

// Modo TV: primeiro nome e inicial do sobrenome, sem telefone
router.get('/tv', (req, res) => {
  const { data } = agora();
  const linhas = db.prepare(`SELECT a.id, a.hora, a.status, a.confirmado, a.cliente_nome AS nome, b.nome AS barbeiro
    FROM agendamentos a JOIN barbeiros b ON b.id = a.barbeiro_id
    WHERE a.data = ? AND a.status <> 'Cancelado' ORDER BY a.hora, b.id`).all(data);
  res.json({ data, fila: linhas.map(({ nome, ...l }) => {
    const p = nome.split(/\s+/);
    return { ...l, cliente: p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0] };
  }) });
});

function slotValido(slot) {
  const m = /^(barbeiro|galeria)-([1-9]\d{0,2})$/.exec(slot);
  const ok = m && (m[1] === 'galeria'
    ? db.prepare('SELECT 1 FROM galeria WHERE id = ?').get(Number(m[2]))
    : db.prepare('SELECT 1 FROM barbeiros WHERE id = ?').get(Number(m[2])));
  if (!ok) throw erro(404, 'Espaço de foto inexistente');
  return slot;
}

// Confere o conteúdo do arquivo, não só o cabeçalho enviado pelo navegador
function tipoReal(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  return null;
}

router.put('/fotos/:slot', require('express').raw({ type: ['image/jpeg', 'image/png'], limit: '2mb' }), (req, res) => {
  const slot = slotValido(req.params.slot);
  const tipo = Buffer.isBuffer(req.body) && tipoReal(req.body);
  if (!tipo) throw erro(400, 'Envie uma imagem JPG ou PNG');
  db.prepare(`INSERT INTO fotos (slot, tipo, dados, versao) VALUES (?, ?, ?, ?)
    ON CONFLICT(slot) DO UPDATE SET tipo = excluded.tipo, dados = excluded.dados, versao = excluded.versao`)
    .run(slot, tipo, req.body, Date.now());
  avisar(req);
  res.json({ ok: true });
});

router.delete('/fotos/:slot', (req, res) => {
  db.prepare('DELETE FROM fotos WHERE slot = ?').run(slotValido(req.params.slot));
  avisar(req);
  res.json({ ok: true });
});

// Galeria e produtos: criar, renomear e apagar (nomes de tabela fixos no código)
for (const tabela of ['galeria', 'produtos']) {
  const esquema = tabela === 'produtos' ? s.produto : s.item;
  const gravarCategoria = (id, d) => d.categoria && db.prepare('UPDATE produtos SET categoria = ? WHERE id = ?').run(d.categoria, id);
  router.post(`/${tabela}`, (req, res) => {
    const d = esquema.parse(req.body);
    const r = db.prepare(`INSERT INTO ${tabela} (nome) VALUES (?)`).run(d.nome);
    gravarCategoria(r.lastInsertRowid, d);
    avisar(req);
    res.status(201).json({ ok: true });
  });
  router.patch(`/${tabela}/:id`, (req, res) => {
    const d = esquema.parse(req.body);
    const id = s.id.parse(req.params.id);
    achou(db.prepare(`UPDATE ${tabela} SET nome = ? WHERE id = ?`).run(d.nome, id));
    gravarCategoria(id, d);
    avisar(req);
    res.json({ ok: true });
  });
  router.delete(`/${tabela}/:id`, (req, res) => {
    const id = s.id.parse(req.params.id);
    achou(db.prepare(`DELETE FROM ${tabela} WHERE id = ?`).run(id));
    if (tabela === 'galeria') db.prepare('DELETE FROM fotos WHERE slot = ?').run(`galeria-${id}`);
    avisar(req);
    res.json({ ok: true });
  });
}

router.get('/clientes', (req, res) => res.json(db.prepare(`SELECT c.id, c.nome, c.telefone, c.criado_em,
    COUNT(a.id) AS agendamentos, MAX(a.data) AS ultima_data
  FROM clientes c LEFT JOIN agendamentos a ON a.cliente_id = c.id AND a.status <> 'Cancelado'
  GROUP BY c.id ORDER BY c.nome COLLATE NOCASE`).all()));

module.exports = router;
