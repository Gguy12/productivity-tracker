---
paths:
  - "src/client/**"
---

# UI rules

Look: dark, crisp telemetry (think Linear or Whoop). Near-black background, surfaces with 1 px borders, Inter for text and JetBrains Mono for every number.

- **Every chart answers one decision.** Dense is fine, clutter is not. The most important number in a card is the largest thing in it. Details come after a tap.
- **Phone first.** Design at 360 px wide, then check 768 and 1280. Main actions sit within thumb reach.
- **Tokens only.** Colors, spacing, type sizes and corners come from the theme file. No one-off values in components.
- **Color has meaning.** Domain colors say what a thing is about: blue for strength, green for cardio, heart and recovery, purple for productivity, deep work, weekly reviews and the main action button. Section headings are short capitals, "DOMAIN · TITLE", with the domain word in its color. Warning and bad colors are only for status, always with text or an icon.
- **Spacing:** 4 px scale. Use space to group things before adding borders or cards. No cards inside cards.
- **Type:** one font family, at most four sizes per screen. Numbers use tabular figures and always show units.
- **Charts:** one message each, with a title that states it. Label directly, show the target, and leave gaps where data is missing.
- **Every data view has five states:** loading, empty, error, out of date, and ready. Empty and error states say what to do next.
- **Motion:** under 200 ms, only to explain a change. Respect reduced motion.
- **Words:** short, plain and specific. "Add 2.5 kg to bench", not "Optimize your performance".
- **Accessible:** WCAG AA contrast, 44 px touch targets, visible focus, real labels, works by keyboard.
- **iOS stays supported:** respect safe areas, and never depend on an Android-only browser feature without a fallback.

Reuse an existing component before making one. Before finishing, look at a screenshot at phone and desktop width and fix what looks off.
