# Changelog

## [Unreleased] - 2026-12

### Changed
- New look for every page. The dashboard opens on the month's expenses and which of them the stocks' gain covers
- The watchlist is one table in order of the day's move, and can count from any close in the past month
- The dashboard runs on fixed sample data, labelled on every page; nothing is random any more
- Add Stock and Add to Watchlist work from a built-in list of stocks at sample prices
- Adding a watched stock to the portfolio asks for the shares and cost first
- The spending page compares the chosen month, not always the current one
- README separates what the live demo does from what the API does
- API: a comparison without enough data is `null` instead of 0 or a figure for some of the positions, and a spending report whose start is after its end returns 400
- API: returns include `period_start` and `period_end`, the days the return covers

### Added
- A message when the browser cannot save changes
- Changes made in two open tabs at the same time are both kept
- "Reset demo data", undo for every add and delete, and a page for unknown addresses

### Removed
- Budget card, bell and avatar, which did nothing in the demo
- Recharts. The charts are drawn in SVG and answer mouse, touch and keyboard

## [Unreleased] - 2026-03

### Added
- Architecture decisions documentation in README
- Known issues and roadmap section
- CONTRIBUTING.md with development setup guide
- GitHub issue and PR templates
- API usage examples with curl commands
- Edge case tests for empty portfolio scenarios

### Changed
- Updated dependencies to latest compatible versions
- Improved error handling for empty data edge cases

### Fixed
- Returns calculation crash when portfolio has no holdings
- Division by zero in percentage calculations for new accounts
