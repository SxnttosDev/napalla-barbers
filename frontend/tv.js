// Sintaxe conservadora para navegadores de Smart TV
function relogio() {
  $('#relogio').textContent = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Bahia', hour: '2-digit', minute: '2-digit' });
}
function item(a) {
  return '<li><b>' + a.hora + '</b><div><strong>' + esc(a.cliente) + '</strong><span>com ' + esc(a.barbeiro) + ', ' +
    esc(a.status) + (a.confirmado && a.status === 'Agendado' ? ' (confirmado)' : '') + '</span></div></li>';
}
function lista(id, itens, max, finais, vazio) {
  var visiveis = finais ? itens.slice(-max) : itens.slice(0, max);
  var resto = itens.length - visiveis.length;
  $(id).innerHTML = visiveis.map(item).join('') + (resto ? '<li><span>e mais ' + resto + '</span></li>' : '') ||
    '<li><span>' + vazio + '</span></li>';
}
function carregar() {
  return api('/admin/tv').then(function (r) {
    function por(s) { return r.fila.filter(function (a) { return a.status === s; }); }
    lista('#atual', por('Em Atendimento'), 3, false, 'Nenhum atendimento agora');
    lista('#proximos', por('Agendado'), 7, false, 'Fila livre');
    lista('#finalizados', por('Finalizado'), 7, true, 'Ainda nenhum');
    $('#estado').textContent = 'Atualizado';
  }).catch(function (e) {
    if (e.status === 401) {
      $('#atual').innerHTML = $('#proximos').innerHTML = $('#finalizados').innerHTML = '';
      $('#estado').innerHTML = 'Sessão encerrada. <a href="/admin" style="color:#c8a96a">Entrar no painel</a>';
    } else {
      $('#estado').textContent = 'Sem conexão. Tentando novamente…';
    }
  });
}
$('#cheia').onclick = function () {
  var el = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  } else {
    var pedir = el.requestFullscreen || el.webkitRequestFullscreen;
    if (pedir) pedir.call(el);
  }
};
function textoTelaCheia() {
  var cheia = document.fullscreenElement || document.webkitFullscreenElement;
  $('#cheia').textContent = cheia ? 'Sair da tela cheia' : 'Tela cheia';
}
document.addEventListener('fullscreenchange', textoTelaCheia);
document.addEventListener('webkitfullscreenchange', textoTelaCheia);
relogio();
carregar();
setInterval(relogio, 10000);
setInterval(carregar, 20000); // reserva caso o Socket.io caia
if (window.io) io().on('agenda:atualizada', carregar).on('connect', carregar);
