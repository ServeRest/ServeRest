/* eslint-env browser */
// Barra do topo das páginas do ServeRest (a inicial e a de status): tema, tamanho do texto, idioma, os menus e a
// arrumação do telefone. Cada página chama ServeRestBarra.iniciar com o que só ela tem (textos, anúncios, o
// painel de versão nova da página inicial).
window.ServeRestBarra = (function () {
  'use strict'

  const $ = id => document.getElementById(id)
  const language = document.documentElement.getAttribute('lang') || 'pt-BR'
  // As mesmas chaves de prefs-boot.js (um teste de unidade confere).
  const LANGUAGE_KEY = 'swaggerLanguage'
  const THEME_KEY = 'serverestTheme'
  const TEXT_KEY = 'serverestTextSize'
  // Pedido da página anterior para a página nova brilhar na cor do idioma escolhido (só nesta aba).
  const GLOW_KEY = 'serverestLangGlow'
  const TEXT_SIZES = ['normal', 'grande', 'maior']
  const TEXT_SIZE_NAMES = { normal: 'lab.topbar.size_normal', grande: 'lab.topbar.size_grande', maior: 'lab.topbar.size_maior' }

  let opcoes = null

  function prefersReducedMotion () {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    } catch (e) {
      return false
    }
  }

  /* ---------- Tema e tamanho do texto ---------- */

  function readPref (key, allowed, fallback) {
    try {
      const value = window.localStorage.getItem(key)
      return allowed.includes(value) ? value : fallback
    } catch (e) {
      return fallback
    }
  }

  function savePref (key, value) {
    try {
      window.localStorage.setItem(key, value)
    } catch (e) {}
  }

  const prefs = {
    theme: readPref(THEME_KEY, ['system', 'light', 'dark'], 'system'),
    text: readPref(TEXT_KEY, TEXT_SIZES, 'normal')
  }

  function systemDark () {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches
    } catch (e) {
      return false
    }
  }

  // O botão do esquema em uso fica pressionado (aria-pressed). O desenho vem da raiz (data-theme, escrita
  // por prefs-boot.js antes da primeira pintura), então o botão certo já aparece marcado.
  function applyTheme () {
    const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && systemDark())
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
    document.querySelectorAll('[data-theme-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String((button.getAttribute('data-theme-choice') === 'dark') === dark))
    })
  }

  // Nas pontas (Normal e Maior) o botão fica com aria-disabled e continua focável: com disabled o foco
  // cairia no body.
  function applyText () {
    document.documentElement.setAttribute('data-text', prefs.text)
    $('text-down').setAttribute('aria-disabled', String(prefs.text === TEXT_SIZES[0]))
    $('text-up').setAttribute('aria-disabled', String(prefs.text === TEXT_SIZES[TEXT_SIZES.length - 1]))
    $('text-size-name').textContent = opcoes.t(TEXT_SIZE_NAMES[prefs.text])
  }

  function stepText (delta) {
    const index = TEXT_SIZES.indexOf(prefs.text) + delta
    if (index < 0 || index >= TEXT_SIZES.length) return
    prefs.text = TEXT_SIZES[index]
    savePref(TEXT_KEY, prefs.text)
    applyText()
    opcoes.announce(opcoes.t('lab.topbar.text_announce').replace('{size}', opcoes.t(TEXT_SIZE_NAMES[prefs.text])))
  }

  // Guarda o botão pressionado (claro ou escuro), mesmo quando ele é o esquema do sistema: se o sistema
  // mudar depois, vale a escolha da pessoa. "system" é só o padrão, até o primeiro clique.
  function chooseTheme (dark) {
    prefs.theme = dark ? 'dark' : 'light'
    savePref(THEME_KEY, prefs.theme)
    applyTheme()
  }

  function setupView () {
    applyTheme()
    applyText()
    // Na ponta, o clique não faz nada e o foco fica no botão.
    $('text-down').addEventListener('click', () => stepText(-1))
    $('text-up').addEventListener('click', () => stepText(1))
    document.querySelectorAll('[data-theme-choice]').forEach(button => {
      button.addEventListener('click', () => chooseTheme(button.getAttribute('data-theme-choice') === 'dark'))
    })
    try {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)
    } catch (e) {}
  }

  /* ---------- Idioma ---------- */

  // O único lugar que trata o clique num idioma: o da página só fecha o menu; os outros guardam o idioma e
  // pedem o brilho à página nova, e o link segue.
  function followLanguageLink (event) {
    const code = event.currentTarget.getAttribute('data-lang')
    if (code === language) {
      event.preventDefault()
      closeMenu(true)
      return
    }
    try {
      window.localStorage.setItem(LANGUAGE_KEY, code)
    } catch (e) {}
    try {
      window.sessionStorage.setItem(GLOW_KEY, code)
    } catch (e) {}
  }

  // Depois de trocar de idioma, o botão do idioma brilha 1 s na cor da bandeira (sem brilho com menos
  // movimento pedido pelo sistema).
  function glowLanguage () {
    let glow = null
    try {
      glow = window.sessionStorage.getItem(GLOW_KEY)
      if (glow === language) window.sessionStorage.removeItem(GLOW_KEY)
    } catch (e) {}
    if (glow !== language || prefersReducedMotion()) return
    const button = $('lang-btn')
    // O estilo de repouso é calculado antes, para o brilho entrar com a transição de 0,15 s.
    button.getBoundingClientRect()
    button.setAttribute('data-glow-lang', language)
    button.classList.add('lang-glow')
    setTimeout(() => {
      button.classList.remove('lang-glow')
      button.removeAttribute('data-glow-lang')
    }, 1000)
  }

  /* ---------- Menus ---------- */

  // Menus da barra, um aberto por vez: fecham no Esc (o foco volta ao botão), num clique fora, no segundo
  // clique e quando o foco sai deles. Não prendem o foco.
  let openMenu = null

  function menuPanel (button) {
    return $(button.getAttribute('aria-controls'))
  }

  function closeMenu (refocus) {
    const button = openMenu
    if (!button) return
    openMenu = null
    button.setAttribute('aria-expanded', 'false')
    menuPanel(button).hidden = true
    if (refocus) button.focus()
  }

  function setupMenus () {
    document.querySelectorAll('.topbar [data-menu]').forEach(button => {
      const panel = menuPanel(button)
      button.addEventListener('click', () => {
        const wasOpen = openMenu === button
        closeMenu(false)
        if (wasOpen) return
        openMenu = button
        button.setAttribute('aria-expanded', 'true')
        panel.hidden = false
      })
      ;[button, panel].forEach(node => node.addEventListener('focusout', event => {
        const next = event.relatedTarget
        if (openMenu === button && next && next !== button && !panel.contains(next)) closeMenu(false)
      }))
    })
    document.addEventListener('pointerdown', event => {
      if (openMenu && !openMenu.contains(event.target) && !menuPanel(openMenu).contains(event.target)) closeMenu(false)
    })
    // Com o painel da versão nova aberto no menu, o Esc fecha só o painel.
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !openMenu) return
      const painel = $('release-panel')
      if (painel && !painel.hidden && menuPanel(openMenu).contains(painel)) return
      event.preventDefault()
      closeMenu(true)
    })
  }

  /* ---------- Telefone ---------- */

  // Com "Mais opções" à vista (CSS, abaixo de 640 px), as preferências, o "Teste de carga", a documentação, as abas
  // das páginas e a versão mudam para o menu: os mesmos elementos, e a ordem do DOM segue a da tela.
  let phoneBar = null
  function placeBarItems () {
    const phone = $('more-btn').getClientRects().length > 0
    if (phone === phoneBar) return
    phoneBar = phone
    // Mover um elemento no DOM tira o foco dele: quem estava num controle que muda de lugar continua nele, ou
    // vai ao botão que agora o guarda (o menu fechado, ou o aviso de versão quando o painel fecha). O CSS
    // pode já ter escondido o controle e mandado o foco ao body: vale o último foco que a página lembra.
    const lembrado = opcoes.ultimoFoco()
    const focused = document.activeElement === document.body && lembrado && lembrado.isConnected ? lembrado : document.activeElement
    // As abas das páginas só existem quando o ServeRest roda localmente; o "Teste de carga", só na página inicial.
    const tabs = $('status-link')
    const carga = $('carga-open')
    const moved = ['prefs', 'docs-link', 'version-box', 'more-menu'].some(id => $(id).contains(focused)) || [tabs, carga].some(item => item && item.contains(focused)) ? focused : null
    closeMenu(false)
    opcoes.antesDeMover()
    if (phone) {
      $('more-sep').before($('prefs'))
      $('more-menu').append(...[tabs, carga, $('docs-link'), $('version-box')].filter(Boolean))
    } else {
      $('brand').append($('version-box'))
      if (tabs) $('brand').after(tabs)
      const guia = $('guide-open')
      if (carga) guia.after(carga)
      ;(carga || guia || tabs || $('brand')).after($('docs-link'))
      $('lang-btn').parentNode.after($('prefs'))
    }
    if (!moved || document.activeElement === moved) return
    const shown = node => !!node && node.getClientRects().length > 0
    const painel = $('release-panel')
    const holder = [moved, painel && painel.contains(moved) ? $('release-btn') : null, $('more-btn')].find(shown)
    if (holder) holder.focus({ preventScroll: true })
  }

  /* ---------- Bolinha do status ---------- */

  // A bolinha da aba do status pisca devagar e muda de cor pelas últimas requisições: cinza sem tráfego, verde
  // com tráfego sem erro, amarela com muitos 4xx (inclui o 429 do limite) e vermelha com algum 5xx. A conta usa
  // os pontos de 1 s de GET /status/dados, os mesmos da página de status.
  const SEGUNDOS_DA_BOLINHA = 5
  function estadoDoTrafego (pontos) {
    const recentes = pontos.slice(-SEGUNDOS_DA_BOLINHA)
    const soma = campo => recentes.reduce((total, ponto) => total + (ponto[campo] || 0), 0)
    const total = soma('s2xx') + soma('s3xx') + soma('s4xx') + soma('s5xx')
    if (total === 0) return 'parado'
    if (soma('s5xx') > 0) return 'erro'
    if (soma('s4xx') / total >= 0.2) return 'alerta'
    return 'ok'
  }

  // Chaves escritas por inteiro para o teste de textos achar cada uma.
  const TEXTO_DO_ESTADO = {
    parado: 'lab.topbar.status_parado',
    ok: 'lab.topbar.status_ok',
    alerta: 'lab.topbar.status_alerta',
    erro: 'lab.topbar.status_erro'
  }

  function pintarBolinha (pontos) {
    const bolinha = document.querySelector('.page-tab .vivo')
    if (!bolinha || !opcoes) return
    const estado = estadoDoTrafego(pontos)
    if (bolinha.dataset.estado === estado) return
    bolinha.dataset.estado = estado
    const titulo = opcoes.t(TEXTO_DO_ESTADO[estado])
    bolinha.title = titulo
    const leitura = bolinha.parentNode.querySelector('.vivo-texto')
    if (leitura) leitura.textContent = `, ${titulo}`
  }

  // A barra pergunta a cada 5 s, só com a página à vista, sempre na janela de 1 s: a de status mostra outras
  // janelas no gráfico, e 5 pontos delas não seriam 5 s. Sem resposta, a bolinha volta ao cinza.
  function acompanharTrafego () {
    if (!$('status-link')) return
    let emAndamento = false
    async function consultar () {
      if (emAndamento || document.hidden) return
      emAndamento = true
      try {
        const resposta = await fetch('/status/dados?janela=1', { cache: 'no-store' })
        pintarBolinha(resposta.ok ? (await resposta.json()).pontos : [])
      } catch (e) {
        pintarBolinha([])
      } finally {
        emAndamento = false
      }
    }
    consultar()
    setInterval(consultar, SEGUNDOS_DA_BOLINHA * 1000)
    document.addEventListener('visibilitychange', consultar)
  }

  /* ---------- Início ---------- */

  // t: textos lab.topbar.*; announce: anúncio para o leitor de tela; ultimoFoco: o último elemento focado que a
  // página lembra; antesDeMover: fecha o que a página tem aberto na barra antes de os itens mudarem de lugar.
  function iniciar ({ t, announce = () => {}, ultimoFoco = () => null, antesDeMover = () => {} }) {
    opcoes = { t, announce, ultimoFoco, antesDeMover }
    setupView()
    document.querySelectorAll('#lang-menu a[data-lang]').forEach(link => link.addEventListener('click', followLanguageLink))
    setupMenus()
    placeBarItems()
    // A forma da barra vem de uma consulta de contêiner no body, que muda de largura sem resize da janela (a
    // barra de rolagem aparece quando a página cresce): observar o body pega toda troca, também a primeira.
    if (window.ResizeObserver) new ResizeObserver(placeBarItems).observe(document.body)
    else window.addEventListener('resize', placeBarItems)
    glowLanguage()
    acompanharTrafego()
    return { closeMenu }
  }

  return { iniciar, pintarBolinha, estadoDoTrafego }
})()
