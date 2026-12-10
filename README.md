# Reading Tracker

Aplicação web para gerenciar autores, livros e histórico de leituras. Trabalho #2 de **Programação Web — DCE701, UNIFAL-MG, 2026/2**.

**Entrega 2:** API REST em Java 21/Spring Boot 4 com banco H2 em arquivo; o frontend em HTML, CSS e JavaScript puros é servido pelo próprio Spring Boot e usa a API para todos os dados. **Entrega 1:** somente frontend, com persistência no `localStorage` (tag `delivery-1`).

[Executar o projeto](#como-executar) · [API REST](#api-rest) · [Requisitos](#requisitos-obrigatórios) · [Testes e aceite](#testes-e-aceite) · [Processo SDD e uso de IA](#processo-sdd-e-uso-de-inteligência-artificial)

## Como executar

É necessário apenas **Java 21 ou superior** (testado com OpenJDK 21.0.13). Maven não precisa ser instalado: o projeto inclui o Maven Wrapper. Não há Node.js, npm nem build de frontend.

### 1. Obter o código

```bash
git clone https://github.com/anafreiria/ReadingTracker.git
cd ReadingTracker
```

Sem Git: no GitHub, selecione **Code → Download ZIP**, extraia o arquivo e abra a pasta extraída.

### 2. Iniciar a aplicação

Na raiz do projeto (pasta com `pom.xml`):

```bash
./mvnw spring-boot:run
```

No Windows:

```powershell
.\mvnw.cmd spring-boot:run
```

A primeira execução baixa as dependências e pode levar alguns minutos. Quando o log mostrar `Started ReadingTrackerApplication`, abra **http://localhost:8080**. `Ctrl+C` encerra a aplicação. Se a porta 8080 estiver ocupada, use `./mvnw spring-boot:run -Dspring-boot.run.arguments=--server.port=8081` e abra a porta escolhida.

### 3. Conferir o funcionamento

- Navegue entre **Reading History**, **Books** e **Authors**. A base inicial contém 143 leituras, 143 livros e 101 autores.
- Crie um registro, pare a aplicação (`Ctrl+C`) e inicie de novo: a alteração continua salva.
- **Reset data**, no rodapé, pede confirmação e restaura a base oficial pelo endpoint `POST /api/reset`.

### Banco de dados

- Os dados ficam em H2 no arquivo `./data/readingtracker.mv.db`, criado na primeira execução e ignorado pelo Git.
- O `seed.json` oficial é carregado **somente quando o banco está vazio**; nas execuções seguintes as alterações são preservadas.
- Os IDs são gerados pelo banco. Depois de um reset os registros recebem IDs novos, maiores que os anteriores; o frontend não depende de IDs fixos. Para recomeçar do ID 1, pare a aplicação, apague a pasta `data/` e inicie de novo.
- Console H2 (opcional): **http://localhost:8080/h2-console**, com JDBC URL `jdbc:h2:file:./data/readingtracker`, usuário `sa` e senha vazia.

## Funcionalidades

| Área | O que permite fazer |
|---|---|
| Authors | Cadastrar, consultar, editar e excluir autores; bloquear exclusão de autor vinculado a livros |
| Books | Gerenciar livros, selecionar autores/temas, criar temas e consultar detalhes e histórico |
| Readings | Cadastrar e editar leituras, registrar releituras independentes e excluir registros |
| Status | Aplicar as regras de ano, nota e prioridade, com confirmação antes da remoção de ano/nota em transições incompatíveis |
| Reading History | Ordenar por título, autores, status, ano e nota; manter valores ausentes ao final |
| Persistência | Salvar alterações no servidor (banco H2 em arquivo) e restaurar os dados oficiais mediante confirmação |

O livro pode ser salvo apenas com título ou junto com sua primeira leitura em um único **Save** (uma única requisição e transação). **Create theme** salva o tema imediatamente, mesmo se o cadastro do livro for cancelado. Excluir um livro exige confirmação e informa quantas leituras serão removidas. Para registrar uma releitura, use **Add reading**: a leitura anterior é preservada.

A interface e os valores controlados estão em inglês dos Estados Unidos. Títulos e nomes de autores permanecem no idioma original.

## API REST

Todas as rotas usam JSON e ficam sob `/api`; o frontend usa URLs relativas. Os registros têm o mesmo formato do `seed.json`. As listas vêm ordenadas por `id`.

| Método | Caminho | Sucesso | Erros |
|---|---|---|---|
| GET | `/api/countries` | 200 lista | — |
| GET | `/api/themes` | 200 lista | — |
| POST | `/api/themes` | 201 tema | 400, 409 nome duplicado |
| GET | `/api/themes/{id}` | 200 tema | 400, 404 |
| GET | `/api/authors` | 200 lista | — |
| POST | `/api/authors` | 201 autor | 400, 409 nome duplicado |
| GET | `/api/authors/{id}` | 200 autor | 400, 404 |
| PUT | `/api/authors/{id}` | 200 autor | 400, 404, 409 |
| DELETE | `/api/authors/{id}` | 204 | 404, 409 autor vinculado a livros |
| GET | `/api/books` | 200 lista | — |
| POST | `/api/books` | 201 livro (com `firstReading` opcional) | 400 |
| GET | `/api/books/{id}` | 200 livro | 400, 404 |
| PUT | `/api/books/{id}` | 200 livro | 400, 404 |
| DELETE | `/api/books/{id}` | 204, exclui também as leituras | 404 |
| GET | `/api/books/{id}/readings` | 200 leituras do livro | 404 |
| POST | `/api/books/{id}/readings` | 201 leitura | 400, 404 |
| GET | `/api/readings` | 200 lista | — |
| GET | `/api/readings/{id}` | 200 leitura | 400, 404 |
| PUT | `/api/readings/{id}` | 200 leitura | 400, 404 |
| DELETE | `/api/readings/{id}` | 204 | 404 |
| POST | `/api/reset` | 204, restaura o seed | 500 |

Toda falha usa o corpo `{status, message, errors}`. Em 400, `errors` traz um item por campo inválido, com as mesmas mensagens exibidas pela interface; 404 e 409 trazem `errors: []`. `PUT` substitui o registro inteiro. Método não suportado responde 405 e rota inexistente em `/api` responde 404, no mesmo formato.

Exemplos reais (IDs de um banco recém-criado):

**Autores**

```http
POST /api/authors
Content-Type: application/json

{"name": "Lygia Fagundes Telles", "countryId": 3, "birthDate": "1918-04-19", "deathDate": "2022-04-03"}
```

```http
HTTP/1.1 201 Created
Location: /api/authors/102

{"id": 102, "name": "Lygia Fagundes Telles", "countryId": 3, "birthDate": "1918-04-19", "deathDate": "2022-04-03"}
```

```http
POST /api/authors
Content-Type: application/json

{"name": "", "birthDate": "2025-02-30"}
```

```http
HTTP/1.1 400 Bad Request

{"status": 400, "message": "Validation failed", "errors": [
  {"field": "name", "message": "This field is required."},
  {"field": "birthDate", "message": "Enter a valid date in YYYY-MM-DD format."}]}
```

```http
DELETE /api/authors/4
```

```http
HTTP/1.1 409 Conflict

{"status": 409, "message": "Author is linked to 6 book(s): Noites Brancas, The Brothers Karamazov, The Dream of a Ridiculous Man, The House of the Dead, The Crocodile, The Idiot", "errors": []}
```

**Livros** — livro e primeira leitura em uma única requisição (FR-03):

```http
POST /api/books
Content-Type: application/json

{"title": "Rites of Passage", "authorIds": [64], "publicationYear": 1980, "form": "Novel", "mode": "Prose",
 "content": "Fiction", "themeIds": [],
 "firstReading": {"status": "Want to read", "priority": "High", "recommendedBy": "Teco",
                  "yearRead": null, "grade": null, "notes": null}}
```

```http
HTTP/1.1 201 Created
Location: /api/books/144

{"id": 144, "title": "Rites of Passage", "authorIds": [64], "publicationYear": 1980, "form": "Novel",
 "mode": "Prose", "content": "Fiction", "themeIds": []}
```

**Leituras**

```http
GET /api/books/144/readings
```

```http
HTTP/1.1 200 OK

[{"id": 144, "bookId": 144, "status": "Want to read", "yearRead": null, "grade": null,
  "recommendedBy": "Teco", "priority": "High", "notes": null}]
```

```http
PUT /api/readings/144
Content-Type: application/json

{"bookId": 144, "status": "Read", "yearRead": 2026, "grade": 8.5, "recommendedBy": "Teco", "priority": null, "notes": "Loved it."}
```

```http
HTTP/1.1 200 OK

{"id": 144, "bookId": 144, "status": "Read", "yearRead": 2026, "grade": 8.5, "recommendedBy": "Teco", "priority": null, "notes": "Loved it."}
```

```http
PUT /api/readings/144
Content-Type: application/json

{"bookId": 144, "status": "Paused", "yearRead": 2024, "grade": 7.3, "priority": "High"}
```

```http
HTTP/1.1 400 Bad Request

{"status": 400, "message": "Validation failed", "errors": [
  {"field": "yearRead", "message": "Year read is only allowed when status is Read or Abandoned."},
  {"field": "grade", "message": "Grade is only allowed when status is Read or Abandoned."},
  {"field": "grade", "message": "Grade must be between 0 and 10 in steps of 0.5."},
  {"field": "priority", "message": "Priority is only allowed when status is Want to read."}]}
```

## Equipe

| Integrante | Matrícula |
|---|---|
| Ana Flavia Freiria | 2024.1.08.001 |
| Aurelio Junior | 2024.2.08.008 |
| Otávio de Oliveira | 2025.1.08.034 |
| Pedro Luccas | 2022.2.08.009 |
| Raissa Peret | 2024.1.08.021 |


A composição da equipe deve ser mantida entre as duas entregas. Cada integrante deve contribuir com commits e compreender o código apresentado.

### Divisão de responsabilidades

| Frente | Integrantes | Responsabilidades principais |
|---|---|---|
| Frontend | Ana Flavia Freiria e Otávio de Oliveira | Telas, HTML/CSS/JavaScript, validações no navegador, localStorage na entrega 1 e integração com a API na entrega 2 |
| Backend | Aurelio Junior, Pedro Luccas e Raissa Peret | API Spring Boot, regras e validações no servidor, banco persistente, importação do seed e restauração |

Integração, testes de aceitação, documentação, declaração de uso de IA, revisão e preparação das entregas são responsabilidades compartilhadas. Durante a primeira etapa, Aurelio, Pedro e Raissa também preparam o backend e apoiam a revisão e os testes do frontend.

## Requisitos obrigatórios

O checklist registra a implementação das funcionalidades. Os limites da validação estão em [Testes e aceite](#testes-e-aceite).

| ID | Requisito | Entrega 1 | Entrega 2 |
|---|---|---|---|
| FR-01 | CRUD de autores e bloqueio de exclusão de autor vinculado | Implementado | Implementado |
| FR-02 | CRUD de livros, seleção de autores e temas e criação de tema | Implementado | Implementado |
| FR-03 | CRUD de leituras, cadastro combinado e exclusão em cascata confirmada | Implementado | Implementado |
| FR-04 | Fluxo de status e compatibilidade de ano, nota e prioridade | Implementado | Implementado |
| FR-05 | Histórico ordenável e tratamento de valores ausentes | Implementado | Implementado |
| FR-06 | Validações da seção 4 no navegador e no servidor, com mensagens junto aos campos | Implementado | Implementado |
| FR-07 | Seed no primeiro uso, preservação de alterações após reinício e Reset data | Implementado | Implementado |

Os exercícios FR-08 a FR-18 são opcionais e não pontuados; nenhum é declarado como implementado.

## Organização e tecnologias

```text
pom.xml, mvnw, mvnw.cmd, .mvn/        # Maven Wrapper: ./mvnw spring-boot:run
src/main/java/br/edu/unifal/readingtracker/
├── controller/     # Rotas HTTP e códigos de status; sem regras de negócio
├── service/        # Regras da seção 4, validadores e transações
├── repository/     # Spring Data JPA, um por entidade
├── model/          # Entidades JPA e valores controlados (enums)
├── dto/, mapper/   # Formato JSON do seed.json e conversão entidade <-> DTO
├── exception/      # Formato {status, message, errors} e tratamento global
├── seed/           # Carga do seed.json com banco vazio e reutilizada pelo reset
└── config/         # Mensagens de validação e relógio (America/Sao_Paulo)
src/main/resources/
├── application.properties   # H2 em arquivo (./data), console H2
├── seed.json                # Cópia idêntica de materiais/seed.json
└── static/                  # Frontend servido em http://localhost:8080
    ├── index.html, css/styles.css
    └── js/
        ├── store.js        # Único módulo que acessa dados: fetch na API REST
        ├── validation.js   # Regras de domínio e planejamento de mudança de status
        ├── app.js, ui.js, strings.js, constants.js
        ├── forms/          # Formulários
        └── pages/          # Autores, livros e histórico
```

**Backend:** Java 21, Spring Boot 4 (Spring Web, Spring Data JPA, H2 e console H2). Sem Lombok nem bibliotecas fora da lista permitida. **Frontend:** módulos ES, Fetch API e JSON, sem frameworks nem build. As páginas acessam os dados somente pelas funções assíncronas de `store.js`; nenhum dado da aplicação fica no `localStorage`. O [roteiro do backend](docs/ROTEIRO_BACKEND.md) detalha arquitetura, contrato e regras; o [guia do frontend](docs/GUIA_FRONTEND.md) descreve os módulos da interface.

Os materiais oficiais estão em `materiais/`. A cópia em `src/main/resources/seed.json` é idêntica ao seed fornecido. O JSON contém 135 temas, embora o guia cite 132; o arquivo oficial foi preservado.

## Testes e aceite

**Backend** (só Java 21):

```bash
./mvnw verify
```

Testes de integração com MockMvc e H2 em memória cobrem cada endpoint e código HTTP, as regras de validação da seção 4, as 25 combinações de status, o reset (inclusive falha no meio, com rollback), a persistência após reinício com H2 em arquivo e que **todo registro do seed passa nas regras do servidor**.

**Frontend contra a API** (Java 21, **Node.js 24+ e Chrome**):

```bash
node scripts/check-frontend.mjs
```

O script confere a sintaxe dos módulos, roda os testes de domínio e do `store.js` em Node, empacota a aplicação, sobe o Spring Boot numa porta livre com banco em pasta temporária e executa os testes no Chrome: FR-01 a FR-07, as 25 transições de status, responsividade (360 a 1280 px), teclado, foco, contraste e zoom de 200%. Não exige instalação npm; `CHROME_BIN` permite indicar o executável do Chrome. Esses requisitos são exclusivos dos testes, não da execução da aplicação.

Os workflows [Backend](.github/workflows/backend.yml) e [Frontend](.github/workflows/frontend.yml) rodam em PRs e pushes para `hml` e `main`. As evidências da Entrega 1 estão nos [resultados de QA](docs/reports/FR-QA-01-revisao.md) e no [registro do aceite humano](docs/reports/E1-aceite-humano-ana.md).

### Validação local da Entrega 2 (10/12/2026)

Em Windows, `.\mvnw.cmd verify` concluiu com **BUILD SUCCESS**. A execução de `node scripts/check-frontend.mjs` também terminou com **Frontend checks passed**: 28 testes de Node.js e 446 verificações no Chrome (474 verificações aprovadas no total), sem falhas registradas. Os cenários automatizados abrangem CRUD, validações, integração com a API, reset, acessibilidade, responsividade e as 25 combinações de status.

**Limites:** a automação usou Linux/Chrome e viewports de 360, 390, 768 e 1280 pixels, incluindo emulação. Não representa teste em aparelho físico, certificação WCAG ou validação com leitor de tela, Safari/iOS ou Firefox.

## Processo SDD e uso de inteligência artificial

**Ana Flavia Freiria e Otávio de Oliveira adotaram SDD (Spec-Driven Development), com a especificação estruturada antes da implementação.** Conforme o processo adotado pela dupla:

1. As issues e os cartões do backlog, junto com o enunciado e a documentação do trabalho, orientaram a elaboração de um **PRD** com escopo, regras, critérios de aceite e plano de validação.
2. A implementação seguiu o PRD, a organização do projeto e as restrições de tecnologia do enunciado, com apoio de IA na geração e adaptação de código.
3. As alterações foram verificadas com testes automatizados e validação humana, com resultados e limitações registrados na documentação.
4. O trabalho foi enviado em branches por tarefa e apresentado em **pull requests**. Ana realizou o **code review antes da aprovação e integração na main**, conferindo os requisitos, o código e as evidências de validação e solicitando correções quando necessárias.

**A IA foi utilizada na implementação**, além de apoiar a especificação, a documentação, os testes e a investigação de falhas. Seu uso foi documentado e submetido à revisão humana. A equipe mantém a responsabilidade pelas decisões, pela validação e pela compreensão do código entregue, conforme a seção 10 do [enunciado oficial](materiais/Reading_Tracker_Web_Application.pdf).

| Ferramenta | Finalidade | Partes afetadas |
|---|---|---|
| ChatGPT / Codex | Análise de requisitos e PRDs; geração e adaptação do frontend; validações e persistência; testes automatizados e CI; diagnóstico e correção de falhas; revisão assistida e documentação | `src/main/resources/static/`, antigo `frontend/` (exceto seed oficial), `tests/`, `scripts/`, `.github/workflows/`, `README.md` e `docs/` |
| Claude Code (Claude Opus) | Revisão dos PRs do backend; correção da carga do seed antes de o servidor aceitar requisições; testes do reset; integração do `store.js` com a API; adaptação dos testes de navegador para rodarem contra a API; CI; documentação da Entrega 2 | `src/main/java/.../seed/`, `src/test/`, `src/main/resources/static/js/`, `tests/`, `scripts/`, `.github/workflows/`, `README.md` e `docs/` |

Os enunciados e o seed foram obtidos do Moodle. A equipe revisa e deve conseguir explicar o código produzido com assistência de IA. As evidências do processo estão nos [PRDs](docs/specs/), no histórico de commits e nos [pull requests](https://github.com/anafreiria/ReadingTracker/pulls).

## Entregas e autoavaliação

| Etapa | Prazo — horário de Brasília | Escopo | Valor |
|---|---|---|---|
| Entrega 1 | **20/11/2026 às 23h59** | Frontend, FR-01 a FR-07 e localStorage | 5,0 |
| Entrega 2 | **11/12/2026 às 23h59** | API REST, persistência e frontend integrado | 5,0 |

A autoavaliação acordada pela equipe para a Entrega 1 é **5,0/5,0**, com [justificativa por critério e pendências](docs/reports/FR-DOC-01-autoavaliacao.md). É uma estimativa da equipe; a nota cabe ao professor.

A submissão exige repositório GitHub público e tag `delivery-1` no commit avaliado, enviada antes do prazo. Um integrante envia o link do repositório e a autoavaliação para **pagliares@bcc.unifal-mg.edu.br**, com os demais em cópia e assunto `Reading Tracker – Delivery 1 – [nomes dos estudantes]`. **A Entrega 1 não exige vídeo.**

A Entrega 2 exige Java 21+, Spring Boot 4.x, API REST, persistência em banco e frontend integrado, além de **vídeo de até 15 minutos acessível sem login** e tag `delivery-2`. **Vídeo:** [Apresentação final da Entrega 2](https://drive.google.com/file/d/1h2-6GCM82x4s4njoMNq4T9T39_12Iq7n/view). O planejamento e o checklist final estão no [roteiro do backend](docs/ROTEIRO_BACKEND.md#10-checklist-final-da-entrega-2).

A autoavaliação acordada pela equipe para a Entrega 2 é **5,0/5,0**. É uma estimativa da equipe; a nota final cabe ao professor.

### Submissão da Entrega 2

- Publicar o frontend e o backend integrados em um **repositório GitHub público**, com o README atualizado.
- Criar e enviar a tag `delivery-2` apontando para o commit final avaliado.
- Disponibilizar o vídeo de apresentação (até 15 minutos) com acesso **sem necessidade de login**.
- Registrar a **autoavaliação da equipe (0,0 a 5,0)**, conforme o resultado efetivamente acordado pelo grupo.
- Um integrante envia o repositório, o vídeo e a autoavaliação para **pagliares@bcc.unifal-mg.edu.br**, com os demais integrantes em cópia e assunto `Reading Tracker – Delivery 2 – [nomes dos estudantes]`.

## Documentação

- [Enunciado oficial — Reading Tracker Web Application](materiais/Reading_Tracker_Web_Application.pdf), atualizado em 16/10/2026.
- [Repositório](https://github.com/anafreiria/ReadingTracker).
- [Guia de desenvolvimento do frontend](docs/GUIA_FRONTEND.md).
- [Contratos de dados e validação](docs/CONTRATOS_DADOS.md).
- [Especificações e critérios de aceite](docs/specs/).
- [Relatórios e evidências](docs/reports/).
