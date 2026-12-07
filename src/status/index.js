'use strict'

const express = require('express')
const { readFileSync } = require('fs')
const { join } = require('path')

const { version } = require('../../package.json')
const { renderTemplate } = require('../lab')
const { cacheNoStatic } = require('../lab/entrega')
const { criarColetor } = require('./coletor')
const usuariosService = require('../services/usuarios-service')
const produtosService = require('../services/produtos-service')
const carrinhosService = require('../services/carrinhos-service')
const ptBr = require('../swagger/translations/pt-BR')
const en = require('../swagger/translations/en')
const es = require('../swagger/translations/es')

const PASTA_DOS_ASSETS = join(__dirname, 'public')
const template = readFileSync(join(__dirname, 'pagina.html'), 'utf8')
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
  const chaves = Object.keys(traducoes).filter(chave => chave.startsWith('status.'))
  const textos = chaves.reduce((saida, chave) => ({ ...saida, [chave]: traducoes[chave] }), {})
  const valores = chaves.reduce((saida, chave) => ({ ...saida, [chave]: escapeHtml(traducoes[chave]) }), {})
  return renderTemplate(template, {
    ...valores,
    lang: idioma,
    version: escapeHtml(version),
    'lang.pt-BR': idioma === 'pt-BR' ? ' selected' : '',
    'lang.en': idioma === 'en' ? ' selected' : '',
    'lang.es': idioma === 'es' ? ' selected' : '',
    textos: JSON.stringify(textos).replace(/</g, '\\u003c')
  })
}

const paginas = new Map(Object.keys(TRADUCOES).map(idioma => [idioma, montarPagina(idioma)]))

const coletor = criarColetor({
  versao: version,
  contarRegistros: () => ({
    usuarios: usuariosService.total(),
    produtos: produtosService.total(),
    carrinhos: carrinhosService.total()
  })
})

// As rotas da página. O middleware do coletor entra à parte, no começo do app, para medir todas as requisições,
// inclusive as que terminam em 429 ou 405.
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
  rotas.use('/status/assets', express.static(PASTA_DOS_ASSETS, { setHeaders: cacheNoStatic }))
  return rotas
}

module.exports = { coletor, rotasDoStatus }
