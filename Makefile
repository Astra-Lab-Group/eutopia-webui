# The automation entry point. CI calls `make check`; so does a contributor.
#
# Nothing here installs anything. The toolchain arrives from `guix shell -D -f guix.scm`.

SHELL := bash

.PHONY: check docs contract design build slot-tests site clean browser-check browser-prereq test

# The documents themselves: they hold together, and they say what the
# architecture says about this repository. Nothing here needs an implementation.
docs: pairing contracts
test: contract design build

# The contracts as executable assertions, against the implementation.
contract: slot-tests

# The token spec lints clean: 0 errors is the gate, a warning is read.
design:
	@npx -y @google/design.md lint DESIGN.md | python3 -c \
	  'import json,sys; d=json.load(sys.stdin); print("design.md:", d["summary"]); sys.exit(1 if d["summary"]["errors"] else 0)'

# The renderer builds from the locked dependency graph: a lock-file drift fails here.
build:
	pnpm install --frozen-lockfile
	pnpm run build

# The contract's clauses and the slot contract, as executable assertions.
slot-tests:
	node --test test/*.test.ts

check: docs test

browser-prereq:
	@test -n "$${EUTOPIA_BROWSER:-}" || { echo "EUTOPIA_BROWSER must name the pinned test browser or wrapper" >&2; exit 2; }
	@test -x "$${EUTOPIA_BROWSER}" || { echo "EUTOPIA_BROWSER is not executable: $${EUTOPIA_BROWSER}" >&2; exit 2; }

browser-check: browser-prereq
	node node_modules/typescript/bin/tsc --noEmit
	node node_modules/vite/bin/vite.js build
	node test/browser/turn.mjs access
	node test/browser/turn.mjs access-viewer
	node test/browser/turn.mjs reload-session
	node test/browser/turn.mjs
	node test/browser/turn.mjs shared-answer
	node test/browser/turn.mjs shared-cancel
	node test/browser/turn.mjs slow-attach
	node test/browser/turn.mjs disconnect
	node test/browser/turn.mjs recipient-disconnect
	node test/browser/turn.mjs answer-race
	node test/browser/turn.mjs network-recovery
	node test/browser/turn.mjs version-facts
	node test/browser/turn.mjs context-pressure
	node test/browser/turn.mjs usage-totals
	node test/browser/turn.mjs queue-status
	node test/browser/turn.mjs fork-and-rewind
	node test/browser/turn.mjs attachment-round-trip
	node test/browser/turn.mjs attachment-cancel
	node test/browser/turn.mjs model-choice
	node test/browser/turn.mjs input-modes
	node test/browser/turn.mjs approval-preset
	node test/browser/turn.mjs projects
	node test/browser/turn.mjs turn-state
	node test/browser/turn.mjs rail-collapse
	node test/browser/turn.mjs language-and-navigation
	node test/browser/turn.mjs responsive-and-validation

# Every bilingual pair was edited together.
pairing:
	python3 scripts/verify-pairing.py

# Every component this repository ships has a contract document.
contracts:
	python3 scripts/verify-contracts.py

site:
	mkdocs build --clean --strict

clean:
	rm -rf site dist
