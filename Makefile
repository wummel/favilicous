# Makefile for building the favilicous extension for Mozilla Firefox

############# Settings ############
# use Bash as shell, not sh
SHELL := bash
# execute makefile in a single bash process instead of one per target
.ONESHELL:
# set Bash flags
.SHELLFLAGS := -eu -o pipefail -c
# remove target files if a rule fails, forces reruns of aborted rules
.DELETE_ON_ERROR:
# warn for undefined variables
MAKEFLAGS += --warn-undefined-variables
# disable builtin default rules
MAKEFLAGS += --no-builtin-rules


############ Configuration ############

base_name := favilicous
version := $(shell python3 -c "import json;print(json.load(open('src/manifest.json'))['version'])")
release_name := $(base_name)-$(version)
build_dir := build
dist_dir := dist
# web-ext documentation
# https://extensionworkshop.com/documentation/develop/getting-started-with-web-ext/
node_bindir := $(CURDIR)/node_modules/.bin


############ Default target ############

.PHONY: help
help:   ## display this help section
        @awk 'BEGIN {FS = ":.*?## "} /^[a-zA-Z0-9_-]+:.*?## / {printf "\033[36m%-38s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)
.DEFAULT_GOAL := help


############ Build, dist and release ############

.PHONY: build
build:	build-stamp
build-stamp:
	@echo "[BUILD] copying files..."
	@mkdir -p $(build_dir)
	@cp -r src/* $(build_dir)
	@chmod -R a+rX,u+w,go-w -- $(build_dir)
	touch $@

.PHONY: dist
dist:	clean build-stamp dist-stamp
dist-stamp:
	@echo "[DIST] creating ZIP package..."
#	cd $(build_dir) && $(node_bindir)/web-ext sign --api-key=$(AMO_JWT_ISSUER) --api-secret=$(AMO_JWT_SECRET)
	cd $(build_dir) && $(node_bindir)/web-ext --artifacts-dir $(dist_dir) build
	@echo "[DIST] Result at $(build_dir)/$(dist_dir)/"
	touch $@

.PHONY: releasecheck
releasecheck:	lint

.PHONY: release
release: releasecheck dist
	git tag upstream/$(version)
	git push --tags origin upstream/$(version)

.PHONY: clean
clean:
	rm -rf $(build_dir)
	rm -f $(base_name) *-stamp

.PHONY: bumpversion-major
bumpversion-major:	## bump the major part of version number
	@python3 -c "import json; d=json.load(open('src/manifest.json')); print('Old version:', d['version'])"
	@python3 -c "import json; d=json.load(open('src/manifest.json')); v = d['version'].split('.'); v[0] = str(int(v[0])+1); v[1] = '0'; d['version'] = u'.'.join(v); fh = open('src/manifest.json', 'w'); json.dump(d, fh, indent=2, sort_keys=True, separators=(',', ': ')); fh.flush(); fh.close()"
	@python3 -c "import json; d=json.load(open('src/manifest.json')); print('New version:', d['version'])"

.PHONY: bumpversion-minor
bumpversion-minor:	## bump the minor part of version number
	@python3 -c "import json; d=json.load(open('src/manifest.json')); print('Old version:', d['version'])"
	@python3 -c "import json; d=json.load(open('src/manifest.json')); v = d['version'].split('.'); v[1] = str(int(v[1])+1); d['version'] = u'.'.join(v); fh = open('src/manifest.json', 'w'); json.dump(d, fh, indent=2, sort_keys=True, separators=(',', ': ')); fh.flush(); fh.close()"
	@python3 -c "import json; d=json.load(open('src/manifest.json')); print('New version:', d['version'])"


############ Requirements ############

.PHONY: checkoutdated-js
checkoutdated-js:
	$(node_bindir)/ncu

.PHONY: upgradeoutdated-js
upgradeoutdated-js:
	$(node_bindir)/ncu -u
	$(MAKE) install-js


############ Installation ############

package-lock.json: package.json	## regenerate package-lock.json
	npm install --package-lock-only .

.PHONY: install-js
install-js: package-lock.json	## install dependencies locally into ./node-modules
	npm install .


############ Runtime, lint and test ############

.PHONY: run
run:
	cd src && $(node_bindir)/web-ext run

.PHONY: lint
lint:	lint-js lint-webext

.PHONY: lint-webext
lint-webext:
	cd src && $(node_bindir)/web-ext lint

.PHONY: lint-js
lint-js:
	$(node_bindir)/eslint src/background.js src/bookmarks.js src/language.js

.PHONY: lint-npm
lint-npm:	## fix security vulnerabilities in npm-installed packages
	npm audit fix
