'use strict'

const { readFileSync } = require('fs')
const { join } = require('path')

const { version } = require('../../package.json')
const { enderecosDaDocumentacao, enderecosDaPagina } = require('./buscadores')
const { prepararResposta } = require('./entrega')
const { aplicacaoExecutandoLocalmente, urlDoAmbiente } = require('../utils/ambiente')
const { LOAD_TEST_DETECTED } = require('../utils/constants')
const ptBr = require('../swagger/translations/pt-BR')
const en = require('../swagger/translations/en')
const es = require('../swagger/translations/es')

const LAB_ASSETS_DIR = join(__dirname, 'public')
// A barra do topo é a mesma na página inicial e na de status; os trechos entre os marcadores "só na página
// inicial" (o "Como usar", o "Teste de carga" e a linha de opinião) saem na de status.
const SO_NA_INICIAL = /\s*<!-- só na página inicial -->[\s\S]*?<!-- \/só na página inicial -->/g
const barraDoTopo = readFileSync(join(__dirname, 'barra.html'), 'utf8')
const BARRA_DA_INICIAL = barraDoTopo.replace(/\s*<!-- \/?só na página inicial -->/g, '')
const BARRA_DO_STATUS = barraDoTopo.replace(SO_NA_INICIAL, '')
const template = readFileSync(join(__dirname, 'page.html'), 'utf8').replace('{{barra}}', () => BARRA_DA_INICIAL)

// Os dois scripts que rodam antes da primeira pintura vão dentro da página: são pequenos, e cada um custava
// um pedido a mais. Os arquivos continuam em public/, onde os testes de unidade os leem.
const inlineScripts = {
  'script.legacy-links': readFileSync(join(LAB_ASSETS_DIR, 'legacy-links.js'), 'utf8'),
  'script.prefs-boot': readFileSync(join(LAB_ASSETS_DIR, 'prefs-boot.js'), 'utf8')
}

function escapeHtml (value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// Função de substituição em vez de string: um texto com "$&" precisa sair sem alteração.
function renderTemplate (source, values) {
  return source.replace(/\{\{([A-Za-z0-9_.-]+)\}\}/g, (placeholder, name) => {
    if (!Object.prototype.hasOwnProperty.call(values, name)) {
      throw new Error(`Template do lab com marcador sem valor: ${placeholder}`)
    }
    return values[name]
  })
}

// O "<" vira < para que nenhum texto feche o elemento <script> que guarda o JSON.
function textsJson (translations) {
  const keys = Object.keys(translations)
    .filter(key => key.startsWith('lab.') || key.startsWith('ui.flow.') || key === 'ui.response')
  const texts = keys.reduce((output, key) => ({ ...output, [key]: translations[key] }), {})
  return JSON.stringify(texts).replace(/</g, '\\u003c')
}

// Canonical, hreflang e Open Graph pedem endereços absolutos. Com a URL do próprio ambiente, o staging e as
// instâncias das parceiras não se anunciam como a produção.
const BASE = urlDoAmbiente()
const ENDERECOS = enderecosDaPagina(BASE)
const ENDERECOS_DA_DOCUMENTACAO = enderecosDaDocumentacao(BASE)
// O og:locale pede idioma_PAÍS: o país é o da bandeira de cada idioma no seletor.
const OG_LOCALE = { 'pt-BR': 'pt_BR', en: 'en_GB', es: 'es_PE' }

function headValues (language) {
  return {
    'head.canonical': escapeHtml(ENDERECOS[language]),
    'head.url.pt-BR': escapeHtml(ENDERECOS['pt-BR']),
    'head.url.en': escapeHtml(ENDERECOS.en),
    'head.url.es': escapeHtml(ENDERECOS.es),
    'head.og_locale': OG_LOCALE[language],
    'head.image': escapeHtml(`${BASE}/lab/assets/img/serverest-og.png`)
  }
}

// O idioma da página sai marcado do servidor: o botão do menu de idiomas mostra a bandeira e a sigla dele, e o
// link dele na lista leva aria-current. Os valores são fixos, nunca vêm de fora.
const IDIOMAS_DA_BARRA = {
  'pt-BR': { flag: 'flag_brazil.svg', code: 'PT', name: 'lab.lang.pt_br' },
  en: { flag: 'flag_uk.svg', code: 'EN', name: 'lab.lang.en' },
  es: { flag: 'flag_peru.svg', code: 'ES', name: 'lab.lang.es' }
}

function flagValues (language, translations) {
  const atual = IDIOMAS_DA_BARRA[language]
  return Object.keys(IDIOMAS_DA_BARRA).reduce((output, code) => ({
    ...output,
    [`flag.${code}.current`]: code === language ? ' aria-current="true"' : ''
  }), { 'lang.flag': atual.flag, 'lang.code': atual.code, 'lang.name': escapeHtml(translations[atual.name]) })
}

// As duas páginas do ServeRest local como abas da barra, a atual colada na faixa roxa. A página de status reaproveita.
function abasDasPaginas (language, values, atual) {
  const aba = (pagina, href, texto, extra = '', depois = '') => `<a class="page-tab" href="${href}?lang=${language}"${pagina === atual ? ' aria-current="page"' : ''}>${extra}${texto}${depois}</a>`
  return `<nav class="page-tabs" id="status-link" aria-label="${values['lab.topbar.pages']}">` +
    aba('api', '/', values['lab.page.heading']) +
    aba('status', '/status', values['lab.topbar.status'], '<span class="vivo" aria-hidden="true"></span>', '<span class="sr-only vivo-texto"></span>') +
    '</nav>'
}

// A página de status só existe quando o ServeRest roda na máquina de quem estuda: só lá a barra leva a ela.
function linkDoStatus (language, values) {
  if (!aplicacaoExecutandoLocalmente()) return ''
  return abasDasPaginas(language, values, 'api')
}

// Os textos do painel "Teste de carga" marcam comando e endereço entre crases, como as descrições do OpenAPI.
function comCodigo (texto) {
  return texto.replace(/`([^`]+)`/g, '<code>$1</code>')
}

// O painel "Teste de carga" e o aviso do 429 no Resultado dependem de onde o ServeRest roda, decidido aqui como o
// link do status: no ServeRest online eles convidam a rodar na máquina (lá /status não existe e o endereço vai
// só como texto); rodando nela, levam à página de status.
function valoresDaCarga (language, values) {
  const local = aplicacaoExecutandoLocalmente()
  const linkDoStatus = (texto, classe = '') => `<a${classe} href="/status?lang=${language}" target="_blank" rel="noopener">${texto}<span aria-hidden="true"> ↗</span><span class="sr-only"> ${values['lab.link.new_tab']}</span></a>`
  if (local) {
    return {
      'load.notice': `<b>${values['lab.load.local_strong']}</b> ${values['lab.load.local_text']}`,
      'load.status_where': `<p>${linkDoStatus(values['lab.load.status_open'])}</p>`,
      'load.hit': `<span>${values['lab.load.hit_local_text']}</span>${linkDoStatus(values['lab.load.hit_local_action'], ' class="btn btn-primary"')}`
    }
  }
  return {
    'load.notice': `<b>${values['lab.load.online_strong']}</b> ${values['lab.load.online_text']}`,
    'load.status_where': `<p>${values['lab.load.status_where']}</p>`,
    'load.hit': `<span><b>${values['lab.load.hit_online_strong']}</b> ${values['lab.load.hit_online_text']}</span><button class="btn btn-primary" type="button" id="carga-hit-open" aria-haspopup="dialog" aria-controls="carga-dlg" data-mensagem="${escapeHtml(LOAD_TEST_DETECTED)}">${values['lab.load.hit_online_action']}</button>`
  }
}

function pageValues (language, translations) {
  const values = Object.keys(translations)
    .filter(key => key.startsWith('lab.'))
    .reduce((output, key) => ({ ...output, [key]: /^lab\.load\./.test(key) ? comCodigo(escapeHtml(translations[key])) : escapeHtml(translations[key]) }), {})
  return { ...values, ...valoresDaCarga(language, values), ...flagValues(language, translations), ...headValues(language), ...inlineScripts, 'topbar.status': linkDoStatus(language, values), lang: language, texts: textsJson(translations) }
}

const valuesByLanguage = {
  'pt-BR': pageValues('pt-BR', ptBr),
  en: pageValues('en', en),
  es: pageValues('es', es)
}

// notice: { version, url } ou nada. Os dois atributos ficam vazios sem aviso; com aviso, a url
// nunca é vazia, e a versão vazia quer dizer aviso sem número de versão.
function renderLabPage (language, pageVersion, notice) {
  const aviso = notice || { version: '', url: '' }
  const valores = valuesByLanguage[language]
  return renderTemplate(template, {
    ...valores,
    version: escapeHtml(pageVersion),
    // "versão 3.4.0": o nome da etiqueta da versão para o leitor de tela e o texto dela no menu do telefone.
    'topbar.version': valores['lab.topbar.version'].replace('{version}', () => escapeHtml(pageVersion)),
    noticeVersion: escapeHtml(aviso.version),
    noticeUrl: escapeHtml(aviso.url)
  })
}

// Renderiza os três idiomas ao carregar: um texto faltando derruba o servidor e os testes, não o aluno.
Object.keys(valuesByLanguage).forEach(language => renderLabPage(language, version))

const paginasProntas = new Map()

// A página só muda com o idioma e com o aviso de versão nova; a versão é a do processo. Cada combinação é
// montada na primeira visita que a pede e guardada, já com o ETag.
function paginaPronta (language, notice) {
  const aviso = notice || { version: '', url: '' }
  const chave = JSON.stringify([language, aviso.version, aviso.url])
  if (!paginasProntas.has(chave)) {
    paginasProntas.set(chave, prepararResposta(renderLabPage(language, version, notice), 'html'))
  }
  return paginasProntas.get(chave)
}

// O swagger-ui-express monta o HTML do /swagger com lang="en" e um title fixo. Aqui entram o idioma, o título, a
// descrição, o canonical e os hreflang, como no head da página inicial. Um marcador que sumir numa versão nova do
// pacote derruba o servidor ao carregar, e não sai uma página sem head.
function cabecalhoDoSwagger (html, language) {
  const valores = valuesByLanguage[language]
  if (!html.includes('<html lang="en">') || !/<title>[^<]*<\/title>/.test(html)) {
    throw new Error('HTML do Swagger sem os marcadores esperados do head')
  }
  const head = [
    `<meta name="description" content="${valores['lab.swagger.description']}">`,
    `<link rel="canonical" href="${escapeHtml(ENDERECOS_DA_DOCUMENTACAO[language])}">`,
    ...['pt-BR', 'en', 'es'].map(code => `<link rel="alternate" hreflang="${code}" href="${escapeHtml(ENDERECOS_DA_DOCUMENTACAO[code])}">`),
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(ENDERECOS_DA_DOCUMENTACAO['pt-BR'])}">`
  ].map(linha => `\n  ${linha}`).join('')
  return html
    .replace('<html lang="en">', () => `<html lang="${language}">`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${valores['lab.swagger.title']}</title>${head}`)
}

// Os valores da barra do topo para outra página que a reaproveita (a de status): textos, bandeiras, o script das
// preferências e a versão.
function valoresDaBarra (language, pageVersion) {
  const valores = valuesByLanguage[language]
  return {
    ...valores,
    version: escapeHtml(pageVersion),
    'topbar.version': valores['lab.topbar.version'].replace('{version}', () => escapeHtml(pageVersion))
  }
}

module.exports = {
  BARRA_DO_STATUS,
  LAB_ASSETS_DIR,
  abasDasPaginas,
  cabecalhoDoSwagger,
  valoresDaBarra,
  paginaPronta,
  renderLabPage,
  renderTemplate
}
