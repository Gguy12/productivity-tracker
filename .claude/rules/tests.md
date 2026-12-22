---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "tests/**"
  - "garmin-sync/**/test_*.py"
---

# Test rules

- Name tests as behavior: "suggests more weight after hitting the top of the rep range twice".
- One reason to fail per test. Arrange, act, assert.
- `core`: test limits, empty input, missing days, week boundaries and daylight saving changes.
- API: use a real local test database. Test success, bad input and not logged in.
- Adapters: test against made-up saved responses, plus expired login, rate limit and changed format.
- A stand-in for an outside service refuses what the real one refuses: it checks every request against the service's published rules (see `fake-lifttrack.ts`) and fails on a call it doesn't know. Never answer from a table without looking at the request.
- Code that sends a date outside is tested for all 7 weekdays, not only the day in the fixture.
- UI: find elements by role or label, not CSS class. Check all five data states.
- Browser tests: only the main user journeys, including an accessibility check.
- Mock only at the edge: network and clock. Do not mock our own code.
- No sleeps and no dependence on test order. Fix a flaky test; do not retry it.
