.PHONY: init up down logs test lint schema
up: init
	docker compose up -d --build
init:
	@test -f .env || (umask 077 && python3 -c 'import secrets; print("DJANGO_SECRET_KEY="+secrets.token_hex(48))' > .env)
down:
	docker compose down
logs:
	docker compose logs -f
test:
	docker compose exec -T -e CELERY_TASK_ALWAYS_EAGER=1 api python manage.py test game
lint:
	docker compose exec -T web npm run lint
schema:
	docker compose exec -T api python manage.py spectacular --validate --file /tmp/openapi.yaml
	docker compose cp api:/tmp/openapi.yaml openapi.yaml
