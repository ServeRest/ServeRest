'use strict'

// O body-parser do express 4 só descomprimia gzip e deflate; o do express 5 descomprime também br e, nas versões do
// Node que têm zstd, zstd. Para o contrato da API não mudar, o corpo que o parser leria com esses encodings continua
// recusado com o mesmo erro do body-parser, que o error handler responde com 415.
const ENCODINGS_NOVOS = new Set(['br', 'zstd'])
const TIPOS_LIDOS_PELOS_PARSERS = ['application/json', 'application/x-www-form-urlencoded']

module.exports = function recusarEncodingsNovos (req, res, next) {
  const encoding = (req.headers['content-encoding'] || 'identity').toLowerCase()
  if (!ENCODINGS_NOVOS.has(encoding) || !req.is(TIPOS_LIDOS_PELOS_PARSERS)) return next()
  const erro = new Error(`unsupported content encoding "${encoding}"`)
  Object.assign(erro, { status: 415, statusCode: 415, expose: true, type: 'encoding.unsupported', encoding })
  next(erro)
}
