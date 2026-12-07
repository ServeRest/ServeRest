'use strict'

const { RateLimiterMemory, RateLimiterRes } = require('rate-limiter-flexible')

const { ehRotaDaPagina } = require('./coletor')

// O teto dos segundos vem do timer que expira cada janela: acima de uns 24 dias o setTimeout estoura e dispara na hora.
const MAXIMO_DE_REQUISICOES = 1000000
const MAXIMO_DE_SEGUNDOS = 86400

function limiteValido (limite) {
  return limite !== null && typeof limite === 'object' &&
    Number.isInteger(limite.requisicoes) && limite.requisicoes >= 1 && limite.requisicoes <= MAXIMO_DE_REQUISICOES &&
    Number.isInteger(limite.segundos) && limite.segundos >= 1 && limite.segundos <= MAXIMO_DE_SEGUNDOS
}

// Lê o valor de --ratelimit, no formato requisições/segundos. Devolve null quando o texto não é um limite válido.
function lerOpcao (texto) {
  const partes = /^(\d+)\/(\d+)$/.exec(String(texto).trim())
  if (!partes) return null
  const limite = { requisicoes: Number(partes[1]), segundos: Number(partes[2]) }
  return limiteValido(limite) ? limite : null
}

const plural = (quantidade, singular, varios) => `${quantidade} ${quantidade === 1 ? singular : varios}`

// O endereço vem da própria requisição: no Docker a porta de fora pode ser outra que a do processo.
function mensagem ({ requisicoes, segundos }, origem) {
  return `Este IP passou de ${plural(requisicoes, 'requisição', 'requisições')} em ${plural(segundos, 'segundo', 'segundos')}, ` +
    'o limite de requisições ligado neste ServeRest. Aguarde o tempo indicado no header Retry-After e tente de novo. ' +
    `Para mudar ou desligar o limite, acesse ${origem}/status.`
}

// Limite por IP que quem estuda liga na própria máquina, pela opção --ratelimit ou pela página de status, para
// praticar o 429 e o Retry-After do ServeRest online. Desligado, não mede nada.
function criarLimite ({ inicial = null } = {}) {
  let atual = null
  let contador = null

  function definir (limite) {
    if (limite !== null && !limiteValido(limite)) throw new TypeError('Limite de requisições inválido')
    atual = limite && { requisicoes: limite.requisicoes, segundos: limite.segundos }
    // Um contador novo a cada mudança: a janela recomeça e ninguém fica preso a um bloqueio do limite anterior.
    contador = atual && new RateLimiterMemory({ points: atual.requisicoes, duration: atual.segundos })
  }
  definir(inicial)

  async function middleware (req, res, next) {
    // A página consulta os dados a cada segundo; contar essas consultas gastaria a cota do teste de carga.
    if (contador === null || ehRotaDaPagina(req.path)) {
      res.locals.etapas?.ignorar()
      return next()
    }
    const limiteDaRequisicao = atual
    try {
      await contador.consume(req.ip)
      return next()
    } catch (recusa) {
      // O armazenamento é a memória do processo: fora o bloqueio, uma recusa só viria de defeito no código.
      /* istanbul ignore if */
      if (!(recusa instanceof RateLimiterRes)) return next(recusa)
      res.set('Retry-After', String(Math.max(1, Math.ceil(recusa.msBeforeNext / 1000))))
      return res.status(429).send({ message: mensagem(limiteDaRequisicao, `${req.protocol}://${req.get('host')}`) })
    }
  }

  return { obter: () => atual, definir, middleware }
}

module.exports = { criarLimite, lerOpcao, limiteValido, mensagem, MAXIMO_DE_REQUISICOES, MAXIMO_DE_SEGUNDOS }
