'use strict'

const constant = require('../utils/constants')
const Datastore = require('nedb-promises')
const { join } = require('path')

const alterarValoresParaRegex = require('../utils/alterarValoresParaRegex')
const { continuarDaMaiorMarca, doMaisNovoAoMaisAntigo, marcarAlteracao, semMarca } = require('../utils/ordemDeAlteracao')

const datastore = Datastore.create({ filename: join(__dirname, '../data/produtos.db'), autoload: true })
continuarDaMaiorMarca(datastore)

// Index frequently searched fields for better query performance
/* istanbul ignore next */
datastore.ensureIndex({ fieldName: 'nome', sparse: true })
/* istanbul ignore next */
datastore.ensureIndex({ fieldName: 'preco' })
/* istanbul ignore next */
datastore.ensureIndex({ fieldName: 'quantidade' })

// Quantos documentos a coleção tem agora, sem consulta: o amostrador da página de status lê a cada segundo.
exports.total = () => datastore.getAllData().length

exports.getAll = async queryString => {
  queryString = alterarValoresParaRegex(queryString)
  return doMaisNovoAoMaisAntigo(await datastore.find(queryString))
}

exports.getOne = async id => {
  return semMarca(await datastore.findOne({ _id: id }))
}

/* istanbul ignore next */
exports.getDadosDoProduto = queryString => {
  return datastore.findOne(queryString)
}

exports.existeProduto = pesquisa => {
  return datastore.findOne(pesquisa)
}

/* istanbul ignore next */
exports.updateQuantidade = async ({ idProduto, quantidade }) => {
  const { quantidade: quantidadeEmEstoque } = await this.getDadosDoProduto({ _id: idProduto })
  const novaQuantidade = quantidadeEmEstoque - quantidade
  await this.updateById(idProduto, { $set: { quantidade: novaQuantidade } })
}

/* istanbul ignore next */
exports.updateQuantidadePorLote = async (arrayProdutosComQuantidade) => {
  // Batch update to reduce round-trips: fetch all, calculate new quantities, update all
  const idProdutos = arrayProdutosComQuantidade.map(p => p.idProduto)
  const produtosEmEstoque = await datastore.find({ _id: { $in: idProdutos } })
  const produtosMap = new Map(produtosEmEstoque.map(p => [p._id, p]))

  // Calculate new quantities and perform updates
  const updates = arrayProdutosComQuantidade.map(produto => {
    const { idProduto, quantidade } = produto
    const produtoAtual = produtosMap.get(idProduto)
    if (produtoAtual) {
      const novaQuantidade = produtoAtual.quantidade - quantidade
      return this.updateById(idProduto, { $set: { quantidade: novaQuantidade } })
    }
    return Promise.resolve()
  })

  await Promise.all(updates)
}

/* istanbul ignore next */
exports.restoreQuantidadePorLote = async (arrayProdutosComQuantidade) => {
  // Batch restore to reduce round-trips: fetch all, calculate restored quantities, update all
  const idProdutos = arrayProdutosComQuantidade.map(p => p.idProduto)
  const produtosEmEstoque = await datastore.find({ _id: { $in: idProdutos } })
  const produtosMap = new Map(produtosEmEstoque.map(p => [p._id, p]))

  // Calculate restored quantities and perform updates
  const updates = arrayProdutosComQuantidade.map(produto => {
    const { idProduto, quantidade } = produto
    const produtoAtual = produtosMap.get(idProduto)
    if (produtoAtual) {
      // O estoque não passa de Number.MAX_SAFE_INTEGER: um PUT pode ter levado o produto ao limite enquanto o
      // carrinho estava aberto, e a soma gravaria um número já arredondado.
      const quantidadeRestaurada = Math.min(produtoAtual.quantidade + quantidade, Number.MAX_SAFE_INTEGER)
      return this.updateById(idProduto, { $set: { quantidade: quantidadeRestaurada } })
    }
    return Promise.resolve()
  })

  await Promise.all(updates)
}

exports.criarProduto = async body => {
  body = formatarValores(body)
  return datastore.insert({ ...body, alteradoEm: marcarAlteracao() })
}

/* istanbul ignore next */
exports.getPrecoUnitarioOuErro = async (produto) => {
  const quantidade = Number(produto.quantidade)
  const { idProduto } = produto
  const existePedido = await this.existeProduto({ _id: idProduto })
  if (!existePedido) {
    return { error: { statusCode: 400, message: constant.PRODUCT_NOT_FOUND, item: { idProduto, quantidade } } }
  }

  const { quantidade: quantidadeEstoque, preco } = await this.getDadosDoProduto({ _id: idProduto })
  if (quantidade > quantidadeEstoque) {
    return { error: { statusCode: 400, message: constant.INSUFFICIENT_STOCK, item: { idProduto, quantidade, quantidadeEstoque } } }
  }
  return { precoUnitario: preco }
}

exports.getPrecosUnitariosPorLote = async (arrayProdutos) => {
  // Fetch all products in one query to reduce round-trips
  const idProdutos = arrayProdutos.map(p => p.idProduto)
  const produtosEmEstoque = await datastore.find({ _id: { $in: idProdutos } })
  const produtosMap = new Map(produtosEmEstoque.map(p => [p._id, p]))

  // Validate each product and build result
  for (let i = 0; i < arrayProdutos.length; i++) {
    const produto = arrayProdutos[i]
    const quantidade = Number(produto.quantidade)
    const { idProduto } = produto

    const produtoEmEstoque = produtosMap.get(idProduto)
    if (!produtoEmEstoque) {
      return { error: { statusCode: 400, message: constant.PRODUCT_NOT_FOUND, item: { idProduto, quantidade }, index: i } }
    }

    if (quantidade > produtoEmEstoque.quantidade) {
      return { error: { statusCode: 400, message: constant.INSUFFICIENT_STOCK, item: { idProduto, quantidade, quantidadeEstoque: produtoEmEstoque.quantidade }, index: i } }
    }
  }

  // Build result with prices
  const produtosComPreco = arrayProdutos.map((produto, index) => ({
    ...produto,
    precoUnitario: produtosMap.get(produto.idProduto).preco
  }))

  return { produtosComPreco }
}

exports.deleteById = async id => {
  return datastore.remove({ _id: id }, {})
}

exports.createOrUpdateById = async (idDoProdutoQueSeraAlterado, body) => {
  body = formatarValores(body)
  // Só o PUT marca: a baixa e a reposição de estoque feitas pelos carrinhos não mudam a posição na lista.
  return this.updateById(idDoProdutoQueSeraAlterado, { ...body, alteradoEm: marcarAlteracao() })
}

exports.updateById = async (idDoProdutoQueSeraAlterado, body) => {
  return datastore.update({ _id: idDoProdutoQueSeraAlterado }, body, { upsert: true, returnUpdatedDocs: true })
}

function formatarValores (body) {
  body.nome = body.nome.trim()
  // O express-validation não devolve ao req.body o número que o Joi converteu, então um texto
  // como "470" chega aqui. Number, e não parseInt: o Joi aceita "4e2" como 400 e o parseInt leria 4.
  // O + 0 transforma -0 em 0, como o Joi faz com "-0".
  body.preco = Number(body.preco) + 0
  body.quantidade = Number(body.quantidade) + 0
  if (body.imagem) {
    body.imagem = body.imagem.trim()
  }
  return body
}
