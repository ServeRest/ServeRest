'use strict'

const validateSchema = require('../services/validateSchema-service')
const estaEmBranco = require('./estaEmBranco')

// Só os filtros que o schema de GET da rota declara como número viram número, com Number, como o
// express-query-int fazia (inclusive 0x10 e 0b11, que a produção converte hoje). Os outros chegam à busca
// como foram enviados: um _id 0000000000000000 ou um nome 007 não viram 0 nem 7.
//
// O valor em branco de um campo numérico vira 0, como sempre virou, e é esse 0 que o schema valida (?preco=
// responde que preco deve ser positivo). Depois da validação ele sai da busca, como o branco dos campos de
// texto; por isso os campos que chegaram em branco ficam anotados na requisição.
//
// No express 5 o req.query é um getter sem setter, que refaz o parse a cada leitura: gravar nele não tem efeito.
// Por isso a lista troca a query, só nesta requisição, por uma cópia gravável, que a validação e o controller leem.
const converterFiltrosNumericos = campos => (req, res, next) => {
  Object.defineProperty(req, 'query', { value: { ...req.query }, writable: true, enumerable: true, configurable: true })
  req.filtrosEmBranco = Object.fromEntries(campos.filter(campo => estaEmBranco(req.query[campo])).map(campo => [campo, true]))
  for (const campo of campos) {
    // Só texto vira número: Number num objeto da query (?preco[toString]=x) lança erro e respondia 500.
    if (typeof req.query[campo] !== 'string') continue
    const numero = Number(req.query[campo])
    if (!Number.isNaN(numero)) req.query[campo] = numero
  }
  next()
}

// for...in sobre undefined não itera: o passo tolera uma requisição que não passou pela conversão.
const tirarFiltrosEmBranco = (req, res, next) => {
  for (const campo in req.filtrosEmBranco) delete req.query[campo]
  next()
}

// Os três passos de um GET de lista: converter, validar e tirar o branco da busca.
exports.filtrosDaLista = schemaGet => {
  const campos = Object.entries(schemaGet.query.describe().keys)
    .filter(([, { type }]) => type === 'number')
    .map(([campo]) => campo)
  return [converterFiltrosNumericos(campos), validateSchema(schemaGet), tirarFiltrosEmBranco]
}

exports.tirarFiltrosEmBranco = tirarFiltrosEmBranco
