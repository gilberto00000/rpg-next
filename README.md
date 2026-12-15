# RPG Manager

A aplicação roda com Next.js, React, JavaScript, TypeScript e Tailwind no frontend e Django REST Framework no backend. MongoDB guarda os documentos BSON. O Celery usa Redis para incluir novas contas no grupo Jogadores e enviar links de recuperação de senha.

## Linux com Docker

Instale Docker Engine com Compose v2, Make e Python 3. Na raiz, execute os comandos abaixo.

```sh
make up
make logs
```

O Make cria uma chave aleatória em `.env` se o arquivo ainda não existir. O Compose cria os volumes do MongoDB e dos uploads, prepara as migrações e inicia os serviços. Abra [RPG Manager](http://localhost:3000), escolha **Criar conta** e depois **Nova mesa**. O banco começa vazio. Use o mesmo host para as telas e a API para manter os cookies.

| Comando | Função |
| --- | --- |
| `make test` | Executa unittest e DRF APIClient em banco de teste |
| `make lint` | Executa ESLint e TypeScript |
| `make schema` | Valida e exporta OpenAPI para openapi.yaml |
| `make down` | Para os serviços e preserva volumes |
| `docker compose exec api python manage.py createsuperuser` | Cria administrador. Informe o e-mail como usuário para entrar pela interface |

Execute `make up` após mudar o código para reconstruir as imagens. Os serviços web e API usam as portas locais 3000 e 8000. O Compose é para desenvolvimento. Antes de publicar, configure HTTPS, cookies seguros, servidor WSGI ou ASGI de produção, hosts, origens, acesso ao banco, backups e armazenamento dos uploads. As imagens enviadas são públicas para quem tem o link.

## Linux sem Docker

Use Python 3.14, Node 24 ou mais recente e MongoDB 8 em 127.0.0.1:27017. Execute os comandos abaixo na raiz.

```sh
make init
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
(cd frontend && npm ci --legacy-peer-deps)
set -a
. ./.env
set +a
.venv/bin/python backend/manage.py migrate
.venv/bin/python backend/manage.py runserver
```

Em outro terminal, execute `cd frontend && npm run dev`. Para validar o build, rode `npm run lint && npm run build` em frontend. Para executar os testes na raiz, exporte o mesmo .env e rode `.venv/bin/python backend/manage.py test game`. O Django usa MONGO_URI e MONGO_DB. Sem REDIS_URL, as tarefas são síncronas. Para o processamento assíncrono, exporte REDIS_URL nos dois processos e rode `cd backend && ../.venv/bin/celery -A config worker -l INFO` no ambiente com a chave exportada.

## API e acesso

- [Swagger UI](http://localhost:3000/api/docs/) e [OpenAPI](http://localhost:3000/api/schema/).
- Importe [a coleção do Postman](docs/quest.postman_collection.json). Defina email e password locais, mantenha os cookies habilitados e execute as requisições da raiz em ordem. A pasta Segurança contém exemplos opcionais para uso manual. Para uma conta existente pule o cadastro.
- `GET /api/csrf/` inicia o cookie CSRF. Envie o campo token no cabeçalho X-CSRFToken das mutações. Access e refresh são JWT em cookies HttpOnly. Logout invalida as sessões da conta. As senhas usam o hash do Django.
- `/api/records/{kind}/` lista e cria registros. Use `/{uuid}/` para detalhe, PATCH e DELETE lógico. Os tipos e propriedades seguem [os esquemas](base44/entities). A API aplica regras de dono, mestre, participante e visibilidade. A permissão game.publish_system permite publicar sistemas globais.
- `/api/actions/{action}/` recebe JSON por POST. Ações disponíveis incluem joinTableByCode, getTableMap, moveMapToken, toggleMapDoor, travelThroughConnection e runTableAutomations. O Django restringe os documentos à campanha, executa as regras em Python e grava alterações com Simple History. Operações com vários documentos ainda não são transacionais.

## Estrutura e transição

A versão anterior está preservada em [src](src) e [documentada aqui](docs/base44.md). Os comandos npm da raiz continuam atendendo a versão anterior. O novo frontend usa as telas de src/routes/_authed e os componentes compartilhados via frontend/prepare.mjs. A navegação e o cliente HTTP ficam em frontend/bridge. Edite os originais e reinicie o frontend para regenerar frontend/src. As regras do servidor ficam em backend/game/maps.py e backend/game/automations.py. Reinicie o Django após alterar esses módulos. Não edite frontend/src diretamente.

Não há dados anteriores a importar. As telas colaborativas consultam a API periodicamente. A autenticação local usa e-mail e senha, sem depender de provedores externos.

## Segurança e e-mail

Em **Configurações**, confirme a senha e escolha **Configurar**. Copie a chave para um aplicativo autenticador no modo TOTP, informe o código de seis dígitos e confirme em até cinco minutos. Para desativar, confirme a senha e um código novo. A chave é criptografada com uma chave derivada de DJANGO_SECRET_KEY. Preserve o arquivo .env e faça backup seguro dele. A troca da chave sem recriptografar os registros impede a leitura dos segredos de MFA.

Use **Esqueci minha senha** na entrada e consulte a [caixa de teste do Mailpit](http://localhost:8025). O link expira em 30 minutos, só pode ser usado uma vez e invalida as sessões anteriores ao trocar a senha. O segundo fator permanece ativo. O Mailpit é local e não entrega mensagens na internet. Qualquer pessoa com acesso a essa caixa pode ler os links. Use somente em desenvolvimento.

Para SMTP próprio, configure EMAIL_HOST, EMAIL_PORT, EMAIL_HOST_USER, EMAIL_HOST_PASSWORD, EMAIL_USE_TLS e DEFAULT_FROM_EMAIL conforme .env.example. PUBLIC_URL deve corresponder ao endereço do frontend. No modo sem Docker, inicie um servidor SMTP de teste local e use EMAIL_HOST=localhost. Nunca publique as credenciais.

## Colaboração

Use uma branch por tarefa. Registre o objetivo, os critérios de aceite e os testes na issue do GitHub. Abra um pull request para revisão com o modelo incluído em .github. Configure o remoto do repositório da equipe antes de enviar alterações.
