'use strict'

const conf = {
  porta: 3000,
  tokenTimeout: 600,
  // { requisicoes, segundos } vindo de --ratelimit; null deixa o limite local desligado.
  limiteDeRequisicoes: null
}

module.exports = { conf }
