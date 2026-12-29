let servicos = [], barbeiros = [], info, nomeCliente = '', hora = null, pedido = null, consulta = 0;

async function api(caminho, corpo) {
  const r = await fetch(`/api${caminho}`, corpo
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.erro || 'Não foi possível completar. Tente novamente.'), { status: r.status });
  return j;
}

const marcados = () => [...document.querySelectorAll('[name=servico]:checked')].map((i) => Number(i.value));
const barbeiro = () => Number($('[name=barbeiro]:checked')?.value);
const chip = (tipo, nome, valor, texto, ligado) =>
  `<label><input type="${tipo}" name="${nome}" value="${valor}" ${ligado ? 'checked' : ''}><span>${esc(texto)}</span></label>`;

function tela(logado) {
  $('#carregando').hidden = true;
  $('#acesso').hidden = logado;
  $('#area').hidden = !logado;
  $('#sair').hidden = !logado;
}

async function atualizarHorarios() {
  const ids = marcados(), data = $('#data').value, atual = ++consulta;
  const escolhidos = servicos.filter((s) => ids.includes(s.id));
  $('#resumo').textContent = ids.length
    ? `Total: ${brl(escolhidos.reduce((t, s) => t + s.preco, 0))} (${escolhidos.reduce((t, s) => t + s.duracao, 0)} min)` : '';
  const caixa = $('#horarios');
  if (!ids.length || !barbeiro() || !data) { hora = null; caixa.textContent = 'Escolha serviço, barbeiro e data.'; return; }
  try {
    const { livres, ocupados } = await api(`/horarios?barbeiroId=${barbeiro()}&data=${data}&servicos=${ids}`);
    if (atual !== consulta) return;
    if (!livres.includes(hora)) hora = null;
    caixa.innerHTML = [...livres, ...ocupados].sort().map((h) =>
      `<button type="button" aria-pressed="${h === hora}" ${ocupados.includes(h) ? 'disabled' : ''}>${h}</button>`).join('')
      || 'Sem horários nesta data. Atendemos de terça a sábado.';
  } catch (e) {
    if (atual !== consulta) return;
    caixa.textContent = e.message;
  }
}

async function iniciar() {
  nomeCliente = (await api('/conta/me')).nome;
  [servicos, barbeiros, info] = await Promise.all([api('/servicos'), api('/barbeiros'), api('/info')]);
  const escolhido = Number(new URLSearchParams(location.search).get('barbeiro'));
  const inicial = barbeiros.some((b) => b.id === escolhido) ? escolhido : barbeiros[0]?.id;
  $('#ola').textContent = `Olá, ${nomeCliente.split(' ')[0]}. Agende seu horário`;
  $('#op-servicos').innerHTML = servicos.map((s) => chip('checkbox', 'servico', s.id, `${s.nome} ${brl(s.preco)}`)).join('');
  $('#op-barbeiros').innerHTML = barbeiros.map((b) => chip('radio', 'barbeiro', b.id, b.nome, b.id === inicial)).join('');
  $('#chave').textContent = info.pix.chave || 'Chave Pix não configurada';
  $('#pix-tipo').textContent = info.pix.tipo || 'celular';
  const semChave = !info.pix.chave || info.pix.chave === info.pix.placeholder || info.pix.chave === 'Chave Pix não configurada';
  $('#copiar').hidden = $('#copiar').disabled = semChave;
  $('#data').min = $('#data').value = hojeISO();
  $('#data').max = hojeISO(new Date(Date.now() + info.funcionamento.maxDiasAntecedencia * 86400000));
  tela(true);
  await atualizarHorarios();
}

function falhou(e) {
  if (e.status === 401) return tela(false);
  $('#carregando').hidden = false;
  $('#carregando').textContent = 'Sem conexão com o servidor. Confira se o back-end está ligado e recarregue a página.';
}

document.querySelectorAll('[data-trocar]').forEach((b) => {
  b.onclick = () => {
    $('#entrar').hidden = !$('#entrar').hidden;
    $('#cadastro').hidden = !$('#cadastro').hidden;
    $('#erro-acesso').textContent = '';
  };
});

['entrar', 'cadastro'].forEach((id) => {
  $(`#${id}`).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    $('#erro-acesso').textContent = '';
    const botao = f.querySelector('button:not([type])');
    if (botao.disabled) return;
    const dados = Object.fromEntries(new FormData(f));
    botao.disabled = true;
    try {
      await api(id === 'entrar' ? '/conta/login' : '/conta/cadastro', dados);
      f.reset();
      await iniciar();
    } catch (err) {
      $('#erro-acesso').textContent = err.status !== 400 ? err.message
        : id === 'entrar' ? 'Confira o telefone com DDD e a senha.' : 'Confira o nome, o telefone com DDD e a senha.';
    } finally {
      botao.disabled = false;
    }
  };
});

$('#sair').onclick = async () => {
  $('#erro-sair').textContent = '';
  try {
    await api('/conta/logout', {});
    location.reload();
  } catch (err) {
    console.error(err);
    $('#erro-sair').textContent = 'Não foi possível sair. Verifique sua conexão e tente novamente.';
  }
};
$('#form').onchange = atualizarHorarios;
$('#horarios').onclick = (e) => {
  if (!e.target.matches('button')) return;
  hora = e.target.textContent;
  $('#horarios').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === e.target));
  $('#erro').textContent = '';
};

$('#form').onsubmit = async (e) => {
  e.preventDefault();
  if (!marcados().length || !hora) { $('#erro').textContent = 'Escolha ao menos um serviço e um horário.'; return; }
  const barbeiroId = barbeiro();
  $('#confirmar').disabled = true;
  try {
    const r = await api('/agendamentos', { barbeiroId, servicoIds: marcados(), data: $('#data').value, hora });
    pedido = { Cliente: nomeCliente, Barbeiro: barbeiros.find((b) => b.id === barbeiroId).nome,
      'Serviço': r.servicos.map((s) => s.nome).join(', '), Data: r.data.split('-').reverse().join('/'),
      'Horário': r.hora, Total: brl(r.total) };
    $('#pedido').innerHTML = Object.entries(pedido).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
    $('#form').hidden = true; $('#pagamento').hidden = false; $('#pagamento').focus();
    montarLink();
  } catch (err) {
    if (err.status === 401) return tela(false);
    $('#erro').textContent = err.message;
    atualizarHorarios();
  } finally { $('#confirmar').disabled = false; }
};

function montarLink() {
  const pag = $('[name=pag]:checked').value;
  document.querySelectorAll('[data-pag]').forEach((d) => { d.hidden = d.dataset.pag !== pag; });
  const texto = ['Olá! Fiz um agendamento na NA PALLA Barbers:',
    ...Object.entries(pedido).map(([k, v]) => `${k}: ${v}`), `Pagamento: ${pag}`].join('\n');
  $('#enviar').href = `${info.whatsapp}?text=${encodeURIComponent(texto)}`;
}
document.querySelectorAll('[name=pag]').forEach((i) => { i.onchange = montarLink; });
let voltarCopiar;
$('#copiar').onclick = async () => {
  clearTimeout(voltarCopiar);
  try { await navigator.clipboard.writeText(info.pix.chave); $('#copiar').textContent = 'Chave copiada';
    voltarCopiar = setTimeout(() => { $('#copiar').textContent = 'Copiar chave'; }, 3000);
  }
  catch { $('#copiar').textContent = 'Selecione a chave e copie'; }
};
$('#novo').onclick = () => { hora = null; $('#form').hidden = false; $('#pagamento').hidden = true; atualizarHorarios(); };

iniciar().catch(falhou);
if (window.io) io().on('agenda:atualizada', () => { if (!$('#area').hidden) atualizarHorarios(); });
