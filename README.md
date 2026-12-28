# Irulan

Irulan is the Ix plan. This repository is only its online viewer: the pages themselves are Markdown files in the plan folder on the Mac mini and are stored in the brain's database, so there is no plan content here and nothing secret. Mentat holds the task for each brief and never holds the plan.

- **How it works.** The page asks you to sign in with an emailed code. Pages are then read from the database, which returns them only to a signed-in founder. The check is in the database, not in this code.
- **The two values in `app.js`** (the project address and its publishable key) are public by design, the same as in Mentat's repository. Without a signed-in founder the database returns nothing.
- **Home** answers one question first: does anything need you? It shows Needs you (Mentat's waiting tasks), Where we are (the six steps and what is being built) and what changed since this browser last opened Irulan (kept in `localStorage`, nowhere else).
- **The wiki** is the Wiki shelf: guides under `docs/guides/<chapter>/` in the plan, a `README.md` per chapter, pages in file-name order. The rail shows it as chapters that open; a guide page shows its chapter beside it and previous and next below. Guides are reference for agents, never instructions.
- **Shelves follow the timeline:** Now (being built), Done and Built (facts), Planned (intent, not fact), then Decisions, Research, Agent rules and Archive as reference. Each page shows a Now, Done, Planned or Reference badge. The shelf names come from `SHELVES` in the plan's `irulan.py`; `NOTE`, `WHEN` and `GROUPS` at the top of `app.js` mirror them.
- **Steps.** `#/step` lists every task of each step in a fold-out section, with a status tag (Being built, Waiting on you, Ready to start, To do, Done) and what it starts after. It reads Mentat's `work.items` and `work.deps` directly, read only; the current step is open by default, and the step diagram on Home opens its own section.
- **Edit and Ask Claude.** Every page has both buttons. Neither writes anything itself: each saves a request in the database (`patch-12-irulan-requests.sql` in the plan folder), and `tools/studio/irulan/requests.py` on the Mac mini applies it to the file and republishes. An edit is applied as sent. A request to Claude comes back as a proposal, shown as changes and as a preview; nothing is saved until a founder presses Accept. A change is refused if the page changed on the Mac mini after it was opened.
- **Not published online:** pages about how the station is set up and secured, and the rules agents follow.

- **Look.** Tokens, app mark, top bar, rail and sign-in card follow the "Shared shell" rules in the control room's README (`itCaladanWorlds/Brain`), the same as Mentat. Each shelf keeps one series colour, by shelf order; the timeline badge uses accent (Now), good (Done) and series 5 (Planned). The page's security policy blocks `style="…"` attributes, so styling goes in `style.css` as classes. Raise `?v=` on every link in `index.html` when a script or stylesheet changes.

Never commit wiki pages, keys or data to this repository.

Bundled libraries in `vendor/`: supabase-js 2.120.0 (MIT), marked 18.4.2 (MIT) and DOMPurify 3.5.1 (MPL-2.0 or Apache-2.0), all unmodified; and `anime-lite.js`, a build of anime.js 5.0.1 (MIT, licence in `vendor/anime-LICENSE.md`) that contains only the parts the diagrams use.

`diagrams.js` and `diagrams.css` draw the flow and bar charts that pages can contain. They are copied from the plan folder (`tools/studio/irulan/diagrams/`); change them there first.

## When something is wrong: fix the cause, not the screen

Eugenio's rule of 27 December 2026, for every person and every Claude session that touches this viewer or the data it shows:

- **Never make a wrong thing disappear by hand.** No marking a task done in the database, no hiding an entry, no button whose only use is to dismiss something the data still says. If the page shows something stale, the page is usually right about its source and the source is behind.
- **Find out why first.** Follow the value back: which table or page it is read from, who writes that, and what was supposed to trigger the write. Say what you found.
- **Fix it there**, or hand it to whoever owns that place with the evidence, so it cannot happen again. A check or a wake-up beats a sentence in a rule file.
- **Take the longer route once.** A slower fix that ends the problem is preferred to a quick one that has to be repeated.

Example: on 27 December an approval line stayed on the page after its four changes had landed. The page read Mentat correctly; Mentat was behind because nothing tells BUILD that `approve.sh` has finished. The fix was a wake-up for BUILD, not a "dismiss" button, which was added and taken out again the same hour.

## Looks

The Looks tab (and the Looks tab in the phone bar) lists pages under `docs/looks/`: pictures that need Eugenio's eye. A look is an ordinary plan page with its pictures beside it (`img/name.jpg`) and this front matter:

```
---
kind: look
description: one line on what is to be judged
answer: waiting
---
```

The Good and Needs work buttons on a look page add a line under `## Your answer` and set `answer: good` or `answer: needs-work`, through the normal edit request, so the answer is saved in the plan file with the time. Anyone who changes the pictures after a Needs work sets `answer: waiting` again. `looks.js` holds the logic; `node looks.test.js` tests it.

### Answers never depend on the page staying open

An answer (a yes or no in "Needs you", a verdict on a look) is written to an outbox in the browser first and sent from there.
It leaves the outbox only when the server holds it: for a look, when the page itself carries the answer's line. Until then it is
checked and sent again, also after the page was left or closed. While it is in the outbox, this device shows it as given. Do not
add a send that updates the screen first and has no outbox: that is how answers were lost on 27 Dec and looks "came back" on 28 Dec.
A look that has its answer shows the answer with Change beside it, never the open question again.
