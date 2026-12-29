const router = require('express').Router();
const db = require('../db');
const config = require('../../config');
const s = require('../schemas');
const agenda = require('../agenda');
const { limite, cliente } = require('../middleware');

router.get('/info', (req, res) => {
  const { nome, desde, endereco, whatsapp, cores, funcionamento } = config;
  const pix = {
    tipo: config.pix.tipo,
    chave: db.prepare("SELECT valor FROM ajustes WHERE chave = 'pix'").get().valor,
    placeholder: config.pix.placeholder || 'Chave Pix não configurada',
  };
  res.json({ nome, desde, endereco, whatsapp, pix, cores, funcionamento });
});
router.get('/barbeiros', (req, res) =>
  res.json(db.prepare('SELECT id, nome FROM barbeiros WHERE ativo = 1 ORDER BY id').all()));
router.get('/servicos', (req, res) =>
  res.json(db.prepare('SELECT id, nome, preco, duracao FROM servicos WHERE ativo = 1 ORDER BY id').all()));

router.get('/horarios', (req, res) => {
  const q = s.consultaHorarios.parse(req.query);
  const duracao = agenda.buscarServicos(q.servicos.split(',').map(Number)).reduce((t, x) => t + x.duracao, 0);
  res.json(agenda.horarios(q.barbeiroId, q.data, duracao));
});

router.post('/agendamentos', limite(10, 60), cliente, (req, res) => {
  const dados = s.agendamento.parse(req.body);
  const conta = db.prepare('SELECT nome, telefone FROM clientes WHERE id = ?').get(req.clienteId);
  if (!conta) return res.status(401).json({ erro: 'Conta não encontrada' });
  const novo = agenda.criar.immediate({ ...dados, ...conta, clienteId: req.clienteId });
  req.app.get('notificar')(dados.data, dados.barbeiroId);
  res.status(201).json(novo);
});

router.get('/fotos', (req, res) => {
  const fotos = {};
  db.prepare('SELECT slot, versao FROM fotos').all()
    .forEach((f) => { fotos[f.slot] = `/fotos/${f.slot}?v=${f.versao}`; });
  res.json({ galeria: db.prepare('SELECT id, nome FROM galeria ORDER BY id').all(), fotos });
});

router.get('/produtos', (req, res) =>
  res.json(db.prepare('SELECT id, nome, categoria FROM produtos ORDER BY id').all()));

module.exports = router;
