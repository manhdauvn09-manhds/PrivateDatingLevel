# =============================================================================
# Private LevelUp Dating App — Makefile
# =============================================================================

COMPOSE        := docker compose
COMPOSE_FILES  := -f docker-compose.yml
COMPOSE_DEV    := -f docker-compose.yml -f docker-compose.dev.yml
PROJECT_NAME   := private-dating

# Colours for nicer output
CYAN   := \033[36m
RESET  := \033[0m

.PHONY: help build up down dev logs migrate seed test clean \
        gen-jwt-keys web-dev web-build web-lint web-test web-typecheck \
        web-format web-e2e web-docker \
        ps shell-auth shell-identity shell-profile \
        shell-matching shell-room shell-admin

# Default target: show help
help:
	@printf "$(CYAN)Private LevelUp Dating App$(RESET)\n\n"
	@printf "Usage: make <target>\n\n"
	@printf "Infrastructure:\n"
	@printf "  $(CYAN)build$(RESET)            Build all Docker images\n"
	@printf "  $(CYAN)up$(RESET)               Start all services (production mode)\n"
	@printf "  $(CYAN)down$(RESET)             Stop and remove containers\n"
	@printf "  $(CYAN)dev$(RESET)              Start in development mode (hot reload, ports exposed)\n"
	@printf "  $(CYAN)logs$(RESET)             Tail logs from all services\n"
	@printf "  $(CYAN)ps$(RESET)               Show container status\n"
	@printf "  $(CYAN)clean$(RESET)            Remove containers, images, and volumes\n\n"
	@printf "Database:\n"
	@printf "  $(CYAN)migrate$(RESET)          Run DB schema migrations\n"
	@printf "  $(CYAN)seed$(RESET)             Insert seed / reference data\n\n"
	@printf "Testing:\n"
	@printf "  $(CYAN)test$(RESET)             Run all Go unit + integration tests\n\n"
	@printf "Security:\n"
	@printf "  $(CYAN)gen-jwt-keys$(RESET)     Generate RSA-4096 key pair for JWT signing\n\n"
	@printf "Web (Next.js):\n"
	@printf "  $(CYAN)web-dev$(RESET)          Run Next.js dev server (pnpm dev)\n"
	@printf "  $(CYAN)web-build$(RESET)        Build production bundle (pnpm build)\n"
	@printf "  $(CYAN)web-lint$(RESET)         ESLint check (pnpm lint)\n"
	@printf "  $(CYAN)web-typecheck$(RESET)    TypeScript check (pnpm typecheck)\n"
	@printf "  $(CYAN)web-test$(RESET)         Vitest unit tests (pnpm test)\n"
	@printf "  $(CYAN)web-e2e$(RESET)          Playwright E2E (pnpm test:e2e)\n"
	@printf "  $(CYAN)web-format$(RESET)       Prettier write (pnpm format)\n"
	@printf "  $(CYAN)web-docker$(RESET)       Build web Docker image\n\n"
	@printf "Shells:\n"
	@printf "  $(CYAN)shell-<svc>$(RESET)      Open a shell inside a running service container\n"

# -----------------------------------------------------------------------------
# .env guard: ensure .env exists before spinning anything up
# -----------------------------------------------------------------------------
.env:
	@if [ ! -f .env ]; then \
		printf "$(CYAN)[setup]$(RESET) .env not found — copying from .env.example\n"; \
		cp .env.example .env; \
		printf "$(CYAN)[setup]$(RESET) Edit .env and set real secrets, then re-run.\n"; \
		exit 1; \
	fi

# -----------------------------------------------------------------------------
# Build
# -----------------------------------------------------------------------------
build: .env
	@printf "$(CYAN)[build]$(RESET) Building all Docker images...\n"
	$(COMPOSE) $(COMPOSE_FILES) --project-name $(PROJECT_NAME) build --parallel

# -----------------------------------------------------------------------------
# Up / Down
# -----------------------------------------------------------------------------
up: .env
	@printf "$(CYAN)[up]$(RESET) Starting all services...\n"
	$(COMPOSE) $(COMPOSE_FILES) --project-name $(PROJECT_NAME) up -d
	@printf "$(CYAN)[up]$(RESET) Services started. Nginx listening on :80 / :443\n"

down:
	@printf "$(CYAN)[down]$(RESET) Stopping services...\n"
	$(COMPOSE) $(COMPOSE_FILES) --project-name $(PROJECT_NAME) down

# -----------------------------------------------------------------------------
# Dev mode
# -----------------------------------------------------------------------------
dev: .env
	@printf "$(CYAN)[dev]$(RESET) Starting in development mode (hot reload)...\n"
	$(COMPOSE) $(COMPOSE_DEV) --project-name $(PROJECT_NAME)-dev up -d
	@printf "$(CYAN)[dev]$(RESET) Services:\n"
	@printf "  auth-svc      → http://localhost:8001\n"
	@printf "  identity-svc  → http://localhost:8002\n"
	@printf "  profile-svc   → http://localhost:8003\n"
	@printf "  matching-svc  → http://localhost:8004\n"
	@printf "  room-svc      → http://localhost:8005\n"
	@printf "  admin-svc     → http://localhost:8006\n"
	@printf "  MinIO console → http://localhost:9001\n"

# -----------------------------------------------------------------------------
# Logs
# -----------------------------------------------------------------------------
logs:
	$(COMPOSE) $(COMPOSE_FILES) --project-name $(PROJECT_NAME) logs -f --tail=100

logs-dev:
	$(COMPOSE) $(COMPOSE_DEV) --project-name $(PROJECT_NAME)-dev logs -f --tail=100

# -----------------------------------------------------------------------------
# Status
# -----------------------------------------------------------------------------
ps:
	$(COMPOSE) $(COMPOSE_FILES) --project-name $(PROJECT_NAME) ps

# -----------------------------------------------------------------------------
# Database migrations
# -----------------------------------------------------------------------------
migrate: .env
	@printf "$(CYAN)[migrate]$(RESET) Running DB migrations...\n"
	@bash scripts/migrate.sh

# -----------------------------------------------------------------------------
# Seed data
# -----------------------------------------------------------------------------
seed: .env
	@printf "$(CYAN)[seed]$(RESET) Inserting seed data...\n"
	@docker exec -i dating_mysql \
		mysql -u root -p$$(grep MYSQL_ROOT_PASSWORD .env | cut -d= -f2) \
		$$(grep MYSQL_DATABASE .env | cut -d= -f2) \
		< database/init/02_seed.sql
	@printf "$(CYAN)[seed]$(RESET) Done.\n"

# -----------------------------------------------------------------------------
# Tests
# -----------------------------------------------------------------------------
test:
	@printf "$(CYAN)[test]$(RESET) Running tests for all services...\n"
	@for svc in auth-svc identity-svc profile-svc matching-svc room-svc admin-svc; do \
		if [ -d "$$svc" ]; then \
			printf "$(CYAN)[test]$(RESET) Testing $$svc...\n"; \
			(cd $$svc && go test ./... -race -cover -timeout 120s) || exit 1; \
		fi; \
	done
	@printf "$(CYAN)[test]$(RESET) All tests passed.\n"

test-svc:
	@if [ -z "$(SVC)" ]; then echo "Usage: make test-svc SVC=auth-svc"; exit 1; fi
	@printf "$(CYAN)[test]$(RESET) Testing $(SVC)...\n"
	@cd $(SVC) && go test ./... -race -cover -v -timeout 120s

# -----------------------------------------------------------------------------
# Clean
# -----------------------------------------------------------------------------
clean:
	@printf "$(CYAN)[clean]$(RESET) Removing containers, networks, volumes...\n"
	$(COMPOSE) $(COMPOSE_FILES) --project-name $(PROJECT_NAME) down --volumes --remove-orphans
	$(COMPOSE) $(COMPOSE_DEV)   --project-name $(PROJECT_NAME)-dev down --volumes --remove-orphans 2>/dev/null || true
	docker image prune -f --filter "label=com.docker.compose.project=$(PROJECT_NAME)"
	@printf "$(CYAN)[clean]$(RESET) Done.\n"

# -----------------------------------------------------------------------------
# JWT key generation
# -----------------------------------------------------------------------------
gen-jwt-keys:
	@printf "$(CYAN)[security]$(RESET) Generating RSA-4096 JWT key pair...\n"
	@bash scripts/gen_jwt_keys.sh
	@printf "$(CYAN)[security]$(RESET) Keys saved to secrets/\n"

# -----------------------------------------------------------------------------
# Web (Next.js)
# -----------------------------------------------------------------------------
web-dev:
	@printf "$(CYAN)[web]$(RESET) Starting Next.js dev server on :3000...\n"
	@cd web && pnpm dev

web-build:
	@printf "$(CYAN)[web]$(RESET) Building production bundle...\n"
	@cd web && pnpm build

web-lint:
	@cd web && pnpm lint

web-typecheck:
	@cd web && pnpm typecheck

web-test:
	@cd web && pnpm test

web-format:
	@cd web && pnpm format

web-e2e:
	@cd web && pnpm test:e2e

web-docker:
	@printf "$(CYAN)[web]$(RESET) Building web Docker image...\n"
	@docker build -t private-dating/web:latest -f web/Dockerfile web

# -----------------------------------------------------------------------------
# Shell helpers
# -----------------------------------------------------------------------------
shell-auth:
	docker exec -it dating_auth_svc /bin/sh

shell-identity:
	docker exec -it dating_identity_svc /bin/sh

shell-profile:
	docker exec -it dating_profile_svc /bin/sh

shell-matching:
	docker exec -it dating_matching_svc /bin/sh

shell-room:
	docker exec -it dating_room_svc /bin/sh

shell-admin:
	docker exec -it dating_admin_svc /bin/sh

shell-mysql:
	docker exec -it dating_mysql mysql -u root -p

shell-redis:
	@REDIS_PASS=$$(grep REDIS_PASSWORD .env | cut -d= -f2); \
	docker exec -it dating_redis redis-cli -a "$$REDIS_PASS"

# -----------------------------------------------------------------------------
# Setup (one-shot bootstrap for new developers)
# -----------------------------------------------------------------------------
setup:
	@bash scripts/setup.sh
