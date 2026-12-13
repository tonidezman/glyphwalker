# Glyphwalker: a keyboard-only browser game that teaches Vim.
#
#   make           install, build and play at http://localhost:8080
#   make help      everything else
#
# Works with the GNU make 3.81 that ships with macOS (no .ONESHELL, no .RECIPEPREFIX).

# Options, set on the command line: make PORT=3000, make HOST=0.0.0.0
# (plain assignments, so a PORT or HOST already in your shell's environment is ignored).
PORT     := 8080
HOST     :=
DEV_PORT := 5173
UI_PORT  := 5174

VITE := node_modules/.bin/vite
URL  := http://localhost:$(PORT)
# Read when a banner needs it, not on every run.
VERSION = $(shell node -p "require('./package.json').version" 2>/dev/null)

SHELL := /bin/sh
.DEFAULT_GOAL := play
# Every target runs its steps in order, even if MAKEFLAGS asks for -j.
.NOTPARALLEL:

# Colours, unless NO_COLOR is set or the terminal cannot show them.
ifeq ($(NO_COLOR),)
ifneq ($(filter-out dumb,$(TERM)),)
ESC    := $(shell printf '\033')
BOLD   := $(ESC)[1m
DIM    := $(ESC)[2m
RED    := $(ESC)[31m
GREEN  := $(ESC)[32m
YELLOW := $(ESC)[33m
CYAN   := $(ESC)[36m
RESET  := $(ESC)[0m
endif
endif

STEP = printf '$(CYAN)==>$(RESET) $(BOLD)%s$(RESET)\n'
FAIL = printf '$(RED)error:$(RESET) %s\n'
HINT = printf '       %s\n'

# Node.js versions: Vite needs 20.19+ or 22.12+ to build, Vitest needs 22.12+ to run the tests.
NODE_BUILD_OK = var v = process.versions.node.split('.').map(Number); process.exit(v[0] > 22 || (v[0] === 22 && v[1] >= 12) || (v[0] === 20 && v[1] >= 19) ? 0 : 1)
NODE_TEST_OK  = var v = process.versions.node.split('.').map(Number); process.exit(v[0] > 22 || (v[0] === 22 && v[1] >= 12) ? 0 : 1)
# Runs a server until Ctrl+C, then ends with a short note instead of make's "Interrupt" error line.
SERVE = trap 'printf "\n  Stopped.\n\n"; exit 0' INT;
# Exits 0 when something already answers on localhost:<port> (IPv4 or IPv6).
PORT_TAKEN = node -e "var s = require('net').connect($(1), 'localhost'); s.on('connect', function () { s.destroy(); process.exit(0); }); s.on('error', function () { process.exit(1); }); s.setTimeout(1000, function () { s.destroy(); process.exit(1); });"

.PHONY: play build preview dev test check ui-check docker docker-down docker-logs clean distclean help \
        deps node-check node-check-tests docker-check

# Canned recipes: each line runs as a recipe line of the target that uses them.
define PORT_CHECK
@if $(call PORT_TAKEN,$(PORT)); then $(FAIL) "Something is already running at $(URL)."; $(HINT) "If it is Glyphwalker in Docker, stop it with:  make docker-down"; $(HINT) "Or play on another port:                       make PORT=8081"; exit 1; fi
endef

define BANNER
@printf '\n  $(DIM)------------------------------------------------------------$(RESET)\n'
@printf '    Glyphwalker is running at  $(BOLD)$(GREEN)$(URL)$(RESET)\n\n'
@printf '    Open it in your browser. Your progress is saved there.\n'
@printf '    Press $(BOLD)Ctrl+C$(RESET) here to stop the server.\n'
@printf '  $(DIM)------------------------------------------------------------$(RESET)\n\n'
endef

## ---------------------------------------------------------------- play

play: deps
	@$(STEP) "Building Glyphwalker $(VERSION)"
	@npm run --silent build -- --logLevel warn
	$(PORT_CHECK)
	$(BANNER)
	@$(SERVE) $(VITE) preview --port $(PORT) --strictPort $(if $(HOST),--host $(HOST))

preview: deps
	@if [ ! -f dist/index.html ]; then $(STEP) "No build yet: building first"; npm run --silent build -- --logLevel warn; fi
	$(PORT_CHECK)
	$(BANNER)
	@$(SERVE) $(VITE) preview --port $(PORT) --strictPort $(if $(HOST),--host $(HOST))

## ---------------------------------------------------------------- develop

dev: deps
	@$(STEP) "Starting the dev server (hot reload) on http://localhost:$(DEV_PORT)"
	@$(SERVE) $(VITE) --port $(DEV_PORT) $(if $(HOST),--host $(HOST))

build: deps
	@$(STEP) "Type-checking and building into dist/"
	@npm run --silent build

test: deps node-check-tests
	@$(STEP) "Running the tests"
	@npm test --silent

check: deps node-check-tests
	@$(STEP) "Type-checking"
	@npm run --silent typecheck
	@$(STEP) "Running the tests"
	@npm test --silent

# Layout checks in headless Chrome (needs Google Chrome installed), against a dev server of their own.
ui-check: deps
	@if $(call PORT_TAKEN,$(UI_PORT)); then $(FAIL) "Port $(UI_PORT) is busy; pick another: make ui-check UI_PORT=5175"; exit 1; fi
	@$(STEP) "Starting a dev server on port $(UI_PORT) for the layout checks"
	@$(VITE) --port $(UI_PORT) --strictPort --logLevel warn & pid=$$!; \
	trap 'kill $$pid 2>/dev/null' EXIT INT TERM; \
	i=0; until $(call PORT_TAKEN,$(UI_PORT)); do \
	  i=$$((i + 1)); if [ $$i -gt 60 ]; then $(FAIL) "The dev server did not start."; exit 1; fi; sleep 0.25; \
	done; \
	node tools/ui-check.mjs http://localhost:$(UI_PORT)/

## ---------------------------------------------------------------- docker

docker: docker-check
	@$(STEP) "Building and starting Glyphwalker in Docker"
	@GLYPHWALKER_PORT=$(PORT) docker compose up --build --detach || { \
	  $(FAIL) "Docker could not start Glyphwalker."; \
	  $(HINT) "If port $(PORT) is taken (make may be serving it), use another: make docker PORT=8081"; \
	  exit 1; }
	@if command -v curl >/dev/null 2>&1; then \
	  i=0; until curl -fsS -o /dev/null $(URL)/healthz 2>/dev/null; do \
	    i=$$((i + 1)); if [ $$i -gt 60 ]; then $(FAIL) "The container is up but not answering yet; see: make docker-logs"; exit 1; fi; sleep 0.5; \
	  done; \
	fi
	@printf '\n  $(DIM)------------------------------------------------------------$(RESET)\n'
	@printf '    Glyphwalker is running in Docker at  $(BOLD)$(GREEN)$(URL)$(RESET)\n\n'
	@printf '    Open it in your browser. Your progress is saved there.\n'
	@printf '    Stop it with:  $(BOLD)make docker-down$(RESET)\n'
	@printf '  $(DIM)------------------------------------------------------------$(RESET)\n\n'

docker-down: docker-check
	@$(STEP) "Stopping the Glyphwalker container"
	@docker compose down

docker-logs: docker-check
	@$(SERVE) docker compose logs --follow

docker-check:
	@command -v docker >/dev/null 2>&1 || { \
	  $(FAIL) "Docker is not installed."; \
	  $(HINT) "Get it from https://docs.docker.com/get-docker/ , or play with Node.js instead: make"; \
	  exit 1; }
	@docker compose version >/dev/null 2>&1 || { \
	  $(FAIL) "Docker Compose v2 (the 'docker compose' command) is missing."; \
	  $(HINT) "Update Docker, or see https://docs.docker.com/compose/install/"; \
	  exit 1; }
	@docker info >/dev/null 2>&1 || { \
	  $(FAIL) "Docker is installed but not running."; \
	  $(HINT) "Start Docker Desktop (or the docker service) and try again."; \
	  exit 1; }

## ---------------------------------------------------------------- housekeeping

clean:
	@$(STEP) "Removing dist/"
	@rm -rf dist

distclean: clean
	@$(STEP) "Removing node_modules/"
	@rm -rf node_modules

help:
	@printf '\n$(BOLD)Glyphwalker$(RESET) $(DIM)%s$(RESET)  learn Vim by playing\n\n' "$(VERSION)"
	@printf '$(BOLD)Play$(RESET)\n'
	@printf '  $(CYAN)make$(RESET)               install, build and play at http://localhost:%s  $(DIM)(default)$(RESET)\n' "$(PORT)"
	@printf '  $(CYAN)make docker$(RESET)        the same in Docker, no Node.js needed\n'
	@printf '  $(CYAN)make docker-down$(RESET)   stop the Docker container\n'
	@printf '  $(CYAN)make docker-logs$(RESET)   follow the container'"'"'s logs\n'
	@printf '\n$(BOLD)Develop$(RESET)\n'
	@printf '  $(CYAN)make dev$(RESET)           dev server with hot reload at http://localhost:%s\n' "$(DEV_PORT)"
	@printf '  $(CYAN)make build$(RESET)         type-check and build the static site into dist/\n'
	@printf '  $(CYAN)make preview$(RESET)       serve the last build at http://localhost:%s\n' "$(PORT)"
	@printf '  $(CYAN)make test$(RESET)          run the test suite\n'
	@printf '  $(CYAN)make check$(RESET)         type-check and run the tests (what CI runs)\n'
	@printf '  $(CYAN)make ui-check$(RESET)      layout checks in headless Chrome\n'
	@printf '  $(CYAN)make clean$(RESET)         remove dist/  $(DIM)(make distclean also removes node_modules/)$(RESET)\n'
	@printf '  $(CYAN)make help$(RESET)          show this list\n'
	@printf '\n$(BOLD)Options$(RESET)\n'
	@printf '  PORT=8081          serve on another port (make, preview, docker)\n'
	@printf '  HOST=0.0.0.0       let other devices on your network open the game\n'
	@printf '  NO_COLOR=1         plain output\n\n'

## ---------------------------------------------------------------- internals

deps: node-check node_modules/.package-lock.json

# npm writes node_modules/.package-lock.json on every install, so this reinstalls when the lockfile changes.
node_modules/.package-lock.json: package-lock.json
	@$(STEP) "Installing dependencies (npm ci, first run only)"
	@npm ci --no-audit --no-fund

node-check:
	@command -v node >/dev/null 2>&1 || { \
	  $(FAIL) "Node.js is not installed."; \
	  $(HINT) "Install Node.js 22.12 or newer from https://nodejs.org/ , or run: nvm install  (it reads .nvmrc)"; \
	  $(HINT) "No Node.js? Play in Docker instead: make docker"; \
	  exit 1; }
	@node -e "$(NODE_BUILD_OK)" || { \
	  $(FAIL) "Glyphwalker needs Node.js 22.12 or newer, and this is Node.js $$(node --version)."; \
	  $(HINT) "(Node.js 20.19+ is also enough to build and play.)"; \
	  $(HINT) "Update from https://nodejs.org/ , or run: nvm install  (it reads .nvmrc)"; \
	  $(HINT) "No Node.js update possible? Play in Docker instead: make docker"; \
	  exit 1; }
	@command -v npm >/dev/null 2>&1 || { $(FAIL) "npm is missing; it ships with Node.js, so reinstall Node.js from https://nodejs.org/"; exit 1; }

node-check-tests:
	@node -e "$(NODE_TEST_OK)" || { \
	  $(FAIL) "The tests need Node.js 22.12 or newer, and this is Node.js $$(node --version)."; \
	  $(HINT) "Update from https://nodejs.org/ , or run: nvm install  (it reads .nvmrc)"; \
	  exit 1; }
