.PHONY: install dev-api dev-web test migrate seed docker-up docker-down

install:
	pip install -r backend/requirements.txt
	npm install

dev-api:
	cd backend && python manage.py runserver

dev-web:
	npm run dev

test:
	cd backend && pytest
	npm test

migrate:
	cd backend && python manage.py migrate

seed:
	cd backend && python manage.py loaddata fixtures/demo_data.json

docker-up:
	docker-compose up -d --build

docker-down:
	docker-compose down
