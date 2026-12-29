// Helpers compartilhados. Sintaxe ES5: a TV também carrega este arquivo.
var CATEGORIAS = ['Bebidas', 'Petiscos / Lanches', 'Cuidados & Estilo'];
function $(s) { return document.querySelector(s); }
function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function brl(v) { return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function hojeISO(d) {
  var data = d || new Date();
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(data);
}
