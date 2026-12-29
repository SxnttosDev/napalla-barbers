const path = require('path');
const http = require('http');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { Server } = require('socket.io');
const { ZodError } = require('zod');
const env = require('./env');
const { limite, origem } = require('./middleware');

const app = express();
const server = http.createServer(app);
const corsOpts = { origin: env.origins, credentials: true };
const io = new Server(server, { cors: corsOpts });

// Envia só o aviso de mudança; o cliente busca os dados pela API
app.set('notificar', (data, barbeiroId) => io.emit('agenda:atualizada', { data, barbeiroId }));
app.set('trust proxy', env.TRUST_PROXY);

app.use(helmet({
  contentSecurityPolicy: {
    directives: { frameSrc: ['https://maps.google.com', 'https://www.google.com'], upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null },
  },
}));
app.use(cors(corsOpts));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());
app.use(origem);
app.get('/fotos/:slot', (req, res) => {
  const f = require('./db').prepare('SELECT tipo, dados FROM fotos WHERE slot = ?').get(req.params.slot);
  if (!f) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=31536000, immutable').type(f.tipo).send(f.dados);
});
app.use('/api', limite(300, 15));
app.use('/api/conta', require('./routes/conta'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/public'));

// O próprio back-end entrega o site: um só endereço, sem problema de CORS
app.use(express.static(path.join(__dirname, '../../frontend'), { extensions: ['html'] }));

app.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));
app.use((err, req, res, next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ erro: 'Dados inválidos', campos: err.issues.map((i) => i.path.join('.')) });
  }
  if (String(err.code).startsWith('SQLITE_CONSTRAINT')) {
    return res.status(409).json({ erro: 'Conflito: horário já ocupado' });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ erro: status >= 500 ? 'Erro interno' : err.message });
});

server.listen(env.PORT, () => console.log(`NA PALLA rodando em http://localhost:${env.PORT}`));
