'use strict'

// Constrói as duas imagens de produção e confere o que só aparece com o container rodando: a do Docker Hub
// (Dockerfile), que roda na máquina de quem a usa, e a do serverest.dev (Dockerfile.gcloud), que até aqui só era
// testada pelo E2E canário, já no deploy. Precisa do Docker na máquina; roda com `npm run test:infra`.
const { execFileSync } = require('child_process')
const path = require('path')
const { expect } = require('chai')

const { version } = require('../../package.json')

const RAIZ = path.resolve(__dirname, '../..')
const LIMITE_DE_MEMORIA_MIB = 256

function docker (...args) {
  return execFileSync('docker', args, { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

// Mesma plataforma do Cloud Run: numa máquina ARM, o node da imagem seria ARM e o datadog-init, que é amd64, não rodaria.
function construir (dockerfile, tag) {
  docker('build', '--quiet', '--platform', 'linux/amd64', '--file', dockerfile, '--tag', tag, '.')
}

async function esperarResposta (base) {
  const limite = Date.now() + 30000
  while (Date.now() < limite) {
    try {
      const res = await fetch(`${base}/produtos`)
      if (res.status === 200) return
    } catch (erro) {}
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  throw new Error(`o servidor não respondeu em ${base} em 30 s`)
}

async function subir (tag, nome, ...opcoes) {
  docker('rm', '--force', nome)
  docker('run', '--detach', '--name', nome, `--memory=${LIMITE_DE_MEMORIA_MIB}m`, '--cpus=1',
    '--publish', '127.0.0.1::3000', ...opcoes, tag)
  const base = `http://${docker('port', nome, '3000/tcp').split('\n')[0]}`
  await esperarResposta(base)
  return base
}

async function cadastrarUsuario (base) {
  const res = await fetch(`${base}/usuarios`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nome: 'Infra', email: `infra${Date.now()}@qa.com`, password: 'teste', administrador: 'false' })
  })
  return res.status
}

describe('Imagem do Docker Hub (Dockerfile)', () => {
  const tag = 'serverest-infra:dockerhub'
  const nome = 'serverest-infra-dockerhub'
  let base

  before(async () => {
    construir('Dockerfile', tag)
    base = await subir(tag, nome)
  })

  after(() => docker('rm', '--force', nome))

  it('mostra a ajuda com as opções de linha de comando', () => {
    const ajuda = docker('run', '--rm', tag, '--help')
    expect(ajuda).to.include('Ajuda do ServeRest')
    for (const opcao of ['--porta', '--timeout', '--nodoc', '--nobearer', '--nosec', '--ratelimit']) {
      expect(ajuda).to.include(opcao)
    }
  })

  it('responde a versão do package.json', async () => {
    const res = await fetch(`${base}/version`)
    expect(await res.json()).to.deep.equal({ version })
  })

  it('grava na base de dados', async () => {
    expect(await cadastrarUsuario(base)).to.equal(201)
  })
})

describe('Imagem do serverest.dev (Dockerfile.gcloud)', () => {
  const tag = 'serverest-infra:gcloud'
  const nome = 'serverest-infra-gcloud'
  let base

  before(async () => {
    construir('Dockerfile.gcloud', tag)
    // Sem chave do Datadog: o tracer fica desligado e o datadog-init só registra que não consegue enviar.
    base = await subir(tag, nome, '--env', 'DD_TRACE_ENABLED=false')
  })

  after(() => docker('rm', '--force', nome))

  it('responde a versão do package.json', async () => {
    const res = await fetch(`${base}/version`)
    expect(await res.json()).to.deep.equal({ version })
  })

  it('roda com o usuário 10001, sem root', () => {
    expect(docker('exec', nome, 'id', '-u')).to.equal('10001')
  })

  it('roda o node direto, sem um processo do npm', () => {
    const processos = docker('exec', nome, 'ps', '-o', 'args').split('\n').slice(1)
    expect(processos.some(linha => /^node \.\/src\/server\.js/.test(linha))).to.equal(true)
    expect(processos.filter(linha => /\bnpm\b/.test(linha))).to.deep.equal([])
  })

  it('grava na base de dados, mas não no código', async () => {
    expect(await cadastrarUsuario(base)).to.equal(201)
    expect(() => docker('exec', nome, 'touch', '/app/src/server.js')).to.throw()
  })

  it('fica parada abaixo de 60% do limite de memória do Cloud Run', () => {
    const uso = parseFloat(docker('stats', '--no-stream', '--format', '{{.MemUsage}}', nome))
    expect(uso).to.be.below(LIMITE_DE_MEMORIA_MIB * 0.6)
  })
})
