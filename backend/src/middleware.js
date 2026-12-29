const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const env = require('./env');

const limite = (max, minutos, extra = {}) => rateLimit({
  windowMs: minutos * 60000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Aguarde e tente novamente.' }, ...extra,
});

const cookieOpts = { httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'strict', path: '/' };

function admin(req, res, next) {
  try {
    const p = jwt.verify(req.cookies.token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (p.role !== 'admin') throw new Error();
    req.admin = p;
    next();
  } catch {
    res.status(401).json({ erro: 'Não autorizado' });
  }
}

function cliente(req, res, next) {
  try {
    const p = jwt.verify(req.cookies.cliente, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (p.role !== 'cliente') throw new Error();
    req.clienteId = Number(p.sub);
    next();
  } catch {
    res.status(401).json({ erro: 'Entre na sua conta para agendar' });
  }
}

// Bloqueia escrita vinda de origens não autorizadas (defesa extra contra CSRF)
function origem(req, res, next) {
  const o = req.get('origin');
  const propria = `${req.protocol}://${req.get('host')}`;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !o || o === propria || env.origins.includes(o)) return next();
  res.status(403).json({ erro: 'Origem não permitida' });
}

module.exports = { limite, admin, cliente, origem, cookieOpts };
