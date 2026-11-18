# Installation and development

Requirements: Node 18+ (tested on 22). Python 3 + Playwright (Chromium) only for the browser tests.

```bash
npm install            # installs acorn (dev only)
npm run build          # src/ -> dist/index.html
npm run check          # dist up to date + script parses
npm run test:unit      # pure-rule tests, no browser
npm run audit          # regenerate docs/generated/AUDIT.md
```
Open `dist/index.html` directly (file://) for offline play. Versus needs http(s) (and `/api/turn` for TURN), so for that run a local server or deploy.

## Browser tests
```bash
pip install playwright && playwright install chromium
cd tests/harness && node mock.js &          # ntfy stand-in on :8787
cd tests/harness && node server.js &        # serves dist/index.html on :8790 (PB_INDEX=original/index.html for the baseline)
python3 tests/run-all.py                    # runs tests/e2e/t_*.py one at a time
```
Run tests **one at a time**; running two suites against one server makes results flaky. The harness serves a hooked copy `/t.html` exposing internals as `window.__t`, and runs the real `api/turn.js` against a mocked Metered. It pre-seeds a settled credential (`PB_COLD=1` disables that).

## Workflow
Edit a file in `src/`, `npm run build`, test, commit `src/` and `dist/`. Never edit `dist/` by hand. Version lives in `src/js/01-config.js` (`APP`) and `package.json`.
