'use strict'

// O endereço de cada idioma da página inicial. O pt-BR é a raiz e não /?lang=pt-BR: é a página que a raiz serve,
// e um lang que o servidor não conhece também cai nela, então os dois apontam para o mesmo endereço.
function enderecosDaPagina (base) {
  return { 'pt-BR': `${base}/`, en: `${base}/?lang=en`, es: `${base}/?lang=es` }
}

// O endereço de cada idioma da página do Swagger, com a mesma regra da página inicial.
function enderecosDaDocumentacao (base) {
  return { 'pt-BR': `${base}/swagger`, en: `${base}/swagger?lang=en`, es: `${base}/swagger?lang=es` }
}

// Só a produção é indexada. O staging e as instâncias das parceiras servem a mesma página com outro domínio, e
// os buscadores as tratariam como cópias da produção. Fora da produção o robots.txt libera tudo e cada resposta
// leva X-Robots-Tag: noindex: com Disallow o Googlebot nunca lê o noindex, e a URL que já entrou no índice
// fica lá.
function robotsTxt (base, indexavel) {
  if (!indexavel) return 'User-agent: *\nAllow: /\n'
  return `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`
}

function semIndexacaoForaDaProducao (indexavel) {
  return (req, res, next) => {
    if (!indexavel) res.set('X-Robots-Tag', 'noindex')
    next()
  }
}

function sitemapXml (base) {
  const enderecos = [...Object.values(enderecosDaPagina(base)), ...Object.values(enderecosDaDocumentacao(base))]
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    enderecos.map(endereco => `  <url><loc>${endereco}</loc></url>\n`).join('') +
    '</urlset>\n'
}

module.exports = {
  enderecosDaDocumentacao,
  enderecosDaPagina,
  robotsTxt,
  semIndexacaoForaDaProducao,
  sitemapXml
}
