.PHONY: all dev build test test-watch clean install help

all: build

## Install dependencies
install:
	npm install

## Start development server with hot reload
dev:
	npm run dev

## Build the extension for production
build:
	npm run build

## Run tests once
test:
	npm run test

## Run tests in watch mode
test-watch:
	npm run test:watch

## Remove the dist directory
clean:
	rm -rf dist

## Rebuild from scratch
rebuild: clean build

## Display available targets
help:
	@echo "Usage: make [target]"
	@echo ""
	@awk '/^## /{desc=substr($$0,4); next} /^[a-zA-Z_-]+:/{printf "  %-15s %s\n", $$1, desc; desc=""}' Makefile
