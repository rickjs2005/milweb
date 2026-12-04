# Logos

Flat drawings of the logos the office shows as pieces of metal: Rick's five networks (they
turn on his desk) and the eight tools his résumé leads with (they stand in the shelving, as
trophies do). `npm run icons:build` gives each a thickness and packs them
(`tools/icons/build.mjs`, `build_icons.py`).

## simple-icons/

Thirteen files of **Simple Icons 9.21.0**, exactly as published
(`https://cdn.jsdelivr.net/npm/simple-icons@9.21.0/icons/<name>.svg`, downloaded on 1 Dec 2026):

`github` `youtube` `instagram` `whatsapp` `linkedin` `python` `fastapi` `django` `postgresql`
`react` `typescript` `amazonaws` `docker`

- **Licence of the drawings:** CC0 1.0 Universal (the package's own `license` field).
- **Why this version:** later releases dropped some of these (LinkedIn and Amazon Web Services
  among them); 9.21.0 has all thirteen, drawn the same way: one path in a square of 24 units.
- **The marks themselves** belong to their owners. They are used here to say "this network"
  and "this tool", and for nothing else: no token is recoloured into another brand's colours,
  joined to another mark or altered beyond being given a thickness.

To add one: put its file here, list it in `ICONS` in `tools/icons/build.mjs`, run
`npm run icons:build`, and name it where it is shown (`src/data/social.ts` for a network,
`src/data/office.ts` for a tool).
