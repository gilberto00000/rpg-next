# RPG Manager — Next.js + MongoDB

Migração local do aplicativo JavaFX. Requer Node.js 20+ e Docker.

```bash
cp .env.example .env.local
docker compose up -d
npm install
npm run dev
```

Abra http://localhost:3000. Cadastre classes, itens e habilidades antes de associá-los a personagens. Também é possível usar MongoDB Atlas alterando MONGODB_URI.

## API
`GET /api/{recurso}` lista; `POST /api/{recurso}` cria; `GET /api/{recurso}/{id}` consulta; `PUT /api/{recurso}/{id}` substitui campos; `DELETE /api/{recurso}/{id}` exclui. Recursos: personagens, itens, habilidades, cenarios, classes. Os corpos são definidos em `lib/schema.ts` (JSON). IDs são ObjectId. Imagens são data URLs de até 2,8 MB no formulário. As fórmulas originais estão em `lib/status.ts`. Perícias e condições são persistidas dentro do personagem. Rolagem é local, como no Java.

## Limites
Aplicação local de usuário único, sem autenticação; não exponha publicamente. Não inclui migração automática dos registros SQLite, campanhas, chat ou mesas online. Não foi executado teste integrado neste ambiente.

## RPG Manager com Django

A versão com campanhas, mesas virtuais e autenticação está em [quest](quest/README.md). Para executá-la com Docker Compose, entre em `quest` e rode `make up`. Libere as portas 3000, 8000 e 8025 antes de iniciar.

