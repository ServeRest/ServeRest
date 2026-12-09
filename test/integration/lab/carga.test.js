const { expect } = require('chai')

const ptBr = require('../../../src/swagger/translations/pt-BR')
const en = require('../../../src/swagger/translations/en')
const { LOAD_TEST_DETECTED } = require('../../../src/utils/constants')

const remoto = ['e2e-staging', 'e2e-production'].includes(process.env.TEST_TYPE)
const caminhoDoLab = require.resolve('../../../src/lab')

// A página do serverest.dev é montada aqui com ENVIRONMENT trocado e o módulo recarregado, como no teste do link
// do status: o painel e o aviso do 429 dependem de onde o ServeRest roda, decidido quando a página é montada.
function paginaOnline (language) {
  const ambienteOriginal = process.env.ENVIRONMENT
  const labOriginal = require.cache[caminhoDoLab]
  process.env.ENVIRONMENT = 'serverest.dev'
  delete require.cache[caminhoDoLab]
  try {
    return require(caminhoDoLab).renderLabPage(language, '0.0.0')
  } finally {
    if (ambienteOriginal === undefined) delete process.env.ENVIRONMENT
    else process.env.ENVIRONMENT = ambienteOriginal
    require.cache[caminhoDoLab] = labOriginal
  }
}

describe('Painel "Teste de carga" da página inicial', () => {
  it('a barra tem o botão que abre o painel, no idioma da página', async () => {
    const { text } = await request.get('/').query({ lang: 'en' }).expect(200)
    expect(text).to.include('id="carga-open" aria-haspopup="dialog" aria-controls="carga-dlg"')
    expect(text).to.include(`<span class="carga-label">${en['lab.load.open']}</span>`)
    expect(text).to.include('<dialog class="carga-dlg" id="carga-dlg" aria-labelledby="carga-title">')
  })

  it('mostra comando e endereço entre crases como código, sem crase solta', async () => {
    const { text } = await request.get('/').query({ lang: 'en' }).expect(200)
    expect(text).to.include('Save it as <code>load.js</code> and run <code>k6 run load.js</code>.')
    const painel = text.slice(text.indexOf('<dialog class="carga-dlg"'), text.indexOf('</dialog>', text.indexOf('<dialog class="carga-dlg"')))
    expect(painel).to.not.include('`')
  })

  it('no serverest.dev convida a rodar na máquina e não leva a uma página de status que lá não existe', () => {
    const pagina = paginaOnline('pt-BR')
    expect(pagina).to.include(`<p class="carga-notice" id="carga-notice"><b>${ptBr['lab.load.online_strong']}</b>`)
    expect(pagina).to.include('<code>http://localhost:3000/status</code>')
    expect(pagina).to.not.include('href="/status?')
    expect(pagina).to.include('id="carga-hit-open" aria-haspopup="dialog" aria-controls="carga-dlg"')
    // O aviso do 429 só vale para o limite por IP: o botão leva a mensagem dele para a página comparar.
    expect(pagina).to.include(`data-mensagem="${LOAD_TEST_DETECTED}"`)
  })

  if (!remoto) {
    it('rodando na máquina diz que não há limite e leva à página de status', async () => {
      const { text } = await request.get('/').query({ lang: 'pt-BR' }).expect(200)
      expect(text).to.include(`<p class="carga-notice" id="carga-notice"><b>${ptBr['lab.load.local_strong']}</b>`)
      expect(text).to.include(`<a href="/status?lang=pt-BR" target="_blank" rel="noopener">${ptBr['lab.load.status_open']}`)
      expect(text).to.include(`<a class="btn btn-primary" href="/status?lang=pt-BR" target="_blank" rel="noopener">${ptBr['lab.load.hit_local_action']}`)
      expect(text).to.not.include('id="carga-hit-open"')
    })

    it('não aparece na página de status', async () => {
      const { text } = await request.get('/status').expect(200)
      expect(text).to.not.include('carga-open')
      expect(text).to.not.include('carga-dlg')
    })
  }
})
