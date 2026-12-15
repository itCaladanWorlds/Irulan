# Irulan

The viewer for the Ix wiki. This repository holds the viewer's code only: there is no wiki content here, and nothing secret.

- **How it works.** The page asks you to sign in with an emailed code. Pages are then read from the database, which returns them only to a signed-in founder. The check is in the database, not in this code.
- **The two values in `app.js`** (the project address and its publishable key) are public by design, the same as in Mentat's repository. Without a signed-in founder the database returns nothing.
- **Editing** happens on the Mac mini, in the local Irulan. This online copy is read-only and is refreshed by `tools/studio/irulan/publish.py` in the plan folder.
- **Not published online:** pages about how the station is set up and secured, and the rules agents follow.

- **Look.** Tokens, app mark, top bar, rail and sign-in card follow the "Shared shell" rules in the control room's README (`itCaladanWorlds/caladan-hub`), the same as Mentat. Each shelf keeps one series colour, by shelf order. The page's security policy blocks `style="…"` attributes, so styling goes in `style.css` as classes. Raise `?v=` on every link in `index.html` when a script or stylesheet changes.

Never commit wiki pages, keys or data to this repository.

Bundled libraries in `vendor/`: supabase-js 2.120.0 (MIT), marked 18.4.2 (MIT) and DOMPurify 3.5.1 (MPL-2.0 or Apache-2.0), all unmodified; and `anime-lite.js`, a build of anime.js 5.0.1 (MIT, licence in `vendor/anime-LICENSE.md`) that contains only the parts the diagrams use.

`diagrams.js` and `diagrams.css` draw the flow and bar charts that pages can contain. They are copied from the plan folder (`tools/studio/irulan/diagrams/`); change them there first.
