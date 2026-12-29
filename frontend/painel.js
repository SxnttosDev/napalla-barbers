// API do painel e da TV (sintaxe ES5). $ e esc vêm de utils.js
var API_BASE = ''; // site e API no mesmo endereço
function api(caminho, metodo, corpo) {
  return fetch(API_BASE + '/api' + caminho, {
    method: metodo || 'GET', credentials: 'include',
    headers: corpo ? { 'Content-Type': 'application/json' } : {},
    body: corpo ? JSON.stringify(corpo) : undefined
  }).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok) {
        var e = new Error(j.erro || 'Falha na operação');
        e.status = r.status;
        e.campos = j.campos;
        throw e;
      }
      return j;
    });
  });
}
