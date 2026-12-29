const db = require('./db');
const { funcionamento: f, fusoHorario } = require('../config');

const paraMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
const paraHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const erro = (status, mensagem) => Object.assign(new Error(mensagem), { status });

function agora() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: fusoHorario, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, minuto: Number(p.hour) * 60 + Number(p.minute) };
}

function buscarServicos(ids) {
  const stmt = db.prepare('SELECT id, nome, preco, duracao FROM servicos WHERE id = ? AND ativo = 1');
  return [...new Set(ids)].map((id) => {
    const s = stmt.get(id);
    if (!s) throw erro(400, 'Serviço inválido');
    return s;
  });
}

function horarios(barbeiroId, data, duracao) {
  if (!db.prepare('SELECT 1 FROM barbeiros WHERE id = ? AND ativo = 1').get(barbeiroId)) {
    throw erro(404, 'Barbeiro não encontrado');
  }
  const hoje = agora();
  const dias = (Date.parse(data) - Date.parse(hoje.data)) / 86400000;
  const livres = [];
  const ocupados = [];
  if (dias < 0 || dias > f.maxDiasAntecedencia || !f.dias.includes(new Date(data).getUTCDay())) {
    return { livres, ocupados };
  }
  const usados = new Set(db.prepare('SELECT minuto FROM slots WHERE barbeiro_id = ? AND data = ?')
    .all(barbeiroId, data).map((r) => r.minuto));
  const inicios = new Set();
  for (let m = paraMin(f.abre); m < paraMin(f.fecha); m += f.intervaloMin) inicios.add(m);
  db.prepare("SELECT hora, duracao FROM agendamentos WHERE barbeiro_id = ? AND data = ? AND status <> 'Cancelado'")
    .all(barbeiroId, data).forEach((a) => inicios.add(paraMin(a.hora) + a.duracao));
  for (const m of [...inicios].sort((x, y) => x - y)) {
    if (m + duracao > paraMin(f.fecha)) continue;
    if (dias === 0 && m <= hoje.minuto) continue;
    let livre = true;
    for (let b = m; b < m + duracao; b += 5) if (usados.has(b)) { livre = false; break; }
    (livre ? livres : ocupados).push(paraHora(m));
  }
  return { livres, ocupados };
}

const criar = db.transaction((d) => {
  const servicos = buscarServicos(d.servicoIds);
  const duracao = servicos.reduce((t, s) => t + s.duracao, 0);
  const total = servicos.reduce((t, s) => t + s.preco, 0);
  if (!horarios(d.barbeiroId, d.data, duracao).livres.includes(d.hora)) {
    throw erro(409, 'Horário indisponível');
  }
  const { lastInsertRowid: id } = db.prepare(`INSERT INTO agendamentos
    (cliente_id, barbeiro_id, data, hora, cliente_nome, cliente_telefone, servicos_json, total, duracao)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(d.clienteId, d.barbeiroId, d.data, d.hora, d.nome, d.telefone, JSON.stringify(servicos), total, duracao);
  const slot = db.prepare('INSERT INTO slots (barbeiro_id, data, minuto, agendamento_id) VALUES (?, ?, ?, ?)');
  const inicio = paraMin(d.hora);
  for (let m = inicio; m < inicio + duracao; m += 5) slot.run(d.barbeiroId, d.data, m, id);
  return { id, data: d.data, hora: d.hora, duracao, total, servicos, status: 'Agendado' };
});

module.exports = { agora, buscarServicos, horarios, criar, erro };
