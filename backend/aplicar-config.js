// Ajusta o SEU config.js sem sobrescrever o restante. Rode uma vez: node aplicar-config.js
const fs = require('fs');
const path = require('path');

const arquivo = path.join(__dirname, 'config.js');
const original = fs.readFileSync(arquivo, 'utf8');
let t = original.replace(/Sombrancelha/g, 'Sobrancelha');

const linhaPix = /pix:\s*\{[^}]*\},/;
if (!linhaPix.test(t)) {
  console.error('Linha "pix: { ... }," não encontrada. Nada foi alterado.');
  process.exit(1);
}
t = t.replace(linhaPix, () => "pix: { tipo: (process.env.PIX_TIPO || '').trim() || 'Celular', chave: (process.env.PIX_CHAVE || '').trim() || SEM_PIX, placeholder: SEM_PIX },");
if (!/const SEM_PIX/.test(t)) t = "const SEM_PIX = 'Chave Pix não configurada';\n\n" + t;
if (!/require\(['"]dotenv['"]\)/.test(t)) t = "require('dotenv').config();\n" + t;

if (t === original) {
  console.log('config.js já estava atualizado.');
} else {
  if (!fs.existsSync(arquivo + '.bak')) fs.copyFileSync(arquivo, arquivo + '.bak');
  fs.writeFileSync(arquivo, t);
  console.log('config.js atualizado (cópia anterior em config.js.bak).');
}
