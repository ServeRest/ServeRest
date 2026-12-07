'use strict'

const os = require('os')
const { monitorEventLoopDelay, performance, PerformanceObserver } = require('perf_hooks')

const PONTOS = 60
const JANELAS = [1, 5, 15, 60]
const RESOLUCAO_DO_EVENT_LOOP_MS = 10
const MB = 1024 * 1024

// Limite superior de cada faixa do histograma de tempo de resposta, em ms. De 10 ms a 1 s cada faixa é no máximo
// 25% mais larga que a anterior; acima, até 50%. O percentil sai com erro de no máximo uma faixa. O histograma tem
// tamanho fixo: sob qualquer carga cada segundo guarda as mesmas contagens, nunca a lista de tempos.
const FAIXAS_MS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 140, 160,
  180, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000,
  7500, 10000, Infinity
]

function trafegoVazio () {
  return { requisicoes: 0, s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0, bytes: 0, somaMs: 0, maxMs: 0, faixas: new Array(FAIXAS_MS.length).fill(0) }
}

function somarTrafego (destino, origem) {
  for (const campo of ['requisicoes', 's2xx', 's3xx', 's4xx', 's5xx', 'bytes', 'somaMs']) destino[campo] += origem[campo]
  destino.maxMs = Math.max(destino.maxMs, origem.maxMs)
  origem.faixas.forEach((contagem, i) => { destino.faixas[i] += contagem })
}

// O percentil sai como o limite superior da faixa onde ele cai, sem passar do maior tempo medido.
function percentil (trafego, p) {
  if (trafego.requisicoes === 0) return 0
  const alvo = Math.ceil(trafego.requisicoes * p / 100)
  let acumulado = 0
  for (let i = 0; i < FAIXAS_MS.length; i++) {
    acumulado += trafego.faixas[i]
    if (acumulado >= alvo) return Math.min(FAIXAS_MS[i], trafego.maxMs)
  }
}

const arredondar = valor => Math.round(valor * 100) / 100

// Sem distinguir maiúsculas, como as rotas do Express: /Status/dados chega à mesma rota.
function ehRotaDaPagina (caminho) {
  const minusculo = caminho.toLowerCase()
  return minusculo === '/status' || minusculo.startsWith('/status/')
}

// relogio marca o início e o fim de cada amostra; os testes trocam por um relógio que anda 1 s por amostra.
function criarColetor ({ contarRegistros, versao, limiteDeRequisicoes = () => null, relogio = () => performance.now() }) {
  let emAndamento = 0
  // Área sob a curva de requisições em andamento: dividida pelo tempo, dá a média do segundo. Uma leitura
  // instantânea cairia sempre no momento em que o timer consegue rodar, quando o servidor está menos ocupado.
  let areaEmAndamento = 0
  let ultimaMudanca = performance.now()
  let trafego = trafegoVazio()
  const historico = new Map(JANELAS.map(janela => [janela, []]))
  const pendentes = new Map(JANELAS.map(janela => [janela, []]))

  const atrasoDoEventLoop = monitorEventLoopDelay({ resolution: RESOLUCAO_DO_EVENT_LOOP_MS })
  const gc = { pausas: 0, ms: 0 }
  const observadorDeGc = new PerformanceObserver(lista => {
    for (const entrada of lista.getEntries()) {
      gc.pausas++
      gc.ms += entrada.duration
    }
  })
  let cpuAnterior = process.cpuUsage()
  let eluAnterior = performance.eventLoopUtilization()
  let instanteAnterior = relogio()
  let amostrador = null

  function acumularEmAndamento (agora) {
    areaEmAndamento += emAndamento * (agora - ultimaMudanca)
    ultimaMudanca = agora
  }

  function middleware (req, res, next) {
    if (ehRotaDaPagina(req.path)) return next()
    acumularEmAndamento(performance.now())
    emAndamento++
    const inicio = performance.now()
    let saiu = false
    // A conexão que cai antes da resposta só deixa de estar em andamento: sem resposta, não há status nem tempo.
    const sair = () => {
      if (saiu) return
      saiu = true
      acumularEmAndamento(performance.now())
      emAndamento--
    }
    // O finish vem sempre antes do close; o close depois dele não conta de novo.
    res.on('finish', () => {
      sair()
      const ms = performance.now() - inicio
      trafego.requisicoes++
      trafego[`s${Math.floor(res.statusCode / 100)}xx`]++
      // A resposta a um HEAD leva o Content-Length do GET, mas não envia o corpo.
      if (req.method !== 'HEAD') trafego.bytes += Number(res.getHeader('content-length')) || 0
      trafego.somaMs += ms
      trafego.maxMs = Math.max(trafego.maxMs, ms)
      trafego.faixas[FAIXAS_MS.findIndex(limite => ms <= limite)]++
    })
    res.on('close', sair)
    next()
  }

  function pontoDoSegundo () {
    acumularEmAndamento(performance.now())
    // Sob carga o timer atrasa e a amostra passa de 1 s; as taxas são divididas pela duração real.
    const fim = relogio()
    const decorridoMs = fim - instanteAnterior
    const cpu = process.cpuUsage(cpuAnterior)
    const elu = performance.eventLoopUtilization(eluAnterior)
    const memoria = process.memoryUsage()
    const [load1, load5, load15] = os.loadavg()
    const atrasoMedio = atrasoDoEventLoop.count ? atrasoDoEventLoop.mean / 1e6 : RESOLUCAO_DO_EVENT_LOOP_MS
    const atrasoMaximo = atrasoDoEventLoop.count ? atrasoDoEventLoop.max / 1e6 : RESOLUCAO_DO_EVENT_LOOP_MS
    const ponto = {
      t: Date.now(),
      segundos: decorridoMs / 1000,
      trafego,
      emAndamento: areaEmAndamento / decorridoMs,
      cpu: (cpu.user + cpu.system) / 1000 / decorridoMs * 100,
      elu: elu.utilization * 100,
      // O histograma mede o intervalo inteiro do timer interno; só o que passa da resolução é atraso.
      atrasoMedio: Math.max(0, atrasoMedio - RESOLUCAO_DO_EVENT_LOOP_MS),
      atrasoMaximo: Math.max(0, atrasoMaximo - RESOLUCAO_DO_EVENT_LOOP_MS),
      rss: memoria.rss / MB,
      heap: memoria.heapUsed / MB,
      gcMs: gc.ms,
      gcPausas: gc.pausas,
      ...contarRegistros(),
      load1,
      load5,
      load15
    }
    trafego = trafegoVazio()
    areaEmAndamento = 0
    gc.pausas = 0
    gc.ms = 0
    atrasoDoEventLoop.reset()
    cpuAnterior = process.cpuUsage()
    eluAnterior = performance.eventLoopUtilization()
    instanteAnterior = fim
    return ponto
  }

  // Junta os segundos de uma janela num ponto só: o tráfego soma (os percentis saem do histograma somado),
  // as medidas do processo viram média, os máximos ficam máximos e as contagens de registros ficam com o último valor.
  // GC e tráfego somam com a duração das amostras; a resposta divide um pela outra.
  function juntar (segundos) {
    const trafegoTotal = trafegoVazio()
    segundos.forEach(segundo => somarTrafego(trafegoTotal, segundo.trafego))
    const soma = campo => segundos.reduce((total, segundo) => total + segundo[campo], 0)
    const media = campo => soma(campo) / segundos.length
    const ultimo = segundos[segundos.length - 1]
    return {
      ...ultimo,
      trafego: trafegoTotal,
      emAndamento: media('emAndamento'),
      cpu: media('cpu'),
      elu: media('elu'),
      atrasoMedio: media('atrasoMedio'),
      atrasoMaximo: Math.max(...segundos.map(segundo => segundo.atrasoMaximo)),
      rss: media('rss'),
      heap: media('heap'),
      gcMs: soma('gcMs'),
      gcPausas: soma('gcPausas'),
      segundos: soma('segundos')
    }
  }

  function guardar (janela, ponto) {
    const lista = historico.get(janela)
    lista.push(ponto)
    if (lista.length > PONTOS) lista.shift()
  }

  function amostrar () {
    const ponto = pontoDoSegundo()
    guardar(1, ponto)
    for (const janela of JANELAS.slice(1)) {
      const segundos = pendentes.get(janela)
      segundos.push(ponto)
      if (segundos.length === janela) {
        guardar(janela, juntar(segundos))
        pendentes.set(janela, [])
      }
    }
  }

  function paraResposta (ponto) {
    const { trafego: tr, segundos } = ponto
    const porSegundo = valor => arredondar(valor / segundos)
    return {
      t: ponto.t,
      duracao: Math.round(segundos * 1000) / 1000, // em segundos, com precisão de milissegundo
      rps: porSegundo(tr.requisicoes),
      emAndamento: arredondar(ponto.emAndamento),
      tempoMedio: tr.requisicoes ? arredondar(tr.somaMs / tr.requisicoes) : 0,
      p50: arredondar(percentil(tr, 50)),
      p95: arredondar(percentil(tr, 95)),
      p99: arredondar(percentil(tr, 99)),
      max: arredondar(tr.maxMs),
      s2xx: porSegundo(tr.s2xx),
      s3xx: porSegundo(tr.s3xx),
      s4xx: porSegundo(tr.s4xx),
      s5xx: porSegundo(tr.s5xx),
      bytes: porSegundo(tr.bytes),
      cpu: arredondar(ponto.cpu),
      elu: arredondar(ponto.elu),
      atrasoMedio: arredondar(ponto.atrasoMedio),
      atrasoMaximo: arredondar(ponto.atrasoMaximo),
      rss: arredondar(ponto.rss),
      heap: arredondar(ponto.heap),
      gcMs: porSegundo(ponto.gcMs),
      gcPausas: porSegundo(ponto.gcPausas),
      usuarios: ponto.usuarios,
      produtos: ponto.produtos,
      carrinhos: ponto.carrinhos,
      load1: arredondar(ponto.load1),
      load5: arredondar(ponto.load5),
      load15: arredondar(ponto.load15)
    }
  }

  function dados (janelaPedida) {
    const janela = JANELAS.includes(janelaPedida) ? janelaPedida : 1
    return {
      janela,
      pontos: historico.get(janela).map(paraResposta),
      servidor: {
        versao,
        node: process.version,
        cpus: os.availableParallelism(),
        memoriaTotal: Math.round(os.totalmem() / MB),
        noAr: Math.round(process.uptime()),
        limiteDeRequisicoes: limiteDeRequisicoes()
      }
    }
  }

  // O timer sem ref não segura o processo: o npx serverest encerra no Ctrl+C e o mocha, ao fim da suíte.
  function iniciar () {
    if (amostrador) return
    atrasoDoEventLoop.enable()
    observadorDeGc.observe({ entryTypes: ['gc'] })
    amostrador = setInterval(amostrar, 1000)
    amostrador.unref()
  }

  function parar () {
    clearInterval(amostrador)
    amostrador = null
    atrasoDoEventLoop.disable()
    observadorDeGc.disconnect()
  }

  return { middleware, amostrar, dados, iniciar, parar }
}

module.exports = { criarColetor, FAIXAS_MS, JANELAS, PONTOS, ehRotaDaPagina }
