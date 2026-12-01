# MilWeb Headquarters

An explorable 3D headquarters for MilWeb: a visitor arrives at a building at night, chooses who
to be, walks in, is received at the desk, takes the lift and finds the studio's work on five
floors — commercial projects, films, concept studies, experiments, and at the top an office
where the conversation with Rick starts. It is a separate project from the website at
milweb.com.br (called "the light site" here) and does not touch it; it reads its content from
it.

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

After moving or adding a route, `npx next typegen` refreshes the generated route types that
`npm run typecheck` reads.

`NEXT_PUBLIC_SITE_URL` (no slash at the end) is this site's own address, once it has one: with
it the pages get a `metadataBase`, a share image, a sitemap and a robots file that points at
it; without it none of those is written, and nothing is invented.

Useful URL parameters: `?quality=low|medium|high` forces a graphics tier for one visit and
`?shot=approach|threshold|terrace|signage|monolith` opens the tour on a given view.

### Controls

| | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | W A S D or the arrow keys | the stick, bottom left |
| Run | hold Shift (forwards and sideways; backwards is a walk) | push the stick to its rim |
| Look and turn | click the scene once, then just move the mouse; Esc gives the cursor back. Or drag with the right button, without handing the mouse over | drag on the scene (a second finger works while the first holds the stick) |
| Closer / further | scroll | — |
| Use what is within reach | E, or click the prompt | the "Use" button that appears |
| Open what leads to one of Rick's networks | E beside it; or, with the mouse free, point at it and click (with the mouse held by the scene, a click opens the one within reach) | tap it, then the link on the card that comes up; or walk up to it and tap that link |
| Close a panel | Esc, its ✕, or a click outside it | its ✕, or a tap outside it |
| Change character, go straight to a floor, graphics | Menu, top right | Menu, top right |
| Sound on / off | M, or the switch in a corner | the switch in a corner, or in the menu |

Keys are read by physical position (`event.code`), so W-A-S-D sits where the hand expects it
on any keyboard layout. At most one thing is within reach at a time, and the line at the foot
of the screen says what the key will do there. Nobody has to walk to the lift: the menu lists
every stop. Nor does anybody have to find the five things that lead to Rick's networks: the
menu lists those too, as plain links.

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

## What exists

- **Loading screen**: a line of light draws the headquarters in elevation — the real outline,
  read from the same file the Blender build reads — exactly as long as the real progress of
  the download. When everything is in, the glass lights, the monogram appears and the way in
  is offered. On a browser that draws without a graphics card it says so and points at the
  light site, and still lets the visitor try.
- **Three languages**: Portuguese at `/`, English at `/en`, Spanish at `/es`, with a written
  `PT EN ES` switch that remembers the choice (the same cookie as the light site). Each
  language has its own root layout, so the server writes the right `<html lang>`. Every word
  of the interface comes from `src/i18n/`; every word on a wall of the building is painted at
  run time in the visitor's language.
- **The building**, after the reference picture Rick chose: a great inverted V of pale stone
  over the entrance, a wing of dark stone and glass climbing to an apex on the left, a tall
  slab of dark metal on the right with the MW monogram in the one saturated colour, the name
  on a wall at the edge of the terrace, a ceremonial stair, two reflecting pools either side
  of the approach, and an allée of sixteen trees. Everything is night, warm white light and
  one orange. Behind the wing's glass there are rooms a storey deep, with a back wall, a line
  of light in the ceiling and a floor: they slide behind the glass as one walks past. Nothing
  is modelled there — each is one ray against a box, in the glass's own shader.
- **A city round the building**: 850 towers on a street grid, tallest along the avenue in
  front of the headquarters, with lit windows, street lamps and traffic. It is scenery, and it
  is fictional: no address is claimed.
- **The lobby**: one tall room behind the glass. Straight ahead the desk, in front of a panel
  of dark stone with the monogram; behind it the receptionist, Samili, whoever walks in. She
  looks at the visitor from the moment they come through the doors, waves once when they are
  near enough to be spoken to, says hello — by the name they gave, if they gave one — and at
  the desk says what is on each floor. At the end of the desk nearer the lifts lies a
  telephone: it starts a WhatsApp conversation with Rick. On the left the memorial: a slab with a
  sentence about learning to program, its original and its source. On the right the lifts, in
  a band of dark stone as tall as the memorial: the two dark masses face each other at one
  height and give the room its measure. The room is furnished to be waited in: by the glass,
  in front of the memorial, a lounge — a wool rug, two sofas with pale cushions, a low table,
  two floor lamps; four trees in planters of dark stone, two in the front corners and two
  flanking the vestibule; a bench on the lifts' side; over the desk a bar of light hung from
  the ceiling, and on it two screens. Nothing stands between the doors and the desk.
- **Four sentences on the lobby's walls**, real and sourced, in the order they were said:
  Alan Turing, 1950 (the closing line of "Computing Machinery and Intelligence"); Steve Jobs,
  1995 (the memorial); Andrew Ng, 2017 ("just as electricity transformed almost everything
  100 years ago…"); Jensen Huang, 2025 ("…you're going to lose your job to someone who uses
  AI"). Turing's and Ng's are on the back wall, either side of the monogram; Huang's is on the
  band over the lifts, facing the memorial. Each is painted in the visitor's language, and
  standing in front of it offers its panel: who said it, where, when, and — under a
  translation — the words as they were said. Each carries a cove of light on its top, and the panel
  a third, higher: from the plaza the lobby is three horizontal lines. The two lines of the
  plaza's axis carry on through the glass, in the floor, as far as the desk. The doors are as
  tall as the vestibule, two leaves of glass that meet without a stile: nothing lies across
  the monogram, from the far end of the plaza to the foot of the stairs. What is inside the
  lobby reflects the lobby; what is outside reflects the plaza.
- **Lifts**: two cabins. Over each door a strip names the stops (`T 01 02 03 04 05`), the one
  the lift is at in orange; on the back wall of each cabin, the directory. Their doors part
  for whoever comes near; inside, the key opens the panel of stops; a ride shuts the doors,
  darkens the picture, brings the floor in (its real progress is the line under the floor's
  number) and opens the doors on it. If the floor does not load the ride ends where it began,
  and says so — or in the lobby, if the floor it left has already been let go.
- **Five floors**, each a room of its own with its own baked light:
  1. **Projects** — commercial sites, landing pages and the studio's CRM, on eight screens.
  2. **Media** — a dark room with a big screen, which its polished floor shows again; six
     posters on the walls, each plays its film.
  3. **Sketch room** — six concept studies, each labelled as an unofficial concept, round a
     long table with a sheet of paper on it and a bar of light hung low over it.
  4. **Lab** — six experiments on three pylons that stand off the room's axis, on two rails of
     the one colour in the floor; the ceiling's four lines burn brighter over each screen.
  5. **Office** — the tallest room, a wall of glass over the city (and the city again in the
     floor), furnished as a room to sit and talk in. By the glass, Rick's desk (a lamp over it,
     a chair pushed back, a screen with work on it) and, nearer the lifts, a meeting table for
     six under its own lamp, on a wool rug. In the middle, two sofas with pale cushions and a
     low table on a second rug, under a raft of ceiling hung low over them, lit round its back
     and by two lines beneath. Along the back wall, shelving from the floor to the height of
     that raft: bays of niches lit from above, most with books, some with a stack or an object
     and a third of them empty, and a line of light on top that washes the wall. A tree in a
     planter in each corner, two of them framing the floor's name; a bench by the lifts. And
     how to reach him: WhatsApp, e-mail, LinkedIn, GitHub. The strip of floor in front of the
     lifts and the way from them to the desk are kept clear.

     Behind the desk stands **Rick** — a figure that stands for him: it looks at whoever comes
     out of the lifts, waves once, and says hello by the visitor's name. And four things of the
     room lead out of the building, each to one of his networks: the **computer** on the desk
     (GitHub), a **screen** let into the shelving (YouTube), six **photographs** of delivered
     work over the bench (Instagram) and a **plate** of steel with his name on the same wall
     (LinkedIn). The fifth is the reception's telephone, downstairs (WhatsApp).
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
  for whatever answers (each stop of the lift has its own, rising to the office). No music.
  It starts with the visitor's first gesture, has a switch in every corner menu and on the
  loading screen (key M), remembers the choice, and stops when the tab is hidden.
- **The building as a page of text**: the server writes every floor, every piece of work and
  how to reach Rick into the HTML of each language (`SiteIndex`), with a `Person` in JSON-LD.
  A screen reader and a search engine read it; a keyboard that walks into it sees it; without
  JavaScript it is the page; without WebGL the fallback shows it under its message.
- **Character selection** on the steps of the building: two people, Rafa and Nina, swapped on
  the spot as the choice changes, and a field for what the visitor wants to be called. The name
  is optional and never leaves the browser: the receptionist says it, the menu shows it, and
  the message the visitor may choose to send from the office starts with it.
- **Five things that lead to Rick's networks** — furniture, not icons: a computer, a screen,
  photographs, a plate, a telephone. Standing by one, or pointing at it with a free mouse (or
  a finger's tap), four corners of the one colour arrive round it and a small card comes up
  at the foot of the screen: the network's name, what one does there, and the way out. The
  key, a click on the thing, a click with the mouse held, or the card's own link open the
  address in another tab — with no opener and no referrer — and the visitor's character
  reaches out a hand. The card goes when the visitor moves on; nothing is left on screen.
  Every address comes from one file, `src/data/social.ts`, which takes them from the light
  site; a network with no confirmed address (**YouTube, today**) is a placeholder there: its
  thing says the address is on its way and opens nothing, and the menu and the page of text
  leave it out. No address is ever made up.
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
                            reception, memorial, contact), the ride
    ui/                     wordmark
  data/                     site constants, the roster, portfolio.json (generated) and its types,
                            and social.ts: the address of each of Rick's networks, in one place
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
    characters/             asset contract, loader, avatar, animator, locomotion, manifest
    input/                  InputState (what the visitor is asking for) and its bindings
    interaction/            everything that can be used, as points on the plan, and which
                            one is within reach; pointing at the things that lead to a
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
      lobby/                the greeter at the desk, the memorial's words
      office/               the host of the office: the figure that stands for Rick
      social/               the marks round the things that lead to a network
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

### The stops of the lifts

Every floor is the lobby's footprint again, sixty metres up and more, with the two lifts where
the lobby has them: a ride changes nothing but the height. That is why there is one pair of
door leaves per cabin for the whole building (`LiftDoors` stands wherever the visitor is), why
every floor's colliders are always in the physics world (they never meet), and why the zone a
visitor is in is a pure function of where their feet are (`zoneAt(x, z, y)`).

Only what can be seen is drawn. `PlaceStage` hides everything that belongs to the ground while
the visitor is on a floor, and the sky and the city too unless that floor has a window (the
office). `FloorManager` keeps one floor in memory: a ride downloads the room and its light,
decodes the pictures off the main thread, paints the words, sends every texture to the GPU,
captures a reflection probe of the room and links its shaders — all behind the curtain — and
only then lets the old floor go.

### Words

`src/i18n/types.ts` is the list of everything the interface says; the three dictionaries fail
to compile until each has every key. The game never writes a sentence: it hands the interface
an id (a zone, a floor, a kind of thing, an error code). Nothing in a 3D model or a lightmap is
text except the name on the plaza; captions, the floors' names and the memorial are painted by
`game/world/text.ts` on a canvas, in the visitor's language.

### Content

`npm run content:sync` (`tools/content/sync.mts`) imports the light site's own data modules and
writes `src/data/portfolio.json`, resizes each project's picture to 960 × 600 into
`public/portfolio/` and copies the six films and Rick's picture. The list of which piece hangs
on which floor is at the top of that script. A link to a project's own site is kept only when
the light site says that address answers. Nothing in `portfolio.json` is typed by hand, and a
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
`water`, `rug` (lightmapped; the building has them all, a floor's room some of them); `light_cove`, `light_interior`, `light_line`, `light_ground`,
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
| City (`world/city/`) | warm office and street light | the warning lights on the tall roofs |

Light colour is baked into the lightmaps: changing a lamp means rebuilding. The accent is
written in places that cannot share a file: `--color-signal` in `globals.css`, `SIGNAL` in
`build_exterior.py` (the floors import it), `SIGNAL` in the character packer and in
`world/city/CityDistrict.ts`, `INK.signal` in `world/text.ts`.

**This geometry is designed, not finished 3D art.** It is composed with care and lit properly,
but it is box modelling: no bevels, furniture as slabs and blocks, trees as faceted lumps.

## Characters

The visitor is one of two people: **Rafa** and **Nina** (`src/data/characters.ts`). Behind the
reception desk there is always a third, who is nobody the visitor can be: **Samili**. And in
the office, behind his desk, a fourth: the figure that stands for **Rick**. All four
are ready-made low-poly models by [Quaternius](https://quaternius.com), from the Ultimate
Modular Men and Ultimate Modular Women packs — public domain (CC0 1.0). They share one skeleton
and one list of clips. The sources are kept unmodified in `tools/characters/source/`, each with
a note on where it came from.

They are library characters, not characters designed for MilWeb. What is MilWeb's is how they
are dressed: the packer recolours their clothes to the palette — and Samili's dress to the
site's paper, with the one colour as a belt, so that she stands out against the dark stone.

Rick's figure is the one thing the packer assembles. The packs are modular — every man hangs on
the same skeleton, in the same four parts — so `swap` in his entry takes the head of the man in
a hoodie (short hair) and hangs it on the casual man's body, after checking that the two
skeletons are the same bones in the same bind pose. A black T-shirt, graphite trousers, pale
trainers and dark hair: how he is dressed in the picture of him the light site shows. It is a
stand-in of his build and dress, not a likeness. He is not on the roster and his file is not
among what the building loads before it opens: it comes with the office's floor, on the ride
up (`FloorManager.show`), and a ride whose host does not arrive still arrives.

The host (`game/world/office/Host.ts`) is the receptionist's logic with other distances: he
notices from further off, because his room is longer and he stands at the far end of it, and
nowhere in the room is far enough to be greeted twice. A lamp of his own hangs where the bar
of light over his desk does (`CharacterLights`), dark except while the visitor is on his floor.

Each file carries five of its source's clips: standing, walking, running, a wave and a reach of
the hand. The last two are gestures: `CharacterAnimator.play` makes one once, over whatever
cycle is running, at many times the cycle's weight — the mixer averages by weight, so the arm
follows the gesture and the legs go on with the cycle, and no cycle's weight is touched.
`CharacterAvatar.setLook` turns the head: the angle is given in the body's frame and shared
between neck and head (a head alone turns like a doll's), reaches its target over a moment, and
is added to the pose of the frame after the mixer has run. `tests/unit/cast.test.ts` checks
both on the real files: left is left whichever way the figure stands, and a hand goes up.

The receptionist (`game/world/lobby/Greeter.ts`) uses both: her attention grows from the doors
in, her shoulders take a third of the way round to the visitor and her neck and head the rest,
and crossing 8.5 m from her, coming in, earns one wave and one hello. A walk to the lifts is
the same visit; out to the plaza and back is another.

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
| `dress-woman` (Samili, 1.66 m) | 6,108 | 222 KB |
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
hold the frame rate at the lowest resolution. three.js and the whole world are in a lazily
loaded chunk; the first paint is plain HTML.

Measured on a 2019 laptop (i5-10210U, 8 GB, Intel UHD integrated graphics — the GPU Chrome
actually picks on this machine), on 30 Nov 2026 — the office, the first visit and the tests
again on 1 Dec 2026 — against the production build served by `npm run start`, with the final
bakes.

**What a first visit downloads** — `?quality=high`, up to the "ready" screen, gzip
(`node .audit/bundle.mjs`):

| | |
| --- | --- |
| Total | 4,465 KB (about 2.9 MB on Low, which takes the half-size lightmap) |
| JavaScript | 1,379 KB in 16 requests — 812 KB of it the physics chunk |
| 3D assets | 2,484 KB lightmap, 139 KB, 147 KB and 139 KB for the three people, 25 KB building; all `immutable`, each asked for once |
| Fonts, CSS, HTML | 120 KB, 9 KB, 24 KB (the HTML carries the whole building as text) |

**What a ride downloads** — once per floor; the room and its light are `immutable`, the
pictures are cached for a day:

| Floor | Room | Light (full / half) | Pictures | Triangles · draw calls of the room |
| --- | --- | --- | --- | --- |
| Projects | 17 KB | 680 / 253 KB | 233 KB (8) | 254 · 9 |
| Media | 15 KB | 558 / 212 KB | 37 KB (6 posters); a film streams when asked for, 0.6 to 3.7 MB | 240 · 8 |
| Sketch room | 18 KB | 666 / 247 KB | 115 KB (6) | 256 · 10 |
| Lab | 16 KB | 582 / 220 KB | 107 KB (6) | 248 · 9 |
| Office | 63 KB | 1,063 / 397 KB | 211 KB (six photographs — the Projects floor's own files, so often cached — and a still); 225 KB for its host | 2,446 · 13 (its four trees are one more call, as the plaza's are, and its host another) |

From asking for a floor in the menu to standing on it: 1.9 to 2.3 s for every floor, the
Office (which also brings the city back on stage, and since it was furnished has the heaviest
light of the five) included, on a local server.

**Frame rate** — 1440 × 810 at pixel ratio 1, five seconds per reading
(`node .audit/perf.mjs --base=http://localhost:3211`):

| | Selection | Standing on the plaza | Sprinting | At the open doors | Projects floor | Media floor | Office, the city in the window |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Low | 60 fps | 60 | 60 | 60 | 60 | 60 | 60 |
| Medium | 60 fps | 60 | 60 | 60 | 60 | 60 | 60 |
| High | 54 – 60 fps | 55 – 60 | 54 – 57 | 57 – 60 | 60 | 60 | 59 – 60 |

On Low and Medium 95% of frames take 16.9 ms or less in every scene. The floors of the media
room and the office mirror the room on Medium and High (a second drawing of it every frame),
and read the same walking across them as standing still (`--walk=1`): 60.

High is the limit of this integrated GPU outside the building, as it was before: measured on
its own it holds 60 standing and 57 sprinting; measured last, after the other two tiers, 54 to
58. An A/B on the same build says what this round's reflections cost there: with the lobby's
own probe and the rooms behind the wing's glass switched off it reads 58 sprinting and 60 in
the lobby; with them, 57 and 58. *Automatic* gives this GPU Medium.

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

**Tests** — 335 unit tests, six of them the character's body in the real physics engine on
the building's real colliders, seven the three people's real files (head, wave, the
receptionist noticing a visitor), ten the office's furniture (solid, nothing standing in
anything else, the ways from the lifts to the desk open, the trees clear of walls, glass,
ceiling and raft) and sixteen the networks (five, each with an address or none; every thing in
its room with a free spot to use it from; a ray finds the thing it goes to and nothing through
bare wall; the marks; the host on his real file); end to end, 67 on the desktop project
against the production build (two more skip themselves by design; against the dev server one
fewer runs, the content security policy being a production header) and 6 on the phone
project, all passing. The five new desktop ones open each network by the key, by a click on the
thing, by a click with the mouse held, from the card and from the menu — with the networks
themselves answered by the test, so nothing goes out — and one does it with fingers. On the walk from
the plaza into the lobby the page never held the browser for 50 ms in a build, and the policy
was not broken once. On the dev server that walk is noisier: under 165 ms run on its own, and
once 473 ms at the end of a long sequence of suites.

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

- **The memorial's sentence.** It is Steve Jobs's, from the 1995 interview with Robert X.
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

- The content security policy is sent as `Content-Security-Policy-Report-Only` (production
  only): it reports and blocks nothing. `tests/e2e/delivery.spec.ts` fails on any report; the
  header loses its suffix once that has held on the real host. When it does, Safari 15 and
  older (iPhone 6s, 7, first SE) will not compile the physics engine: they do not know
  `'wasm-unsafe-eval'`. They then get the error screen with its way to the light site — the
  scene's error boundary turns the failed start into it — and not a stalled page.
- The four people are ready-made public-domain models, recoloured: their faces and
  proportions say "game asset library". `tools/characters/source/robot-expressive/` is unused.
  The receptionist's hello is written on the screen, not spoken: nobody in the building has a
  voice. Rick's figure is dressed as he is in his picture and is otherwise nobody in
  particular; it stands in one place, and what it says is one line written for it.
- **YouTube has no address yet.** `src/data/social.ts` holds a marked placeholder; the light
  site's `src/data/social.ts` is where the channel's address goes (`npm run content:sync`
  brings it over). Until then the screen in the shelving says the address is on its way.
- What the things that lead to a network say on their cards (two lines each, three languages)
  was written here, not taken from the light site; the six "photographs" are captures of
  delivered sites, the same files the Projects floor shows.
- Pointing does not know what stands in between: a thing behind a piece of furniture, or
  behind the visitor's own character, can still be pointed at. A mouse the scene holds has no
  cursor to point with: there the thing within reach is the one a click opens. From across
  the room the computer is seen from behind, as on any desk: its screen faces the chair.
- The phone on the reception's desk is metal the bake knows nothing of (it was added without
  re-baking the building): it takes the lobby's reflections and casts no shadow.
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
  front of the west half of the real lobby, which the plaza therefore never sees.
- Furniture is slabs and blocks — a sofa is a block, a cushion and a back, a chair a plate,
  a stem and two pads, a book a box — and nobody can sit on it; the screen on the office's
  desk shows lines of code as bars, not anybody's code; the trees are faceted lumps, and the
  office's four do not move (the plaza's and the lobby's lean with the air); the city is boxes with windows
  drawn on them. Seen from where a visitor stands it holds; it would not stand a close camera.
- The media floor plays the short, looping cut of each film; the full cuts are on the light
  site.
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
