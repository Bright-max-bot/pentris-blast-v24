# Testing checklist and status

See CHANGELOG.md for the results of the migration run. Legend: PASS = executed and passed, MANUAL = needs a human/device, UNVERIFIED = not testable here.

| Area | How | Status |
|---|---|---|
| Build is byte-identical to original | `cmp dist/index.html original/index.html` | PASS |
| Script parses | `npm run check` | PASS |
| Scoring + special-block rules | `npm run test:unit` (18 tests) | PASS |
| Offline gameplay, scoring, game over, restart | e2e (t_score, t_ui, t_streak, t_persist, t_spec*, ...) | see CHANGELOG |
| Skins, animations, sounds (measured levels) | e2e (t_allskins, t_loud, t_anim282, ...) | see CHANGELOG |
| Versus pairing, sync, reconnect (two local browsers) | e2e t_vs281, t_vs281b | see CHANGELOG |
| TURN endpoint (mock Metered): rate limit, origin, errors | harness + e2e | see CHANGELOG |
| TURN relay actually relaying | needs a TURN server (coturn) | UNVERIFIED |
| Real phones, low-end Android, touch feel | | MANUAL |
| Two different networks / mobile data | | MANUAL |
| Sound and motion quality "by ear/eye" | levels measured offline only | MANUAL |
| Other browsers (Firefox, Safari) | only desktop Chromium used | UNVERIFIED |


## v2.8.5 update validation
- Unit tests: 22 passed, 0 failed.
- JavaScript syntax: every `src/js/*.js` file passed Node `--check`.
- Build consistency: `node build.js --check` passed after the final build.
- Browser E2E, actual two-client multiplayer, and real-device audio/performance checks were not run for this update. The supplied archive also omitted `api/turn.js`, so the API-dependent harness could not be started from this ZIP alone.
