.PHONY: backend-install backend frontend-install frontend dev start docker-up docker-down lint test build e2e test-production check

# the venv layout differs per OS: Scripts/ on Windows (Git Bash), bin/ everywhere else
VENV_BIN := $(shell if [ -d backend/.venv/Scripts ]; then echo Scripts; elif [ -d backend/.venv/bin ]; then echo bin; elif [ "$$OS" = "Windows_NT" ]; then echo Scripts; else echo bin; fi)
PY := .venv/$(VENV_BIN)/python

# install backend deps into a local venv
backend-install:
	cd backend && python -m venv .venv && $(PY) -m pip install -r requirements-dev.txt

# run the fastapi dev server
backend:
	cd backend && $(PY) -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# install frontend deps (reproducible, from package-lock.json)
frontend-install:
	cd frontend && npm ci

# run the vite dev server
frontend:
	cd frontend && npm run dev

# run backend and frontend concurrently (posix shells; falls back to :8010 when :8000 is busy)
dev:
	bash ./start.sh

start: dev

# run the full stack via docker compose
docker-up:
	docker compose up --build

docker-down:
	docker compose down

# lint both apps (ruff + eslint) -- the same checks CI runs
lint:
	cd backend && $(PY) -m ruff check .
	cd frontend && npm run lint

# run both test suites with coverage -- the same checks CI runs
test:
	cd backend && $(PY) -m pytest tests/ -v --cov=app --cov-report=term-missing --cov-fail-under=74
	cd frontend && npx tsc --noEmit && npm run test:coverage -- --maxWorkers=4 --minWorkers=1 \
		--coverage.thresholds.lines=57 --coverage.thresholds.statements=57 \
		--coverage.thresholds.functions=47 --coverage.thresholds.branches=78

# production build of the frontend (typecheck + vite build)
build:
	cd frontend && npm run build

# Install Chromium once via npx playwright install chromium in frontend.
# The browser suites own disposable game storage and dedicated loopback ports.
e2e:
	cd frontend && npm run test:e2e

test-production:
	cd frontend && npm run test:production

# The container image smoke test runs separately in CI.
check: lint test build e2e test-production
