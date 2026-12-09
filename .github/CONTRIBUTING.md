
# Como contribuir

[![Continuous Delivery](https://github.com/ServeRest/ServeRest/actions/workflows/continuous_delivery.yml/badge.svg)](https://github.com/ServeRest/ServeRest/actions/workflows/continuous_delivery.yml)
[![Deploy ServeRest on the web](https://github.com/ServeRest/ServeRest/actions/workflows/deploy-online-serverest.yml/badge.svg)](https://github.com/ServeRest/ServeRest/actions/workflows/deploy-online-serverest.yml)
[![Continuous Integration](https://github.com/ServeRest/ServeRest/actions/workflows/continuous_integration.yml/badge.svg)](https://github.com/ServeRest/ServeRest/actions/workflows/continuous_integration.yml)

[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=ServeRest&metric=alert_status)](https://sonarcloud.io/dashboard?id=ServeRest)
[![Pact Status](https://paulogoncalves.pactflow.io/pacts/provider/ServeRest%20-%20API%20Rest/consumer/Front/latest/badge.svg)](https://paulogoncalves.pactflow.io/)

[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=ServeRest&metric=coverage)](https://sonarcloud.io/dashboard?id=ServeRest)
[![Mutation testing badge](https://img.shields.io/endpoint?style=flat&url=https%3A%2F%2Fbadge-api.stryker-mutator.io%2Fgithub.com%2FServeRest%2FServeRest%2Ftrunk)](https://dashboard.stryker-mutator.io/reports/github.com/ServeRest/ServeRest/trunk)

[![semantic-release](https://img.shields.io/badge/%20%20%F0%9F%93%A6%F0%9F%9A%80-semantic--release-e10079.svg)](https://github.com/semantic-release/semantic-release)
[![Commitizen friendly](https://img.shields.io/badge/commitizen-friendly-brightgreen.svg)](http://commitizen.github.io/cz-cli/)
[![JavaScript Style Guide](https://img.shields.io/badge/code_style-standard-brightgreen.svg)](https://standardjs.com)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-yellow.svg)](https://conventionalcommits.org)

---

**Esse documento apresenta todas as informações necessárias para que possa colaborar com o projeto de forma independente.**

Você pode contribuir de várias maneiras, sendo as mais conhecidas as seguintes:

- Localizando e relatando bugs
- Sugerindo melhorias
- Tirando dúvidas dos outros usuários
- Corrigindo bugs ou implementando novos recursos
- Melhorando a documentação
- Traduzindo a documentação
- Melhorando a estrutura do código

## Importante

1. Não tenha receio em contribuir se achar muito complexo as etapas para contribuir. **Basta pedir apoio em issue ou PR e receberá auxílio no que precisar.**
1. Se está fazendo algum ajuste e está com dificuldades (Ex.: teste quebrando, dificuldade de criar novos testes, falta de entendimento de alguma regra de negócio, etc) também não tenha receios em pedir auxílio.

## Sumário
- [Execução do projeto](#execução-do-projeto)
    - [Debug](#debug)
- [Etapas para contribuir](#etapas-para-contribuir)
- [Garantindo a qualidade do projeto](#garantindo-a-qualidade-do-projeto)
    - [Legenda](#legenda)
    - [💥💻 Testes](#-testes)
        - [💥💻 Cobertura de código](#-cobertura-de-código)
    - [💥 Testes de Mutação](#-testes-de-mutação)
    - [💥 Teste de infra](#-teste-de-infra)
    - [💥💻 Lint](#-lint)
    - [💥💻 Commit](#-commit)
    - [💥 Dockerfile lint](#-dockerfile-lint)
- [Entrega contínua](#entrega-contínua)
    - [Deploy em produção: revisão sem tráfego e vigia](#deploy-em-produção-revisão-sem-tráfego-e-vigia)
    - [Retenção de imagens e arquivos de build no GCP](#retenção-de-imagens-e-arquivos-de-build-no-gcp)
- [Documentação](#documentação)
- [Reconhecimento de contribuição](#reconhecimento-de-contribuição)

## Pré-requisitos

É preciso ter os seguintes programas instalados:

- [Git](https://git-scm.com/downloads)
- _(opcional)_ [Node.js](https://nodejs.org/en/download), preferencialmente versão LTS.
    - Se usar docker não será preciso instalar o Node
- [Docker](https://www.docker.com/get-started)
- [Docker compose](https://docs.docker.com/compose/install/)

> Docker e Docker-compose são utilizados para execução dos testes e do projeto

## Execução do projeto

Com intuito de facilitar o desenvolvimento o projeto está todo dentro de container e sua execução é feita utilizando o arquivo [Makefile](../Makefile).

Utilize o seguinte comando para executar o projeto enquanto desenvolve para utilizar a funcionalidade de reiniciar a aplicação a cada alteração:

```sh
make run-dev
```

### Debug

Para realizar o debug da aplicação com _VS Code_ há 2 maneiras:

1. **Debugando a aplicação em container Docker**: Utilize o comando `make run-debug` e na aba `Run and Debug` do VS Code selecione a opção `Docker: Attach to ServeRest container`.
2. **Debugando a aplicação localmente com NPM**: Na aba `Run and Debug` do VS Code selecione a opção `Launch via NPM`.

Escolha a forma de execução de acordo com o cenário que quer debugar.

Utilize a primeira opção se o erro ocorre em:
- Docker localmente.
- _serverest.dev_.

Utilize a segunda opção se o erro ocorre em:
- NPM localmente.

## Etapas para contribuir

1. [Fork](https://help.github.com/articles/fork-a-repo/) este repositório para sua própria conta GitHub, [clone](https://help.github.com/articles/cloning-a-repository/) no seu computador e, em seguida, acesse o diretório criado;
1. Faça as alterações necessárias;
1. Faça o seu commit usando `npm run commit` _(opcional)_
1. Envie um [pull request](https://help.github.com/articles/about-pull-requests/);
1. Aguarde o resultado das validações realizadas na integração contínua. Caso haja alguma quebra, analise e faça as correções necessárias.

## Garantindo a qualidade do projeto

Para o projeto manter a qualidade são feitas diversas validações, aonde é validado a estrutura do projeto, a imagem docker, teste das regras de negócio, contrato entre front e back, teste E2E em staging, teste de fumaça em produção, mensagem de commit, etc.

Todas essas etapas são muito importantes para que tenhamos confiança na qualidade das alterações com o mínimo de intervenção humana, permitindo rápida entrega do seu Pull Request para produção.

> Aqui amamos automação, basta mergear o seu PR para a branch principal que a release será criada e totalmente validada.

### Legenda
#### 💥 > Validação realizada na integração contínua e entrega contínua
#### 💻 > Validação realizada localmente

### 💥💻 Testes

Os testes são importantes para garantir a integridade do projeto a cada alteração realizada. É importante que atente de que a sua alteração necessite de novos testes ou adequação nos já existentes.

Os testes são executados com [mocha](https://www.npmjs.com/package/mocha), validados com [chai](https://www.npmjs.com/package/chai), mockados com [sinon.js](https://www.npmjs.com/package/sinon) e [nock](https://www.npmjs.com/package/nock) e as requests são feitas com [supertest](https://www.npmjs.com/package/supertest).

Para rodar os testes, execute:

1. `make test-integration` para os testes de integração.
1. `make test-e2e-localhost` para os testes E2E em cima da imagem docker que irá para produção.
1. `make test-unit` para os testes unitários.

_Execute o comando `make test` para rodar os testes unitários e de integração._

> O commit é abortado caso os testes unitários e de integração não resultem em sucesso

### 💥💻 Cobertura de código

[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=ServeRest&metric=coverage)](https://sonarcloud.io/dashboard?id=ServeRest)

Usamos o [nyc](https://www.npmjs.com/package/nyc) para validar a cobertura de código.

É importante que todo o código esteja com 100% de cobertura para podermos ter segurança que toda alteração no código será validada.

Para validar a cobertura localmente execute os testes. É apresentado um report no terminal informando a cobertura de todos os arquivos em `/src`. Se algum dos arquivos não estiver com 100% em todas as métricas crie os testes necessários.

> Apenas os testes de integração e unitários possuem coleta de cobertura de código.

### 💥 Testes de Mutação

[![Mutation testing badge](https://img.shields.io/endpoint?style=flat&url=https%3A%2F%2Fbadge-api.stryker-mutator.io%2Fgithub.com%2FServeRest%2FServeRest%2Ftrunk)](https://dashboard.stryker-mutator.io/reports/github.com/ServeRest/ServeRest/trunk)

O teste de mutação garante que os testes de API são efetivos e complementa a [cobertura de código](#-cobertura-de-código).

A lib utilizada é a [Stryker](http://stryker-mutator.io/).

Para rodar os testes de mutação, execute o comando `make test-mutation`.

Para aprofundar sobre como funciona os testes de mutação, leia o meu texto '[Teste de mutação 👽: O que é e como fica a cobertura de código?](https://github.com/PauloGoncalvesBH/teste-de-mutacao)'.

> [Clique aqui para ver o dashboard do teste de mutação.](https://dashboard.stryker-mutator.io/reports/github.com/ServeRest/ServeRest/trunk)

### 💥 Teste de infra

O teste de infra constrói as duas imagens de produção e confere o container rodando:

| Imagem | O que é conferido |
|---|---|
| Docker Hub (`Dockerfile`) | ajuda da linha de comando, `/version` igual ao `package.json` e gravação na base de dados |
| serverest.dev (`Dockerfile.gcloud`) | `/version`, usuário 10001 sem root, `node` sem processo do `npm`, gravação na base mas não no código e memória parada abaixo de 60% dos 256 MiB do Cloud Run |

Para rodar o teste de infra, execute o comando `make test-infra`. Ele usa o Docker da sua máquina e o Node.js, com as dependências instaladas por `npm ci`.

> Para saber mais sobre teste de infraestrutura recomendo o texto [What Is Infrastructure Testing And Why Is It Needed](https://www.softwaretestinghelp.com/infrastructure-testing-tutorial/).

### 💥💻 Lint

[![JavaScript Style Guide](https://img.shields.io/badge/code_style-standard-brightgreen.svg)](https://standardjs.com)

Usamos o [standard](https://www.npmjs.com/package/standard) como linter e formatter do código e [lint-staged](https://www.npmjs.com/package/lint-staged) para forçar lint das alterações que estão em staged do git.

Execute `npm run lint` para padronizar os arquivos.

Execute `npm run lint:fix` para corrigir automaticamente os problemas encontrados pelo lint.

> O commit é abortado caso esse padrão não seja seguido

### 💥💻 Commit

[![Commitizen friendly](https://img.shields.io/badge/commitizen-friendly-brightgreen.svg)](http://commitizen.github.io/cz-cli/)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-yellow.svg)](https://conventionalcommits.org)

As mensagens de commit devem seguir o padrão do _conventional commit_.

Para saber mais, acesse esses links:
- [Especificação do Conventional Commit](https://www.conventionalcommits.org/)
- [Regras do @commitlint/config-conventional](https://github.com/conventional-changelog/commitlint/tree/master/%40commitlint/config-conventional).

Execute `npm run commit` para ter um painel interativo que permite seguir o padrão de commit de forma fácil.

> O commit é abortado caso esse padrão não seja seguido

O commitlint também roda no CI, sobre os commits de cada push no `beta` e na `trunk`, e recusa a primeira linha com mais de 100 caracteres. No merge pelo GitHub, o título digitado no merge (com o ` (#N)` que o GitHub acrescenta) vira essa primeira linha. Um commit recusado faz o job `release` ser pulado: na `trunk`, o release estável não sai e a produção não recebe o deploy.

### 💥 Dockerfile lint

É utilizado o linter [Hadolint - Haskell Dockerfile Linter](https://github.com/hadolint/hadolint) para garantir que os Dockerfile de [produção e desenvolvimento](../Dockerfile), [serverest.dev](../Dockerfile.gcloud) e [teste](../test/Dockerfile.test) seguem as melhores práticas em sua estrutura.

---

## Entrega contínua

[![semantic-release](https://img.shields.io/badge/%20%20%F0%9F%93%A6%F0%9F%9A%80-semantic--release-e10079.svg)](https://github.com/semantic-release/semantic-release)

A publicação de novas versões no [NPM](https://www.npmjs.com/package/serverest), no [Docker](https://hub.docker.com/r/paulogoncalvesbh/serverest) e no [serverest.dev](https://serverest.dev/) é feita automaticamente após a execução com sucesso de todas as etapas da pipeline de [entrega contínua](./workflows/continuous_delivery.yml).

É utilizada a lib [Semantic-release](https://github.com/semantic-release/semantic-release) com personalizações no arquivo [.releaserc.js](../.releaserc.js).

| NPM dist-tag | branch |
|:---:|:---:
| @latest | trunk
| @beta | beta

Para ver todo o passo a passo da entrega contínua, como deploy em staging e produção, testes E2E em staging e na revisão nova de produção e rollback automático se algum erro for detectado, acesse: https://github.com/ServeRest/ServeRest/actions/workflows/deploy-online-serverest.yml

Para aprofundar sobre como é feita a publicação do _ServeRest_, leia o texto '[Entrega contínua no ServeRest](https://github.com/PauloGoncalvesBH/entrega-continua-no-serverest)'. _(desatualizado)_

### Deploy em produção: revisão sem tráfego e vigia

A revisão nova é testada na infraestrutura de produção antes de receber tráfego e fica sob vigia por 60 minutos depois de recebê-lo.

Só um release estável da trunk chega à produção: o run precisa ser de uma tag `vX.Y.Z`, sem sufixo, cujo commit está na trunk. Um release beta, um `workflow_dispatch` de um ramo ou uma tag estável fora da trunk fazem só o staging; o job `check-production-release` deixa um aviso dizendo por quê. Para refazer à mão o deploy de produção de um release, dispare o workflow escolhendo a tag dele em "Use workflow from", e não a trunk.

Antes do tráfego ela passa pela suíte E2E inteira, a mesma do staging (`make test-e2e-canary` com `SERVEREST_URL` na URL da tag), com a configuração do serviço de produção e o `ENVIRONMENT` serverest.dev. É só ali que o robots.txt que libera os buscadores, o sitemap e o canonical com https://serverest.dev são testados antes de alguém vê-los. O alvo recusa rodar sem `SERVEREST_URL`, para a suíte, que cria e apaga dados, nunca cair em serverest.dev por padrão.

O E2E, no staging e na revisão nova, só passa com um mínimo de testes passando e nenhum falhando: uma suíte que roda poucos testes também sai com código 0. O mínimo (`E2E_MIN_PASSING` no workflow) é a contagem exata da suíte, para que um teste não suma sem ninguém ver: quem remove teste baixa o número de propósito, quem adiciona deve subir. Depois do E2E, a instância da revisão nova, que é a que recebe o tráfego, precisa guardar só a semente: `.github/scripts/conferir-semente.sh` compara `/usuarios`, `/produtos` e `/carrinhos`, documento a documento e campo a campo, com os arquivos de `src/data`. Um cadastro que a limpeza da suíte não apagou, ou um registro da semente alterado (a senha de fulano@qa.com, o estoque de um produto depois de uma compra), iria para a produção.

Por fim, os logs da revisão desde a criação são lidos no Cloud Logging: uma linha de OOM (`Memory limit of`), uma resposta 5xx, ou uma leitura que falha, impede a promoção. A vigia conta os sinais só desde a promoção, então um OOM ou um 5xx durante o E2E ficaria de fora dela. Nenhum teste do E2E provoca 5xx de propósito (os que provocam usam stub e ficam fora do E2E com `@skipE2E`), então aqui um 5xx basta, enquanto a vigia tolera até 4 vindas do público.

Depois da promoção não roda teste em serverest.dev: o E2E já passou na revisão nova. A conferência de roteamento só prova o que a URL da tag não prova, o domínio, o TLS e a troca de tráfego: espera `GET /version` responder a versão do release e lê `GET /usuarios` filtrado pelo `_id` do usuário da semente. Só leitura, sem gravar dado de teste na produção e sem baixar a lista inteira.

Não é um canário por porcentagem de tráfego. Cada instância do Cloud Run tem o seu NeDB em memória: um `POST` numa revisão e o `GET` seguinte na outra responderiam 404, e a afinidade de sessão do Cloud Run usa cookie, que os clientes de API não enviam. Dividir por IP exigiria um Load Balancer, que custa mais do que o projeto economiza.

```
deploy-online-serverest.yml
  conferência da tag: só vX.Y.Z com o commit na trunk segue para a produção
  → cancelamento da vigia anterior de produção, se ainda roda
  → deploy sem tráfego, com a tag canario
  → E2E completo na URL da tag, com o mínimo de testes (falhou: issue, a produção não foi tocada)
  → conferência da semente na revisão nova (sobrou, faltou ou mudou dado: issue, a produção não foi tocada)
  → conferência de OOM e 5xx nos logs da revisão nova (achou ou não leu: issue, a produção não foi tocada)
  → promoção da revisão nova para 100% do tráfego (falhou: rollback e issue)
  → conferência de roteamento em https://serverest.dev, só leitura (falhou: rollback e issue)
  → remoção da tag canario e disparo da vigia
  → no fim, issue se o caminho de produção terminou mal sem a issue de outra etapa (deploy que falha ou é
    cancelado, run cancelado depois da promoção, vigia que não foi disparada, rollback que falha, tag
    production do Pact que não foi posta ou não voltou); se a issue da promoção já existe, vira comentário nela

vigiar-producao.yml, à parte
  → um ciclo a cada 5 min por 60 min
  → rollback para a revisão anterior, só por sinal forte
  → issue quando pede ação, termina sem veredito ou é cancelada (menos pelo deploy seguinte)
```

A vigia lê no Cloud Logging os logs da revisão nova desde a promoção e consulta `GET https://serverest.dev/version`. O rollback acontece com 1 linha de OOM, com 5 ou mais respostas 5xx ou com 2 sondas seguidas sem a versão do release. Reinício de container, memória e latência não revertem; os monitores do Datadog avisam deles. Quando a vigia não consegue ler os logs, o veredito é inconclusivo: abre issue e a revisão nova continua com o tráfego. A cada ciclo a vigia confere se a revisão ainda serve 100%: se um deploy mais novo ou uma mudança à mão trocou a revisão, ela termina como substituida e não reverte nada. A revisão anterior é a que servia 100% antes do deploy; ela está escalada a zero, então a primeira requisição depois do rollback espera de 10 a 12 segundos.

Todo rollback que troca o tráfego, no deploy ou na vigia, também devolve a tag `production` do Pact Broker à versão da revisão anterior (`.github/scripts/reverter-tag-pact.sh`). A versão do provider no broker é o commit, e o commit de cada revisão sai da tag da imagem dela (`gcr.io/serverest/app:<commit>`). No deploy, esse job espera o que marca a tag na promoção, para não tirá-la antes de ela ser criada. Se a versão anterior não está no broker, a tag sai da revertida mesmo assim e o job falha dizendo o que não deu.

Uma vigia cancelada antes do veredito, à mão ou por timeout, também abre issue: a revisão nova fica com o tráfego e sem vigia. O cancelamento que o deploy seguinte faz é o esperado e não abre issue, porque o deploy dispara uma vigia nova; a vigia reconhece esse caso por haver um run do deploy em andamento cujo job `deploy-production`, o que cancela a vigia, está rodando ou já passou. Um release beta, um dispatch de ramo ou um run ainda no staging não contam.

A vigia roda num workflow próprio, com um grupo de concorrência por serviço, e não prende a fila do deploy nem atrasa a migração: ela começa depois da promoção. Cada deploy de produção começa cancelando a vigia que ainda roda, e espera até 5 min os jobs dela que mexem no tráfego (Watch e Rollback) terminarem, para que um rollback antigo não troque o tráfego no meio do deploy novo; a vigia cancelada não reverte. A issue da vigia cancelada não entra nessa espera. O GitHub guarda só um run pendente por grupo de concorrência e cancela o pendente mais antigo; com a vigia dentro do deploy, um release beta poderia cancelar a promoção pendente de um release de trunk.

A promoção e o rollback do deploy conferem o tráfego antes de mexer nele, como a vigia: refazer os jobs de um run antigo ("Re-run failed jobs") não pode mandar o tráfego para uma revisão velha. A promoção só troca se a revisão com 100% ainda é a anterior lida pelo run (se já é a nova, não faz nada, e a vigia conta os sinais desde a criação da revisão nova; em qualquer outro estado, falha sem tocar no tráfego). Quando outra revisão tem 100%, o run é antigo: a issue diz que a produção não foi tocada, sem o comando de rollback. O rollback só troca se a revisão nova do run ainda tem tráfego; se não tem, termina como substituida, sem comentário na issue e sem mexer na tag do Pact.

Efeito colateral do deploy sem tráfego: o serviço `app` deixa de seguir a última revisão. Uma revisão criada à mão ou por mudança de variável de ambiente no console não recebe tráfego sozinha; é preciso promovê-la com `update-traffic`.

Rollback manual, para um problema que apareça depois da vigia (as revisões estão na issue do deploy ou em `gcloud run revisions list --service app --region us-central1`):

```
gcloud run services update-traffic app --region us-central1 --to-revisions <revisão anterior>=100
```

### Retenção de imagens e arquivos de build no GCP

As imagens do serverest.dev ficam no Artifact Registry, no repositório `gcr.io` do projeto `serverest`, e cada release, beta ou estável, grava uma imagem nova de cerca de 180 MiB. Para o armazenamento não crescer sem limite, o repositório tem duas regras de limpeza, que o GCP aplica uma vez por dia:

| Regra | Ação |
|:---|:---|
| `apagar-mais-de-14-dias` | Apaga qualquer versão, com ou sem tag, criada há mais de 14 dias |
| `manter-10-recentes` | Mantém as 10 versões mais recentes de cada imagem (pacote), mesmo as que têm mais de 14 dias |

A regra que mantém vence a que apaga: a imagem do release em produção e as dos releases anteriores ficam enquanto estiverem entre as 10 mais recentes. Uma imagem apagada não volta: o Artifact Registry não tem lixeira.

Apagar a imagem não quebra a revisão que serve o tráfego: o Cloud Run importa a imagem no deploy e mantém a cópia dela enquanto a revisão serve tráfego ([documentação](https://cloud.google.com/run/docs/deploying)). Para a revisão anterior, que fica com 0% depois da promoção, a documentação não garante a cópia, então o rollback depende de a imagem dela ainda estar no registry. Ela está enquanto o release anterior de produção ficar entre as 10 versões mais recentes; se depois dele houver 10 versões mais novas da imagem (cada release, beta ou estável, cria uma) e ele tiver mais de 14 dias, a imagem dele é apagada, e aí o rollback para essa revisão pode não conseguir subir instância (não verificado). O `reverter-tag-pact.sh` lê o commit no nome da imagem gravado na revisão e não consulta o registry. Criar uma revisão nova a partir de uma imagem apagada não é possível: para isso, refaça o release.

O bucket `serverest_cloudbuild` guarda o código que o Cloud Build recebe em cada build (`source/*.tgz`). Ele só é usado durante o build, então uma regra de ciclo de vida apaga os objetos com mais de 30 dias.

Essas regras ficam no GCP e não neste repositório: quem mudar uma delas no console precisa atualizar esta seção.

## Documentação

A documentação, disponibilizada nas URLs <https://serverest.dev> e <http://localhost:3000>, é editada no arquivo [swagger.json](../docs/swagger.json).

Para atualizar:
1. Acesse o arquivo [swagger.json](../docs/swagger.json) e o edite de acordo com sua necessidade.
1. Execute o comando `make run-dev` para acompanhar o status da documentação alterada na URL <http://localhost:3000>.

## Reconhecimento de contribuição

<!-- ALL-CONTRIBUTORS-BADGE:START - Do not remove or modify this section -->
![All Contributors](https://img.shields.io/badge/all_contributors-15-orange.svg?style=for-the-badge)
<!-- ALL-CONTRIBUTORS-BADGE:END -->

Todos aqueles que contribuíram com o projeto, independente do tipo de contribuição, devem ser reconhecidos.

Por isso, utilizamos o bot [@all-contributors](https://allcontributors.org/docs/en/bot/overview), que cria um Pull Request atualizando a seção de [contribuidores no README](../README.md/#contributors-).

Para entender como utilizar, basta acessar as [intruções de uso do bot](https://allcontributors.org/docs/en/bot/usage).
