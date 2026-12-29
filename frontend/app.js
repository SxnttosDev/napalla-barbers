const DEPOIMENTOS = [1, 2, 3].map((n) => ({ nome: `Cliente ${n}`, texto: 'Depoimento de exemplo. Substitua pela avaliação real de um cliente.' }));

const api = async (c) => {
  const r = await fetch(`/api${c}`);
  const corpo = await r.json().catch(() => null);
  if (!r.ok) throw new Error((corpo && corpo.erro) || `Erro ${r.status} no servidor`);
  if (corpo === null) throw new Error('Resposta inválida do servidor');
  return corpo;
};

// A seção só aparece quando houver depoimentos reais
const reais = DEPOIMENTOS.filter((d) => d.texto && !d.texto.startsWith('Depoimento de exemplo'));
$('#titulo-depoimentos').hidden = $('#lista-depoimentos').hidden = !reais.length;
$('#lista-depoimentos').innerHTML = reais.map((d) =>
  `<blockquote><b aria-label="5 de 5 estrelas">★★★★★</b><p>${esc(d.texto)}</p><cite>${esc(d.nome)}</cite></blockquote>`).join('');

$('#menu').onclick = () => $('#menu').setAttribute('aria-expanded', $('#nav').classList.toggle('aberto'));
$('#nav').onclick = (e) => {
  if (!e.target.closest('a')) return;
  $('#nav').classList.remove('aberto');
  $('#menu').setAttribute('aria-expanded', 'false');
};

function trocarFoto(caixa, url, alt, vazio) {
  if (!url) { caixa.textContent = vazio; return; }
  const img = new Image();
  img.src = url;
  img.alt = alt;
  caixa.replaceChildren(img);
  if (caixa.parentElement.tagName === 'FIGURE') caixa.style.background = 'none';
}

async function carregarGaleria(pedidoFotos) {
  const { galeria, fotos } = await pedidoFotos;
  $('#lista-galeria').innerHTML = galeria.map((g) => `<div><figure><div></div></figure><h3>${esc(g.nome)}</h3></div>`).join('');
  document.querySelectorAll('#lista-galeria figure > div').forEach((caixa, i) =>
    trocarFoto(caixa, fotos[`galeria-${galeria[i].id}`], `Exemplo de corte: ${galeria[i].nome}`, 'Foto em breve'));
}

async function carregarEquipe(barbeiros, pedidoFotos) {
  $('#lista-equipe').innerHTML = barbeiros.map((b) => `<article class="pro"><div class="foto">Foto</div>
    <div><h3>${esc(b.nome)}</h3><a class="btn vazado" href="/agendar?barbeiro=${b.id}">Agendar</a></div></article>`).join('');
  const { fotos } = await pedidoFotos;
  document.querySelectorAll('#lista-equipe .foto').forEach((caixa, i) =>
    trocarFoto(caixa, fotos[`barbeiro-${barbeiros[i].id}`], `Foto de ${barbeiros[i].nome}`, 'Foto'));
}

// Guardados para atualizar só a barra de urgência em tempo real
let servicosSite = [], barbeirosSite = [], consultaUrgencia = 0;

async function atualizarUrgencia() {
  const atual = ++consultaUrgencia;
  if (!servicosSite.length || !barbeirosSite.length) {
    $('#urgencia').textContent = 'Agende seu horário online.';
    return;
  }
  try {
    const hoje = hojeISO();
    const r = await Promise.all(barbeirosSite.map((b) => api(`/horarios?barbeiroId=${b.id}&data=${hoje}&servicos=${servicosSite[0].id}`)));
    if (atual !== consultaUrgencia) return;
    const n = new Set(r.flatMap((x) => x.livres)).size;
    $('#urgencia').textContent = n ? `Hoje ainda há ${n} horários disponíveis. Garanta o seu.` : 'Sem horários para hoje. Atendemos de terça a sábado, marque o seu.';
  } catch (err) {
    console.error(err);
    if (atual === consultaUrgencia) $('#urgencia').textContent = 'Agende seu horário online.';
  }
}

async function carregarProdutos() {
  const lista = await api('/produtos');
  $('#lista-produtos').innerHTML = CATEGORIAS.map((c) => {
    const itens = lista.filter((p) => p.categoria === c);
    return itens.length ? `<div><h3>${esc(c)}</h3><ul class="produtos">${itens.map((p) => `<li>${esc(p.nome)}</li>`).join('')}</ul></div>` : '';
  }).join('');
  $('#produtos-bloco').hidden = !lista.length;
}

async function carregar() {
  carregarProdutos().catch((err) => {
    console.error(err);
    $('#produtos-bloco').hidden = true;
  });
  const pedidoFotos = api('/fotos');
  carregarGaleria(pedidoFotos).catch((err) => console.error(err));
  try {
    const [servicos, barbeiros] = await Promise.all([api('/servicos'), api('/barbeiros')]);
    servicosSite = servicos;
    barbeirosSite = barbeiros;
    $('#lista-servicos').innerHTML = servicos.map((s) =>
      `<li><span>${esc(s.nome)} <small>${s.duracao} min</small></span><i></i><strong>${brl(s.preco)}</strong></li>`).join('');
    carregarEquipe(barbeiros, pedidoFotos).catch((err) => console.error(err));
    await atualizarUrgencia();
  } catch (err) {
    console.error(err);
    $('#urgencia').textContent = 'Agende seu horário online.';
    $('#lista-servicos').textContent = 'Não foi possível carregar os serviços. Recarregue a página.';
    $('#lista-equipe').textContent = 'Não foi possível carregar a equipe.';
  }
}
carregar();
if (window.io) io().on('agenda:atualizada', atualizarUrgencia);
