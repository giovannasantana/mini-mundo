# Mini Mundo

Projeto de laboratório para avaliação técnica: login com JWT, CRUD de projetos e CRUD de tarefas associadas a projetos. As especificações originais estão em [`docs/`](docs).

- **Backend:** Java 21, Spring Boot 3.3, Spring Security, Spring Data JPA
- **Autenticação:** JWT (HS256, expiração configurável) com senha criptografada em BCrypt e invalidação do token no logout
- **Banco de dados:** H2 em arquivo por padrão; PostgreSQL via variáveis de ambiente
- **Frontend:** SPA em JavaScript puro, servida pelo próprio backend em `/`

## Funcionalidades

| Área | O que existe |
| --- | --- |
| Login | Cadastro (nome, e-mail, senha + confirmação), login, logout, validação em tempo real, e-mail duplicado, redirecionamento de usuários autenticados |
| Projetos | Criar, listar, ver, editar, excluir; nome único por usuário; status Ativo/Inativo; orçamento opcional; pesquisa e filtro por status; exclusão bloqueada se houver tarefas; progresso por tarefas concluídas |
| Tarefas | Criar, listar, ver, editar, excluir dentro de um projeto; datas validadas; predecessora no mesmo projeto (sem ciclos); exclusão bloqueada se for predecessora; marcar como concluída; busca por descrição/projeto/status |

Cada usuário enxerga e altera somente os próprios projetos e tarefas.

## API

| Método | Rota | Descrição |
| --- | --- | --- |
| POST | `/auth/register` | Cria usuário (`name`, `email`, `password`) |
| POST | `/auth/login` | Retorna `{ token, expiresAt, user }` |
| POST | `/auth/logout` | Invalida o token atual |
| GET | `/auth/me` | Usuário autenticado |
| GET, POST | `/api/projects` | Lista (`search`, `status`) e cria |
| GET, PUT, DELETE | `/api/projects/{id}` | Detalhe, edição e exclusão |
| GET, POST | `/api/tasks` | Lista (`projectId`, `status`, `search`) e cria |
| GET, PUT, DELETE | `/api/tasks/{id}` | Detalhe, edição e exclusão |
| PATCH | `/api/tasks/{id}/status` | Atualiza o status (`COMPLETED` ou `PENDING`) |

Todas as rotas `/api/**` exigem o cabeçalho `Authorization: Bearer <token>`.

## Desenvolvimento (somente Docker)

Não é necessário instalar Java, Maven ou banco de dados. Basta ter Docker e Docker Compose.

```bash
docker compose -f docker-compose.dev.yml up --build
```

- Aplicação: http://localhost:8080
- PostgreSQL: `localhost:5432` (usuário/senha/base `minimundo`)
- O código-fonte é montado no contêiner e o cache do Maven fica em um volume. Reinicie o serviço `app` para aplicar mudanças no backend.

Rodar os testes:

```bash
docker compose -f docker-compose.dev.yml --profile test run --rm test
```

## Executar a imagem publicada no Docker Hub

```bash
cp .env.example .env
```

Edite o `.env` e defina `DOCKER_IMAGE` (ex.: `meuusuario/mini-mundo`), `IMAGE_TAG` e um `JWT_SECRET` com pelo menos 32 caracteres. Depois:

```bash
docker compose up -d
```

Acesse http://localhost:8080 (ou a porta definida em `APP_PORT`).

Para executar só a imagem, com H2 em um volume:

```bash
docker run -d -p 8080:8080 -e JWT_SECRET="troque-por-um-segredo-com-32-caracteres-ou-mais" -v minimundo-data:/data meuusuario/mini-mundo:latest
```

### Configurações

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `SERVER_PORT` | `8080` | Porta HTTP dentro do contêiner |
| `DB_URL` | H2 em arquivo (`/data/minimundo` na imagem) | URL JDBC, ex.: `jdbc:postgresql://host:5432/minimundo` |
| `DB_USER` / `DB_PASSWORD` | `sa` / vazio | Credenciais do banco |
| `DB_DDL_AUTO` | `update` | Estratégia do Hibernate para o schema |
| `JWT_SECRET` | segredo de desenvolvimento | Segredo HS256, mínimo de 32 caracteres. **Defina em produção** |
| `JWT_EXPIRATION_MINUTES` | `60` | Validade do token |

## Build e execução local sem Docker

Requer Java 21 e Maven.

```bash
mvn test
mvn spring-boot:run
```

## Versionamento e CI/CD

- Commits seguem [Conventional Commits](https://www.conventionalcommits.org/) e o fluxo Gitflow (`feature/*` e `develop` mesclando na branch principal; hotfixes em `hotfix/*`).
- `.github/workflows/ci.yml` roda os testes em pushes e pull requests.
- `.github/workflows/docker-publish.yml` publica a imagem no Docker Hub quando uma tag no padrão abaixo é criada em um commit da branch `master` (ou `main`):

```regex
/^(v|V)?(\d+\.)?(\d+\.)?(\*|\d+).?(hf\d+|Hf\d+|HF\d+)?$/
```

Exemplos válidos: `v1.0.0`, `1.2`, `V2.0.1hf1`. A imagem recebe a tag da release e `latest`.

Configure os secrets do repositório `DOCKERHUB_USERNAME` e `DOCKERHUB_TOKEN` (token de acesso do Docker Hub).

```bash
git tag v1.0.0
git push origin v1.0.0
```
