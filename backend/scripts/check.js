// Valida a sintaxe dos arquivos do back-end (Windows, macOS e Linux)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const raiz = path.resolve(__dirname, '..');
function listar(pasta) {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = path.join(pasta, e.name);
    if (e.isDirectory()) return listar(caminho);
    return e.name.endsWith('.js') ? [caminho] : [];
  });
}

const arquivos = ['config.js', 'scripts/backup.js', 'scripts/check.js']
  .map((a) => path.join(raiz, a))
  .concat(listar(path.join(raiz, 'src')));
let falhas = 0;
for (const arquivo of arquivos) {
  try {
    execFileSync(process.execPath, ['--check', arquivo], { stdio: 'inherit' });
  } catch {
    falhas++;
  }
}
console.log(falhas ? `${falhas} arquivo(s) com erro.` : `${arquivos.length} arquivos sem erros de sintaxe.`);
process.exitCode = falhas ? 1 : 0;
