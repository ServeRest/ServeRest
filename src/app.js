'use strict'

const cors = require('cors')
const express = require('express')
const morgan = require('morgan')
const timeout = require('connect-timeout')
const { readFileSync } = require('fs')
const { join } = require('path')
const swaggerUi = require('swagger-ui-express')
const ddTrace = require('dd-trace')
const ipfilter = require('express-ipfilter').IpFilter

const {
  aplicacaoExecutandoLocalmente,
  urlDoAmbiente,
  urlDoServerest,
  urlDocumentacao,
  ehAmbienteDeTestes
} = require('./utils/ambiente')
const { conf } = require('./utils/conf')
const errorHandler = require('./middlewares/error-handler')
const moesifMiddleware = require('./middlewares/moesif-monitor-middleware')
const { version } = require('../package.json')
const swaggerDocument = require('../docs/swagger.json')
const rateLimiter = require('./middlewares/rate-limiter')
const recusarEncodingsNovos = require('./middlewares/encodings-do-corpo')
const { iniciar, etapa } = require('./utils/etapas')
const { ROTAS_DA_API } = require('./utils/rotas-da-api')
const { fetchLatestRelease, isNewerVersion } = require('./utils/github-release')
const { buildCustomJsStr, customCss } = require('./swagger')
const { ARQUIVOS_GRANDES, pastaPrecomprimida } = require('./swagger/arquivos-grandes')
const { localizeSwaggerDocument } = require('./swagger/translations')
const { cabecalhoDoSwagger, paginaPronta, LAB_ASSETS_DIR } = require('./lab')
const { robotsTxt, semIndexacaoForaDaProducao, sitemapXml } = require('./lab/buscadores')
const {
  cacheForaDoLocalhost,
  cacheNoStatic,
  enviarResposta,
  prepararResposta,
  servirPrecomprimidos,
  servirTextos,
  textosDaPasta
} = require('./lab/entrega')

const forceReleaseBanner = process.env.FORCE_RELEASE_BANNER === 'true'
const supportedLanguages = new Set(['pt-BR', 'en', 'es'])

function idiomaDaRequisicao (req) {
  const requestedLanguage = typeof req.query.lang === 'string' ? req.query.lang : ''
  return supportedLanguages.has(requestedLanguage) ? requestedLanguage : 'pt-BR'
}

const app = express()
// O express 5 lê a query com o parser "simple", em que ?nome[$ne]=x chega como a chave literal nome[$ne] e passa
// pela validação. Com o "extended", do express 4, ela chega como objeto e o schema responde 400, como sempre.
app.set('query parser', 'extended')

/* istanbul ignore next */
if (!aplicacaoExecutandoLocalmente()) {
  ddTrace.init()
  ddTrace.use('express')
}

const currentUrl = urlDoAmbiente()
const serverestUrl = urlDoServerest()
const ambienteIndexavel = currentUrl === serverestUrl
// Fora da produção nenhuma resposta deve ser indexada (ver robotsTxt em src/lab/buscadores.js). Vem antes do
// filtro de IP, que responde direto pelo tratamento de erro.
app.use(semIndexacaoForaDaProducao(ambienteIndexavel))

/* istanbul ignore if */
if (process.env.BLOCKED_IPS) {
  app.use(ipfilter(process.env.BLOCKED_IPS.split(','), {
    mode: 'deny',
    log: false
  }))
}

app.set('json spaces', 4)
// Confia em exatamente um proxy, que é o do Cloud Run. Sem isso req.ip resolve para o
// endereço do proxy e todos os clientes viram a mesma chave no rate limiter. Com 'true'
// o Express passaria a ler o primeiro endereço do X-Forwarded-For, que o próprio cliente
// pode forjar, então o número de saltos precisa ser explícito.
app.set('trust proxy', 1)
// A página de status só existe quando o ServeRest roda na máquina de quem estuda (npm ou Docker). O coletor vem antes
// de tudo para medir todas as requisições, inclusive as barradas com 429.
/* istanbul ignore next */
const paginaDeStatus = aplicacaoExecutandoLocalmente() ? require('./status') : null
/* istanbul ignore else */
if (paginaDeStatus) {
  app.use(paginaDeStatus.coletor.middleware)
  paginaDeStatus.coletor.iniciar()
}
// A API devolve e-mails e senhas da sandbox, e o Googlebot já pediu o /usuarios. Vem antes de tudo para
// valer também nos erros do body e no 429; a página inicial e os assets do Swagger seguem indexáveis.
app.use([...ROTAS_DA_API, '/swagger.json'], (req, res, next) => {
  res.set('X-Robots-Tag', 'noindex')
  next()
})
app.use(ROTAS_DA_API, iniciar)
const parsersDoBody = express.Router()
// No express 5 o req.body fica undefined quando nenhum parser lê o corpo (sem corpo ou com outro Content-Type). O
// schema não valida o que não existe e o controller quebraria com 500; o {} do express 4 mantém o 400 de campo obrigatório.
const corpoVazioPorPadrao = (req, res, next) => {
  req.body ??= {}
  next()
}
parsersDoBody.use(recusarEncodingsNovos, express.json(), express.urlencoded({ extended: false }), corpoVazioPorPadrao)
app.use(etapa('body', parsersDoBody))
app.use(timeout())
// O Retry-After do 429 diz quanto esperar; sem ele aqui, um front em outra origem não consegue lê-lo.
app.use(cors({ exposedHeaders: ['X-ServeRest-Stages', 'Retry-After'] }))
app.use(moesifMiddleware)
// Na máquina de quem estuda vale o limite que a pessoa liga (--ratelimit ou a página de status); online, o do ServeRest.
/* istanbul ignore next */
app.use(etapa('rate_limit', paginaDeStatus ? paginaDeStatus.limite.middleware : rateLimiter))

app.disable('etag')

/* istanbul ignore else */
if (!conf.semHeaderDeSeguranca) {
  app.disable('x-powered-by')
  app.disable('Server')
  app.disable('X-Cloud-Trace-Context')
  app.use((req, res, next) => {
    res.set('x-dns-prefetch-control', 'off')
    res.set('x-frame-options', 'SAMEORIGIN')
    res.set('strict-transport-security', 'max-age=15552000; includeSubDomains')
    res.set('x-download-options', 'noopen')
    res.set('x-content-type-options', 'nosniff')
    res.set('x-xss-protection', '1; mode=block')
    next()
  })
}

/* istanbul ignore else */
if (paginaDeStatus) {
  app.use(paginaDeStatus.rotasDoStatus(idiomaDaRequisicao))
}

swaggerDocument.servers = ambienteIndexavel
  ? [{ url: serverestUrl }]
  : [{ url: currentUrl }, { url: serverestUrl }]

swaggerDocument.info.version = version

// Com a URL deste ambiente, montados uma vez. Só a produção libera os buscadores.
const textoDoRobots = robotsTxt(currentUrl, ambienteIndexavel)
const textoDoSitemap = sitemapXml(currentUrl)

// O documento como a página inicial o pede, com v: montado e comprimido uma vez por idioma.
const swaggerJsonDaPagina = new Map([...supportedLanguages].map(idioma => [
  idioma,
  prepararResposta(JSON.stringify(localizeSwaggerDocument(swaggerDocument, idioma), null, app.get('json spaces')), 'json')
]))

let latestReleaseInfo = null
let latestReleasePromise = null

async function atualizarReleaseInfo () {
  latestReleasePromise = fetchLatestRelease()
    .then(info => {
      latestReleaseInfo = info
      return info
    })
    .catch(() => {
      latestReleaseInfo = null
      return null
    })
  return latestReleasePromise
}

/* istanbul ignore if */
if (!ehAmbienteDeTestes) {
  atualizarReleaseInfo()
}

const PAGINA_DE_RELEASES = 'https://github.com/ServeRest/ServeRest/releases'
const PREFIXO_DAS_RELEASES = 'https://github.com/ServeRest/ServeRest/'

// Aviso de versão nova da página inicial, calculado a cada requisição. Forçado e
// sem dados da release, o aviso vai sem versão. O link que a API devolve só é usado se for do
// repositório; qualquer outro vira a lista de releases.
function avisoDeVersao (releaseInfo) {
  const haVersaoNova = releaseInfo !== null && isNewerVersion(releaseInfo.version, version)
  if (!haVersaoNova && !forceReleaseBanner) return null
  if (releaseInfo === null) return { version: '', url: PAGINA_DE_RELEASES }
  const urlConfiavel = typeof releaseInfo.url === 'string' && releaseInfo.url.startsWith(PREFIXO_DAS_RELEASES)
  return { version: releaseInfo.version, url: urlConfiavel ? releaseInfo.url : PAGINA_DE_RELEASES }
}

const uiOptions = {
  customSiteTitle: 'ServeRest',
  customfavIcon: '/favicon.ico',
  customCss,
  customJsStr: buildCustomJsStr(version)
}

function htmlDoSwagger (idioma) {
  return cabecalhoDoSwagger(swaggerUi.generateHTML(localizeSwaggerDocument(swaggerDocument, idioma), uiOptions), idioma)
}

// O swagger-ui-express só preenche o /swagger-ui-init.js quando a página do Swagger é renderizada.
// Sem esta renderização, quem abre só a página inicial faz o service worker guardar um init vazio
// e o /swagger fica em branco para essa pessoa até a próxima versão.
htmlDoSwagger('pt-BR')

// O index.html da pasta do Swagger UI é a página de exemplo do pacote, que carrega a Petstore: sob o domínio do
// ServeRest ele parecia uma página do projeto. O endereço leva à página inicial, com a query (o idioma) junto.
// O destino é sempre a raiz: o que vem de quem pede entra só depois do "?", e nunca forma outro endereço.
app.get('/index.html', (req, res) => {
  const inicioDaQuery = req.originalUrl.indexOf('?')
  res.redirect(301, inicioDaQuery === -1 ? '/' : '/?' + req.originalUrl.slice(inicioDaQuery + 1))
})
// Os assets do Swagger UI ficam na raiz: a página em /swagger os referencia com caminho relativo.
// Os maiores saem comprimidos no build para quem aceita; o resto, como sempre.
app.use('/', servirPrecomprimidos(pastaPrecomprimida(), ARQUIVOS_GRANDES), swaggerUi.serve)
app.get('/swagger', (req, res) => {
  // A mesma rota atende /swagger/ e /SWAGGER; com a barra final os assets relativos não carregariam.
  if (req.path !== '/swagger') {
    const inicioDaQuery = req.originalUrl.indexOf('?')
    const query = inicioDaQuery === -1 ? '' : req.originalUrl.slice(inicioDaQuery)
    return res.redirect(302, '/swagger' + query)
  }
  res.set('Cache-Control', 'no-cache, max-age=0')
  return res.send(htmlDoSwagger(idiomaDaRequisicao(req)))
})
app.use('/favicon.ico', express.static(join(__dirname, '../docs/favicon.png'), { setHeaders: cacheNoStatic }))
app.use('/flags', express.static(join(__dirname, '../docs/flags'), { setHeaders: cacheNoStatic }))
app.use('/images', express.static(join(__dirname, '../docs/images')))
app.use('/lab/assets', servirTextos(textosDaPasta(LAB_ASSETS_DIR)), express.static(LAB_ASSETS_DIR, { setHeaders: cacheNoStatic }))
// A página volta sempre ao servidor (no-cache), mas quem já a tem recebe um 304 sem corpo.
app.get('/', (req, res) => {
  res.set('Cache-Control', 'no-cache, max-age=0')
  enviarResposta(req, res, paginaPronta(idiomaDaRequisicao(req), avisoDeVersao(latestReleaseInfo)))
})
app.get('/swagger.json', (req, res) => {
  // Só a página inicial pede com v. O Swagger e quem importa no Postman pedem sem v e recebem como antes.
  if (req.query.v !== undefined) {
    const cache = cacheForaDoLocalhost(req)
    if (cache) res.set('Cache-Control', cache)
    return enviarResposta(req, res, swaggerJsonDaPagina.get(idiomaDaRequisicao(req)))
  }
  res.status(200).json(localizeSwaggerDocument(swaggerDocument, idiomaDaRequisicao(req)))
})
app.get('/version', (req, res) => { res.status(200).send({ version }) })
// Sem estas duas rotas os buscadores recebiam o 405 em JSON das URLs desconhecidas, que continua igual para as
// outras: os testes dos alunos podem conferir essa resposta.
app.get('/robots.txt', (req, res) => { res.type('text/plain').send(textoDoRobots) })
app.get('/sitemap.xml', (req, res) => { res.type('application/xml').send(textoDoSitemap) })
app.get('/swagger-sw.js', (req, res) => {
  const workerCode = readFileSync(join(__dirname, 'swagger/swagger-sw.js'), 'utf8')
    .replace(/__VERSION__/g, version)
  res.set('Content-Type', 'application/javascript; charset=utf-8')
  res.set('Cache-Control', 'no-store')
  res.send(workerCode)
})

/* istanbul ignore if */
if (!ehAmbienteDeTestes) {
  app.use(morgan('dev'))
}

app.use('/login', require('./routes/login-route'))
app.use('/usuarios', require('./routes/usuarios-route'))
app.use('/produtos', require('./routes/produtos-route'))
app.use('/carrinhos', require('./routes/carrinhos-route'))

app.use(errorHandler)
// Depois de 5 s o connect-timeout passa um erro ETIMEDOUT adiante e o errorHandler acima responde 408, mas o passo
// lento continua rodando. O Express guarda uma posição da cadeia por requisição, e ela já passou do errorHandler:
// quando o passo termina, um next() atrasado chega a este 405, e um next(erro) atrasado, ou a rota que tenta
// responder depois do 408, chega ao errorHandler abaixo. Em 2026-11-07 um next() atrasado de arquivos do Swagger
// chegou aqui, tentou responder de novo e disparou o alerta de erro.
app.use((req, res) => {
  if (req.timedout) return
  res.status(405).send({
    message: `Não é possível realizar ${req.method} em ${req.url}. Acesse ${urlDocumentacao()} para ver as rotas disponíveis e como utilizá-las.`
  })
})
app.use(errorHandler)

module.exports = app
