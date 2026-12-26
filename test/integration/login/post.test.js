const chai = require('chai')
const jwt = require('jsonwebtoken')

const rotaLogin = '/login'
const utils = require('../utils')

describe(rotaLogin + ' POST', () => {
  it('Login com sucesso', async () => {
    const { email, password } = await utils.cadastrarUsuario({ administrador: 'true' })
    const { body } = await request.post(rotaLogin).send({
      email,
      password
    }).expect(200)

    chai.assert.deepEqual(body, {
      message: 'Login realizado com sucesso',
      authorization: 'Bearer ' + body.authorization.split(' ')[1]
    })
  })

  it('Token do login carrega apenas o _id do usuário (sub)', async () => {
    const { email, password, _id } = await utils.cadastrarUsuario({ administrador: 'false' })
    const { body } = await request.post(rotaLogin).send({
      email,
      password
    }).expect(200)

    const token = jwt.decode(String(body.authorization).split(' ')[1])
    chai.assert.equal(token.sub, _id)
    chai.assert.isUndefined(token.email)
    chai.assert.isUndefined(token.password)
  })

  it('Email e/ou senha inválidos', async () => {
    const { body } = await request.post(rotaLogin).send({
      email: 'paulo@a.com',
      password: 'a'
    }).expect(401)

    chai.assert.deepEqual(body, { message: 'Email e/ou senha inválidos' })
  })

  it('Bad request - Chave inválida', async () => {
    const { body } = await request.post(rotaLogin).send({ inexistente: '1' }).expect(400)

    chai.assert.deepEqual(body, {
      email: 'email é obrigatório',
      password: 'password é obrigatório',
      inexistente: 'inexistente não é permitido'
    })
  })

  it('Bad request - Email inválido', async () => {
    const { body } = await request.post(rotaLogin).send({ email: 'a' }).expect(400)

    chai.assert.deepEqual(body, {
      email: 'email deve ser um email válido',
      password: 'password é obrigatório'
    })
  })

  it('Bad request - Email em branco', async () => {
    const { body } = await request.post(rotaLogin).send({ email: '' }).expect(400)

    chai.assert.deepEqual(body, {
      email: 'email não pode ficar em branco',
      password: 'password é obrigatório'
    })
  })
})
