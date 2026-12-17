# The automation entry point. CI calls `make check`; so does a contributor.
#
# Nothing here installs anything. The toolchain arrives from `guix shell -D -f guix.scm`.

SHELL := /bin/bash

.PHONY: check docs contract design build slot-tests site clean

# The documents themselves: they hold together, and they say what the
# architecture says about this repository. Nothing here needs an implementation.
docs: pairing contracts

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
	node --test test/contract.test.ts test/slots.test.ts

check: docs contract design build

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
