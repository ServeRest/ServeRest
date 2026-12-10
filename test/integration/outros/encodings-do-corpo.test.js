const chai = require('chai')
const zlib = require('zlib')

// O express 5 passou a descomprimir br e zstd no corpo; a API mantém o 415 do express 4 para eles.
describe('Content-Encoding do corpo depois do express 5', () => {
  const casos = [
    ['br', 'application/json'],
    ['BR', 'application/json'],
    ['zstd', 'application/json'],
    ['br', 'application/x-www-form-urlencoded']
  ]

  casos.forEach(([encoding, tipo]) => {
    it(`${encoding} com ${tipo} continua respondendo 415 - @skipE2E`, async () => {
      const { body } = await request.post('/login')
        .set('content-type', tipo)
        .set('content-encoding', encoding)
        .serialize(bytes => bytes)
        .send(zlib.brotliCompressSync('{"email": "fulano@qa.com"}'))
        .expect(415)
      chai.expect(body).to.deep.equal({ message: 'Unsupported content encoding', encoding: encoding.toLowerCase() })
    })
  })

  it('br num corpo que os parsers não leem segue para a rota, como no express 4 - @skipE2E', async () => {
    const { body } = await request.post('/login')
      .set('content-type', 'text/plain')
      .set('content-encoding', 'br')
      .send('qualquer coisa')
      .expect(400)
    chai.expect(body).to.have.property('email')
  })

  it('gzip continua sendo descomprimido - @skipE2E', async () => {
    const { body } = await request.post('/login')
      .set('content-type', 'application/json')
      .set('content-encoding', 'gzip')
      .serialize(bytes => bytes)
      .send(zlib.gzipSync('{"email": "naoexiste@qa.com", "password": "teste"}'))
      .expect(401)
    chai.expect(body).to.have.property('message')
  })
})

describe('Corpo ausente depois do express 5', () => {
  it('POST sem corpo responde 400 com os campos obrigatórios, como no express 4 - @skipE2E', async () => {
    const { body } = await request.post('/login').expect(400)
    chai.expect(body).to.have.all.keys('email', 'password')
  })
})
