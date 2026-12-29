const { z } = require('zod');

const id = z.coerce.number().int().positive();
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v), 'Data inválida');
const nomeItem = z.string().trim().min(2).max(60).regex(/^[\p{L}\p{N} .'&+\-/]+$/u);
const algumCampo = (o) => Object.keys(o).length > 0;
const servico = z.object({
  nome: nomeItem,
  preco: z.number().min(0).max(10000),
  duracao: z.number().int().min(5).max(480).multipleOf(5),
  ativo: z.boolean(),
}).strict();

const telefone = z.string().max(20).transform((v) => v.replace(/\D/g, '')).pipe(z.string().regex(/^\d{10,11}$/));

// Telefone tem formato validado; os demais tipos de chave só têm limite de tamanho
const chavePix = require('../config').pix.tipo === 'Celular'
  ? z.string().trim().max(20).regex(/^\(?\d{2}\)? ?9\d{4}-?\d{4}$/)
  : z.string().trim().min(5).max(100);

module.exports = {
  cadastro: z.object({
    nome: z.string().trim().min(2).max(60).regex(/^[\p{L} .'-]+$/u),
    telefone,
    senha: z.string().min(8).max(72),
  }).strict(),
  entrar: z.object({ telefone, senha: z.string().max(72) }).strict(),
  id,
  data,
  consultaHorarios: z.object({
    barbeiroId: id,
    data,
    servicos: z.string().regex(/^\d+(,\d+){0,9}$/),
  }),
  agendamento: z.object({
    barbeiroId: id,
    servicoIds: z.array(id).min(1).max(10),
    data,
    hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  }).strict(),
  pix: z.object({ chave: chavePix }).strict(),
  item: z.object({ nome: nomeItem }).strict(),
  produto: z.object({ nome: nomeItem, categoria: z.enum(['Bebidas', 'Petiscos / Lanches', 'Cuidados & Estilo']) }).strict(),
  login: z.object({ usuario: z.string().max(60), senha: z.string().max(72) }).strict(),
  barbeiro: z.object({ nome: nomeItem, ativo: z.boolean() }).partial().strict().refine(algumCampo),
  novoServico: servico.omit({ ativo: true }),
  editarServico: servico.partial().refine(algumCampo),
  status: z.object({ status: z.enum(['Agendado', 'Em Atendimento', 'Finalizado']) }).strict(),
};
