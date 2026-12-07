/* eslint-env browser */
// Página de status: consulta GET /status/dados a cada segundo e desenha os cartões em SVG, sem biblioteca.
(() => {
  'use strict'

  const T = JSON.parse(document.getElementById('textos').textContent)
  const t = chave => T[`status.${chave}`]
  const $ = id => document.getElementById(id)
  const PONTOS = 60

  let janela = 1
  let pausado = false
  let ultimaResposta = null

  // ---------- formatação ----------
  const fmt = v => {
    if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M'
    if (v >= 1e4) return (v / 1e3).toFixed(0) + 'k'
    if (v >= 100) return String(Math.round(v))
    if (v >= 10) return v.toFixed(0)
    if (v >= 1 || v === 0) return v.toFixed(1)
    return v.toFixed(2)
  }
  const bytesPorSegundo = v => v >= 1024 * 1024 ? [(v / 1024 / 1024).toFixed(1), 'MB/s'] : [fmt(v / 1024), 'KB/s']
  const inteiro = v => Math.round(v).toLocaleString(document.documentElement.lang)
  const duracao = s => {
    const h = Math.floor(s / 3600)
    const m = Math.floor(s % 3600 / 60)
    return h ? `${h} h ${m} min` : `${m} min ${s % 60} s`
  }
  const teto = (valores, minimo) => {
    const m = Math.max(minimo, ...valores)
    const e = 10 ** Math.floor(Math.log10(m))
    return Math.ceil(m / e) * e
  }
  const media = a => a.reduce((x, y) => x + y, 0) / (a.length || 1)
  const soma = a => a.reduce((x, y) => x + y, 0)
  const maximo = a => a.length ? Math.max(...a) : 0
  const escapar = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

  // ---------- gráficos ----------
  const ALTURA = 100
  const MARGEM = 4
  const TOPO = 12
  const linhasDeGrade = (largura, y) => [0.5, 1].map(f => `<line x1="${MARGEM}" x2="${largura - MARGEM}" y1="${y(f)}" y2="${y(f)}" stroke="var(--grid)" vector-effect="non-scaling-stroke"/>`).join('')
  const rotulos = (maximoDoEixo, unidade) => [0.5, 1].map(f => `<span class="eixo" style="top:${(1 - f) * 88 + 2}%">${fmt(maximoDoEixo * f)}${unidade}</span>`).join('')

  function linhas (series, { unidade = '', minimo = 1, fixo = 0, largo = false } = {}) {
    const largura = largo ? 600 : 300
    const max = fixo || teto(series.flatMap(s => s.valores), minimo)
    const y = v => (ALTURA - MARGEM - (v / max) * (ALTURA - MARGEM - TOPO)).toFixed(1)
    const dx = (largura - MARGEM * 2) / (PONTOS - 1)
    const desenho = series.map(s => {
      if (!s.valores.length) return ''
      const inicio = PONTOS - s.valores.length
      const pts = s.valores.map((v, i) => `${(MARGEM + (i + inicio) * dx).toFixed(1)},${y(v)}`)
      const xInicial = pts[0].split(',')[0]
      const xFinal = pts[pts.length - 1].split(',')[0]
      const area = s.area ? `<polygon points="${xInicial},${ALTURA - MARGEM} ${pts.join(' ')} ${xFinal},${ALTURA - MARGEM}" fill="${s.cor}" opacity=".12"/>` : ''
      return area + `<polyline points="${pts.join(' ')}" fill="none" stroke="${s.cor}" stroke-width="1.6" vector-effect="non-scaling-stroke"${s.tracejado ? ' stroke-dasharray="4 3"' : ''}/>`
    }).join('')
    return `<div class="grafico"><svg viewBox="0 0 ${largura} ${ALTURA}" preserveAspectRatio="none" aria-hidden="true">${linhasDeGrade(largura, f => ALTURA - MARGEM - f * (ALTURA - MARGEM - TOPO))}${desenho}</svg>${rotulos(max, unidade)}</div>`
  }

  const FAIXAS = [['s2xx', 'var(--ok)'], ['s3xx', 'var(--info)'], ['s4xx', 'var(--warn)'], ['s5xx', 'var(--fail)']]
  function barras (pontos) {
    const largura = 300
    const dx = (largura - MARGEM * 2) / PONTOS
    const inicio = PONTOS - pontos.length
    const max = teto(pontos.map(p => p.s2xx + p.s3xx + p.s4xx + p.s5xx), 5)
    let desenho = ''
    pontos.forEach((p, i) => {
      let base = ALTURA - MARGEM
      for (const [campo, cor] of FAIXAS) {
        const h = (p[campo] / max) * (ALTURA - MARGEM - TOPO)
        if (h <= 0) continue
        base -= h
        desenho += `<rect x="${(MARGEM + (i + inicio) * dx).toFixed(1)}" y="${base.toFixed(1)}" width="${(dx * 0.8).toFixed(1)}" height="${h.toFixed(1)}" fill="${cor}"/>`
      }
    })
    return `<div class="grafico"><svg viewBox="0 0 ${largura} ${ALTURA}" preserveAspectRatio="none" aria-hidden="true">${linhasDeGrade(largura, f => ALTURA - MARGEM - f * (ALTURA - MARGEM - TOPO))}${desenho}</svg>${rotulos(max, '')}</div>`
  }

  const legenda = itens => `<div class="legenda">${itens.map(([cor, texto]) => `<span><i style="background:${cor}"></i>${escapar(texto)}</span>`).join('')}</div>`
  const item = (rotulo, valor) => `<span>${escapar(rotulo)} <b>${valor}</b></span>`

  function cartao ({ titulo, valor, unidade = '', sub, grafico, ajuda, extra = '', classe = '' }) {
    return `<section class="cartao ${classe}"><h3>${escapar(titulo)}<span class="valor">${valor}<small> ${escapar(unidade)}</small></span></h3>` +
      `<div class="sub">${sub}</div>${grafico}${extra}` +
      `<details><summary>${escapar(t('what'))}</summary><p>${escapar(ajuda)}</p></details></section>`
  }
  const grupo = (titulo, descricao, cartoes) => `<section class="grupo"><h2>${escapar(titulo)}</h2><p>${escapar(descricao)}</p><div class="grade">${cartoes.join('')}</div></section>`

  // ---------- montagem ----------
  // As caixas "O que observar" são redesenhadas a cada segundo; quais estão abertas e qual tem o foco do teclado
  // sobrevivem à troca.
  const abertos = new Set()
  let comFoco = -1
  function lembrarAbertos () {
    document.querySelectorAll('details').forEach((d, i) => { if (d.open) abertos.add(i); else abertos.delete(i) })
    comFoco = [...document.querySelectorAll('summary')].indexOf(document.activeElement)
  }
  function reabrir () {
    document.querySelectorAll('details').forEach((d, i) => { if (abertos.has(i)) d.open = true })
    if (comFoco >= 0) document.querySelectorAll('summary')[comFoco].focus({ preventScroll: true })
  }

  function desenhar ({ pontos, servidor }) {
    lembrarAbertos()
    const serie = campo => pontos.map(p => p[campo])
    const P = 'var(--serie)'
    const I = 'var(--info)'
    const W = 'var(--warn)'
    const F = 'var(--fail)'
    const verde = 'var(--teal)'
    const p = pontos.length ? pontos[pontos.length - 1] : {}
    const totais = Object.fromEntries(FAIXAS.map(([campo]) => [campo, soma(serie(campo))]))
    const totalGeral = soma(Object.values(totais))
    const percentual = campo => `<b>${totalGeral ? Math.round(totais[campo] / totalGeral * 100) : 0}%</b>`
    const bytes = bytesPorSegundo(p.bytes || 0)
    const respostaMediaKb = p.rps ? p.bytes / p.rps / 1024 : 0

    $('principal').innerHTML =
      grupo(t('traffic'), t('traffic_desc'), [
        cartao({
          titulo: t('rps'),
          valor: fmt(p.rps || 0),
          unidade: 'req/s',
          sub: item(t('avg'), fmt(media(serie('rps')))) + item(t('max'), fmt(maximo(serie('rps')))),
          grafico: linhas([{ valores: serie('rps'), cor: P, area: true }], { minimo: 5 }),
          ajuda: t('rps_help')
        }),
        cartao({
          titulo: t('in_flight'),
          valor: fmt(p.emAndamento || 0),
          sub: item(t('little'), `${fmt(p.rps || 0)} req/s × ${fmt(p.tempoMedio || 0)} ms ≈ ${fmt((p.rps || 0) * (p.tempoMedio || 0) / 1000)}`),
          grafico: linhas([{ valores: serie('emAndamento'), cor: P, area: true }], { minimo: 5 }),
          ajuda: t('in_flight_help')
        }),
        cartao({
          titulo: t('response_time'),
          valor: fmt(p.p95 || 0),
          unidade: 'ms p95',
          classe: 'largo',
          sub: item('p50', fmt(p.p50 || 0) + ' ms') + item('p95', fmt(p.p95 || 0) + ' ms') + item('p99', fmt(p.p99 || 0) + ' ms') + item(t('max'), fmt(p.max || 0) + ' ms'),
          grafico: linhas([{ valores: serie('p99'), cor: F, tracejado: true }, { valores: serie('p95'), cor: W }, { valores: serie('p50'), cor: P, area: true }], { minimo: 10, largo: true }),
          ajuda: t('response_time_help'),
          extra: legenda([[P, 'p50'], [W, 'p95'], [F, 'p99']])
        }),
        cartao({
          titulo: t('status_codes'),
          valor: fmt((p.s2xx || 0) + (p.s3xx || 0) + (p.s4xx || 0) + (p.s5xx || 0)),
          unidade: 'req/s',
          sub: FAIXAS.map(([campo]) => `<span>${campo.slice(1)} ${percentual(campo)}</span>`).join(''),
          grafico: barras(pontos),
          ajuda: t('status_codes_help'),
          extra: legenda(FAIXAS.map(([campo, cor]) => [cor, campo.slice(1)]))
        }),
        cartao({
          titulo: t('bytes'),
          valor: bytes[0],
          unidade: bytes[1],
          sub: item(t('avg_response'), fmt(respostaMediaKb) + ' KB') + item(t('max'), bytesPorSegundo(maximo(serie('bytes'))).join(' ')),
          grafico: linhas([{ valores: serie('bytes').map(b => b / 1024), cor: P, area: true }], { minimo: 10, unidade: ' KB' }),
          ajuda: t('bytes_help')
        })
      ]) +
      grupo(t('process'), t('process_desc'), [
        cartao({
          titulo: t('cpu'),
          valor: fmt(p.cpu || 0),
          unidade: '%',
          sub: item(t('avg'), fmt(media(serie('cpu'))) + '%') + item(t('max'), fmt(maximo(serie('cpu'))) + '%'),
          grafico: linhas([{ valores: serie('cpu'), cor: P, area: true }], { unidade: '%', fixo: Math.max(100, teto(serie('cpu'), 100)) }),
          ajuda: t('cpu_help')
        }),
        cartao({
          titulo: t('elu'),
          valor: fmt(p.elu || 0),
          unidade: '%',
          sub: item(t('avg'), fmt(media(serie('elu'))) + '%') + item(t('max'), fmt(maximo(serie('elu'))) + '%'),
          grafico: linhas([{ valores: serie('elu'), cor: P, area: true }], { unidade: '%', fixo: 100 }),
          ajuda: t('elu_help')
        }),
        cartao({
          titulo: t('el_delay'),
          valor: fmt(p.atrasoMedio || 0),
          unidade: 'ms',
          sub: item(t('avg'), fmt(media(serie('atrasoMedio'))) + ' ms') + item(t('max'), fmt(maximo(serie('atrasoMaximo'))) + ' ms'),
          grafico: linhas([{ valores: serie('atrasoMaximo'), cor: W, tracejado: true }, { valores: serie('atrasoMedio'), cor: P, area: true }], { minimo: 10 }),
          ajuda: t('el_delay_help'),
          extra: legenda([[P, t('avg')], [W, t('max')]])
        }),
        cartao({
          titulo: t('memory'),
          valor: fmt(p.rss || 0),
          unidade: 'MB',
          classe: 'largo',
          sub: item('RSS', fmt(p.rss || 0) + ' MB') + item('heap used', fmt(p.heap || 0) + ' MB'),
          grafico: linhas([{ valores: serie('rss'), cor: P, area: true }, { valores: serie('heap'), cor: I }], { minimo: 50, largo: true }),
          ajuda: t('memory_help'),
          extra: legenda([[P, 'RSS'], [I, 'heap used']])
        }),
        cartao({
          titulo: t('gc'),
          valor: fmt(p.gcMs || 0),
          unidade: 'ms/s',
          sub: item(t('gc_pauses'), fmt(p.gcPausas || 0)) + item(t('max'), fmt(maximo(serie('gcMs'))) + ' ms/s'),
          grafico: linhas([{ valores: serie('gcMs'), cor: P, area: true }], { minimo: 5 }),
          ajuda: t('gc_help')
        })
      ])

    $('lateral').innerHTML =
      cartao({
        titulo: t('records'),
        valor: inteiro((p.usuarios || 0) + (p.produtos || 0) + (p.carrinhos || 0)),
        classe: 'mini',
        sub: item(t('users'), inteiro(p.usuarios || 0)) + item(t('products'), inteiro(p.produtos || 0)) + item(t('carts'), inteiro(p.carrinhos || 0)),
        grafico: linhas([{ valores: serie('usuarios'), cor: P, area: true }, { valores: serie('produtos'), cor: verde }, { valores: serie('carrinhos'), cor: W }], { minimo: 5 }),
        ajuda: t('records_help'),
        extra: legenda([[P, t('users')], [verde, t('products')], [W, t('carts')]])
      }) +
      cartao({
        titulo: t('load'),
        valor: (p.load1 || 0).toFixed(2),
        classe: 'mini',
        sub: item('1 min', (p.load1 || 0).toFixed(2)) + item('5 min', (p.load5 || 0).toFixed(2)) + item('15 min', (p.load15 || 0).toFixed(2)),
        grafico: linhas([{ valores: serie('load1'), cor: P, area: true }], { minimo: 1 }),
        ajuda: t('load_help')
      }) +
      `<section class="cartao"><h3>${escapar(t('server'))}</h3><dl class="infos">${[
        ['ServeRest', servidor.versao],
        ['Node', servidor.node],
        [t('cpus'), servidor.cpus],
        [t('machine_memory'), `${fmt(servidor.memoriaTotal / 1024)} GB`],
        [t('uptime'), duracao(servidor.noAr)]
      ].map(([k, v]) => `<dt>${escapar(k)}</dt><dd>${escapar(v)}</dd>`).join('')}</dl></section>`
    reabrir()
  }

  // ---------- painel do limite de requisições ----------
  // O limite em vigor vem do servidor a cada consulta. O formulário só recebe esse valor na primeira resposta e depois
  // de aplicar, para não apagar o que a pessoa está digitando.
  const MAXIMO_DE_REQUISICOES = 1000000
  const MAXIMO_DE_SEGUNDOS = 86400
  let limiteEmVigor = null
  let formularioPreenchido = false
  let aplicadoEm = 0
  let falhouAoAplicar = false

  const lerFormulario = () => ({ ligado: $('rl-ligado').checked, requisicoes: Number($('rl-requisicoes').value), segundos: Number($('rl-segundos').value) })
  const valido = f => Number.isInteger(f.requisicoes) && Number.isInteger(f.segundos) &&
    f.requisicoes >= 1 && f.requisicoes <= MAXIMO_DE_REQUISICOES && f.segundos >= 1 && f.segundos <= MAXIMO_DE_SEGUNDOS
  const trocarTexto = (id, texto) => { if ($(id).textContent !== texto) $(id).textContent = texto }

  function preencherFormulario (limite) {
    $('rl-ligado').checked = limite !== null
    if (limite) {
      $('rl-requisicoes').value = limite.requisicoes
      $('rl-segundos').value = limite.segundos
    }
  }

  function atualizarPainel () {
    const f = lerFormulario()
    const vigor = limiteEmVigor
    $('rl-requisicoes').disabled = $('rl-segundos').disabled = !f.ligado
    const mudou = f.ligado !== (vigor !== null) || (f.ligado && (f.requisicoes !== vigor.requisicoes || f.segundos !== vigor.segundos))
    $('rl-aplicar').disabled = !mudou || (f.ligado && !valido(f))
    trocarTexto('rl-estado', vigor ? t('on') : t('off'))
    $('rl-estado').className = `estado ${vigor ? 'ligado' : 'desligado'}`
    const resumo = vigor
      ? t('rl_summary_on').replace('{requests}', vigor.requisicoes).replace('{seconds}', vigor.segundos)
      : t('rl_summary_off')
    trocarTexto('rl-resumo', mudou ? `${resumo} ${t('rl_pending')}` : resumo)
    const aviso = falhouAoAplicar
      ? t('rl_error')
      : !f.ligado ? '' : !valido(f) ? t('rl_invalid') : f.requisicoes / f.segundos < 5 ? t('rl_low').replace('{rate}', fmt(f.requisicoes / f.segundos)) : ''
    $('rl-aviso').hidden = !aviso
    trocarTexto('rl-aviso', aviso)
    // O comando mostra o que está no formulário enquanto há mudança pendente; senão, o que está em vigor.
    const referencia = mudou ? f : { ligado: vigor !== null, ...vigor }
    trocarTexto('rl-comando', referencia.ligado && valido(referencia) ? `npx serverest --ratelimit ${referencia.requisicoes}/${referencia.segundos}` : 'npx serverest')
  }

  // Uma consulta que saiu antes de aplicar traz o limite antigo; ela é ignorada para o painel não piscar.
  function receberLimite (limite, consultadoEm) {
    if (consultadoEm < aplicadoEm) return
    limiteEmVigor = limite
    if (!formularioPreenchido) {
      preencherFormulario(limite)
      formularioPreenchido = true
    }
    atualizarPainel()
  }

  async function aplicarLimite () {
    const f = lerFormulario()
    $('rl-aplicar').disabled = true
    aplicadoEm = performance.now()
    try {
      const resposta = await fetch('/status/limite', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(f.ligado ? f : { ligado: false })
      })
      if (!resposta.ok) throw new Error(String(resposta.status))
      // Uma consulta que saiu enquanto o PUT andava pode ter lido o limite antigo; só valem as que saírem daqui em diante.
      aplicadoEm = performance.now()
      limiteEmVigor = (await resposta.json()).limiteDeRequisicoes
      preencherFormulario(limiteEmVigor)
      formularioPreenchido = true
      falhouAoAplicar = false
    } catch {
      falhouAoAplicar = true
    }
    atualizarPainel()
  }

  // Depois que a pessoa mexe no formulário, a primeira resposta do servidor não o sobrescreve mais.
  const aoEditar = () => {
    formularioPreenchido = true
    falhouAoAplicar = false
    atualizarPainel()
  }
  $('rl-ligado').addEventListener('change', aoEditar)
  $('rl-requisicoes').addEventListener('input', aoEditar)
  $('rl-segundos').addEventListener('input', aoEditar)
  $('rl-aplicar').addEventListener('click', aplicarLimite)
  $('rl-online').addEventListener('click', () => {
    $('rl-ligado').checked = true
    $('rl-requisicoes').value = 300
    $('rl-segundos').value = 30
    aoEditar()
  })

  // ---------- consulta ----------
  function textoAoVivo () {
    const rotulo = document.querySelector('#janela [aria-pressed="true"]').textContent
    $('ao-vivo-texto').textContent = t(`live_${janela}`).replace('{window}', rotulo)
  }

  // Uma consulta por vez: com o servidor saturado, a resposta demora mais de 1 s e consultas sobrepostas só somariam
  // carga e chegariam fora de ordem. O tique do timer que encontra uma em andamento é descartado; um clique fica
  // guardado e roda quando ela termina. A consulta avulsa traz a janela escolhida durante a pausa, sem retomar.
  let emAndamento = false
  let guardada = null
  async function consultar ({ avulsa = false, insistir = false } = {}) {
    if (pausado && !avulsa) return
    if (emAndamento) {
      if (insistir) guardada = { avulsa, insistir }
      return
    }
    emAndamento = true
    const pedida = janela
    const valeAinda = () => pedida === janela && (avulsa || !pausado)
    const consultadoEm = performance.now()
    try {
      const resposta = await fetch(`/status/dados?janela=${pedida}`, { cache: 'no-store' })
      if (!resposta.ok) throw new Error(String(resposta.status))
      const dados = await resposta.json()
      receberLimite(dados.servidor.limiteDeRequisicoes, consultadoEm)
      if (valeAinda()) {
        ultimaResposta = dados
        if (!pausado) {
          $('ao-vivo').classList.remove('sem-conexao')
          textoAoVivo()
        }
        desenhar(dados)
      }
    } catch {
      if (valeAinda() && !pausado) {
        $('ao-vivo').classList.add('sem-conexao')
        $('ao-vivo-texto').textContent = t('offline')
      }
    } finally {
      emAndamento = false
      if (guardada) {
        const proxima = guardada
        guardada = null
        consultar(proxima)
      }
    }
  }

  $('janela').addEventListener('click', evento => {
    const botao = evento.target.closest('button')
    if (!botao) return
    janela = Number(botao.dataset.janela)
    document.querySelectorAll('#janela button').forEach(b => b.setAttribute('aria-pressed', String(b === botao)))
    if (!pausado) textoAoVivo()
    consultar({ avulsa: pausado, insistir: true })
  })
  $('pausar').addEventListener('click', () => {
    pausado = !pausado
    $('pausar').setAttribute('aria-pressed', String(pausado))
    $('pausar').textContent = pausado ? t('resume') : t('pause')
    $('ao-vivo').classList.toggle('pausado', pausado)
    if (pausado) $('ao-vivo-texto').textContent = t('paused')
    else consultar({ insistir: true })
  })
  // ---------- barra do topo (a mesma da página inicial) ----------
  // Tema e tamanho do texto usam as chaves que a página inicial grava: a escolha vale nas duas páginas.
  const raiz = document.documentElement
  const TAMANHOS = ['normal', 'grande', 'maior']
  const guardar = (chave, valor) => { try { localStorage.setItem(chave, valor) } catch {} }
  function marcarTema () {
    document.querySelectorAll('[data-theme-choice]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeChoice === raiz.dataset.theme)))
  }
  document.querySelectorAll('[data-theme-choice]').forEach(botao => botao.addEventListener('click', () => {
    raiz.dataset.theme = botao.dataset.themeChoice
    guardar('serverestTheme', botao.dataset.themeChoice)
    marcarTema()
  }))
  function mudarTexto (passo) {
    const indice = Math.min(TAMANHOS.length - 1, Math.max(0, TAMANHOS.indexOf(raiz.dataset.text) + passo))
    raiz.dataset.text = TAMANHOS[indice]
    guardar('serverestTextSize', TAMANHOS[indice])
  }
  $('text-down').addEventListener('click', () => mudarTexto(-1))
  $('text-up').addEventListener('click', () => mudarTexto(1))
  marcarTema()

  const menuDeIdioma = $('lang-menu')
  function abrirMenu (aberto) {
    menuDeIdioma.hidden = !aberto
    $('lang-btn').setAttribute('aria-expanded', String(aberto))
  }
  $('lang-btn').addEventListener('click', evento => {
    evento.stopPropagation()
    abrirMenu(menuDeIdioma.hidden)
  })
  document.addEventListener('click', evento => { if (!menuDeIdioma.contains(evento.target)) abrirMenu(false) })
  document.addEventListener('keydown', evento => {
    if (evento.key === 'Escape' && !menuDeIdioma.hidden) {
      abrirMenu(false)
      $('lang-btn').focus()
    }
  })

  textoAoVivo()
  atualizarPainel()
  if (ultimaResposta === null) consultar()
  setInterval(consultar, 1000)
})()
