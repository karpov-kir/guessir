# Guessir web changelog

## [Unreleased]

### Added

- Players can turn anonymous usage statistics on or off in the footer. Turning statistics off clears queued events and stops collection.

### Changed

- Updated the web build from Vite 8.3.5 to 8.3.7.

### Fixed

- Local games now match guesses with curly apostrophes and long dashes. Word lengths and first-letter hints handle letters outside the Unicode Basic Multilingual Plane correctly.

## [1.1.3] - 2026-11-25

### Changed

- The web app now sends anonymous usage statistics through `@kk-forge/artel-collector` 0.7.0.

[Unreleased]: https://github.com/karpov-kir/guessir/compare/web-v1.1.3...HEAD
[1.1.3]: https://github.com/karpov-kir/guessir/compare/web-v1.1.2...web-v1.1.3
