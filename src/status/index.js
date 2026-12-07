'use strict'

const express = require('express')
const { readFileSync } = require('fs')
const { join } = require('path')

const { version } = require('../../package.json')
const { BARRA_DO_STATUS, abasDasPaginas, renderTemplate, valoresDaBarra } = require('../lab')
const { cacheNoStatic } = require('../lab/entrega')
const { criarColetor } = require('./coletor')
const { criarLimite, limiteValido, MAXIMO_DE_REQUISICOES, MAXIMO_DE_SEGUNDOS } = require('./limite')
const { conf } = require('../utils/conf')
const usuariosService = require('../services/usuarios-service')
const produtosService = require('../services/produtos-service')
const carrinhosService = require('../services/carrinhos-service')
const ptBr = require('../swagger/translations/pt-BR')
const en = require('../swagger/translations/en')
const es = require('../swagger/translations/es')

const PASTA_DOS_ASSETS = join(__dirname, 'public')
const template = readFileSync(join(__dirname, 'pagina.html'), 'utf8').replace('{{barra}}', () => BARRA_DO_STATUS)
const TRADUCOES = { 'pt-BR': ptBr, en, es }

function escapeHtml (value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// A página é montada uma vez por idioma: os textos vão no HTML e, para o JS que desenha os cartões, num JSON.
function montarPagina (idioma) {
  const traducoes = TRADUCOES[idioma]
  // A barra do topo (barra.js) usa os textos lab.topbar.*.
  const chaves = Object.keys(traducoes).filter(chave => chave.startsWith('status.') || chave.startsWith('lab.topbar.'))
  const textos = chaves.reduce((saida, chave) => ({ ...saida, [chave]: traducoes[chave] }), {})
  const valores = chaves.reduce((saida, chave) => ({ ...saida, [chave]: escapeHtml(traducoes[chave]) }), {})
  const barra = valoresDaBarra(idioma, version)
  return renderTemplate(template, {
    ...barra,
    ...valores,
    'topbar.status': abasDasPaginas(idioma, barra, 'status'),
    lang: idioma,
    textos: JSON.stringify(textos).replace(/</g, '\\u003c')
  })
}

const paginas = new Map(Object.keys(TRADUCOES).map(idioma => [idioma, montarPagina(idioma)]))

// Começa com o valor da opção --ratelimit; a página de status muda até o ServeRest reiniciar.
const limite = criarLimite({ inicial: conf.limiteDeRequisicoes })

const coletor = criarColetor({
  versao: version,
  limiteDeRequisicoes: limite.obter,
  contarRegistros: () => ({
    usuarios: usuariosService.total(),
    produtos: produtosService.total(),
    carrinhos: carrinhosService.total()
  })
})

// As rotas da página. O middleware do coletor entra à parte, no começo do app, para medir todas as requisições,
// inclusive as que terminam em 429 ou 405. O do limite também, no lugar do rate limiter do ServeRest online.
function rotasDoStatus (idiomaDaRequisicao) {
  const rotas = express.Router()
  rotas.get('/status', (req, res) => {
    res.set('Cache-Control', 'no-cache, max-age=0')
    res.type('html').send(paginas.get(idiomaDaRequisicao(req)))
  })
  rotas.get('/status/dados', (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.json(coletor.dados(Number(req.query.janela)))
  })
  rotas.put('/status/limite', (req, res) => {
    res.set('Cache-Control', 'no-store')
    const { ligado, requisicoes, segundos } = req.body
    if (ligado === false) {
      limite.definir(null)
    } else if (ligado === true && limiteValido({ requisicoes, segundos })) {
      limite.definir({ requisicoes, segundos })
    } else {
      return res.status(400).json({
        message: `Envie {"ligado": false} para desligar ou {"ligado": true, "requisicoes": N, "segundos": S} para ligar, com N inteiro de 1 a ${MAXIMO_DE_REQUISICOES} e S inteiro de 1 a ${MAXIMO_DE_SEGUNDOS}.`
      })
    }
    res.json({ limiteDeRequisicoes: limite.obter() })
  })
  rotas.use('/status/assets', express.static(PASTA_DOS_ASSETS, { setHeaders: cacheNoStatic }))
  return rotas
}

module.exports = { coletor, limite, rotasDoStatus }
