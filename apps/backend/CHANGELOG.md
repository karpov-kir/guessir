# Guessir backend changelog

## [Unreleased]

### Changed

- The backend and the shared game and logger packages now resolve imports from source during type checks and tests. Node.js uses the compiled files at runtime.

### Fixed

- The migration runner recognizes the TypeScript and JavaScript files for the same migration, so switching builds no longer runs it twice.
- Shared games now match guesses with curly apostrophes and long dashes. Word lengths and first-letter hints handle letters outside the Unicode Basic Multilingual Plane correctly.

### Removed

- Support for existing migration tables without a `kind` column. The migration runner no longer adds the column to an existing table.

## [1.0.16] - 2026-11-19

### Changed

- Server and migration tests can supply environment variables directly without reading an environment file.

[Unreleased]: https://github.com/karpov-kir/guessir/compare/backend-v1.0.16...HEAD
[1.0.16]: https://github.com/karpov-kir/guessir/compare/backend-v1.0.15...backend-v1.0.16
