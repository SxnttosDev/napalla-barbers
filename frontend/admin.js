$('#data').value = hojeISO();

function avisar(msg) {
  $('#aviso').textContent = msg;
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => { $('#aviso').textContent = ''; }, 4000);
}
function mostrar(logado) { $('#login').hidden = logado; $('#painel').hidden = !logado; }

async function tentar(fn, sucesso) {
  try {
    await fn();
    if (sucesso) avisar(sucesso);
  } catch (e) {
    if (e.status === 401) { mostrar(false); avisar('Entre para continuar.'); }
    else avisar(e.campos ? `Confira os campos: ${e.campos.join(', ')}` : e.message);
  }
}

async function agenda() {
  const data = $('#data').value;
  if (!data) return;
  const lista = await api(`/admin/agendamentos?data=${data}`);
  $('#agenda').innerHTML = lista.map((a) => {
    const fechado = a.status === 'Cancelado';
    const opcoes = ['Agendado', 'Em Atendimento', 'Finalizado']
      .map((s) => `<option ${s === a.status ? 'selected' : ''}>${s}</option>`).join('');
    return `<tr data-id="${a.id}" class="${fechado ? 'cancelado' : ''}"><td>${esc(a.hora)}
      <td>${esc(a.cliente_nome)}<br><a href="https://wa.me/55${esc(a.cliente_telefone)}" target="_blank" rel="noopener">${esc(a.cliente_telefone)}</a>
      <td>${esc(a.barbeiro)}<td>${a.servicos.map((s) => esc(s.nome)).join(', ')}<td>${brl(a.total)}
      <td>${fechado ? 'Cancelado' : `<select aria-label="Status">${opcoes}</select>`}
      <td>${fechado ? '' : `${a.confirmado ? 'Confirmado' : '<button data-acao="confirmar">Confirmar</button>'}
        ${a.status === 'Finalizado' ? '' : '<button data-acao="cancelar">Cancelar</button>'}`}`;
  }).join('') || '<tr><td colspan="7">Nenhum agendamento nesta data.';
}

const seletor = (atual) => `<select name="categoria" aria-label="Categoria">${CATEGORIAS
  .map((c) => `<option ${c === atual ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`;

let clientes = [];
function listarClientes() {
  const busca = $('#busca').value.toLowerCase();
  const data = (d) => d.slice(0, 10).split('-').reverse().join('/');
  const vistos = clientes.filter((c) => `${c.nome} ${c.telefone}`.toLowerCase().includes(busca));
  $('#total').textContent = `${clientes.length} conta(s) cadastrada(s)`;
  $('#clientes').innerHTML = vistos.map((c) => `<tr><td>${esc(c.nome)}
    <td><a href="https://wa.me/55${esc(c.telefone)}" target="_blank" rel="noopener">${esc(c.telefone)}</a>
    <td>${data(c.criado_em)}<td>${c.agendamentos}<td>${c.ultima_data ? data(c.ultima_data) : 'Nenhum'}`).join('')
    || '<tr><td colspan="5">Nenhuma conta encontrada.';
}
$('#busca').oninput = listarClientes;
document.querySelectorAll('[data-aba]').forEach((b) => {
  b.onclick = () => {
    const ver = b.dataset.aba === 'clientes';
    $('#aba-clientes').hidden = !ver;
    document.querySelectorAll('.aba-geral').forEach((s) => { s.hidden = ver; });
    document.querySelectorAll('[data-aba]').forEach((x) => x.classList.toggle('vazado', x !== b));
    if (ver) tentar(async () => { clientes = await api('/admin/clientes'); listarClientes(); });
  };
});

async function ajustes() {
  const [barbeiros, servicos, info, f] = await Promise.all([api('/admin/barbeiros'), api('/admin/servicos'), api('/info'), api('/fotos')]);
  const editar = (tabela, x) => `<form class="linha" data-rota="/admin/${tabela}/${x.id}">
    <input name="nome" aria-label="Nome" value="${esc(x.nome)}" minlength="2" maxlength="60" required>${tabela === 'produtos' ? seletor(x.categoria) : ''}<button class="btn vazado">Salvar</button>
    <button type="button" class="btn vazado" data-apagar="/admin/${tabela}/${x.id}">Excluir</button></form>`;
  $('#galeria').innerHTML = f.galeria.map((g) => `<div>${controleFoto(`galeria-${g.id}`, g.nome, f.fotos)}${editar('galeria', g)}</div>`).join('');
  $('#novo-categoria').innerHTML = seletor('Bebidas');
  $('#produtos').innerHTML = (await api('/produtos')).map((p) => editar('produtos', p)).join('');
  $('#barbeiros').innerHTML = barbeiros.map((b) => `<div class="barbeiro">${controleFoto(`barbeiro-${b.id}`, b.nome, f.fotos)}<form class="linha" data-rota="/admin/barbeiros/${b.id}">
    <input name="nome" aria-label="Nome do barbeiro" value="${esc(b.nome)}" required><button class="btn vazado">Salvar</button></form></div>`).join('');
  $('#servicos').innerHTML = servicos.map((s) => `<form class="linha" data-rota="/admin/servicos/${s.id}">
    <input name="nome" aria-label="Serviço" value="${esc(s.nome)}" required>
    <input name="preco" aria-label="Preço" type="number" min="0" step="0.01" value="${s.preco}" required>
    <input name="duracao" aria-label="Minutos" type="number" min="5" step="5" value="${s.duracao}" required>
    <label class="marcar"><input name="ativo" type="checkbox" ${s.ativo ? 'checked' : ''}>Ativo</label>
    <button class="btn vazado">Salvar</button></form>`).join('');
  const semChave = info.pix.chave === info.pix.placeholder || info.pix.chave === 'Chave Pix não configurada';
  $('#pix [name=chave]').value = semChave ? '' : info.pix.chave;
  $('#pix [name=chave]').setAttribute('aria-label', `Chave Pix (${info.pix.tipo || 'Celular'})`);
}

function controleFoto(slot, nome, fotos) {
  const url = fotos[slot];
  return `<div class="controle"><div class="mini">${url ? `<img src="${url}" alt="Foto: ${esc(nome)}">` : 'Sem foto'}</div>
    <label class="btn vazado">${url ? 'Trocar foto' : 'Escolher foto'}<input type="file" accept="image/*" data-slot="${slot}"></label>
    ${url ? `<button type="button" class="btn vazado" data-remover="${slot}">Remover</button>` : ''}</div>`;
}

// Reduz a foto no navegador antes de enviar (fotos de celular são grandes)
async function reduzir(arquivo) {
  const img = await createImageBitmap(arquivo).catch(() => { throw new Error('Formato não suportado. Use JPG ou PNG.'); });
  const escala = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala);
  c.height = Math.round(img.height * escala);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, falha) => c.toBlob((blob) => {
    if (blob) ok(blob);
    else falha(new Error('Não foi possível processar a imagem. Tente outra foto.'));
  }, 'image/jpeg', 0.85));
}

document.addEventListener('change', (e) => {
  const { slot } = e.target.dataset;
  const arquivo = slot && e.target.files[0];
  if (!arquivo) return;
  e.target.value = '';
  tentar(async () => {
    const r = await fetch(`/api/admin/fotos/${slot}`, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: await reduzir(arquivo) });
    if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).erro || 'Falha ao enviar a foto'), { status: r.status });
    await ajustes();
  }, 'Foto salva.');
});

document.addEventListener('click', (e) => {
  const slot = e.target.dataset.remover;
  if (!slot || !confirm('Remover esta foto?')) return;
  comBotao(e.target, async () => { await api(`/admin/fotos/${slot}`, 'DELETE'); await ajustes(); }, 'Foto removida.');
});

document.addEventListener('click', (e) => {
  const rota = e.target.dataset.apagar;
  if (!rota || !confirm('Excluir este item do site?')) return;
  comBotao(e.target, async () => { await api(rota, 'DELETE'); await ajustes(); }, 'Item excluído.');
});

async function entrar() {
  await api('/admin/me');
  mostrar(true);
  await Promise.all([agenda(), ajustes()]);
}

// Trava o botão enquanto a ação roda
async function comBotao(botao, fn, sucesso) {
  if (botao.disabled) return;
  botao.disabled = true;
  try {
    await tentar(fn, sucesso);
  } finally {
    if (botao.isConnected) botao.disabled = false;
  }
}

async function enviar(f, d) {
  if (f.id === 'login') {
    await tentar(async () => {
      try { await api('/admin/login', 'POST', d); }
      catch (err) { if (err.status === 401) return avisar(err.message); throw err; }
      f.reset();
      await entrar();
    });
    return;
  }
  if (d.preco !== undefined) { d.preco = Number(d.preco); d.duracao = Number(d.duracao); }
  if (f.elements.ativo) d.ativo = f.elements.ativo.checked;
  const criar = f.dataset.post || (f.id === 'novo' && '/admin/servicos');
  const rota = criar ? criar : f.id === 'pix' ? '/admin/pix' : f.dataset.rota;
  await tentar(async () => {
    await api(rota, criar ? 'POST' : 'PATCH', d);
    if (criar) { f.reset(); await ajustes(); }
  }, 'Alteração salva.');
}

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const botao = f.querySelector('button[type="submit"], button:not([type])');
  if (!botao || botao.disabled) return;
  const d = Object.fromEntries(new FormData(f));
  botao.disabled = true;
  try {
    await enviar(f, d);
  } finally {
    botao.disabled = false;
  }
});

$('#data').onchange = () => tentar(agenda);
$('#agenda').onclick = (e) => {
  const acao = e.target.dataset.acao;
  if (!acao || (acao === 'cancelar' && !confirm('Cancelar este agendamento?'))) return;
  const id = e.target.closest('tr').dataset.id;
  comBotao(e.target, async () => { await api(`/admin/agendamentos/${id}/${acao}`, 'PATCH'); await agenda(); },
    acao === 'cancelar' ? 'Agendamento cancelado.' : 'Agendamento confirmado.');
};
$('#agenda').onchange = (e) => {
  if (!e.target.matches('select')) return;
  const id = e.target.closest('tr').dataset.id;
  tentar(async () => { await api(`/admin/agendamentos/${id}/status`, 'PATCH', { status: e.target.value }); await agenda(); }, 'Status atualizado.');
};
$('#sair').onclick = () => tentar(async () => { await api('/admin/logout', 'POST'); mostrar(false); });

const atualizar = () => { if (!$('#painel').hidden) tentar(agenda); };
if (window.io) io().on('agenda:atualizada', atualizar);
setInterval(atualizar, 60000);

entrar().catch((e) => { mostrar(false); if (e.status !== 401) avisar('Não foi possível conectar ao servidor.'); });
