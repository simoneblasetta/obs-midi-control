# Changelog

## 0.1.12 — usability, persistence and localization

- Removed the manual MIDI Connect/Disconnect selector from MIDI Mapping. Configured MIDI inputs connect automatically when detected; newly detected devices can be added from the single add-controller selector.
- Added automatic MIDI output matching for optional LED feedback, preferring a saved output ID, then the matching port ID, then a normalized device name. MIDI input remains available if no output can be opened.
- Added persistent OBS WebSocket address and password settings. Passwords are encrypted with Electron `safeStorage`; credentials are saved after a successful OBS connection.
- Restored the last saved profile at application startup. The selected profile is updated when profiles are loaded, saved, renamed or deleted.
- Added Italian and English UI translations and a language selector in the application header on every page. The selected language is persisted.
- Removed Electron's application menu and enabled menu auto-hide.
- Added bilingual installation, configuration, usage, troubleshooting, security and development documentation in `README.md`.

## 0.1.11

- Added JSON profile import and export, including validation and duplicate-name handling.
