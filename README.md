# MilWeb Headquarters

An explorable 3D headquarters for MilWeb: a visitor arrives at a building at night, chooses who
to be, walks in, is received at the desk, takes the lift and finds the studio's work on five
floors — commercial projects, films, concept studies, experiments, and at the top an office
where the conversation with Rick starts. Since 4 Dec 2026 it **is** milweb.com.br: Rick had it
replace the website that was there (called "the light site" in this README). That site's code
stays in its own checkout (`../milweb`, whose history is on `main` up to c202d15, before the
merge that brought this building in); the building still reads its content from that checkout
(`npm run content:sync`) but no longer links to it. Its old addresses — services, cases,
contact, the lab — redirect to the building's door in their own language (`EARLIER_PAGES` in
`next.config.ts`); the error screen, the page for devices without WebGL 2 and the noscript note
point to the building's own page of text instead. The studio's and Rick's identifiers in the
structured data (`https://milweb.com.br/#milweb`, `#rick-januario`) are the ones that site
published.

**Status: the whole journey runs, in three languages.** Loading screen → character selection →
plaza → lobby (reception, memorial) → lifts → five floors → contact. The lighting of the
building and of the floors is baked; see [Known limitations](#known-limitations) for what is
still a draft and for the decisions that are waiting for Rick.

## Running it

```bash
npm install
npm run dev          # http://localhost:3210
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 3210 |
| `npm run build` / `npm run start` | Production build, served on port 3211 |
| `npm run typecheck` · `npm run lint` | TypeScript (strict) and ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright) against the dev server |
| `npm run world:build` | Rebuilds the building in Blender, bakes its lighting and packs it |
| `npm run world:pack` | Re-packs the last Blender output without re-baking |
| `npm run floors:build` | Rebuilds the five floors in Blender, bakes and packs them |
| `npm run content:sync` | Copies what the floors show from the light site (`../milweb`) |
| `npm run characters:pack` | Packs the character sources and writes their manifest |
| `npm run commits:sync` | Brings Rick's public year on GitHub up to date for the office's wall of commits |
| `npm run devices:capture` | Photographs each piece that is online as a desktop, a tablet and a phone show it (system Chrome; look at every picture before keeping it) |
| `npm run icons:build` | Gives the logos in `tools/icons/source` a thickness in Blender and packs them as the office's tokens |

After moving or adding a route, `npx next typegen` refreshes the generated route types that
`npm run typecheck` reads.

`NEXT_PUBLIC_SITE_URL` (no slash at the end) is this site's own address, once it has one: with
it the pages get a `metadataBase`, a share image, a sitemap and a robots file that points at
it, the structured data gains its `WebSite` and `WebPage` addresses and `/llms.txt` links
absolutely; without it none of those is written, and nothing is invented
(`tests/unit/seo-address.test.ts` turns it on with an example address).

Useful URL parameters: `?quality=low|medium|high` forces a graphics tier for one visit and
`?shot=approach|threshold|terrace|signage|monolith` opens the tour on a given view.
For review captures, `#look=x,y,z,tx,ty,tz,fov` in the address (world coordinates of the
camera and of what it looks at, degrees of vertical field of view) seats the camera there
until the fragment is taken away (`camera/seatView.ts`); it moves nothing in the scene.

### Controls

| | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | W A S D or the arrow keys | the stick, bottom left |
| Run | hold Shift (forwards and sideways; backwards is a walk) | push the stick to its rim |
| Look and turn | click the scene once, then just move the mouse; Esc gives the cursor back. Or drag with the right button, without handing the mouse over | drag on the scene (a second finger works while the first holds the stick) |
| Closer / further | scroll | — |
| Use what is within reach | E, or click the prompt | the "Use" button that appears |
| Answer whoever receives, or look at a floor in a list | the number beside it (1 to 9), the arrows, Tab and Enter, or a click | a tap |
| At the panel between the lobby's lifts, choose or change the floor | 2, or its button | its button |
| Open one of Rick's networks (the tokens over their table in his office) | E in front of it; or, with the mouse free, point at it and click (with the mouse held by the scene, a click opens the one within reach) | tap it, then the link on the card that comes up; or walk up to it and tap that link |
| Close a panel | Esc, its ✕, or a click outside it | its ✕, or a tap outside it |
| Change character, go straight to a floor, graphics | Menu, top right | Menu, top right |
| Sound on / off | M, or the switch in a corner | the switch in a corner, or in the menu |

Keys are read by physical position (`event.code`), so W-A-S-D sits where the hand expects it
on any keyboard layout. At most one thing is within reach at a time, and the line at the foot
of the screen says what the key will do there. On the plaza one thing is taught at a time, and only until it
has been done (`play/FirstSteps.tsx`): how to walk, then how to look; the menu has all of them. Nobody has to walk to the lift: the menu lists
every stop. Nor does anybody have to go up to the office to reach Rick's networks: the menu
lists the five, as plain links.

### End-to-end tests and the GPU

The suite runs full Chromium in its new headless mode (`channel: "chromium"`), which reaches
the machine's GPU: the scene runs at full speed and game time is real time. That matters,
because the gameplay tests steer the character with real key presses and read where it ends
up. Playwright's default "headless shell" draws WebGL in software at about two frames a
second, where the game falls behind the clock.

| Variable | Effect |
| --- | --- |
| `HQ_E2E_PROD=1` | runs against a production build on :3211 (`npm run build` first) |
| `HQ_E2E_HEADED_GPU=1` | opens system Chrome with a window, to watch a run |
| `HQ_E2E_SOFTWARE=1` | forces the software renderer; the gameplay specs skip themselves |

`--project=desktop` is 1440 × 810; `--project=phone` is a Pixel 7 viewport with touch and runs
the tests tagged `@responsive`, including the touch stick. On an 8 GB machine run the suite in
slices: `building.spec.ts` alone, `play.spec.ts` alone, the other five together.

The ground floor's rehearsals (names, keys held down, every request and its way back, a mind changed, ten openings, a stop in a
doorway, the page loaded again, the browser's own Back, other languages, a phone) are `ground.spec.ts`; the visits as they
go are `reception.spec.ts`. An automated page is never really hidden: what happens with the tab behind another one has
to be looked at in a browser of one's own.

## What exists

- **Loading screen**: a line of light draws the headquarters in elevation — the real outline,
  read from the same file the Blender build reads — exactly as long as the real progress of
  the download. When everything is in, the glass lights, the monogram appears and the way in
  is offered. On a browser that draws without a graphics card it says so and offers the text
  version and the Light version, and still lets the visitor try.
- **Three languages**: Portuguese at `/`, English at `/en`, Spanish at `/es`, with a written
  `PT EN ES` switch that remembers the choice (the same cookie as the light site). Each
  language has its own root layout, so the server writes the right `<html lang>`. Every word
  of the interface comes from `src/i18n/`; every word on a wall of the building is painted at
  run time in the visitor's language.
- **The building**, after the reference picture Rick chose: a great inverted V of pale stone
  over the entrance, a wing of dark stone and glass climbing to an apex on the left, a tall
  wall of graphite concrete on the right, washed from its foot, with the MW monogram in the one
  saturated colour, the name
  on a wall at the edge of the terrace, a ceremonial stair, two reflecting pools either side
  of the approach, and an allée of sixteen trees. Everything is night, warm white light and
  one orange. Behind the wing's glass there are rooms a storey deep, with a back wall, a line
  of light in the ceiling and a floor: they slide behind the glass as one walks past. Nothing
  is modelled there — each is one ray against a box, in the glass's own shader.
- **A city round the building**: 850 towers on a street grid, tallest along the avenue in
  front of the headquarters, with lit windows, street lamps and traffic. It is scenery, and it
  is fictional: no address is claimed. It is alive at the edges: now and then a few offices put
  their lights out or on, the crowns of the allée lean with the air, a handful of tall roofs
  carry a red point, and once in a long while an airliner crosses the end of the avenue.
- **The night over it**: one Moon, in one direction of the world, at the end of the avenue as
  seen from the terrace. It is behind whoever arrives and in front of whoever turns round, it
  goes behind the towers with its halo, and it lies on the wet pavers, the pools and the honed
  stone. Whoever stands still on the terrace and looks at it for five seconds on end sees a
  falling star. Nothing says so, nothing counts it down; it happens once a visit, and after it
  others go by on their own, 45 to 90 seconds of the terrace apart (see "The night outside").
- **Choosing who walks in** (24 Dec 2026, Rick's brief "Fachada e térreo"): Rafa or Nina at the top of the stairs, whole,
  weight on one leg, turned a little to the doors; beside them, through the glass, the monogram over its desk and whoever
  receives, at work. Under the name of the place, one sentence says what Rick does. Nothing has to be filled in, and
  walking in never waits for anything.
- **Arriving**: the first picture of the plaza has the building whole (both peaks, the name, the monogram, the door) and the
  camera comes up behind the visitor as they walk. The first step sends an amber light ahead of it along the two white lines
  to the foot of the stairs, and up three of their edges: once for each time one comes in. The plaza is dark satin stone;
  what is sharp, and moves, is the water of the two pools.
- **The lobby** (23 and 24 Dec 2026: see "The reception"): one tall room behind the glass, with a way through it that stands
  free. Ahead the desk, faced with upright ribs of metal, a small screen and a lamp on it, in front of a panel with the
  monogram; over both, five narrow blades of folded bronze hang as one line, one a floor. On the right the lifts, in a
  band of stone. On the left, on a pedestal, a miniature of the building one has just walked into, and beyond it a
  corner to read in: two sofas, a lamp, a short bookcase, a table with an open notebook on it. Three pools of light along
  the line in the floor say which way the miniature is.
- **Stephany Bernardi** receives, on the visitors' side of the desk, whoever walks in. She works at the small screen; somebody
  who looks at her has her eyes, her shoulders and one short wave a visit; she says nothing until she is spoken to, and
  follows nobody. Spoken to (`E · Falar com Stephany`, a tap, or the menu), she offers three ways to begin (see projects,
  see the building, talk to Rick) and, in words beside them, more options, a floor, and looking around alone. Fifteen
  things a visitor may be after are answered in three groups. Asked to, she walks to the miniature beside the visitor, waits when
  they stop, shows it once and steps out of the picture.
- **The miniature opens** (`E · Explorar maquete`): the front of its arch goes down into the pedestal and five trays are
  behind it, one a floor, each with a small scene. The one looked at comes forward and is described; looking decides
  nothing. "Traçar caminho" lights that tray, closes the panel and lights a line from the pedestal along the floor to the lifts.
- **A lift is called.** Both doors are shut until one answers, from the panel between them or because somebody has walked right
  up to it. The one that answers has an arrow over it, light round its door, the floor's number on the wall of its cabin and
  the end of the line running into it; stepping in is the ride, once. With no floor decided on, the cabin has its list.
- **The studio's notebook** (`E · Abrir caderno`), open on the reading table: how the building was drawn, in three pages whose
  drawings are worked out from its own measures and say that they are studies, and, a press away, the four
  sentences the lobby keeps: Alan Turing, 1950; Steve Jobs, 1995; Andrew Ng, 2017; Jensen Huang, 2025, each with who said
  it, where, when, and, under a translation, the words as they were said. The slab over the sofa says one line of the
  house's own ("Aprender a pensar.") and opens the sentences by themselves. The building's page of text has all four.
- Five trees stand in planters of dark stone. Each dark mass carries a cove of light on its top: from the plaza the lobby is
  three horizontal lines. The doors are as tall as the vestibule, two leaves of glass that meet without a stile: nothing
  lies across the monogram, from the far end of the plaza to the foot of the desk. What is inside the lobby reflects the
  lobby; what is outside reflects the plaza.
- **Lifts**: two cabins. Over each door a strip names the stops (`T 01 02 03 04 05`), the one
  the lift is at in orange; on the back wall of each cabin, the directory. On the floors their doors part
  for whoever comes near (in the lobby they are called: above); inside, the key opens the panel of stops; a ride shuts the doors,
  darkens the picture, and only then shows one number and one name, brings the floor in (its real progress is the line under the floor's
  number) and opens the doors on it. If the floor does not load the ride ends where it began,
  and says so — or in the lobby, if the floor it left has already been let go.
- **Five floors**, each a room of its own with its own baked light:
  1. **Projects** — commercial sites, landing pages and the studio's CRM: twenty-seven pieces
     in a gallery of bays. A nave runs from the lifts to the floor's name, and on each side
     four bays open off it, between fins that stand out from the long walls. Seven bays hold the work, each by what it has in common, its name and the numbers
     of its pieces written over its wall: the **highlights** first, then **tourism**,
     **shops**, **systems**, **services**, **brands** and **more projects**. A fin carries a
     screen on each face, the walls two to a bay, the far wall one in each of its two bays;
     the screens of this floor are a size smaller than the building's, so that this many fit
     (a floor may have its own: `screen` in `floors.json`).
     Since 22 Dec 2026 it is an **exhibition** (Rick's brief "Andar 01, Projetos v2"; `game/world/floors/projects/`,
     its stage baked by `tools/world/stage.py`, its measures `show` in `floors.json`, read by both). The screens
     round it are its archive; one work at a time is on the **stage** opposite the lifts, starting with **Terral**,
     the highlight Rick chose.
     - **The stage** (`Exhibition.ts`): a panel of 5.2 m, and a plinth where the work's own scene stands. What
       each of the twenty-seven lets one try is said once, by the work's id, in `src/data/stage.ts` (never a second
       catalogue): a few places to go to at once (Terral's five chapters), one control from an end to the other
       (Vertex's building, Ace's depth, the watch of AUREX TIMEPIECES, opened part by part from where each rests),
       two states face to face (RJjstore in sand and in white), or a small example with made-up data that can be
       undone (MilLead, the A01 order, ECOA, RJS, the iPhone shop's last unit). The pictures are the works' own
       (`tools/content/stage.mts`: 2.6 MB in `public/portfolio/stage/`, asked for one work at a time and let go
       with it); what is rebuilt or invented says so on the sheet. A work asked for while another is still coming
       is the one that goes up: each work has its own set of requests, closed when it leaves.
     - **The sheet beside it** (`ShowPanels.tsx`): the one thing to try, a sentence on the decision, the work's
       address if the catalogue has one ("Abrir site", "Abrir demo" for a public proposal; "Ver processo" or "Ver
       resumo" where there is none, and Said's private demo is nowhere), the bench, the whole sheet, and what it
       leads to, with the reason, opened only when taken. Dragging the scene moves the same control as the bar,
       the arrows, Home and End.
     - **Caio's bench**, where a quote used to be asked for: the same work on a computer, a tablet and a phone
       (all twenty-seven, real captures), or in its layers, for the three whose own files have them apart. What he
       says a phone changes is what is seen to change between those two pictures (`src/data/scripts.ts`, `phone`).
     - **The archive's board**, on the fin by the lifts, and its search (`ProjectIndex`): with accents or without,
       theme and nature asked apart, every count worked out from the catalogue.
     - **Sofia, Caio and the visitor** (23 Dec 2026, Rick's brief "Projetos 03"). One voice at a time, and the
       visitor before any of them. Sofia sees whoever comes out of the lifts, waves once, shows the work with an
       open hand, and asks one question of whoever stops; somebody running past is not stopped. Opened, a work has
       her question. "Testar com o Caio" is one press and no second question: he walks over from his bench (never
       put there), she makes room, he asks for one thing to be tried, and remarks on it **only once it has come to
       rest**: 0.45 s after the hand has left the control, once, and never about a place that was only passed through.
       - The twenty-seven scripts are `src/data/scripts.ts`, in three languages: the brief's own words wherever
         the work bears them out, and `changed` says why where they are not. When each remark is due is a plain
         question about the controls (`projects/tries.ts`), never about what was said.
       - Who has the word is `turn` in `store/show.ts`: a number, a phase, a voice, a line. Whatever was asked for
         in an older turn finds another number when it comes, and is nobody's. `projects/conduct.ts` is only their
         bodies; the places they are sent to have nobody in `who` (`staff/routines.ts`), and `StaffBrain.send(…, asked)`
         has them come quicker, and round the visitor.
       - **There is no model of language here.** Every reply is written in the house (`projects/reply.ts`), in the
         shape of the brief's contract, and goes through one gate, `admit`: a late turn, an unknown gesture, a
         choice that is not on offer, a colleague nobody asked for or an address, and it is not said.
       - "Explorar sozinho", or "Deixa comigo" in the middle of a line, is one preference for this floor and the
         Media one; Caio, called in silence, gives the answer he was asked for and no more.
     - **Kavita's two pages** (`DuetTable.ts`, `src/data/duet.ts`): the one that sells the drone and the one that says
       who the company is, at the same height behind the bench, Sofia at one end and Caio at the other, a model of
       each on the table and a piece of brass between them. The page it is nearer to is lit, and the first thing
       that page lets one do is outlined, measured on its own capture. On a phone, one page at a time, by its tab.
     - **AUREX MOTORS** keeps the first sample touched as A and another as B, and lays them side by side under the
       one light. A sample is done when its picture is really up (`report`); one that does not come gives way to
       the one before it. **MilWeb** compares the earlier portfolio with this floor in silence: nobody speaks, the
       way to the projects is outlined in both, and what follows is a work again, the archive, the office or nothing.
     - **The line on the floor** (`FloorLine.ts`): brass from the lifts to a ring, and on to the stage, the bench and
       the archive. The way asked for lights up, is said in words too, and goes out on arrival, on giving up or when
       something else is opened. What is at its end opens from anywhere ("Abrir daqui"). At its left stands a watch
       held open, at its right hangs Zanzibar: a mechanism and somewhere to go, for whoever has not chosen.
     - **A project of one's own** is asked for from the sheet, the archive and Sofia ("Seu projeto"): the light
       site's headline, guarantees and what is delivered, which used to be on the walls, are in that panel.
  2. **Media** — a studio to walk into (Rick's brief of 22 Dec 2026, "Sala de Mídia", in place of the
     Media Studio of 3 and 15 Dec; `game/world/floors/studio/`, its room `tools/world/studio.py`, its
     measures `studio` in `floors.json`, read by both). Whoever comes in sees where video is made, tries
     an editing decision and can watch everything there is. One thing is kept true everywhere: **the
     strip on the floor, the desk's monitor and the big screen are at the same moment of the same film**
     (`Studio.ts`), whoever moved it there.
     - **The strip** (`Strip.ts`): from the lifts to the foot of the screen, 22.6 m, level with the
       floor and without a collider, the excerpt of a film laid out as a timeline — its seconds, its
       trace, its frames the right way up for whoever walks to the screen, a pale line at each cut and
       an orange one where one is. "Explorar a edição" starts it (E, or a tap): towards the screen goes
       forward, back rewinds, stepping off ends it and leaves the film where it was. The place is the
       feet's projection on the strip (`plan.ts`, `progressOn`), turned into a moment inside the excerpt.
       While they walk, the screen shows the excerpt's sheet of 48 frames, at once; 0.22 s after they
       stop, the film itself is asked, once, for that very moment (`Cinema.ts`, `BigScreen.settle`): no
       search per frame, one film element at most, and it is the one that plays when they ask to watch
       "from here". The same bar for whoever would rather not walk, by mouse, finger or arrows, is a press
       away from the lift on, beside "watch", "see all" and "call the team": folded about the room, whole
       on the strip (`StudioDock.tsx`).
     - **Five films can be walked through**, one from each category (`WALKS` in `tools/content/films.ts`):
       Terral, Cosmos, the Kavita commercial, the Nvidia soap opera and the making-of of this building.
       Nothing about them is made up: the trace is the film's loudness or, for a silent one, how much
       its picture moves (and is called that); cuts are the ones looked at frame by frame, not only
       measured. Terral is one take and silent, and the room says so.
     - **The desk** in the middle, left of the screen's axis: walnut on graphite, a wide monitor with
       the sequence (`Monitor.ts`), two speakers, a keyboard, a jog wheel, a panel of three balls, an
       orange button by the empty chair. Andre edits there, in orange headphones, in a chair that turns
       (`StaffSpot.swivel`): his eyes go from the monitor to the big screen, and he turns to whoever comes
       to his desk, from behind it too. The empty chair is "Comparar cortes" (`DeskPanels.tsx`): the same picture with its sound
       and without, asked for; the last frame before each cut and the first after it. There is no raw
       footage of these films here, and it says so.
     - **The archive** on the left wall at reading height (`Archive.ts`): the five categories, the
       pictures of the one the visitor stands at, a few at a time; its key opens that category's
       gallery. At its end every film of the room on one sheet — the mosaic that used to run over the
       wall across the room — is the way to all of them. Totals are counted from the catalogue.
     - **The set**, behind smoked glass on the right, with a door: a camera on its tripod (its little
       screen shows what it really frames, photographed once as the room comes up), a softbox, a
       microphone on a boom, a stool before walnut slats. It is where the visitor directs a scene (below);
       the real making-of films are under it. No webcam and no microphone is ever asked for.
     - **The people and the visitor** (Rick's brief of 22 Dec 2026, "Direção dos personagens"). Lara
       directs, Andre shows, the visitor decides; nobody has to walk, sit or finish anything. One
       conversation at a time is kept in `store/crew.ts`; `studio/conduct.ts` says who speaks and when
       (what the visitor does, then a film playing, then a lead accepted, and an invitation last), and
       every line is the dictionary's (`studio.crew`): no model of language runs here.
       - *"Você dirige"*: Lara, at the set's glass, waves and asks once. Taken up, the set's door is lit and
         the camera turned to it; or the picture opens from where one is. The visitor's own character is on
         the stool, framed wide (the set, the stool, the whole body) or close (head and shoulders, measured
         from the figure: `CharacterAvatar.crown`). Sent, she asks Andre for it, he reaches for the desk, and
         it is on the big screen: a photograph of the set through its own camera, both framings of the same
         instant (`Stills.ts`: one frame each, developed with the renderer's own tone, let go when the scene is
         over). On the lightest quality none is taken, the two are compared through the lens, and nobody
         promises the screen. Over, a film that was being watched is back at its moment, held or not as it
         was, unless another was chosen since.
       - *Andre* asks between a commercial, a presentation and an edit, and puts one forward: lit on the
         archive's wall, its picture on the big screen (`data/recommend.ts`; the film on the strip is kept when
         it is of that kind). A film with sound, held, can be heard for the same four seconds without it and
         with it (`hearing.ts`), and goes back to where it was held. "How was it made?" shows what has been
         looked at of that film — its cuts, its sound, their steps lit on the skill's board — or says that there
         is only the result, and shows how the studio works, called that.
       - *Asked to explore alone*, nobody speaks until they are called, from the room's bar or the menu. The keys
         1, 2 and 3 answer, so the mouse held by the scene is no obstacle. Lara keeps to the set and gets out of
         its door when the visitor wants through (`FloorRoutine.refuges`).
     - **The skill** the films are made with has its board on the right wall by the lifts, as its own
       repository describes it.
     The room's light is baked (its own two surfaces, walnut and acoustic felt); its floor mirrors
     softly. The programme is the 75 films in five parts, chosen in the archive or in the player's bar.
  3. **Sketch room** — "the atelier of the impossible" (Rick's brief of 20 Dec 2026, and its
     complement on the macaw; `game/world/floors/atelier/`). A double-height studio under a
     skylight: warm sun through its panes, dust in the shaft, and an irregular orange pencil
     line on the floor from the lifts to a long wooden table, where a monumental macaw rises
     from an open notebook: its left wing a graphite drawing on ivory, its body folded paper,
     its right wing and head vermilion, coral and orange feathers, its tail still a graphite
     line on the page. The bird is "Scarlet Macaw" by Mateus Schwaab (CC BY 4.0, Sketchfab;
     credited in its panel and in the text version), skinned and re-materialled here
     (`SculptedMacaw.ts`): paper feathers bound to its wing bones, the three matters set by a
     coordinate across the bird, two soft frontiers moved by the visitor ("Give the drawing
     life": a drag, a swipe or the arrows take it from the line to the feathers and back;
     `Macaw.ts` is the procedural bird it falls back on if the model cannot be had). The
     first arrival of a visit draws the floor's line with the sound of a pencil and stirs the
     loose sheets by the notebook. Every sketch hangs on one of four benches (Rick's brief of
     21 Dec 2026, "Os projetos do ateliê"; `data/atelier.ts`, `plan.ts` BENCH_SPECS): GAMES on
     the left (Império do Café over the coffee farm's book, Pânico de Estado over the paper city,
     Theo working behind their bench), STORIES and ARCHIVES at the far wall either side of
     "03 RASCUNHO", SHOWCASES on the right beside the wave of thirteen wooden balls (a chain of
     damped coupled oscillators: drag a ball or give it a push; `Wave.ts`). Each sketch is an
     ivory sheet clipped to a rail, with its illustration (Rick's package of 21 Dec 2026: two
     pictures of six drawings each, `public/atelier/folhas-*.webp`, asked for once and multiplied
     over the paper; `art.ts`), its name and an orange tab with its number. While an illustration
     has not come, or when a sketch has none, the sheet carries a drawing made here (`sheets.ts`;
     nobody's brand or character is drawn in those). Its own object stands on the bench under it,
     in the illustration's shape and large enough to be told from where it is offered
     (`objects.ts`: a ship, a dragon on an open book, a street of brick fronts, two worlds, a
     stadium, a cup, a map, a folded box, a dark sphere in its disc). Near one, its sheet's foot
     lifts off the wall, a light comes up on its object (`shading.ts`, `uSpot`) and "Ver rascunho"
     with its name is offered; the other sheets hang still. Chosen, the sketch's notebook opens, a
     book on a desk of wood: the left page its number, bench, name, illustration and a short
     question about what it set out to solve; the right page its film of a minute in its own
     proportions, a strip of tracing paper to drag aside over it, the action its records allow
     right under it (play, open, or watch the demo), three frames of the film, each a way into it
     from there (`films.ts`, `moments`), its caveat and the way to its whole record ("Ver
     estudo"). The ways back, before and after stay over the book however far it is read, and the
     arrows turn it too. The farm and the city are looked into from theirs. A new sketch needs no
     edit of the scene: with a bench it takes a free slot (a full bench turns its sheets in pages
     at a tab on its rail), without one it is in the notebook of every sketch. That notebook,
     every sketch by title with a tab for each bench, is at the lectern by the lifts, under the
     macaw ("Ver todos os rascunhos (N)" on a slip on its page) and in the menu anywhere; closing
     a sketch's notebook goes back to where it was opened from. Theo's and Maya's plates stay
     small far off. Maya, the floor's artist (an apron with paint on it, a
     pencil behind her ear), says "Aqui dentro, até as ideias que deram errado ganharam
     vida. Cuidado com o que você toca." and offers three ways: concepts, a skill to try,
     exploring alone; her pencil line is drawn along the floor to the bench chosen before the
     visitor is taken there. Reduced motion skips the presentation and calms the wave; on a
     phone the book shows one page at a time and the stick steps aside while a thing is
     looked into.
  4. **Lab** — a cavern (Rick, 18 Dec 2026: "surreal and cinematic, something that plays with
     the visitor's mind"; the brief and its picture, `game/world/floors/lab/`). The lift opens on
     a hall cut into the rock: a platform of graphite plates over the dark, a line of copper in
     it from the threshold to a sunken fabrication pit closed by a railing, monumental crystals
     on the left (ivory and smoky quartz, leaning towards the pit, lit from inside by the day
     they catch), and on the right a glass workshop of two storeys anchored in the stone, its
     east end of concrete with the floor's number in orange. Daylight falls through a fracture
     in the roof in a few beams, with dust drifting in them. Over the pit, level with the railing, is a
     machine in the language of a particle accelerator (20 Dec 2026, after eight reference
     pictures of Rick's; `Machine.ts`, `plan.ts`): a horizontal ring of four curved housings of
     wound copper, one a quadrant, each sixty degrees of arc with steel bands, chamfered
     terminals and an amber opening on the tangent, held by struts fixed to the pit's wall; a
     thin tracer closes the circle across the four gaps, and inside the track six channels of
     light stand for the Lab's six experiments (LLM Interview Academy, My Company AI, Rick
     Clone, Buraco Negro, the film about Daniel Vorcaro, MilClip), by their ids in the
     catalogue. The pit under it goes down three recessed levels, with braces, service niches,
     conduits and an emitter lost in the dark at its bottom (`Cavern.ts`). Two articulated arms
     of one family stand on the floor outside the railing, 66 degrees either side of the line
     from the lifts (`armModel.ts`, `armPoses.ts`, `Arms.ts`): a wide base of dark steel with a
     flange and an amber slit, a turntable, shoulder, elbow, wrist and two fingers, an ivory
     fairing with an inset orange stripe, graphite joints, hoses with slack and a piston
     between two real fixing points. Every axis goes through the middle of its bearing and no
     length ever changes: a pose is angles, and going from one to another is angles eased
     within their limits. As the visitor reaches the floor, once a visit, the right-hand arm
     seats a small piece in a guide of a coil and opens its fingers, while the other lines up
     the sight: a fine beam between the two grippers, crossing over the pit's middle (with
     reduced motion it is found done). The path to the gallery goes outside the bases, and the
     staff's lanes too (`staff/crew.ts`, `routines.ts`). It is a visual simulator and says so:
     nothing here claims that an accelerator makes an astrophysical black hole. The experiments are a gallery on the workshop's front
     (`Showcase.ts`, 19 Dec 2026; rebuilt on 20 Dec 2026 as six things to try): one long panel
     in a thin graphite frame between vertical copper fins, on a technical base lit from under,
     and a bench of six small pictures tilted towards the visitor. Each picture is drawn for
     its size (`covers.ts`: a voice wave, a pixel-art office, a head of points, the accretion
     disc, a frame of the film in black and white, a frame with its upright window), numbered,
     and the chosen one is outlined in orange. One identifier in the store (`experiment`: My
     Company AI on a first visit, then whatever was last chosen, or the one the visitor was led
     to) is what the panel, the bench and the page's own layer show. Only the black hole is
     made at the pit (Rick, 20 Dec 2026): one line of copper leaves the bench, under its picture,
     and only its choice sends a pulse down it and lights its channel of the ring (`plan.ts`,
     `HOLE_PIECE`, `copperRun`); the other five leave the machine as it is. Stood in front of it, the key offers "see the experiments" and nothing
     takes the camera before that; asked, the camera is kept and goes to a frontal view worked
     out from the canvas's own shape (`galleryView.ts`), the visitor's body staying where it
     stood. The page then lays its controls on the panel's projected rectangle
     (`ShowcasePanel.tsx`, measured again after a resize; on a narrow or upright screen a
     column instead: the picture, the action, a strip of the six), and one experiment at a
     time is mounted there (`play/showcase/`). LLM Interview Academy: the question in English,
     a sample answer missing its article, and "see the correction" puts the article in, marks
     it and says why; no microphone is asked for and no grade is given. My Company AI: a task
     is sent and an envelope goes from coordination through research, creation and review,
     lighting a desk at each, with a prepared delivery at the end; it says "local simulation"
     and publishes nothing. Rick Clone: a neutral head of points, a synthetic wave and lips
     moved by set phonemes; two questions walk the steps from question to playback; it says
     "visualization of the process" and uses no voice and no likeness. Buraco Negro: the
     house's ray tracer (`blackHole.ts`) seen through the panel, and "go to the core" sends
     the pulse and takes the visitor to the command post, where the one simulator is. The
     film: a frame in black and white under a serif title, one orange line, and its address in
     another tab, said to be so; no bar and no chapters, since the catalogue has no data for
     them. MilClip: a 14 s test excerpt (Big Buck Bunny, CC BY 3.0, credited on the panel;
     `public/experiments/`) decoded once and drawn twice: the 16:9 source with a 9:16 window
     to drag or move with the arrows, the upright result, a strip with two marks (the start
     stays before the end), and "make the cut" plays only that interval; it is called a
     preview, never an export. "How I built it" takes the panel's place (`HowView.tsx`: the
     catalogue's summary, the technologies with how many pieces use each, the address when there
     is one; nothing in it leads to the pit). Escape shuts that first, then the gallery, and gives the camera and
     the walk back. A picture that does not come is shown as a plate that says so, never left
     blank. The workshop behind the panel is solid for its whole depth (`plan.ts`,
     `workshop-front`). The crystals stand clear of the floor that is walked on, under a person's
     height (their random draws written out in `CRYSTALS`, checked against the drawn mesh in
     `tests/unit/lab-stones.test.ts`). Project Genesis (20 Dec 2026), a concept being planned: a
     door in the rock just right of the workshop's end with the 04, a short way in and a wall
     that turns it, and a room with a chamber of glass, a figure of points sampled once from the
     CC0 casual man in its rest pose (`tools/genesis/figure.mjs`,
     `public/experiments/genesis-figura.bin`) with a brain drawn in light in its head, a plate,
     a "project plan" panel with three empty markers, two racks and a reading stand
     (`lab/Genesis.ts`, `GENESIS` in `plan.ts`). The door ("GENESIS 07", a band of caution, two
     still amber beacons, a reader on the right) is shut: "Enter Genesis" at it (E, or a tap)
     has the reader grant access once and its two leaves, each two telescoping sections, part.
     It stays open while anybody is on its sill, before it, in the way in, one of the floor's
     people passes, or the camera is in its sweep or sees the visitor through it; it shuts two
     seconds after, opens again from where it was for whoever comes while it shuts, and opens
     from inside without asking (`lab/genesisDoor.ts`, four kinematic bodies in `PlayWorld`,
     `data-genesis-door` on the HUD, `tests/unit/lab-door.test.ts`). Before the door and in
     the room the follow camera takes a local touch (`GENESIS_CAMERA`, `CameraLocal`). From the
     hall nothing of the room is seen (`tests/unit/lab-genesis.test.ts`); it is drawn only from
     inside, and never while a black hole is made. Its sheet (`GenesisPanel.tsx`) says it is
     planned, asks its question, says no prototype exists and names themes for the future;
     nothing in it runs, listens or answers. Iara comes along when the visitor goes in, says
     once a visit what Genesis is about, and presents it from beside the plate. On this floor the lift lets
     the visitor out onto the hall's floor (`ARRIVAL`) and the character stays whole until the
     camera is within 0.8 m of it (`CLOSE_FADE`): in the cabin the camera stood 0.84 m behind
     it, and the close-up fade drew it in a stipple. Over the pit hangs the **Neural Core** (24 Dec 2026, Rick's brief
     "MilWeb Neural Core": see "The Neural Core" below), and at the railing, where the pair of
     copper lines arrives, a small graphite post with a tilted screen is the command post, where
     the key offers "explore the core". One of its six forms is the exercise in Python that makes a
     black hole (`Hole.ts`, `holeView.ts`, `HolePanel.tsx`, `game/python/`; 20 Dec 2026), which
     Leon and the gallery still take a visitor to at once. The visitor takes a step to the post's side and the camera goes back along the
     copper to a view worked out from the canvas's shape (both arms whole, the sight a third
     of the way down; on an upright phone it stands as far back as the hall goes and opens its
     lens). A compact terminal, `buraco_negro.py`, has two lines — `massa = [ ]` and
     `raio_km = 2.95 * massa` — and one field: a whole number of solar masses from 5 to 30,
     checked before anything runs (empty, text, decimals, exponents and what is out of range
     are refused with a sentence). The number, and nothing else the visitor types, is given to
     one fixed function, `calcular_raio`, run by real Python: MicroPython 1.29 compiled to
     WebAssembly (MIT), served by the site itself from `public/python/`, in a Web Worker
     started when it is first needed. No text of the visitor's is ever run as code, no code is
     put together from strings, nothing is sent to a server; if Python cannot be had the panel
     says so, with a way to try again and a way back, and never shows a made-up result. What
     Python returns is what the panel says and what the scene draws, in under two seconds
     (`FORMING` in `plan.ts`): a pulse leaves the post and the four coils light in turn while the
     arms begin to draw back; the core comes undone from one side to the other, its points going
     into orbit in the plane of the disc to come (from there on, for another mass, the points leave
     the ring); they converge on the sight; the shadow appears there, opaque, and a thin disc tilted twelve degrees opens round it,
     its far side bent over the shadow (the gallery's own shader, `lensing.ts`; never two
     heavy drawings at once), the fracture's daylight and the gallery's panel turned down.
     Standing, it does not stand still (Rick, 20 Dec 2026: "it was meant to be bending space,
     or moving; it is just there"): the gas is seen to go round, four times as fast as the
     gallery's, with two arms of denser gas and four hot knots that leave tails, the inner ones
     overtaking the outer; a thin stream of points keeps leaving the ring's four gaps and
     winding up into the disc; and the hall behind is seen through bent space — what has been
     drawn of it is copied from the screen where the hole is and drawn again out of place
     (`Hole:lens`): pushed away from the hole, drawn out into a ring four radii out, upside
     down inside it, with a slow wave running out through it. With reduced motion the hall is
     bent and nothing of it moves.
     Then the result: "Horizon radius ≈ 29.5 km", "Artistic visualisation", change the mass or
     go back. The shadow grows in a straight line with the mass, from the same camera, with
     room for 30 Suns — so 10 are a third of the largest. Esc, or the close button, gives the
     hall back from any moment of it; each run has a number, and an answer that arrives late
     is dropped. With reduced motion the result is simply there. Leon's hello invites to it. Every technology of the house is
     one button from there; one asked about lights every channel made with it, and an
     experiment of this floor named there leads to the gallery.
     Arriving, the camera composes itself once on the machine — its whole volume and both
     arms, the visitor's feet in the frame — by moving, from the canvas's shape, before it
     would widen its lens (`camera/compose.ts`); C asks for it again (on a touch screen, a
     round button at the foot of the screen does), and a few steps on, or a touch of the
     mouse, it is the visitor's own again. Leon receives left of the way in, by
     the crystals, and goes back to a technical station on the railing by a robot arm; Iara
     presents the gallery from its west end, pointing at what is chosen, and nobody of the
     floor stands or walks in the picture while it is looked at. The pit is one closed disc in
     the room's plan for everybody, and each arm's base another (`staff/navigation.ts`,
     `staff/crew.ts`): routes go round them, never over, and round a colleague who is
     standing; while the exercise is open nobody of the floor walks in its picture. The room is
     built at run time from `plan.ts` (one source for the drawing, what stops a body — the pit,
     closed, the arms' bases, the command post and the workshop's front — and the tests); of the baked box only the lifts are
     drawn. Lit by one small model in its shaders (`shading.ts`): the white day under the
     fracture, the coils' amber near the ring, the disc's light when there is a black hole, the
     workshop's work light, the dark further off.
  5. **Office** — the tallest room, a wall of glass over the city (and the city again in the
     floor), furnished as a room to sit and talk in. By the glass, Rick's desk (a lamp over it,
     a chair pushed back, and a console of light: see below) and, nearer the lifts, a meeting
     table for six under its own lamp, on a wool rug. In the middle, two sofas with pale
     cushions and a low table on a second rug, under a third bar of light hung at the height of
     the other two — and nothing else: the slab of ceiling that used to hang over them is gone.
     Along the back wall, shelving from the floor to that height: bays of niches lit from
     above, most with books, some with a stack or an object and a third of them empty, and a
     line of light on top that washes the wall. A tree in a planter in three of the corners;
     in the fourth, by the window beside his desk, **a lounge**: two armchairs facing each
     other across a small table, on a rug of their own, with a floor lamp and a small plant. A
     bench by the lifts. And how to reach him: WhatsApp, e-mail, LinkedIn, GitHub. The strip of floor in front of the
     lifts and the way from them to the desk are kept clear.

     Behind the desk stands **Rick** — a figure that stands for him: it looks at whoever comes
     out of the lifts, waves once, and says hello by the visitor's name. His desk is a
     **console**: nothing lies on it but light. Three panes of smoked glass stand between him
     and the room — code on one, the building's own elevation on the middle one, how things
     are going on the third —, keys are drawn in light on the desk's top in front of him, and
     at the end nearer the lifts the building itself turns over a projector, a hand high, in
     lines of the one colour. A line of light runs all round the underside of the desk's top.

     Between the desk and the meeting table, along the same glass, a **table of its own** for
     his networks: five **tokens** float over it and turn slowly, each in the beam of a lamp
     set into the table under it — the logos of GitHub, YouTube, Instagram, WhatsApp and
     LinkedIn as pieces of metal. Each leads out of the building, to that network.

     In the middle of the shelving, where the sofas look, an **alcove** as wide as four bays:
     on the steel at its back **a sentence of his** about how he works, and under it, each on
     a plinth with its name over it, eight **trophies** — the logos of the tools his résumé
     leads with: Python, FastAPI, Django, PostgreSQL, React, TypeScript, AWS, Docker. Over the
     bench by the lifts, on a field of steel seven metres long, **his year on GitHub**: a
     square of light for every day, the brighter the more that day had, with the number of
     contributions over it and the months under it.
  A screen shows the project's picture and name; the key opens its panel (the problem, what
  was delivered, the technology, links). The wall opposite the lifts carries the floor's
  number and name, written where the two doorways frame it (on the lab and the office, which
  have things standing in front of the wall's ends, the words keep to the middle:
  `mural.text` in `floors.json`). Stepping out of a lift the camera is low and almost level,
  so that the doorway's head does not cut the name off (`ARRIVAL_PITCH`).
- **Sound**, all of it made in the browser (Web Audio; no file is downloaded): the avenue and
  the wind outside, and next to silence past the glass; a room's own air on each floor; a foot
  for every foot that lands, on wet stone, stone or a cabin's floor; the doors, from the side
  they are on, letting the street in while they stand open; the lift's machine; one tuned note
  for whatever answers (each stop of the lift has its own, rising to the office).
  It starts with the visitor's first gesture, has a switch in every corner menu and on the
  loading screen (key M), remembers the choice, and stops when the tab is hidden.
- **Music**: "Late Night Radio" by Kevin MacLeod (CC BY 4.0, credited under its switch and in the
  text version), chosen on 4 Dec 2026 for Rick's "a music when you go into the building, calm and
  relaxing" (`data/music.ts`; the file is `public/audio/music/late-night-radio.m4a`, the original
  MP3 less its trailing silence, AAC 128 kb/s, 4.3 MB). It is heard inside the building only: on
  the plaza and under the portal the air is the city's, and through the doors the music comes in
  (`indoors` in `soundscape.ts`). Its element is made inside the visitor's first gesture and
  played and paused there in silence, so a phone lets it start later without one; a refused start
  is tried again at the next gesture. It streams through the same master as the rest, fades in
  slowly and out quickly, steps aside while any film is heard (the big screen's or a poster's), has
  its own switch in the corner menu, remembers the choice, and stops its file when it is not heard.
  Level: the recording measures -13.2 LUFS; `TRIM.music` 0.16 puts it near -29. The HUD reports
  `data-music` (playing or silent) for the end-to-end suite.
- **The building as a page of text**: the server writes every floor, every piece of work, the
  lounge's questions and answers and how to reach Rick into the HTML of each language
  (`SiteIndex`), under one heading and a first line that says who he is. A screen reader and a
  search engine read it; anyone opens it with "Text version" (loading screen and game menu;
  Escape or "Back to the building" closes it, `lib/text-index.ts`); a keyboard that walks into
  it sees it; without JavaScript it is the page; without WebGL the fallback shows it.
- **MILWEB / LIGHT** (not to be confused with the light site, the old one): a clean portfolio
  page with no 3D, of what the studio makes for clients, at `/light`, `/en/light` and
  `/es/light` (`components/light/LightPage.tsx`, one server component for the three). Paper and
  ink, the brand's colours the other way round from the building's night, the signal orange for
  what is pressed. The opening (the headline, the call to WhatsApp, the guarantees, one client's
  site on a computer and a phone), a dark spotlight on the project the building features
  (`featured` in the data: Terral, with its site and its film), the work made for clients (`CLIENT_WORK`: a client, or a
  status that says proposal, pre-sale or client won; each on its real desktop and phone
  captures) and the films those projects name, what a business gets, how a project goes, who
  does it with the lounge's answers, and the contact. From the same data and dictionary as the
  building; nothing typed by hand. No three.js, canvas, GSAP or store is imported, even
  indirectly (`tests/unit/light.test.ts` walks the imports); the only script of its own is the
  link to the building, and every picture but the opening's two loads lazily as it is. The
  loading screen, the game menu, the error screen, the no-WebGL page and the noscript note lead
  to it. The choice is remembered (`lib/experience-mode.ts`, `localStorage`
  `milweb.experience`): the home sends a visitor who chose Light straight there, and the Light
  version's link to the building writes "immersive" before it leaves, so there is no loop. The
  earlier site's redirects of `/en/*` and `/es/*` leave the site's own pages alone (`OWN_PAGES`
  in `next.config.ts`). In the sitemap and `llms.txt`.
- **Service pages** (`components/light/ServicePage.tsx`): the earlier site's five — criação de
  sites, catálogo para WhatsApp, landing pages, loja virtual, sistemas sob medida — back at the
  addresses it gave them in each language (`/criacao-de-sites`, `/en/website-development`,
  `/es/desarrollo-web`…), in the Light version's frame. Their words are its own, copied by `npm
  run content:services` into `src/data/services.json`. Each carries `Service`, `BreadcrumbList`
  and `FAQPage` data with its questions word for word, and opens WhatsApp with its own message.
  The earlier site's index of services (`/servicos`, `/en/services`, `/es/servicios`) leads to the
  Light version. Every page links them (the Light page, the foot of every Light page, the text
  version of the building), and the studio's data lists them as its offer catalogue.
- **Search and answer engines**: the title names Rick; hreflang with `x-default`; `googlebot`
  allows large previews; JSON-LD is one graph (`structuredData.ts`): the studio under the light
  site's own `@id` (`https://milweb.com.br/#milweb`), Rick (`#rick-januario`, with the light
  site's spelling as `alternateName`, his title, profiles and the technologies in five or more
  of his projects) and the projects floor as an `ItemList`, nothing invented (no rating, price
  or address). `/llms.txt` (`lib/llms.ts`) is the building in Markdown for a language model.
- **Character selection** on the steps of the building: two people, Rafa and Nina, swapped on
  the spot as the choice changes, and a field for what the visitor wants to be called. The name
  is optional and never leaves the browser: the receptionist says it once, the menu shows it, and
  the message the visitor may choose to send from the office starts with it.
- **Five tokens that lead to Rick's networks**, over a table of their own: each network's
  logo, a hand high and a fifth as thick, in satin metal, turning once in nine seconds —
  slowly as it faces the room, quickly through its back, and each a little ahead of the one
  beside it. Standing in front of one (on either side of the table), or pointing at it with
  a free mouse (or a finger's tap), it comes round to face whoever it is, rises a little and
  takes **its owner's own colour** — YouTube's red, WhatsApp's green, LinkedIn's blue, the
  run of colours Instagram's mark is filled with, and for GitHub, whose mark has no colour,
  white — and its beam with it; a small card comes up at the foot of the screen: the
  network's name, what one does there, and the way out. Those colours are the only ones in
  the building that are not its own, and they are there only while somebody points. The key, a click on the token, a click with the mouse held, or the card's own link
  open the address in another tab — with no opener and no referrer — the token swells once
  and the visitor's character reaches out a hand. The card goes when the visitor moves on;
  nothing is left on screen. A visitor who asked the system for less motion gets tokens that
  stand still, face on. Every address comes from one file, `src/data/social.ts`: the light
  site's own, and for YouTube the channel Rick gave (the light site does not list it yet). A
  network with no address would say so on its card and open nothing, and the menu and the
  page of text would leave it out: no address is ever made up.
- **From a piece to a project of one's own.** The panel of every piece of work now says what
  the light site says the piece is — delivered for a client, a commercial proposal, a demo, a
  study —, the one line it sums it up in, and, under a demo made for a real company, that it
  is not that company's own site. Its first action, before the reading, is WhatsApp, with the
  piece named in the message ("I want a project like this"), and under it the light site's
  four guarantees; the piece's own address comes next. Then the reading: the problem, what
  was delivered, how it was built (the light site's few lines on the making of it) and up to
  three more screens of the piece, each with what is on it — fetched only when scrolled to.
  The case on the light site, and the way to WhatsApp again, close it. On the Projects floor this is
  the "whole sheet", a step behind the stage. "Seu projeto", from the stage, offers a quote: the headline, the line the light site puts where
  somebody decides, the guarantees, how a project goes step by step, what is said of the
  quote and of the payment, who is being hired — all the light site's — and WhatsApp and e-mail.
- **A piece on every screen.** The panel of a piece that is online shows it as a desktop, a
  tablet and a phone show it — three screenshots of its live address, one at a time, each in
  the outline of its device — and offers that address ("open the site"). A piece that is
  not online has neither: its panel shows what the light site kept of it.
- **A screen shows more to whoever stops at it.** On the three floors of work, the screen a
  visitor stands at (or has open in a panel) goes through the piece's other screens — the
  same three the panel shows — a picture every four seconds or so, each change a short dip of
  the screen's light, and goes back to its own picture when they walk on. Only that one
  screen ever holds more than its first picture, and it fetches the others once somebody has
  stopped there (`game/world/floors/ScreenShow.ts`): the room costs the GPU its seventeen
  pictures and three more, never sixty-eight. A visitor who asked for less motion gets walls
  that stay as they are.
- **A conversation in the lounge.** By the armchairs the key offers to sit down and talk.
  Rick then leaves his desk, walks round his chair to the armchair, turns his back to it and
  sits; the visitor's character is shown in the armchair across from him; and the camera
  leaves its place behind the visitor for a view over their shoulder, in one slow move. When
  he is seated a panel asks nothing of the visitor but to choose: eight questions somebody
  asks before hiring (how a project goes, how long, with what, how the quote and the payment
  work, support, maintenance, how to hire). Each has the answer Rick has already written, a
  way back to the list, and — offered last, from everywhere — WhatsApp, to ask for a quote.
  It is not a chat: nothing is typed, nothing is generated. Ending it (the button, the cross,
  Escape, a click outside) gives the room back at once: the camera returns, the visitor is on
  their feet where they stood, and Rick gets up and walks back to his desk.
- **The wall of commits** is a picture of a day: `npm run commits:sync` reads the public
  contribution calendar of the account the portfolio names and writes it to
  `src/data/commits.json`; the site itself asks GitHub for nothing. The year lights up from
  its oldest week to its newest as the visitor arrives, once.
- **What the office says of Rick himself**: one sentence, in the first person and in the
  visitor's language (dictionary: `office.statement`), and the tools he works with
  (`src/data/office.ts`, with where the list comes from). The trophies do nothing: they are
  there to be seen.
- **A playable character**: walks and runs relative to the camera, climbs the stairs, is
  stopped by stone, glass, water and furniture, cannot leave the grounds. Doors open for it.
  It turns with the view, as in a first-person game seen from behind: standing, it faces where
  the camera looks, so turning the view turns the character; asked to go back, it steps
  backwards without turning its back on what it faces; a step to the side turns the body that
  way (there are no side-stepping cycles to play) and it comes back to the view when it stops.
  Its head looks where the view looks, a little ahead of the body — round to it while the body
  is still turning, up and down with the view's tilt — and it reaches out a hand when it uses
  what is within reach.
- **Third-person camera**: one click and the scene holds the mouse — moving it turns the view,
  no button down, until Esc — or orbit by dragging with the right button; zoom with the wheel.
  A panel borrows the cursor while it is open and the scene takes the mouse back when it
  closes. At a run the view opens by a few degrees (not for a visitor who asked for less
  motion). The camera has a body of its own in
  the physics world: it stops at solid things, looks straight through glass, and when a wall
  leaves it no room the character thins out rather than showing the inside of a head.
- **Five camera views** of the building that play as a tour and can be stepped through.
- **A wet plaza and still water**: on Medium and High the paving and the pools mirror the
  building with the right perspective; on Low they are honed stone and dark water. Up in the
  building two rooms have a floor that does the same, with the same pass: the media room and
  the office. The galleries do not — a mirror there would double every screen and caption.
- **Graphics settings**: Automatic / Low / Medium / High, with a live frame-rate readout.
- **Failure handling**: no WebGL 2 → static page over a still of the scene, with the way to
  the light site; failed or corrupt download → error screen naming the file, with retry; lost
  GPU context → error screen with retry; a floor that does not load → the ride is undone.
- **404 page** in the project's identity, in the three languages.

## Architecture

Game logic is plain TypeScript classes; React hosts them and renders the interface. Nothing
that changes per frame lives in React state. The React Compiler's lint rules are on: a
component never mutates a prop, a ref it was handed or a value from a hook — that is what the
classes are for.

```
src/
  app/                      one root layout per language — (pt)/, (en)/en, (es)/es — the
                            global 404, design tokens (globals.css)
  components/
    experience/             the document shell, capability gate, canvas host, error boundary
    interface/              loading screen, character selection, play HUD, touch stick, tour
                            overlay, corner menu, graphics options, curtain, error and
                            fallback screens
      loading/              the building's outline as the loading itself
      play/                 what the game opens: the prompt, the panels (lift, piece of work,
                            reception, memorial, contact, the lounge's conversation), the ride
    ui/                     wordmark
  data/                     site constants, the roster, portfolio.json (generated) and its types,
                            social.ts (the address of each of Rick's networks, in one place),
                            office.ts (his tools, his year on GitHub: commits.json, generated)
                            and lounge.ts (what is asked in the lounge, and what he answers)
  i18n/                     config, the Dictionary type, pt / en / es, the provider
  game/
    assets/                 downloads with byte progress and typed failures, and the early
                            fetch of the building's files (taken by the loader when it arrives)
    audio/                  voices (pure functions of an audio context), the soundscape (what
                            is heard where, as data), footfalls, the engine, and the one React
                            file that tells it what is happening
    quality/                tiers, GPU classification, adaptive pixel ratio, telemetry
    camera/                 shots (data), cinematic director, third-person follow, the rig
                            that hands the camera from one to the other, the curtain
    characters/             asset contract, loader, avatar, animator, locomotion, manifest, and what is
                            worked out from a skeleton: sitting (seat), an open hand (hand), ways of
                            standing and small gestures (posture)
    input/                  InputState (what the visitor is asking for) and its bindings
    interaction/            everything that can be used, as points on the plan, and which
                            one is within reach; pointing at the tokens that lead to a
                            network (a ray against a handful of boxes), and opening them
    player/                 PlayerSystem (input → motor → collisions → animation)
    physics/                colliders derived from the two layouts, groups, the character body
    play/                   PlayWorld — the only React file that touches the physics engine
    world/
      layout/               hq-layout.json and floors.json — every dimension, shared with
                            Blender — and massing.ts, the building's outlines in elevation
      places.ts             the stops of the lifts: the ground and the five floors
      zones.ts              what a point belongs to: plaza, stairs, terrace, lobby, lift, a floor
      exterior/             asset loading, materials + shader patch, reflection probe, mirror
                            pass, automatic door, the runtime that ties them together
      facade/               what the façade has beyond the baked stone: the wing's glass, the trees
                            (the same trees stand in the lobby's planters and in the office's)
      lobby/                the reception: its plan and the camera in the doorway (plan), what whoever
                            receives does (reception, Greeter), the miniature and what is inside it
                            (Miniature, cutaway/), the way lit in the floor (floorWay), the lifts between a
                            call and a ride (calls), the metal, the signs and the panel of the lifts
                            (fittings), the blades over the desk (Sculpture), the lamps, the books and the
                            plants (Furnishings), the notebook on the table (OpenBook), and who does what,
                            when (conduct)
      office/               the host of the office (the figure that stands for Rick, who
                            walks to the lounge and sits), the console of light on his desk,
                            the wall of commits, and the tokens: the logos of his networks,
                            which turn over their table, and the trophies
      lifts/                the doors, the strip of stops over them and the cabins' directory
      floors/               loader, FloorRuntime (a room and what hangs in it), FloorManager
                            (one floor at a time), manifest.json
      city/                 the district (pure data), its draw calls, the React host
      text.ts               words on walls: painted on a canvas, in the site's typefaces
      PlaceStage.ts         what can be seen from where
      WorldDirector.tsx     reach, doors, rides, who is at the desk
      WorldRoot.tsx         loads the world and stages it
  store/                    zustand: experience phase, settings, camera, world (place, ride),
                            interaction (target, panel, film)
  lib/                      WebGL probe, fonts
tools/world/                Blender builds (Python) and packers (Node), for the building and the floors
tools/content/              the sync from the light site
tools/neural/               samples the Lab's brain from its author's meshes (fetched, not kept)
tools/characters/           character packer (Node) and its CC0 sources
tools/retired/              the first opening sequence (space → Earth → São Paulo), archived
tests/unit · tests/e2e
.audit/                     review tooling: captures, frame rate, transfer sizes
```

The experience moves through coarse phases, held in `store/experience.ts`:

```
boot → loading → ready → select ⇄ tour
                           ⇅
                        playing            (error and unsupported can replace any of them)
```

Inside `playing`, `store/world.ts` holds where the visitor is (`place`: the ground or a floor)
and the ride under way, and `store/interaction.ts` what is within reach, what is open and
which film is on. Leaving `playing` always ends on the ground.

### The Neural Core

One cloud of points over the Lab's pit (`src/game/world/floors/lab/neural/`), which is a brain at
rest and can be asked to be something else. It is an artistic picture of the work: the only things
in it that stand for data are the six projects of the gallery, what they were made with and the
stops of the lifts, all of them already published; the rest of its points give the sculpture its
shape and are said to (text version, `neural.note`). It asks nothing of a server, a login or an AI.

- **What it is made of.** `plan.ts` has every number: the six forms, where it hangs (the machine's
  sight, the one point the arms, the camera, the fall and the hole's shader share), how a shape
  stands and is finished, the times. `shapes.ts` works out the helix, the galaxy, the headquarters
  (from the building's own outlines) and the Genesis figure (from its chamber's points);
  `brainFile.ts` reads the brain, sampled once from the surface of a real one
  (`npm run neural:brain`, `tools/neural/brain.mjs`; "Brain for Blender" by Anderson M. Winkler,
  CC BY-SA 3.0, credited in the panel and in the text version, the two files under the same
  licence). If its file does not come, `foldedBrain.ts` draws one from numbers.
- **Twelve, twenty-eight or forty-eight thousand points**, by quality; a budget for the eye. A
  modest machine draws the first of the same points, a little larger: any first part of a shape is
  the whole of it, thinner, and the brain's first twelve thousand run along its ridges, so that so
  few still draw the folds. Every shape is put in the same order by where its points are (`order.ts`: halves of
  halves, across, up and into the picture), so the point with a number is in the same part of any
  of them and neighbours stay neighbours.
- **One draw of points** (`NeuralCore.ts`, `material.ts`). A shape is two small buffers on the card,
  twelve bytes a point; a change binds two shapes and moves a number from 0 to 1. It is exact at
  both ends, one change at a time, and only the last form asked for is kept (`change.ts`). Shapes
  are made in slices between frames, the brain first and the others when somebody comes up to it.
  A dark body stands under a surface's points: drawn first as depth alone, so that the rock behind
  is never shaded, and again after the daylight, so that its folds stay dark.
- **The fall** is asked for by Python's answer and by nothing else. A wave undoes the shape from the
  visitor's right to their left; each point goes along an orbit that leans over into the plane of
  the hole's own disc and closes on it, and the hole's shader takes the picture. The way back is
  the same way, in about a second, to the shape it was or to another asked for from the result.
- **What a visitor does** (`store/neural.ts`, `NeuralPanel.tsx`): the camera comes over the post in
  450 ms and the character steps out of its way; the core is turned by dragging, brought nearer
  with the wheel or two fingers, within what the hall leaves free; the six lights are six buttons
  of their own, moved as each picture is drawn with no React in between (`link.ts`); a project
  leads to its place in the gallery and back to the same light. Escape closes one thing at a time.
  `catalog.ts` is the whole list of what is shown of a project: id, title, one sentence,
  technologies, where it is.
- **In the lobby**, the Lab decided on sends a wave of points over the miniature's two gables, for
  1.4 s and once for each choice (`world/lobby/labWave.ts`); a change of mind puts it out. Nothing
  of the Lab is fetched for it.
- **Reduced motion**: no sway, no spark, no spiral, no camera on its way; a change is a short
  dissolve. The Light and text versions have the catalogue and a paragraph, and no WebGL.

`data-neural` and `data-core04` on the HUD say what the scene has and what the visitor asked;
`tests/unit/neural.test.ts` and `tests/e2e/neural.spec.ts` hold it to this.

### The stops of the lifts

Every floor is the lobby's footprint again, sixty metres up and more, with the two lifts where
the lobby has them: a ride changes nothing but the height. That is why there is one pair of
door leaves per cabin for the whole building (`LiftDoors` stands wherever the visitor is), why
every floor's colliders are always in the physics world (they never meet), and why the zone a
visitor is in is a pure function of where their feet are (`zoneAt(x, z, y)`).

Only what can be seen is drawn. `PlaceStage` hides everything that belongs to the ground while
the visitor is on a floor, and the sky and the city too unless that floor has a window (the
office). Where it is drawn, the sky comes last of everything opaque, on the far plane, so the
depth test throws away the part of it the room covers before it is shaded (on the Intel UHD
it went from about 1.6–2.2 ms a frame to 0.1–0.4). That holds because every material that
writes no depth is transparent, and so drawn after it. `FloorManager` keeps one floor in memory: a ride downloads the room and its light,
decodes the pictures off the main thread, paints the words, sends every texture to the GPU,
captures a reflection probe of the room and links its shaders — all behind the curtain — and
only then lets the old floor go.

### The night outside

Everything the plaza, the terrace, the city and the office's window share of the night is in
`world/night/`. The numbers to tune are at the top of each file.

| File | What it is | What to tune |
| --- | --- | --- |
| `night.ts` | the Moon's direction, the sky's colours, the night's clock, what is shared | `MOON` (`right`, `up`, `radius` in degrees, `colour`, `halo`), `SKY` |
| `sky.ts` | the dome's shader: gradient, two or three thin veils, a few stars, the Moon, a falling star | the veils' heights |
| `moonFace.ts` | the Moon's face, drawn once into a small map as the page starts | `SEAS`, `LEAN`, `SUN` |
| `meteors.ts` | the one controller of the falling stars: when, and never two | `METEOR` (`focus`, `enter`, `leave`, `interval`, the three times, `trail`) |
| `sight.ts` | what of the sky is seen from where: boxes for the towers, balls for the trees, the building's outlines | `COURSES`, the paths a star may take, best first |
| `Airliner.ts` | three points of light, rarely; not on Low | `WAIT`, `CROSSING` |
| `NightWatch.tsx` | the host: once a frame, after the camera | `GAZE_REACH`, how far over the middle of the picture counts as looking |
| `exterior/wall.ts` | the wall with the monogram: its concrete and its lamps | `WALL_FINISH`, `WALL_LIGHT`, `REVEAL_LIGHT` |

- **Nothing is downloaded and no pass is added.** The Moon's face is a 192 px map drawn by the
  page itself (worked out in the shader, it took the graphics driver most of a second to build);
  the rest is in the sky's own material. Where the Moon is comes from the angle between the line
  of sight and its direction, so walking does
  not move it, turning does, and the depth test hides its disc, its halo and a falling star
  behind a tower together. On Medium and High the mirror pass that was already there reflects
  it; the long broken trail on the pavers and the wide gleam on the terrace are a term of the
  stone's shader, told by `sight.ts` how much of the Moon that stone sees. On Low that term is
  all there is. A floor's room is given no Moon, and neither is the lobby's probe.
- **Looking at the Moon** is having it between the middle of the picture and two fifths of the
  way up its upper half: the character stands in the middle, so nobody can put the Moon there.
  The camera as it rests looks down and does not count; raising it a little does.
- **The night has its own clock.** It stands still while the tab is hidden (the time away is
  dropped, never caught up), while the sky is off stage, and for whoever asked for less motion:
  they have the Moon and the picture, with no star, airliner, wind, veil or window that moves.
- **The wall with the monogram** is steel in the asset, one primitive with the vestibule and
  the lifts' cabins. Metal gives back only what it reflects, and it reflected a black sky: the
  monogram hung in the air. `cutWall` takes its triangles out as the building is put up and
  gives them a matt surface of their own, on the same lightmap, so nothing had to be baked
  again and the other steel is as it was. Its lamps are worked out in the shader, in the
  lightmap's measure; so is the light on the inner faces of the two triangles.

### The reception

`src/game/world/lobby/`, `src/store/lobby.ts`, `components/interface/play/LobbyPanels.tsx` and `StudioBook.tsx`. The measures are
under `reception` in `hq-layout.json`, which the Blender build reads too.

- **Four things that never stand for one another** (`store/lobby.ts`): the floor decided on, the floor only
  looked at, what is being said, and the lift that has been called. The miniature, the line, the blades over the desk, the plate
  by the lifts, their cabins and every panel read the first one from there, so there is one way lit at a time; taking the
  second away puts the first back; ending the third ends neither. A ride clears all of it.
- **What whoever guides a visitor may use** is that store and nothing else: `destination` and `preview` to know, `look(floor)`
  to show a floor without deciding on it, `confirm(floor, from, at)` to light the way, `cancel()` for a visitor who asks
  for it, `chosen.count` to hear that it has happened. She never opens a door nor lights a line of her own.
- **The lifts** (`calls.ts`, `LiftCalls`) are between a call and a ride: one answers at a time; going to the other door
  moves the call there; the doorway is nobody's cabin until a body is quite inside; and the only thing it ever does is
  `requestTravel`, once. `LiftDoors` holds the one that was called (`serve`); on the floors above, nothing changed.
- **Being looked at** (`plan.ts`, `Attention`) is her face in the useful part of the picture, near its middle, for a third of
  a second, with nothing in between: a projection every frame, and a ray against the physics world seven times a
  second. It takes less to keep than to begin, so the edge of the picture does not flicker. Glass is not in the way; the
  visitor's own character is, so the camera goes a step to one side when the visitor looks at her from behind their own
  head, just as far as it takes (`stepAside`), and comes nearer when the two could talk. The view is never turned.
- **What she does** (`reception.ts`) is a state machine with a clock of its own; the table of its states is at the top of the
  file. **How she does it** is worked out from her skeleton as the page loads (`characters/posture.ts`, `hand.ts`): four ways of standing
  with the weight on one leg, a wave, a touch, an open hand, a step to turn on. No file carries them and no bone is
  stretched. Her head turns thirty degrees to a side and twelve up or down; past that her shoulders come, and then her feet.
- **The conversation** is written in the dictionaries (`lobby.lines`, `answers`, `requests`) and joined up in
  `LobbyPanels.tsx`. "Back" goes back by the way it came. Nothing is sent: Rick's channels are links, followed by whoever
  chooses one. The visitor's name is text, kept by the browser, and goes nowhere.
- **The first pictures.** `camera/arrival.ts` is the plaza's: composed for the shape of the screen, and given up by as much as
  the visitor walks; the first move of the mouse makes its height theirs. `ENTRY` in `plan.ts` is the lobby's: a step to the
  visitor's left, looking a little higher, from when they are through the doors.
- **The camera in the doorway** (`plan.ts`, `doorwayReach`). Glass does not stop it, so it used to stay outside at its whole
  distance until the visitor was five metres in, with the frames of the doors between the two. The doorway now counts as a
  narrow place does: the camera draws nearer on the way to it, goes through with the visitor, and has its distance back
  inside. What counts is where the line from the visitor to the camera goes, not where they stand: gone on to the lifts at a
  run, it would otherwise go back out through the doors behind them. Coming in along a side of the porch it comes round the
  steel before the steel is in between, and it never goes out through the west glass, on which the wing's rooms are drawn.
  It is asked together with the physics world (`playerLink.passage`), and only on the ground.
- **The miniature** (`Miniature.ts`, `cutaway/`) is the building at 1:24, from the building's own outlines (`layout/massing.ts`). Shut, it is
  one mesh and one picture painted at run time. Its front is a mesh of its own that goes down into the pedestal; what is
  behind it (the floors, the five scenes, their light) is one more, each vertex knowing its tray, moved by a uniform. Any
  change of mind goes on from where things are. Shut, none of it is drawn nor worked out. On Low it leaves out its thin
  things. The scene says where each tray is in the picture (`link.ts`, `modelLink`) and the interface lays a button over it, cut to its
  outline; the list beside it is the same thing for the keyboard and for a reader.
- **The line in the floor** (`floorWay.ts`) is opaque, under everybody's feet, and carries in each vertex the moment the light
  gets there: one number moves it. It lights from where the floor was chosen, runs once, and then stays as it is; its last
  stretch, into the cabin that has answered, has a clock of its own.
- **The notebook's drawings** (`layout/drawing.ts`) are worked out from the massing: the elevation, the same in volume with what is
  hidden taken away, and the miniature open. Change a measure and they change.
- **What moves nothing is not worked out**: the light of the arrival, the blades, the front of the miniature and its trays
  return on the first line of their `update` while they rest.
- The lobby's small things, the grasses and the light of the arrival are on a layer the plaza's mirror does not draw (`layer.ts`).
  What only the screen draws is linked for the screen alone (`ExteriorRuntime.warmUp`, `apart`): linked for the probes and the
  mirror too, it was twenty programs nobody drew with, and more than a second of the visitor's wait.
- **The menu goes before everything** on this floor (`store/interaction.ts`, `menu`). It opens over a conversation and over the
  miniature, which wait under it and hear no key; closed, the keyboard is back on the answer it was on. Going somewhere else
  from it ends what it was opened over.

### Words

`src/i18n/types.ts` is the list of everything the interface says; the three dictionaries fail
to compile until each has every key. The game never writes a sentence: it hands the interface
an id (a zone, a floor, a kind of thing, an error code). Nothing in a 3D model or a lightmap is
text except the name on the plaza; captions, the floors' names and the lobby's signs are painted by
`game/world/text.ts` on a canvas, in the visitor's language.

### Content

`npm run content:sync` (`tools/content/sync.mts`) imports the light site's own data modules and
writes `src/data/portfolio.json`, resizes each project's picture to 960 × 600 into
`public/portfolio/` and copies Rick's picture. The first six films are the light site's whole
cuts, with their sound, made lighter for a page to stream (ffmpeg, which the sync then needs:
540 × 960 at the rate each was made at, 60 frames a second at most, the index at the head of
the file) into `public/portfolio/films/`, and measured as they come out (rate, frames, how long
the picture is); their posters are upright, the light site's own or — where `FILM_POSTERS` in
`tools/content/floors.ts` says so — a frame of the film itself. After them come the films of
Rick's own the light site does not show — every finished one (3 Dec 2026) —: `tools/content/films.ts`
says where each finished file is under `projetos/` (`remotion-video/out/`, `milweb-conteudos/`,
`gojinho-*/entrega/`, `kavita-comercial/entrega/`) or, written `~/…`, under the home folder
(`Videos/TERRAL/` for the sites on film, `Downloads/` and `OneDrive/` for reels and short
ads), its part of the programme, its words —
written from its own folder's notes, README, title file or narration, nothing added, credits
for whatever in it is somebody else's — and the frame its poster is; which films can be walked
through on the media floor, and which seconds of them (`WALKS`: the sync makes each one's sheet of 48
frames, its still and its trace; its cuts are typed there after being looked at), and the skill they are made with (`SKILL`: its description, version,
licence, what it does, its flow and tools, from its repository). A film made wide is made 960 × 540,
and so is its poster;
one longer than a minute and a half is squeezed harder; a sound track that holds only silence
counts as none. That file also says what was left out and why (the Halloween film, whose
finished file is gone; the portfolio showreel, which shows a name the building does not show;
a shorter cut of a film that is here; a comic with two footballers' faces; somebody else's
meme, only cropped; screen recordings with the desktop in them; five-second tests of a video
model). The three lyrics films no longer on disk were rendered again from their compositions,
and each lyrics film plays with its song, laid from the moment its spec says the song comes in
(`remotion-video/out/lyric/…-com-musica.mp4`; Star Shopping's was made so on 29 Nov). Each film
is also measured for the far board's timeline: where it cuts (the frames FFmpeg scores as a
change of scene, 0.3 or more, on a small copy of the picture; two within a quarter of a second
are one cut) and how loud it is in 240 stretches (RMS, from 48 dB under full), kept in
`node_modules/.cache/hq-films/` until the film changes. A machine without those folders
keeps the films made from them before; one without either leaves them out. The list of which piece hangs
on which floor is `tools/content/floors.ts`; on the Projects floor its order is the order of
the bays (`bays` in `floors.json` says how many of the list each bay takes). Rick chose
which pieces hang where on 2 Dec 2026. Six of them the light site has no page for: those
are written in `tools/content/extras.ts` from nothing but what each repository says of itself
(its description, its README, its page's title, its dependencies), with a picture that is
the repository's own, and claim no client, no problem solved and no result; their panels
offer no case on the light site, there being none. `npm run devices:capture`
(`tools/content/devices.mts`) opens each piece that is online in the system's Chrome at three
sizes and keeps what the screen shows (`public/portfolio/devices/`: 30 pictures, 1181 KB,
none asked for before a panel shows it); the sync lists them for the pieces that have them. A link to a
project's own site is kept only when the light site says that address answers; and where the
light site's status says a piece is live while its address has stopped answering, those words
are left out of the status (the rest of it — whose project it is — stays). For each piece it
also brings the light site's lines on how it was built and up to three more of its screens
(resized like the first, as `<slug>-2.webp` and so on: 65 pictures, 1.4 MB, none of them
asked for before a panel shows it), and for the place where a quote is asked for, the light
site's call, its guarantees and what it says of who is hired. Nothing in `portfolio.json` is typed by hand, and a
unit test fails if a screen has no piece, a piece has no screen, or a file is missing.

### Sound

`game/audio/voices.ts` holds every sound as a function of an audio context, a destination and
a time — the same code plays in the page and renders offline, where it can be measured.
`soundscape.ts` says what is heard where (`sceneFor(place, zone, near, open)`: four beds, how
muffled the city is, which room answers, which floor is underfoot) and is plain data, so the
unit tests read it. `steps.ts` turns the walk cycle's phase into feet landing, at the moments
measured on the characters (`.audit/footfalls.mjs`). `AudioEngine.ts` owns the graph: nothing
is created before the visitor's gesture or with the sound off, every call is wrapped so that
a failure ends in silence and not in an exception, and a film's sound is routed through it.
`SoundDirector.tsx` is the only place where the stores and the stage meet the engine.

Levels are set by `TRIM` in the engine and checked by `node .audit/audio-probe.mjs --check`,
which renders every sound offline and compares peak and RMS with `.audit/audio-levels.json`
(±1.5 dB; `--write` records a deliberate change). It also writes `.audit/audio/*.wav`,
`walkthrough.wav` among them: half a minute from the plaza to a floor.

## The building and the floors: one pipeline

Both are generated, not hand-modelled, by scripts that run inside Blender 5.2:
`tools/world/build_exterior.py` and `tools/world/build_floors.py`, on the same kit.

1. **Layout** — `hq-layout.json` (the building, on a 0.9 m module) and `floors.json` (the five
   rooms: screens, furniture, pylons). Blender, the runtime and the physics colliders all read
   them. The monogram is one polyline in the layout; the slab, the lobby's panel and the
   loading screen only place it.
2. **Geometry** — only visible faces are built: axis-aligned quads, flat polygons and prisms.
3. **Lightmap** — every static face is planar-projected into one atlas at a density chosen per
   surface, then Cycles bakes diffuse direct + indirect light *without surface colour*.
   Fireflies are removed, the atlas is denoised inside islands, padded, and written as
   half-float EXR. The raw bake of the building is cached (`-- --reuse-bake`).
4. **Pack** — `pack.mjs` / `pack-floors.mjs` Meshopt-compress the GLB, check the asset
   contract, copy the atlases to `public/models/environments/` and write the manifest the
   runtime imports (URLs with content hashes, byte sizes, albedos).

At runtime there are **no real-time lights and no shadow maps** on the static scene:

- diffuse light = lightmap × the material's albedo;
- construction patterns (formwork panels and tie holes, slab joints, pavers, brushed steel) are
  drawn procedurally in world space by a patch on `MeshStandardMaterial`, so nothing tiles and
  no texture is downloaded;
- reflections come from a probe — of the plaza for the building, of the lobby for what is
  inside the lobby, of the room for a floor — and on the plaza, the pools and the floors of
  two rooms from a mirror pass (Medium and High only); the water adds a slow ripple to it.

The building has two probes at once and never switches between them: the shader patch asks,
for each fragment, whether it lies in the lobby (`LOBBY_VOLUME` in the layout: a box, with the
porch cut out of it, so that light, sound and reflections all change at the doors), and reads
the lobby's probe there and the plaza's everywhere else. Inside, the lookup is corrected for
the room being a box, so the floor shows the lit wall where the lit wall is. Both probes are
prefiltered to one size, because three compiles one mip scale into a program; `warmUp` checks
it and falls back to the plaza's probe if they ever differ. The floors' materials carry the
same code with the lobby switched off, so the building and its rooms share their programs.

The glass and the metal of its frames stand in the wall between the two: neither in nor out.
They keep three's own shader (they are not lightmapped) with the same choice patched in
(`patchBoundaryShader`), asked a little way in front of each face, on the side of whoever is
looking at it (`LOBBY_FACE_REACH`). A pane therefore shows the lobby to somebody in the lobby
and the plaza to somebody on the plaza, a mullion is cut where the glass is, and still nothing
is ever switched.

There is one mirror pass (`PlanarReflection`) for the whole building, lent to whoever is on
stage: the plaza on the ground, the floor of a room marked `mirror` in `floors.json` up there.
A room's pass is cut at its floor by tilting the near plane of the mirror camera's projection:
under the office there is a city, and without the cut its towers would stand in the
reflection.

Real-time lights exist for people only; the building's materials, glass included, ignore them.

| | Draft | Final |
| --- | --- | --- |
| Building (`world:build`) | 1024 px, 48 samples, under a minute (`-- --draft`) | 2048 px, 192 samples, about a quarter of an hour |
| A floor (`floors:build`) | 512 px, 40 samples, half a minute (`-- --draft`) | 1024 px, 192 samples, four to ten minutes each |

`-- --preview --skip-bake` only renders review stills into `tools/world/.cache/`;
`floors:build -- --only=media,lab` rebuilds just those. Blender is found through
`BLENDER_PATH`, the `PATH`, or the default Windows install folder. A long build piped through
`tail` prints nothing until it ends: watch the timestamps in `tools/world/.cache/`.

### Asset contract

Documented in `src/game/world/exterior/contract.ts` and enforced by the packers, by
`tests/unit/exterior-asset.test.ts` and by the runtime when it binds a scene.

| Node | Content |
| --- | --- |
| `HQ_Static` / `Floor_Static` | all lightmapped surfaces, one primitive per material, `TEXCOORD_0` = lightmap UVs |
| `HQ_Lights` / `Floor_Lights` | luminaires (emissive strips), one primitive per light role |
| `HQ_Glass`, `HQ_Frames` / `Floor_Glass`, `Floor_Frames` | fixed glazing and its metal frame (optional on a floor) |
| `HQ_Sign` | the lettering on the plaza |
| `Door_L`, `Door_R` | the entrance's sliding leaves, origin at the leaf's bottom centre, closed |

Material names: `concrete`, `blackstone`, `paving`, `terrace`, `steel`, `plaster`, `asphalt`,
`water`, `rug` (lightmapped; the building has them all, a floor's room some of them); `light_cove`, `light_interior`, `light_line`, `light_ground`, `light_base` (the lobby's alone),
`light_window`; `metal`; `glass`. The file's own PBR values are ignored.

### Palette

Warm graphite `#100f0e`, ivory `#ece7de` and one saturated accent, international orange
`#ff4f00`. The accent is for what is active and for the brand's mark, and nothing else.

Tried and dropped on the way, in this order: matte gold on near-black, the light site's neon
green, a vermilion, a blue, a champagne. The lesson that came out of it: an accent is decided
on the real screen, side by side, never from a description.

| Where | Graphite and ivory | The orange |
| --- | --- | --- |
| Interface (`app/globals.css`) | type, hairlines, panels | the chosen entry, the primary action, the zone marker, progress, focus, the key |
| Building (`build_exterior.py`) | every lamp is a warm white (≈ 3300 K outside, ≈ 3800 K inside); pale stone, black stone, dark steel | the monogram, on the slab and behind the desk (`light_window`) |
| Floors (`build_floors.py`) | the same lamps and stones | the lines in the lab's floor |
| Words on walls (`world/text.ts`) | ivory on dark stone, ink on pale stone | numbers and the memorial's mark |
| People (`tools/characters/pack.mjs`) | clothes | their shoes |
| City (`world/city/`) | warm office and street light | none: the warning lights on a few tall roofs are a plain red |

Light colour is baked into the lightmaps: changing a lamp means rebuilding. The accent is
written in places that cannot share a file: `--color-signal` in `globals.css`, `SIGNAL` in
`build_exterior.py` (the floors import it), `SIGNAL` in the character packer, `INK.signal` in
`world/text.ts`.

**This geometry is designed, not finished 3D art.** It is composed with care and lit properly,
but it is box modelling: no bevels, furniture as slabs and blocks, trees as faceted lumps.

## Characters

The visitor is one of two people: **Rafa** and **Nina** (`src/data/characters.ts`). By the
reception desk there is always a third, who is nobody the visitor can be: **Stephany Bernardi**
(Samili until 18 Dec 2026). And in
the office, behind his desk, a fourth: the figure that stands for **Rick**. All four
are ready-made low-poly models by [Quaternius](https://quaternius.com), from the Ultimate
Modular Men and Ultimate Modular Women packs — public domain (CC0 1.0). They share one skeleton
and one list of clips. The sources are kept unmodified in `tools/characters/source/`, each with
a note on where it came from.

They are library characters, not characters designed for MilWeb. What is MilWeb's is how they
are dressed: the packer recolours their clothes to the palette — and the receptionist's dress to the
site's paper, with the one colour as a belt, so that she stands out against the dark stone.

Rick's figure is the one thing the packer assembles. The packs are modular — every man hangs on
the same skeleton, in the same four parts — so `swap` in his entry takes the head of the man in
a hoodie (short hair) and hangs it on the casual man's body, after checking that the two
skeletons are the same bones in the same bind pose. A black T-shirt, graphite trousers, pale
trainers and dark hair: how he is dressed in the picture of him the light site shows. It is a
stand-in of his build and dress, not a likeness. He is not on the roster and his file is not
among what the building loads before it opens: it comes with the office's floor, on the ride
up (`FloorManager.show`), and a ride whose host does not arrive still arrives.

The host (`game/world/office/Host.ts`) goes by distances (`regard` and `Welcome`, in `lobby/Greeter.ts`): he
notices from far off, because his room is long and he stands at the far end of it, and
nowhere in the room is far enough to be greeted twice. A lamp of his own hangs where the bar
of light over his desk does (`CharacterLights`), dark except while the visitor is on his floor.

### The office's tokens

The logos in the office — five networks, eight tools — are flat drawings given a thickness.
`npm run icons:build` (`tools/icons/build.mjs`) hands each file of `tools/icons/source` to
Blender (`build_icons.py`): the path is filled, extruded to a fifth of its square and
chamfered on both faces (the chamfer is what catches the light as a token turns); curves are
cut finely and then every run that turns less than nine degrees is made one piece, so a
circle stays round and a straight side costs two points; the two faces are shaded flat and
the wall round the logo smooth. The script then packs the thirteen into one file,
`public/models/props/icons.glb` (Meshopt), and writes `src/game/world/office/icons.json`:
where the file is, what it weighs, and how much of its square each logo fills.

| | Triangles | Size |
| --- | --- | --- |
| `icons.glb` — thirteen tokens | 23,404 (from 292 for FastAPI's bolt to 4,111 for PostgreSQL's elephant) | 253 KB, 172 KB as the server sends it |

It travels like the host: asked for on the ride to the office (`FloorManager.show`), never
before, and a ride whose tokens do not arrive still arrives — the bases and the plinths are
part of the room, and the menu still has the links. `game/world/office/Tokens.ts` reads the
file into plain shapes once. `NetworkTokens` is the five that turn: one mesh and one material
each (a material apiece, because each takes its colour on its own), their five beams one mesh
between them (each beam's colour is in its vertices), nothing allocated per frame. A token
whose mark is filled with a run of colours — Instagram's — has the run painted on its
vertices while it is pointed at, and a three-line shader patch makes its glow follow them.
`Trophies` is the eight that stand: put where the layout says and joined into a single mesh,
one draw call. Both are metal the bake knows nothing of: they show the room's own reflections
(the probe every floor photographs behind the curtain) and are lit by lamps like the ones
that light the people — one over the tokens' table, one in the alcove where the baked line
of light is (`CharacterLights`).

### The console on the desk

`game/world/office/HoloDesk.ts`. Nothing of it is a thing: no glass, no screen, no keyboard
was modelled or baked (the bake only knows the steel rail the panes stand in and the
projector under the model). The three panes are pictures painted on a canvas — smoked glass
with light drawn on it — standing as flat quads, so the city, the room and Rick are seen
through them a little darker; the keys and the model are light added to what is behind. The
middle pane draws the building from the same outline the loading screen draws
(`layout/massing.ts`), and the model is that outline again, twice, joined at its corners:
about seventy line segments. Nothing is written on any of it: it says what kind of desk this
is, not what is being worked on. Five draw calls, and one frame of work a frame: the model's
turn and the panes' slow breathing — neither of which happens for a visitor who asked the
system for less motion.

Where the panes stand, where the keys lie and where the model turns is the layout's
(`console` in `floors.json`); the look is taken from desks whose instruments are projected
rather than placed — a waist-high table one works over, glass one sees through, light in
thin lines — and from nothing that has an owner: no film's shapes, names or colours are in it.

### The aquarium

`game/world/office/aquarium/`. A reef tank of about 1,100 litres behind the office's east sofa,
on the axis of the second lift. Its stand is one of the room's blocks (`aquarium-stand` in
`floors.json`: dark stone floating on its own light, as the low tables do), so the bake makes
it and lights the floor round it; everything over it is made in the browser, from numbers and
noise — nothing is downloaded for it. What the layout says of it is under `aquarium`.

- **Water** (`optics.ts`): every shader under the water asks the same questions of its ray —
  where it comes into the box of water, where what it sees seems to be (refraction, in the
  vertex shader: a point `d` under a face seems `d·cos i / (n·cos t)` under it, along the face's
  normal, so the reef is a third shallower head on and flattened against the glass at a
  glancing look), how much of its colour comes through (absorption by channel, red first) and
  how much the water's own lit blue veils it (scattering), and how it is lit (from above,
  through rippling water: caustics, bluer deeper and dimmer away from the lamp). The lamp runs
  blue, as a reef's do, and
  the corals glow under it. The room behind the tank is seen through it by two passes over the
  water's far faces: one multiplies what is there by what the water lets through (and by
  `uBeyond`, 0.38: the tank is lit far brighter than the room, and its far glass gives back the
  light inside), one adds the water's glow.
- **Caustics** (`caustics.ts`): the surface is a dozen ripples of 4–10 cm, each fitting a
  square of 0.6 m a whole number of times (so it repeats without a seam); the light under it is
  worked out as it is, from their curvature — how much an area of the surface is squeezed on
  its way down to a depth, `1 / |det(I + d·(1 − 1/n)·H)|` (after Evan Wallace's WebGL Water) —
  for two depths, into a texture of 512 px (256 below the highest quality) drawn thirty times a
  second before the frame, only while the tank is seen. Even light at the surface, nets
  tightening deeper, softer deeper still (its mips: the lamp is not a point). All of the lamp's
  direct light plays in that net on what faces up and is in the open. The same field is the
  surface's slope seen from below, the streaks in the shafts of light (thin bands hanging from
  the surface, cut off under the rock) and what the drifting specks catch.
- **Light and shade**: as the reef is made, it is laid on a map seen from above (`TopMap`: how
  high the highest thing stands over each cell of 1.2 cm), and from every vertex rays go to
  points along the lamp, bent steeper at the surface, each stopped by what the map has in its
  way (`aLit`). So the rock shades the sand at its foot, an overhang what is under it, a plate
  of coral what grows below, and the caustics are only where the lamp gets to. The fish read
  the same map as a texture and swim into the shade under the arch and out of it.
- **Glass and surface** (`water.ts`): rimless panes of 15 mm that only mirror the floor's probe
  (Fresnel), their polished edges drawn as thin pale strips; the surface ripples, mirrors the
  lamp over it from above and, seen from just under the waterline, mirrors the water itself
  past the critical angle, as a real tank does. Specks, fine bubbles from the return nozzle (in
  bursts) and shafts of light are drawn by the GPU alone.
- **Reef** (`reef.ts`): deterministic. Live rock as lumps of noise with shelves, pits and crags
  (52 pieces, the biggest finer, the finer relief and the pores raised in the shader by
  screen-space derivatives), coloured as a year in a tank leaves it: coralline crust in two
  colours to a stone, turf, sponges in the shade, encrusting corals and star polyps glowing in
  the open. Sand banked against the rock, with a film of detritus, shells and broken coral on
  it, cut in section at the glass. What lies 12 mm or more inside other rock (sand under a stone,
  one stone's side in the next) is left out of the mesh: drawn, it was only painted over. About seventy colonies (Acropora, tiers of Montipora, brain,
  torch, hammer and frogspawn, Kenya trees, Acans, fields of mushrooms, zoanthids, a bubble-tip
  anemone, a sea fan, a leather toadstool, a giant clam), the overflow with its comb, the
  nozzles and a pump. Two meshes (closed rock drawn from the front, the living part from both
  sides), about 91,000 triangles drawn, made a step at a time while the lift is on its way
  (about half a second of work on this machine, in pauses of under 90 ms).
- **Fish** (`species.ts`, `school.ts`, `fish.ts`): two clownfish, a blue tang, a yellow tang,
  five green chromis, a royal gramma, two firefish and two cleaner shrimp; one instanced draw
  per species, all one program, the patterns painted by the shader from where on the fish a
  point is. Each fish only swims forwards, turns as fast as a body turns, keeps clear of glass,
  sand, surface, rock, corals and the others, and follows the habits of its kind. A visitor who
  stands still by the long glass, or looks in (E), draws the curious ones to it; one who comes
  running sends the small ones into the rock. The HUD publishes it as `data-tank`.
- **Sound**: a layer of its own (`water` in `soundscape.ts`, `waterBed` in `voices.ts`): a
  trickle into the overflow, a fizz of bubbles and a low gurgle, heard within about three
  metres of the glass.
- **Cost**: no light is added to the scene and nothing casts a shadow; a tank nobody has seen
  for two frames does not swim; far off its specks, bubbles and shafts are not drawn; the
  floor's mirror draws its glass, water and light but not what lives in it; the lowest quality
  keeps fewer small fish and nothing that floats. Measured on the Intel UHD at 1440×810 in a
  production build: low 60 fps everywhere; medium 57–60 by the tank; high 49–53 (it varies as
  the integrated GPU warms). GPU time looking into the tank (timer queries per program, Intel,
  medium): the whole tank about 4 ms a frame, of which the reef 2.3, the caustics 0.36 per
  drawing. About 9 MB more of retained JavaScript heap. On a laptop with two GPUs, Chrome and
  Edge draw on the integrated one whatever the page asks (`powerPreference` is not honoured on
  Windows): budget for it.

### Sitting down

The characters' files carry twenty-four clips and none of them is sitting: they are a
library's walkers and fighters. Nor is the skeleton one a sitting clip from elsewhere would
fit without work: its feet are not the shins' children but bones of their own under the
root — what is left of the rig's leg solver.

So the seated pose is worked out from the skeleton itself, once for each figure
(`game/characters/seat.ts`), the way a body does it. The feet stay where they stand. The hips
go back and down until they are over the seat. With the hip and the foot both fixed, the
knee can be in one place only — two bones of known length between two points — and that is
where it is put: thigh and shin are turned to pass through it, and are never stretched (a
test measures every thigh and shin of the four figures standing and seated: the same to the
millimetre). The hands are laid over the thighs the same way, shoulder and wrist fixed and
the elbow where the arm's two lengths put it. The trunk leans back a little. Nothing else is
touched, so the seated pose is not a frozen frame: it is the standing clip with fifteen
tracks replaced, and the chest, the neck and the head go on breathing with it.

Sitting down and getting up are the mixer's blend between the two cycles, eased, over a
second and a quarter; the feet do not slide, because they are in the same place in both.
`CharacterAvatar.learnToSit` builds the clip the first time a figure is asked to sit, and
`setSeat` moves it between standing and seated.

The host (`game/world/office/Host.ts`) walks a way the layout gives him (`lounge.walk`), at an
unhurried pace and with his walking cycle played at the rate of the ground he covers; a test
walks that way with a body his width and meets no furniture. The visitor's character does
not walk to its armchair: it is the visitor's to walk, and the visitor has asked to sit — it
goes out where it stands and comes back seated, its body in the physics never moving. The
camera's part is `game/camera/seatView.ts`: a view written by whoever runs the conversation,
which the rig travels to and from along a straight line, slowly at both ends.

What is asked and answered is data, apart from the panel that shows it (`src/data/lounge.ts`).
The eight questions are worded in the dictionaries; the answers are the light site's own
sentences — its questions and answers, its line about how a price is worked out, its steps of
a project — brought over whole by `npm run content:sync`. A question the light site does not
answer has no answer here: the panel then says what the light site says of a question that
depends on the project, and offers WhatsApp. Nothing commercial is written in this project.

The logos are Simple Icons' drawings (CC0 1.0), version 9.21.0 — a version that still has the
ones later releases dropped. Each remains the mark of whoever owns it; here they say "this
network" and "this tool", which is what they are for.

Each file carries five of its source's clips: standing, walking, running, a wave and a reach of
the hand. The last two are gestures: `CharacterAnimator.play` makes one once, over whatever
cycle is running, at many times the cycle's weight — the mixer averages by weight, so the arm
follows the gesture and the legs go on with the cycle, and no cycle's weight is touched.
`CharacterAvatar.setLook` turns the head: the angle is given in the body's frame and shared
between neck and head (a head alone turns like a doll's), reaches its target over a moment, and
is added to the pose of the frame after the mixer has run. `tests/unit/cast.test.ts` checks
both on the real files: left is left whichever way the figure stands, and a hand goes up.

The receptionist (`game/world/lobby/Greeter.ts`) uses both, and an open hand of her own: see "The
reception".

What the visitor asked to be called (`src/data/visitor.ts`) is typed by a stranger and comes
back out of localStorage, so it is cleaned both ways: letters of any alphabet, digits, spaces
and the marks a name carries, 24 characters at most. It is rendered as text, never as markup,
and is sent nowhere.

`npm run characters:pack` (`tools/characters/pack.mjs`) keeps only the clips the game names,
bakes colour into the vertices and folds every part into one mesh (a whole person is one draw
call with no textures), compresses with Meshopt, and measures what the runtime needs: standing
height and the ground speed each cycle was animated for, so feet do not slide. The contract is
in `src/game/characters/contract.ts`.

| | Triangles | On disk |
| --- | --- | --- |
| `casual-man` (Rafa, 1.78 m) | 5,776 | 222 KB |
| `casual-woman` (Nina, 1.68 m) | 6,424 | 230 KB |
| `dress-woman` (Stephany Bernardi, 1.66 m) | 6,108 | 222 KB |
| `tee-man` (Rick's figure, 1.76 m; fetched with the office) | 5,980 | 225 KB |

## How the player works

- **Input** (`game/input/`) — keyboard, pointer and touch all write to one `InputState`.
  Movement is a state (held keys, a tilted stick); looking, zooming and using are one-shot.
- **Motor** (`game/player/motor.ts`) — turns intent into a displacement, knowing nothing of
  rendering or physics. It keeps the velocity it *intends*: adopting what collisions return
  would compound the small loss on every step of a slope into a crawl.
- **Collisions** (`game/physics/`) — a kinematic capsule moved by Rapier's character
  controller. Colliders are boxes generated from the two layouts, plus one ramp over the
  stairs. The entrance's leaves and the lifts' doors are kinematic bodies that follow what is
  drawn: shut means shut.
- **Animation** (`game/characters/`) — a locomotion state machine with hysteresis picks idle,
  walk or run from the speed actually achieved.
- **Camera** (`game/camera/follow.ts`) — orbits a point above the character; a ball of 20 cm
  radius is swept from that point to where the camera wants to be, and whatever solid thing
  stops it is where the camera stays.
- **Standing still** — with a panel open, or in a moving lift, the keys are not for walking
  (`PlayerSystem.suspend`).
- **Hand-over** — the play HUD publishes the character's position, zone, place and camera as
  `data-*` attributes five times a second. Tests and the review tools read the game there, and
  steer relative to the camera.

The physics engine and everything that needs it are one lazily loaded chunk
(`game/play/PlayWorld.tsx`), fetched alongside the building's assets.

## Quality and performance

| Tier | Pixel ratio | Lightmap | Reflections |
| --- | --- | --- | --- |
| Low | 0.6 – 1.25 | half-size atlases | probe, one bounce |
| Medium | 0.75 – 1.75 | full atlases | probes, two bounces + mirror at 50% |
| High | 1.0 – 2.0 | full atlases | probes, two bounces + mirror at 75% |

The mirror is the plaza's on the ground and, on the media floor and in the office, the room's
own floor. The probes are two on the ground (plaza and lobby) and one on a floor.

*Automatic* classifies the GPU from its renderer string, then a governor moves the pixel ratio
inside the tier's window with hysteresis, and steps the tier down if the device still cannot
hold the frame rate at the lowest resolution. A raise is on trial for a second and a half: one that
costs the rate is taken back and not tried again for half a minute, then a minute, and so on (24 Dec
2026: it used to climb until one frame in eight was late, and stay there); another floor starts afresh. three.js and the whole world are in a lazily
loaded chunk; the first paint is plain HTML.

Measured on a 2019 laptop (i5-10210U, 8 GB, Intel UHD integrated graphics — the GPU Chrome
actually picks on this machine), on 30 Nov 2026 — the office, the first visit and the tests
again on 1 Dec 2026 — against the production build served by `npm run start`, with the final
bakes.

**What a first visit downloads** — `?quality=high`, up to the "ready" screen, gzip
(`node .audit/bundle.mjs`):

| | |
| --- | --- |
| Total | 4,606 KB (about 2.9 MB on Low, which takes the half-size lightmap) — 3 Dec 2026, night, with the 47 films, their timelines, the channels and the skill in the page's text |
| JavaScript | 1,444 KB in 16 requests — 812 KB of it the physics chunk |
| 3D assets | 2,484 KB lightmap, 139 KB, 147 KB and 139 KB for the three people, 25 KB building; all `immutable`, each asked for once |
| Fonts, CSS, HTML | 120 KB, 9 KB, 24 KB (the HTML carries the whole building as text) |

**What a ride downloads** — once per floor; the room and its light are `immutable`, the
pictures are cached for a day:

| Floor | Room | Light (full / half) | Pictures | Triangles · draw calls of the room |
| --- | --- | --- | --- | --- |
| Projects | 46 KB | 1,061 / 414 KB | 696 KB (27), and what the work on the stage needs when it goes up (55 to 400 KB each) | 1,466 · 12 (the stage's scenes are a dozen to thirty more calls, one work at a time) |
| Media | 72 KB | 1,042 / 395 KB | the first film's sheet and still (246 KB), the sheet of every film (312 KB) and the five posters of the first category; another category's posters when somebody stands at it, another film's sheet when it is chosen; a film streams when asked for, or, only its measures and one frame, when somebody stops on the strip | 2,632 · 14 (the desk, the set, the panels and the slats are baked; the strip six more calls and its line three, the monitor four, the archive's row, tabs and sheet a dozen and a half, the chairs four, the screen, its field and its light three) |
| Sketch room | 19 KB | 660 / 251 KB | 201 KB (11) | 316 · 10 |
| Lab | 38 KB | 859 / 329 KB | 118 KB (6) | 1,332 · 10 (its core is eight more calls: two of instances, its lines, its ring, its frame and its corners, its rigging, its pulses and its caption, and one for each technology's label; each station four — its name, its pool, its two fins — and its two monitors; the racks' lights one) |
| Office | 60 KB | 1,075 / 408 KB | none of its own; 225 KB for its host and 253 KB for its tokens (172 KB compressed) | 2,224 · 13 (its three trees and the lounge's plant are one more call, as the plaza's trees are, its host another, the five tokens five, their beams one, the trophies one, the console five and the wall of commits two) |

From asking for a floor in the menu to standing on it: 1.9 to 2.3 s for the four galleries, 2.3 to 2.8 s for the
Office (which also brings the city back on stage, has the heaviest light of the five, and now
fetches its host and its tokens on the way), on a local server.

**Frame rate** — 1440 × 810 at pixel ratio 1, five seconds per reading
(`node .audit/perf.mjs --base=http://localhost:3211`):

| | Selection | Standing on the plaza | Sprinting | At the open doors | Projects floor | Media floor | Office, the city in the window |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Low | 60 fps | 60 | 60 | 60 | 60 | 60 | 60 |
| Medium | 60 fps | 60 | 60 | 60 | 60 | 60 | 60 |
| High | 54 – 60 fps | 55 – 60 | 54 – 57 | 57 – 60 | 60 | 60 | 51 – 60 |

With a film on the media floor's big screen, seen from the seats: 60 on Low and Medium, 59 on
High. What a film costs is its frames, sent to the GPU as they come; the counter beside it is
glyphs from an atlas painted once (a board painted again twelve times a second cost High nine
frames a second), and the colour the screen throws on the floor is measured from the file when
the content is synced, not read back from the screen while it plays (that cost High five).

With ten films (3 Dec 2026, midday, after twenty-five minutes of end-to-end tests) this machine
read 56 frames a second in every scene measured, the untouched plaza and Lab included on Low,
where they read 60 before: that is the machine's ceiling that hour, not the room's. Against it
the media floor read the same 56 on all three tiers, standing and walking among the ten posters,
and seated with Cosmos, the Vingadores scroll or the 60-frame "Fala comigo" on the big screen
(p95 18.6 to 18.8 ms everywhere). The ride: 1.8 to 2.1 s.

The cinema with its 27 films (3 Dec 2026, late afternoon): seated with the ten-minute wide
film on the screen turned on its side, 60 on High and on Low (p95 16.9 and 16.7 ms). With its 47
and the far board drawing each film's timeline, its playhead moving (3 Dec 2026, evening): the
same film, 60 on High and on Low (p95 16.8 ms); a site filmed at 60 frames a second, 59 on High
(p95 16.8 ms, one frame of 33 ms).

The Lab as a workshop (3 Dec 2026, afternoon, the machine cool again): 60 on all three tiers,
standing in the cabin and walking out into the room (p95 16.8 ms), with the twelve monitors
running, the racks blinking and the arm at work. The ride: 1.9 s on Low, 2.1 on Medium, 3.0 on
High, which takes the full lightmap (897 KB, was 597).

The media floor as a studio to walk into (22 Dec 2026, Intel UHD on Rick's notebook, 1440 × 810, the
tier it picks by itself): 60 frames a second at the entrance, walking the strip and watching (p95
16.8 ms), as before the change; on a phone's shape 60. On High, with the machine warm, 52 to 58, where
the Projects floor read 49 and the sketch room 57 in the same run. From the menu to standing on it:
4.4 to 5.3 s (4.2 to 4.9 before).

The Lab as a cavern (18 Dec 2026, night, Intel UHD on Rick's notebook, `.audit/perf.mjs
--scenes=lab --walk=1`): 60 on all three tiers, in the cabin and with the arms at work (p95
16.9 ms) — after the rock's grain was worked out once per vertex instead of per pixel and the
daylight beams drawn on one side only (before that, 53–58 with frames of 33 ms). With the polish of 19 Dec
(finer rock, its upper walls lit, a haze, the floor's gloss, bodies in the modules, drifting
shards): 59–60 on Low and High, 57–60 on Medium (p95 up to 33 ms walking out on Medium).

The Neural Core (24 Dec 2026, same notebook, Intel UHD, a 1908 × 872 window, Medium, ten seconds
each after warming up, Chrome with a window, two or three runs, the internal size the governor
settled on): out of the lift, median 16.7 ms and 95% of frames at 16.9 or less in two runs and 32.6
in a third (57 to 59 a second, 1431 × 654); at the post 16.6 and 16.8 (60, 1431 × 654); the core open
and still 16.7 and 16.9 (58 to 59, 1621 × 741 to 1908 × 872); turned by hand 16.7 and 16.9 (60); from
form to form without a pause 16.6 and 16.9 (59); falling, and the hole of 10 Suns standing, 16.7 and
16.9 (58). Before it, at the same places: 55.6 a second with frames of 33 ms, 57.4, and 49.8 with
frames of 33 ms. On Low, in a phone's 390 × 844, 60 a second in all of it. GPU time a frame at 1224 ×
688, timed round every draw call: 11.8 ms at the post, 1.3 of them the core's (its points 0.5, its
body 0.5, the dark behind it 0.25). The other four shapes are made between frames once
somebody comes near: 95 slices of 2.6 ms (95% under 4.1) for the 28 thousand points, a second and a
half in all, timed in Node on the same notebook. Its files are 478 KB, and 195 more on High, and
come with the floor. Five visits to the floor and back: 206 buffers, 22 textures, 135 vertex arrays,
83 programs, 176 listeners after each of them, and no worker.

The Lab's black hole exercise (20 Dec 2026, same notebook, Intel UHD, 1440 × 810, four or
five seconds each, Chrome with a window): on Medium and on Low 60 a second in every moment
of it — out of the lift, in the hall, at the railing, the terminal open, a hole forming,
standing at 10, 20 and 30 Suns, closing, after thirty runs — with a median of 16.6 ms and
95% of frames at 16.9 ms or less; on High 57.5–60 (95% at 17.3 ms or less, standing at 30
Suns the slowest). GPU time a frame on Medium, timed round every draw call: 12.3 ms at the
railing, 11.9 with the terminal open, 12.3–13.0 with a hole standing, 62–76 draw calls. The
JS heap 23.4 MB before Python and 24.3 after thirty runs; one worker throughout. Python is
ready 134–228 ms after it is asked for and one call takes 0.2–0.3 ms; it is 562 kB before
compression (the interpreter's module 110 kB, its WebAssembly 450 kB, the worker 2.6 kB),
fetched only when the exercise is first opened. The rock of the vault was the costliest
thing on that screen (3.4 ms): solid things are drawn in the order their materials were
made and it was the first, shaded whole and then covered; it is drawn last of them now
(`Cavern.ts`), and that took the 95th percentile of the frame time from 33 ms back to 16.9.
Bending the hall behind the hole (the same day, later) reads the screen back, and on this
notebook that copy is 0.9–1.0 ms of GPU a frame whatever its size — the whole picture is brought
down from its antialiasing first. So it is made when the view changes (the camera, the hole's
size) and otherwise one frame in six: with that a hole standing takes 10.5 ms of GPU a frame at
10 Suns, 11.7 at 20 and 12.5 at 30, no more than before it turned and bent anything. Its frame
rate has not been measured clean since: the only runs were made while a transcription of
Rick's used half the processor, and gave 48–57 a second everywhere, the moments where nothing
of this is drawn included.

The Lab as the Research Lab (3 Dec 2026, night): 60 on all three tiers, standing in the cabin
and walking out (p95 16.8 ms); standing at the Experimental Core, with its pulses at their
quickest, 60 on High and on Low (p95 16.8 ms). The ride: 2.1 s on Low and Medium, 2.2 on High.

On Low and Medium 95% of frames take 16.9 ms or less in every scene. The floors of the media
room and the office mirror the room on Medium and High (a second drawing of it every frame),
and read the same walking across them as standing still (`--walk=1`): 60.

High is the limit of this integrated GPU outside the building, as it was before: measured on
its own it holds 60 standing and 57 sprinting; measured last, after the other two tiers, 54 to
58. An A/B on the same build says what this round's reflections cost there: with the lobby's
own probe and the rooms behind the wing's glass switched off it reads 58 sprinting and 60 in
the lobby; with them, 57 and 58. *Automatic* gives this GPU Medium.

**The ground floor after its round of 24 and 25 Dec 2026** (Rick's briefs "Fachada e térreo" and "Stephany Bernardi"): the
same walk, before and after, on the same notebook (Intel UHD, 8 GB), Medium, 1440 × 810, in Chrome with a window and nothing
else at work. Frames a second and the 95th percentile of a frame's time; draw calls and triangles, reflections included.

| Stretch | Before | After |
| --- | --- | --- |
| Until one may go in (median of five visits to each, in turn) | 6.8 s | 6.5 s |
| The plaza, walking | 60.1, 16.8 ms, 112 calls, 67,193 | 60.2, 16.8 ms, 126 calls, 78,981 |
| The doors and the lobby | 60.2, 16.9 ms, 69 calls, 66,180 | 60.2, 16.8 ms, 76 calls, 68,566 |
| Before the miniature | 60.1, 16.8 ms, 59 calls, 66,859 | 60.1, 16.8 ms, 66 calls, 69,501 |
| The miniature open | 60.2, 16.8 ms, 53 calls, 53,015 | 60.2, 16.8 ms, 55 calls, 57,441 |
| The lifts | 60.2, 16.8 ms, 75 calls, 65,470 | 60.2, 16.8 ms, 75 calls, 65,530 |
| Textures, buffers and programs made | 23, 214, 83 | 26, 258, 83 |

Read with two other jobs on the machine, the doors and the open miniature gave 57 a second and a 95th percentile of 33 ms: on
this notebook a figure is only worth something with nothing else running.

The building is 21 draw calls
and 2,462 triangles, the city 3 draw calls and 10,200 triangles, the trees one draw call; a
person adds two draw calls and about 6,000 triangles; a screen on a wall is two (the picture
and its caption).

Two things that cost frames on the way and how they were taken back: a shader program is
linked the first time something is drawn with it, and on Windows that froze the page for
seconds — every variant is now linked beforehand, off the main thread
(`ExteriorRuntime.warmUp`, and behind the curtain for each floor); and an `InstancedMesh` is
not sorted — the city's towers are stored nearest-first and drawn after the building, so what
is hidden is rejected before its windows are computed.

**Tests** — 585 unit tests, six of them the character's body in the real physics engine on
the building's real colliders, seven the three people's real files (head, wave, the
receptionist noticing a visitor), ten the office's furniture (solid, nothing standing in
anything else, the ways from the lifts to the desk open, the trees clear of walls, glass,
and ceiling; a bar of light and no slab over the sofas) and twenty the networks and the
office's tokens (five networks, each with an address and its owner's colour; a token for each
over its table, clear of the others, with a free spot to use it from on either side; a ray
finds the token it goes to and nothing through empty air; the console's panes, keys and
model over the desk; the tools and their plinths in the alcove; the real file, turning,
facing whoever points, taking each colour, answering, standing still for less motion, joined
into trophies; the host on his real file), four the wall of commits (the year's days, how they
are laid out, where on the wall), eight how a figure sits (the joint between two fixed ends;
the four real files seated, no bone longer or shorter) and ten the lounge (its furniture and
who sits where; the host's way to his chair, walked with a body his width; the camera's
seat; the eight questions and where each answer comes from; the host going, sitting, rising
and returning, and changing his mind on the way) and nineteen the gallery of projects and the
sketch room (the nave and its eight bays; the highlight facing the lifts; twelve pieces along
the sketch room's walls, the fans' concepts told from his own; the marks drawn and rubbed
out; the camera of an open sketch in the room, square to its screen, with the screen and its
marks in the part of the picture the sheet leaves; a picked screen shown and kept; the map of
technologies — one name for each, every piece once, most used first —, the Lab's core on its
plinth clear of the pylons and of the way from the lifts, what it lights for a piece and for a
technology, and the camera's view of it; every piece in a bay, in the order one walks them; each screen whole on a
wall or a fin; the piece offered in front of a screen is that screen's, in a bay's corners
too; the way from either lift to every screen and to the counter, walked with a body's
width; clients first; no piece said to be live whose address does not answer; the bay of the
quote and its words; the extra screens, each a file in the site; the lines on how a piece was
built; the guarantees, none of them a price) and seven a screen somebody stops at (nothing
fetched for whoever walks past; the piece's other screens in turn and round to its own; back
to its own, and the others let go, when they walk on; a picture that arrives late or not at
all; one screen at a time; still for less motion); end to end, 73 on the desktop project against the production build
(four more skip themselves by design; against the dev server one fewer runs, the content
security policy being a production header) and 8 on the phone project, all passing. Two of
the desktop ones and one on the phone are the gallery's: a client's piece and a proposal
opened, read and taken to WhatsApp with the piece named — its screen moving on to the next
picture while the visitor stands at it, and back when they leave —, and the quote asked for
at the counter, by key and by finger. Two of the desktop ones and one on the phone are the lounge's: the
conversation asked for, waited for, read, gone back from, taken to WhatsApp (answered by the
test) and ended, by key, pointer and finger. Five of the desktop ones open each network by the key, by a
click on its token, by a click with the mouse held, from the card and from the menu — with
the networks themselves answered by the test, so nothing goes out — and one does it with fingers. On the walk from
the plaza into the lobby the page never held the browser for 50 ms in a build, and the policy
was not broken once. On the dev server that walk is noisier: under 165 ms run on its own, and
once 473 ms at the end of a long sequence of suites.

The office at High read 51 to 57 on the night of 1 Dec 2026, after the tokens and the console
went in — and 51 to 57 on the same build with the tokens' file taken away, in the same hour,
at the end of twenty-five minutes of suites: the tokens are not what the readings differ by
(twenty-three thousand triangles, drawn small), the machine's temperature is. Low and Medium
hold 60 there, standing and walking. What the console and the room without its slab cost at
High has not been measured apart from that.

Not measured: the composed views at pixel ratio 2, a slow network, and any real phone.

## Review tooling

Everything in `.audit/` drives a real browser against a running server.

| Script | What it is for |
| --- | --- |
| `shot.mjs` | captures: `--gpu` opens system Chrome with the real GPU, `--play` enters the game, `--do=` runs real inputs in order — `goto:x,z[,run]` steers the character (relative to the camera), `press:KeyE`, `click:<testid>`, `until:place=lab`, `snap:<file>` takes a picture mid-sequence — `--mobile --size=390x844` an upright phone, `--clean` hides the interface |
| `perf.mjs` | frame rate per tier on the real GPU: selection, standing, sprinting, at the doors, on a floor (`--scenes=…,media,office`), and walking across it (`--walk=1`) |
| `bundle.mjs` | what a first visit downloads from `npm run start`, and the cache headers |
| `audio-probe.mjs` | every sound rendered offline: peak and RMS, WAV files to listen to, `--check` against the recorded levels |
| `footfalls.mjs` | where in the walk and run cycles each foot lands, measured on the character files |
| `pointer-probe.mjs` | what the browser really sends once the scene holds the mouse (the lock, the travel of a real move) |
| `touch-probe.mjs` | two fingers on a phone, one on the stick and one on the scene: what the page hears when the second lifts |
| `kcc-probe.mjs` | the physics controller alone on a ramp like the stairs': why a body that walked down ended a hand above the plaza, and the cure (`--settle`) |
| `loader-shots.mjs` | the loading screen as a strip of frames with each frame's percentage: `--kbps=` slows the download, `--mobile`, `--path=/es` |
| `ref-site.mjs` | studies somebody else's site: frames of its loading, what it downloads, a script of clicks and keys |
| `accent-variants.mjs` · `brand-palettes.mjs` | the real loading screen in several accents, side by side |
| `headless-gpu.mjs` | which headless set-ups reach a GPU on this machine (`--fps` measures each) |
| `inspect-glb.mjs` · `pose-probe.mjs` | what is inside a character file; where hands, head and feet are in a clip |

## Known limitations

Waiting for a decision of Rick's:

- **The memorial's sentence.** Among the four kept by the waiting area it is Steve Jobs's, from the 1995 interview with Robert X.
  Cringely ("everybody in this country should learn how to program a computer… because it
  teaches you how to think"). Rick mentioned Jobs or Obama and has not chosen. It lives in the
  three dictionaries (`memorial`); the wording follows the published transcript and should be
  heard against the recording before launch.
- **Which address this site gets**, and which of the two sites opens at milweb.com.br. Until
  `NEXT_PUBLIC_SITE_URL` is set there is no `metadataBase`, no sitemap and no share image.
- **How it sounds.** Every level is measured and every sound has been looked at as a
  waveform, and nobody has listened to any of it: the machine that built it has no ears.
  `.audit/audio/walkthrough.wav` is the place to start.
- **Who is in the office.** There is no figure of Rick: the desk, and a panel with his picture
  and how to reach him.
- **Which pieces hang on which floor** (the list at the top of `tools/content/sync.mts`).

Known and not done:

- **The Neural Core has been seen on one notebook.** On a very wide window (1908 × 872) it takes 25%
  of the width at the post, where the brief hoped for 28 to 36: any larger and the visitor's feet or
  its crown would be out of the picture. At 16:9 it takes 31; looked into, 35 and 41. No real phone, no Safari or Firefox, and no
  other graphics card than its Intel UHD. A tier raised by hand while the visitor is on the Lab keeps
  the points it came with until the next visit. The brain is one person's, sampled; the six lights
  are put where they can be picked, and claim nothing of what a brain does there.
- **The ground floor has been seen on one notebook** (Intel UHD), at 1440 × 900, 1920 × 870, 1280 × 720 and, as a phone, in a
  390 × 844 window with a finger simulated: no real phone, no Safari or Firefox, and not the keyboard a phone lays over the name.
  Whoever receives has no eyelids, brows nor lips to move, so attention is in her head, her shoulders and her feet; she has no
  tablet, and looks at the desk's own screen. The language is the address's: it is chosen on the loading screen, and a
  conversation does not change language half way. In the lobby and in the menu the message that opens in WhatsApp does not carry
  the visitor's name, which the site promises to keep in the browser; on the Projects floor and in the office it still does.
- The content security policy is sent as `Content-Security-Policy-Report-Only` (production
  only): it reports and blocks nothing. `tests/e2e/delivery.spec.ts` fails on any report; the
  header loses its suffix once that has held on the real host. When it does, Safari 15 and
  older (iPhone 6s, 7, first SE) will not compile the physics engine: they do not know
  `'wasm-unsafe-eval'`. They then get the error screen with its way to the light site — the
  scene's error boundary turns the failed start into it — and not a stalled page.
- The four people are ready-made public-domain models, recoloured: their faces and
  proportions say "game asset library". `tools/characters/source/robot-expressive/` is unused.
  What the receptionist says is written on the screen, not spoken: nobody in the building has a
  voice. Rick's figure is dressed as he is in his picture and is otherwise nobody in
  particular; it stands in one place, and what it says is one line written for it.
- **The YouTube channel's address is here and not in the light site.** Rick gave it on
  1 Dec 2026; `src/data/social.ts` holds it until the light site lists the channel
  (`youtube` in its `src/data/social.ts`, then `npm run content:sync`), whose address then
  goes first.
- What the tokens' cards say (two lines each, three languages) and Rick's sentence in the
  alcove were written here, not taken from the light site. The sentence is drawn from what
  his résumé says of how he works; it is one line of each dictionary.
- **Which pieces hang on the Projects floor and in the sketch room is Rick's choice** (2 Dec
  2026), from a numbered list of all his repositories; which bay each is in and the bays'
  names were decided here. Six of the pieces have no page on the light site
  (`tools/content/extras.ts`). One of them, on the Projects floor, carries the name of what
  looks like a real business (a boutique), and nothing here says whether it was made for
  that business, proposed to it or made on his own — the repository does not say; and its
  picture is the photograph its page opens on, not a view of the page. Rick should confirm
  it before the building is published. (Two more, a dairy and an architecture office, hung
  in the sketch room for an afternoon: Rick took them down — their pictures were
  photographs of a business, not of a site.)
- The Lab's core counts what the pages say a piece was made with: up to six names for each
  (the light site's first six, or what a repository lists). A technology a page leaves out is
  not on the map, and one written two ways is one only where `src/data/tech.ts` knows both.
- **The Lab's black hole is a drawing of one number.** Python works out the radius
  (2.95 km a solar mass); the shadow and its disc are an artistic visualisation whose size
  on the screen grows in a straight line with the mass and stands for no distance — the
  panel says so. The scale has room for 30 Suns, so the 10 the exercise suggests are a third
  of the largest and smaller than in the reference picture. The camera of the exercise
  stands behind the command post, the visitor's character in the picture beside it, where
  the brief asked for a camera in front of the character. The terminal has no "back" button:
  its close button and Esc are the way back, as in the reference. On an upright phone the
  picture of the arrival is composed on the pit to its railing and cuts the arms' bases;
  the exercise's own view opens its lens for them, and there a hole of 10 Suns is small. The
  keyboard of a phone was only played in tests (the visual viewport made shorter); no real
  phone was used. The text version and the Light version do not load Python.
- **Five of the Lab's six pieces run on Rick's machine, not at an address** (MilClip, Rick
  Clone, My Company AI, Buraco Negro, and the film is online): their screens are captures of
  each running, made for the building (`tools/content/extras/pictures/`), and there is no
  "open the site" for them. My Company AI's is a capture of MilWeb HQ, which it is the public
  version of. Milsaca, which hung only in the Lab, is in the building no more.
- In the sketch room the visitor's character steps out of the picture while a piece is open,
  and back when it is closed: the camera looks at the wall from where the character stood.
  Three of its pieces (two fans' concepts and a film made for a fan) have only the one
  picture their repositories keep, and nothing to pick from.
- **Only a piece that is online is shown on three screens and offers its address**: ten of
  the thirty-nine pieces on the two floors today. Fifteen addresses the light site keeps have
  stopped answering; republishing a piece and running `npm run devices:capture` and then
  `npm run content:sync` gives it both. The film is online and is shown as one screen only:
  it is a fixed stage, not a page that fits a phone. The outline round a phone's screenshot
  is a phone of the present kind drawn here, not any maker's model.

- What the panel of a piece and the counter add of their own is two sentences in each
  language: the button ("I want a project like this") and the message it starts on WhatsApp.
- Everything the floors show is in the page's first download as text (it is also the building
  in text, for whoever cannot draw it): with the lines on how each piece was built and the
  captions of its extra screens, in three languages, that is 20 KB more than before.
- A panel shows three more screens of a piece at most; the CRM has sixteen on the light site,
  and its panel shows the first three. The rest is a click away, on its case.
- On the Projects floor, a visitor who stands close to a fin with their back to it and has
  not turned the camera sees their character as a cloud of dots: that is the camera, squeezed
  against the fin, letting the character go so as not to look through it. Turning to face
  the screen brings it back.
- **One of the lounge's eight questions has no answer yet**: how maintenance works. The
  light site says there are maintenance plans and not how they work, and nothing commercial
  is made up here: until it is written there (and synced), the lounge says the question
  depends on the project and offers WhatsApp. How the eight questions are worded, in three
  languages, was written here.
- The wall of commits shows what the public profile shows: private contributions appear only
  if the account shows them, and work in repositories that are not on GitHub (this one, so
  far) is not on it. It is as old as the last `npm run commits:sync`, and says which day.
- In the lounge the visitor's character does not walk to its armchair and sit: it fades out
  standing and in seated. The seated pose is computed, not animated by hand: it is a plain,
  upright way of sitting, the same for everybody, and the hands rest where these figures'
  short arms reach. Rick is not a body in the physics: on his way to the armchair a visitor
  could walk through him (while the conversation is being asked for, the visitor stands still).
- The lounge's furniture is the room's own stone, wool and steel: the dark wood and aged
  bronze its brief asked for are not in the building's palette, and were left out.
- At rest the tokens are one metal: the logos are told apart by their shapes, and each takes
  its owner's colour only while somebody points at it (GitHub's mark has none: it goes
  white). A token's back is its logo mirrored, as any cut-out's is. Whoever stands right in
  front of a token hides it with their own character, the camera being behind them: the card
  says which one it is.
- The console on the desk is a picture of a desk at work, not one: what its panes show is
  drawn once and does not change, and nothing on it can be used. The camera goes through its
  panes (they stop nothing), so from some places a pane fills a corner of the view.
- The tokens and the trophies cast no shadow and take none: the bake knows the bases and the
  plinths, not what stands on them.
- Pointing does not know what stands in between: a token behind the visitor's own character
  can still be pointed at. A mouse the scene holds has no cursor to point with: there the
  token within reach is the one a click opens.
- The phone on the reception's desk is metal the bake knows nothing of (it was added without
  re-baking the building): it takes the lobby's reflections and casts no shadow. It led to
  WhatsApp for an afternoon; now every network is in the office, and it is furniture.
- The floors are far above a building 28 m tall: nothing outside says so, and only the office
  has a window. Inside a cabin the camera has no room, so the character thins out.
- The lobby's own reflections are for its stone, its steel, the lifts' doors, its glass and
  the metal of its frames. The three people still reflect the plaza wherever they stand (they
  are matt, and it hardly shows).
- A click on the scene takes the mouse, so the interface is out of reach until Esc: that is
  how every first-person game works, and the line at the foot of the screen says so, but it is
  one more thing to learn. Esc itself belongs to the browser: the page cannot offer another key
  for it. Stepping backwards plays the walking cycle in reverse, and a step to the side turns
  the body: the packed files carry no cycle for either. (Their source pack has running cycles
  backwards and sideways, but none at a walk, and a run slowed to a walk reads as slow motion.)
- The rooms behind the wing's glass are drawn, not built: on the ground floor they stand in
  front of the west half of the real lobby, which the plaza therefore never sees. They stop at
  the porch (`WING_PANE`, 23 Dec 2026), whose mouth is whole; and from inside, the camera of
  somebody by that glass stays in with them.
- Furniture is slabs and blocks — a sofa is a block, a cushion and a back, a chair a plate,
  a stem and two pads, a book a box — and nobody can sit on it; the trees are faceted lumps, and the
  office's four do not move (the plaza's and the lobby's lean with the air); the city is boxes with windows
  drawn on them. Seen from where a visitor stands it holds; it would not stand a close camera.
- The media floor plays each film whole, with its sound where it has one (those without: two of
  the light site's, AI Evolution, the four Vingadores films — their song is laid on in the app
  that posts them — and the sites on film, recorded silent). Most of Rick's are narrated
  in Portuguese whatever the visitor's language (their descriptions say so in English and
  Spanish), and "Fala comigo" shows the light site as it was in August 2026.
- **Some films carry somebody else's material**, credited in their descriptions and labelled
  as unofficial pieces: the Vingadores films (a fan's site about Marvel's film; the v1 shows
  the film's official site), the Ultron film (scenes of Marvel's and the opening of another
  creator's TikTok edit), Barba Negra (scenes of One Piece and the audio of another creator's
  edit, with a song by O Rappa) and the four lyrics films (other artists' songs, heard from the
  moment each spec says, as the app would lay them). The Gojinho trend film uses the trend's
  audio; the iPhone shop's film has music whose source its file does not say.
  "Um resumo honesto de HTML e CSS" swears, as its format does (its description says so).
  Whether all of them should be public on a site that sells Rick's work is his call; the site
  has no licence for that material. Playwright's own Chromium does not decode H.264: in the end-to-end suite the
  cinema opens, dims and changes films, and what the film itself does (its frames, the poster
  that plays it) is checked only where the browser decodes it (`--gpu` captures, system
  Chrome).
- Without GPU acceleration the scene runs at about two frames a second. The loading screen
  says so and offers the light site, but does not stop anybody.
- The physics engine is the heaviest thing a first visit downloads after the lightmap; its
  WebAssembly travels as base64 inside JavaScript (the `compat` build that
  `@react-three/rapier` depends on).
- After a fall the character's feet can come to rest 2 cm above the ground (seen in one run
  out of three; the figure equals the controller's contact margin).
- On upright screens shorter than about 800 px the list of the selection reaches the
  character's feet.
- KTX2 is not used: the pictures on the floors are WebP decoded to RGBA (about 3 MB of GPU
  memory each; one floor at a time is in memory).
- `@react-three/fiber` 9.8 still uses `THREE.Clock`, which three 0.187 deprecates, and Rapier
  warns once about how it is initialised; the browser console shows both.
- Tested on Chromium only, and on one machine. No real phone has run it: phone results come
  from an emulated Pixel 7 viewport with touch events, on a laptop GPU.
