const { expect } = require('chai')
const express = require('express')
const supertest = require('supertest')

const { coletor } = require('../../../src/status')
const { criarColetor, FAIXAS_MS, JANELAS, PONTOS, ehRotaDaPagina } = require('../../../src/status/coletor')
const { criarLimite, lerOpcao, mensagem } = require('../../../src/status/limite')
const ptBr = require('../../../src/swagger/translations/pt-BR')
const en = require('../../../src/swagger/translations/en')
const { version } = require('../../../package.json')

const ultimoPonto = dados => dados.pontos[dados.pontos.length - 1]
// No staging e na produção a página não existe: lá os testes conferem a ausência dela.
const remoto = ['e2e-staging', 'e2e-production'].includes(process.env.TEST_TYPE)
const soLocal = remoto ? () => {} : describe

// Um app só com o coletor e rotas que respondem o que o teste pede, para cada faixa de status e cada tempo. O relógio
// anda 1 s por amostra, então as taxas por segundo saem iguais às contagens.
function appDeTeste (opcoes = {}) {
  let instante = 0
  const relogio = () => (instante += 1000)
  const meu = criarColetor({ versao: '0.0.0', contarRegistros: () => ({ usuarios: 3, produtos: 2, carrinhos: 1 }), relogio, ...opcoes })
  const app = express()
  app.use(meu.middleware)
  app.get('/status/dados', (req, res) => res.json(meu.dados(1)))
  app.get('/codigo/:codigo', (req, res) => res.status(Number(req.params.codigo)).send('x'))
  // O teto de 1 s impede que um valor da URL segure um timer por tempo indefinido.
  app.get('/espera/:ms', (req, res) => {
    const ms = Number(req.params.ms)
    if (!(ms >= 0 && ms <= 1000)) return res.sendStatus(400)
    setTimeout(() => res.send('ok'), ms)
  })
  app.get('/sem-resposta', (req, res) => { req.socket.destroy() })
  return { meu, http: supertest(app) }
}

soLocal('/status GET (página de status)', () => {
  it('retorna a página em pt-BR por padrão, sem cache, com os textos e os assets da versão', async () => {
    const res = await request.get('/status').expect(200)
    expect(res.headers['content-type']).to.match(/text\/html/)
    expect(res.headers['cache-control']).to.equal('no-cache, max-age=0')
    expect(res.text).to.include('<html lang="pt-BR" ')
    expect(res.text).to.include(`<h1>${ptBr['status.title']}</h1>`)
    expect(res.text).to.include(`/status/assets/status.js?v=${version}`)
    expect(res.text).to.match(/data-lang="pt-BR" aria-current="true"/)
    const textos = JSON.parse(/<script type="application\/json" id="textos">([\s\S]*?)<\/script>/.exec(res.text)[1])
    expect(textos['status.live_60']).to.equal(ptBr['status.live_60'])
    expect(Object.keys(textos).every(chave => chave.startsWith('status.') || chave.startsWith('lab.topbar.'))).to.equal(true)
    expect(textos['lab.topbar.status_ok']).to.equal(ptBr['lab.topbar.status_ok'])
  })

  it('retorna a página no idioma pedido e volta ao pt-BR com idioma desconhecido', async () => {
    const emIngles = await request.get('/status?lang=en').expect(200)
    expect(emIngles.text).to.include('<html lang="en" ')
    expect(emIngles.text).to.include(`<h1>${en['status.title']}</h1>`)
    expect(emIngles.text).to.match(/data-lang="en" aria-current="true"/)
    const desconhecido = await request.get('/status?lang=xx').expect(200)
    expect(desconhecido.text).to.include('<html lang="pt-BR" ')
  })

  it('usa a barra do topo da página inicial, com a aba do status marcada e sem o "Como usar" nem a linha de opinião', async () => {
    const { text } = await request.get('/status?lang=en').expect(200)
    const barra = /<header class="topbar">([\s\S]*?)<\/header>/.exec(text)[1]
    expect(barra).to.include(`<a class="page-tab" href="/?lang=en">${en['lab.page.heading']}</a>`)
    expect(barra).to.include('<a class="page-tab" href="/status?lang=en" aria-current="page">')
    expect(barra).to.include('id="lang-menu"')
    expect(barra).to.include('id="more-menu"')
    expect(barra).to.not.include('guide-open')
    expect(barra).to.not.include('feedback-band')
    expect(barra).to.not.include('só na página inicial')
    expect(text).to.include(`/lab/assets/barra.js?v=${version}`)
    expect(text).to.include(`/lab/assets/base.css?v=${version}`)
  })

  it('serve o JS e o CSS da página', async () => {
    await request.get('/status/assets/status.js').expect(200).expect('content-type', /javascript/)
    await request.get('/status/assets/status.css').expect(200).expect('content-type', /text\/css/)
  })
})

// Os dois testes comparam com o processo do próprio teste (versão do Node e o coletor que ele amostra). No e2e o
// servidor roda em outro container, com outro Node e outro coletor, então ficam fora dele.
soLocal('/status/dados GET', () => {
  it('retorna a janela de 1 s com os dados do servidor quando a janela pedida não existe - @skipE2E', async () => {
    coletor.amostrar()
    const res = await request.get('/status/dados?janela=7').expect(200)
    expect(res.headers['cache-control']).to.equal('no-store')
    expect(res.body.janela).to.equal(1)
    expect(res.body.pontos.length).to.be.within(1, PONTOS)
    expect(res.body.servidor).to.include({ versao: version, node: process.version, limiteDeRequisicoes: null })
    expect(res.body.servidor.cpus).to.be.above(0)
    expect(res.body.servidor.memoriaTotal).to.be.above(0)
    expect(res.body.servidor.noAr).to.be.at.least(0)
  })

  it('conta as requisições da API e deixa de fora as da própria página - @skipE2E', async () => {
    // O timer de 1 s do app pode amostrar entre as requisições e a amostra abaixo, que sairia vazia e com
    // duração zero. Parado, só as duas amostras do teste delimitam o intervalo.
    coletor.parar()
    try {
      coletor.amostrar()
      await request.get('/usuarios').expect(200)
      await request.get('/rota-que-nao-existe').expect(405)
      await request.get('/index.html').expect(301)
      await request.get('/status/dados').expect(200)
      await request.get('/status').expect(200)
      coletor.amostrar()
      const ponto = ultimoPonto((await request.get('/status/dados').expect(200)).body)
      // As duas amostras ficam a milissegundos uma da outra: as taxas saem altas, mas na proporção das requisições.
      expect(ponto.duracao).to.be.above(0)
      expect(ponto.s5xx).to.equal(0)
      for (const faixa of ['s2xx', 's3xx', 's4xx']) expect(ponto[faixa] * 3, faixa).to.be.closeTo(ponto.rps, 0.05)
      expect(ponto.bytes).to.be.above(0)
      expect(ponto.usuarios).to.be.a('number')
      expect(ponto.produtos).to.be.a('number')
      expect(ponto.carrinhos).to.be.a('number')
      for (const campo of ['cpu', 'elu', 'atrasoMedio', 'atrasoMaximo', 'rss', 'heap', 'gcMs', 'gcPausas', 'load1', 'load5', 'load15']) {
        expect(ponto[campo], campo).to.be.a('number').and.at.least(0)
      }
    } finally {
      coletor.iniciar()
    }
  })
})

soLocal('/status/limite PUT (limite de requisições local)', () => {
  // O limite vale para o servidor inteiro: cada teste desliga ao terminar, para não barrar as outras suítes.
  afterEach(async () => {
    await request.put('/status/limite').send({ ligado: false }).expect(200)
  })

  it('liga o limite, devolve o que está em vigor e mostra o mesmo em /status/dados', async () => {
    const res = await request.put('/status/limite').send({ ligado: true, requisicoes: 300, segundos: 30 }).expect(200)
    expect(res.headers['cache-control']).to.equal('no-store')
    expect(res.body).to.deep.equal({ limiteDeRequisicoes: { requisicoes: 300, segundos: 30 } })
    const dados = await request.get('/status/dados').expect(200)
    expect(dados.body.servidor.limiteDeRequisicoes).to.deep.equal({ requisicoes: 300, segundos: 30 })
  })

  it('responde 429 com Retry-After e a mensagem local a quem passa do limite, sem contar as consultas da página', async () => {
    await request.put('/status/limite').send({ ligado: true, requisicoes: 2, segundos: 60 }).expect(200)
    for (let i = 0; i < 3; i++) await request.get('/status/dados').expect(200)
    await request.get('/usuarios').expect(200)
    await request.get('/usuarios').expect(200)
    const barrada = await request.get('/usuarios').expect(429)
    expect(Number(barrada.headers['retry-after'])).to.be.within(1, 60)
    expect(barrada.body.message).to.match(/^Este IP passou de 2 requisições em 60 segundos, o limite de requisições ligado neste ServeRest\. Aguarde o tempo indicado no header Retry-After e tente de novo\. Para mudar ou desligar o limite, acesse http:\/\/[^/]+\/status\.$/)
  })

  it('desligar libera na hora, e religar recomeça a janela com o limite novo', async () => {
    await request.put('/status/limite').send({ ligado: true, requisicoes: 1, segundos: 60 }).expect(200)
    await request.get('/usuarios').expect(200)
    await request.get('/usuarios').expect(429)
    const desligado = await request.put('/status/limite').send({ ligado: false }).expect(200)
    expect(desligado.body).to.deep.equal({ limiteDeRequisicoes: null })
    await request.get('/usuarios').expect(200)
    await request.put('/status/limite').send({ ligado: true, requisicoes: 1, segundos: 60 }).expect(200)
    await request.get('/usuarios').expect(200)
    await request.get('/usuarios').expect(429)
  })

  it('recusa com 400 o corpo que não é um limite válido e mantém o que está em vigor', async () => {
    await request.put('/status/limite').send({ ligado: true, requisicoes: 300, segundos: 30 }).expect(200)
    const invalidos = [
      {},
      { ligado: true },
      { ligado: 'true', requisicoes: 300, segundos: 30 },
      { ligado: true, requisicoes: '300', segundos: 30 },
      { ligado: true, requisicoes: 0, segundos: 30 },
      { ligado: true, requisicoes: 1.5, segundos: 30 },
      { ligado: true, requisicoes: 1000001, segundos: 30 },
      { ligado: true, requisicoes: 300, segundos: 86401 }
    ]
    for (const corpo of invalidos) {
      const res = await request.put('/status/limite').send(corpo).expect(400)
      expect(res.body.message).to.equal('Envie {"ligado": false} para desligar ou {"ligado": true, "requisicoes": N, "segundos": S} para ligar, com N inteiro de 1 a 1000000 e S inteiro de 1 a 86400.')
    }
    const dados = await request.get('/status/dados').expect(200)
    expect(dados.body.servidor.limiteDeRequisicoes).to.deep.equal({ requisicoes: 300, segundos: 30 })
  })
})

describe('limite de requisições local', () => {
  it('lê a opção --ratelimit no formato requisições/segundos', () => {
    expect(lerOpcao('300/30')).to.deep.equal({ requisicoes: 300, segundos: 30 })
    expect(lerOpcao(' 1/86400 ')).to.deep.equal({ requisicoes: 1, segundos: 86400 })
    expect(lerOpcao('1000000/1')).to.deep.equal({ requisicoes: 1000000, segundos: 1 })
    for (const texto of ['', '300', '300/', '/30', '0/30', '300/0', '-1/30', '1.5/2', '300/30/1', 'abc', '1000001/1', '1/86401']) {
      expect(lerOpcao(texto), texto).to.equal(null)
    }
  })

  it('escreve a mensagem do 429 no singular quando o limite é de 1', () => {
    expect(mensagem({ requisicoes: 1, segundos: 1 }, 'http://localhost:3000')).to.match(/^Este IP passou de 1 requisição em 1 segundo, /)
  })

  it('não aceita um limite inválido nem guarda a referência do objeto recebido', () => {
    const limite = criarLimite()
    expect(limite.obter()).to.equal(null)
    expect(() => limite.definir({ requisicoes: 0, segundos: 30 })).to.throw(TypeError)
    const original = { requisicoes: 5, segundos: 10 }
    limite.definir(original)
    original.requisicoes = 1
    expect(limite.obter()).to.deep.equal({ requisicoes: 5, segundos: 10 })
  })
})

describe('coletor da página de status', () => {
  it('separa as respostas por faixa de status, inclusive 5xx, e soma os bytes', async () => {
    const { meu, http } = appDeTeste()
    meu.amostrar()
    await http.get('/codigo/204')
    await http.get('/codigo/302')
    await http.get('/codigo/404')
    await http.get('/codigo/500')
    await http.get('/codigo/503')
    meu.amostrar()
    const ponto = ultimoPonto(meu.dados(1))
    expect(ponto).to.include({ rps: 5, s2xx: 1, s3xx: 1, s4xx: 1, s5xx: 2, usuarios: 3, produtos: 2, carrinhos: 1 })
    expect(ponto.bytes).to.equal(4) // 'x' em 302, 404, 500 e 503; o 204 sai sem corpo
    expect(ponto.duracao).to.equal(1)
  })

  it('conta a resposta a um HEAD sem somar os bytes do corpo que ela não envia', async () => {
    const { meu, http } = appDeTeste()
    meu.amostrar()
    await http.head('/codigo/200').expect(200)
    meu.amostrar()
    expect(ultimoPonto(meu.dados(1))).to.include({ rps: 1, s2xx: 1, bytes: 0 })
  })

  it('tira da contagem em andamento a requisição cuja conexão cai antes da resposta, sem contá-la como resposta', async () => {
    const { meu, http } = appDeTeste()
    meu.amostrar()
    await http.get('/sem-resposta').catch(() => null)
    await new Promise(resolve => setImmediate(resolve))
    meu.amostrar()
    expect(ultimoPonto(meu.dados(1))).to.include({ rps: 0, s2xx: 0 })
    meu.amostrar()
    expect(ultimoPonto(meu.dados(1)).emAndamento).to.equal(0)
  })

  it('calcula p50, p95, p99, média e máximo pelo histograma de faixas fixas', async () => {
    const { meu, http } = appDeTeste()
    meu.amostrar()
    await Promise.all([...Array(19)].map(() => http.get('/espera/0')))
    await http.get('/espera/80') // o timer pode disparar um pouco antes do tempo pedido; 80 ms deixa folga acima de 60
    meu.amostrar()
    const ponto = ultimoPonto(meu.dados(1))
    expect(ponto.p50).to.be.at.most(FAIXAS_MS[FAIXAS_MS.indexOf(20)])
    expect(ponto.p95).to.be.below(60)
    expect(ponto.p99).to.be.at.least(60)
    expect(ponto.p99).to.be.at.most(ponto.max)
    expect(ponto.max).to.be.at.least(60)
    expect(ponto.tempoMedio).to.be.above(0)
  })

  it('mede as requisições em andamento como média do segundo', async () => {
    const { meu, http } = appDeTeste()
    meu.amostrar()
    await Promise.all([http.get('/espera/200'), http.get('/espera/200')])
    meu.amostrar()
    // Duas requisições de cerca de 200 ms num segundo: em média, 0,4 em andamento.
    expect(ultimoPonto(meu.dados(1)).emAndamento).to.be.within(0.35, 0.7)
  })

  it('zera o tráfego sem requisições e guarda só os últimos 60 pontos', () => {
    const { meu } = appDeTeste()
    for (let i = 0; i < PONTOS + 5; i++) meu.amostrar()
    const dados = meu.dados(1)
    expect(dados.pontos).to.have.length(PONTOS)
    expect(ultimoPonto(dados)).to.include({ rps: 0, p50: 0, p95: 0, p99: 0, max: 0, tempoMedio: 0 })
  })

  it('junta os segundos de cada janela: soma o tráfego, faz a média do processo e mantém o máximo', async () => {
    const { meu, http } = appDeTeste()
    for (let segundo = 0; segundo < 5; segundo++) {
      await http.get(segundo === 4 ? '/codigo/500' : '/codigo/200')
      meu.amostrar()
    }
    const dados = meu.dados(5)
    expect(dados.janela).to.equal(5)
    expect(dados.pontos).to.have.length(1)
    const ponto = ultimoPonto(dados)
    expect(ponto).to.include({ duracao: 5, rps: 1, s2xx: 0.8, s5xx: 0.2 })
    expect(ponto.atrasoMaximo).to.be.at.least(ponto.atrasoMedio)
    for (const janela of JANELAS) expect(meu.dados(janela).janela).to.equal(janela)
    expect(meu.dados(15).pontos).to.have.length(0)
  })

  it('mede o event loop e o garbage collection enquanto ligado, sem deixar timer com ref', async () => {
    const { meu, http } = appDeTeste({ limiteDeRequisicoes: () => ({ requisicoes: 50, segundos: 10 }) })
    const timersAntes = process.getActiveResourcesInfo().filter(recurso => recurso === 'Timeout').length
    meu.iniciar()
    meu.iniciar()
    expect(process.getActiveResourcesInfo().filter(recurso => recurso === 'Timeout').length).to.equal(timersAntes)
    await http.get('/espera/30')
    const lixo = []
    for (let i = 0; i < 2e5; i++) lixo.push({ i })
    await new Promise(resolve => setTimeout(resolve, 1100))
    meu.parar()
    expect(meu.dados(1).pontos.length).to.be.at.least(1)
    expect(meu.dados(1).servidor.limiteDeRequisicoes).to.deep.equal({ requisicoes: 50, segundos: 10 })
    expect(lixo).to.have.length(2e5)
  })

  it('reconhece as rotas da própria página', () => {
    expect(ehRotaDaPagina('/status')).to.equal(true)
    expect(ehRotaDaPagina('/status/dados')).to.equal(true)
    expect(ehRotaDaPagina('/status/assets/status.js')).to.equal(true)
    expect(ehRotaDaPagina('/Status/dados')).to.equal(true)
    expect(ehRotaDaPagina('/statuses')).to.equal(false)
    expect(ehRotaDaPagina('/usuarios')).to.equal(false)
  })
})

if (remoto) {
  describe('/status no ambiente publicado', () => {
    it('não existe: a página, os dados e o link na barra só aparecem quando o ServeRest roda localmente', async () => {
      await request.get('/status').expect(405)
      await request.get('/status/dados').expect(405)
      expect((await request.get('/').expect(200)).text).to.not.include('status-link')
    })
  })
}

describe('link da página de status na página inicial', () => {
  const caminhoDoLab = require.resolve('../../../src/lab')

  if (!remoto) {
    it('aparece na barra quando o ServeRest roda localmente', async () => {
      const res = await request.get('/?lang=en').expect(200)
      expect(res.text).to.include(`<nav class="page-tabs" id="status-link" aria-label="${en['lab.topbar.pages']}"><a class="page-tab" href="/?lang=en" aria-current="page">${en['lab.page.heading']}</a><a class="page-tab" href="/status?lang=en"><span class="vivo" aria-hidden="true"></span>${en['lab.topbar.status']}<span class="sr-only vivo-texto"></span></a></nav>`)
    })
  }

  it('não aparece no serverest.dev, onde a página de status não existe', () => {
    const ambienteOriginal = process.env.ENVIRONMENT
    const labOriginal = require.cache[caminhoDoLab]
    process.env.ENVIRONMENT = 'serverest.dev'
    delete require.cache[caminhoDoLab]
    try {
      const { renderLabPage } = require(caminhoDoLab)
      expect(renderLabPage('pt-BR', '0.0.0')).to.not.include('status-link')
    } finally {
      if (ambienteOriginal === undefined) delete process.env.ENVIRONMENT
      else process.env.ENVIRONMENT = ambienteOriginal
      require.cache[caminhoDoLab] = labOriginal
    }
  })
})
