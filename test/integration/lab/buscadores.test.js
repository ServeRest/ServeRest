const { expect } = require('chai')

const { robotsTxt, semIndexacaoForaDaProducao } = require('../../../src/lab/buscadores')
const { cabecalhoDoSwagger } = require('../../../src/lab')
const { URL_ANUNCIADA: base } = require('../utils')
const ptBr = require('../../../src/swagger/translations/pt-BR')
const en = require('../../../src/swagger/translations/en')
const es = require('../../../src/swagger/translations/es')

const producao = process.env.TEST_TYPE === 'e2e-production'

describe('/robots.txt GET', () => {
  it('responde texto puro e, fora da produção, libera tudo sem sitemap para o buscador ler o noindex', async () => {
    const res = await request.get('/robots.txt').expect(200)
    expect(res.headers['content-type']).to.equal('text/plain; charset=utf-8')
    expect(res.text).to.equal(producao
      ? `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`
      : 'User-agent: *\nAllow: /\n')
  })

  it('fora da produção libera tudo e não aponta sitemap - @skipE2E', () => {
    expect(robotsTxt('https://staging.serverest.dev', false)).to.equal('User-agent: *\nAllow: /\n')
  })

  it('na produção deixa indexar tudo e aponta o sitemap - @skipE2E', () => {
    expect(robotsTxt('https://serverest.dev', true)).to.equal('User-agent: *\nAllow: /\n\nSitemap: https://serverest.dev/sitemap.xml\n')
  })
})

describe('/sitemap.xml GET', () => {
  it('lista, com a URL do ambiente, a página inicial e o Swagger nos três idiomas', async () => {
    const res = await request.get('/sitemap.xml').buffer(true).expect(200)
    expect(res.headers['content-type']).to.equal('application/xml; charset=utf-8')
    expect(res.text).to.match(/^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">\n/)
    expect(res.text.endsWith('</urlset>\n')).to.equal(true)
    const enderecos = [...res.text.matchAll(/ {2}<url><loc>([^<]+)<\/loc><\/url>\n/g)].map(match => match[1])
    expect(enderecos).to.deep.equal([
      `${base}/`, `${base}/?lang=en`, `${base}/?lang=es`,
      `${base}/swagger`, `${base}/swagger?lang=en`, `${base}/swagger?lang=es`
    ])
    expect(res.text.match(/<url>/g)).to.have.length(enderecos.length)
  })

  it('cada endereço do sitemap responde 200', async () => {
    for (const caminho of ['/', '/?lang=en', '/?lang=es', '/swagger', '/swagger?lang=en', '/swagger?lang=es']) {
      await request.get(caminho).expect(200)
    }
  })
})

describe('/swagger GET, head para os buscadores', () => {
  const escaparHtml = texto => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const enderecos = { 'pt-BR': `${base}/swagger`, en: `${base}/swagger?lang=en`, es: `${base}/swagger?lang=es` }
  const casos = [['/swagger', 'pt-BR', ptBr], ['/swagger?lang=en', 'en', en], ['/swagger?lang=es', 'es', es], ['/swagger?lang=fr', 'pt-BR', ptBr]]

  casos.forEach(([caminho, idioma, textos]) => {
    it(`${caminho}: lang ${idioma}, título, descrição, canonical e hreflang do idioma`, async () => {
      const { text } = await request.get(caminho).expect(200)
      expect(text).to.include(`<html lang="${idioma}">`)
      expect(text.match(/<title>/g)).to.have.length(1)
      expect(text).to.include(`<title>${escaparHtml(textos['lab.swagger.title'])}</title>`)
      expect(text).to.include(`<meta name="description" content="${escaparHtml(textos['lab.swagger.description'])}">`)
      expect(text).to.include(`<link rel="canonical" href="${enderecos[idioma]}">`)
      const alternativos = [...text.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(match => [match[1], match[2]])
      expect(alternativos).to.deep.equal([
        ['pt-BR', enderecos['pt-BR']], ['en', enderecos.en], ['es', enderecos.es], ['x-default', enderecos['pt-BR']]
      ])
    })
  })

  it('um HTML do Swagger sem os marcadores do head derruba quem o monta - @skipE2E', () => {
    expect(() => cabecalhoDoSwagger('<html lang="pt"><head><title>ServeRest</title>', 'en')).to.throw('HTML do Swagger sem os marcadores esperados do head')
    expect(() => cabecalhoDoSwagger('<html lang="en"><head>', 'en')).to.throw('HTML do Swagger sem os marcadores esperados do head')
  })
})

describe('X-Robots-Tag fora da produção - @skipE2E', () => {
  const pedir = indexavel => {
    const headers = {}
    let seguiu = false
    semIndexacaoForaDaProducao(indexavel)({}, { set: (nome, valor) => { headers[nome] = valor } }, () => { seguiu = true })
    return { headers, seguiu }
  }

  it('fora da produção marca a resposta com noindex', () => {
    expect(pedir(false)).to.deep.equal({ headers: { 'X-Robots-Tag': 'noindex' }, seguiu: true })
  })

  it('na produção não mexe na resposta', () => {
    expect(pedir(true)).to.deep.equal({ headers: {}, seguiu: true })
  })
})

describe('URL desconhecida GET', () => {
  it('continua respondendo o mesmo 405 em JSON, inclusive para o que os navegadores pedem sozinhos', async () => {
    for (const caminho of ['/manifest.json', '/robots', '/sitemap', '/apple-touch-icon.png']) {
      const { body } = await request.get(caminho).expect(405)
      expect(body, caminho).to.deep.equal({
        message: `Não é possível realizar GET em ${caminho}. Acesse ${base} para ver as rotas disponíveis e como utilizá-las.`
      })
    }
  })
})
