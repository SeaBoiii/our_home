# Our Home

Six designs for our 4-room flat at Bayshore Oasis (90 m²), with the LEGO Titanic (10294) as the centrepiece of each. Look at the photos, compare the same room six ways, walk through any of them in the browser, or open one in the builder and change everything about it.

**https://seaboiii.github.io/our_home/**

| Design | Look | Layout |
|---|---|---|
| **Field Notes** | Warm ivory, oak and forest green. The Titanic faces the front door. | As built |
| **White Star** | A 1912 ocean liner. The Titanic sails in a glass opening seen from two rooms, and a bookcase hides the library. | Bedroom 2 joins the main bedroom, the bath gets a tub |
| **Summer Triangle** | Star ceilings, a teak stargazing deck, the Titanic on its own island. | Bedroom 3 opens up, bedroom 2 is behind glass |
| **Shoreline** | A calm beach house with an island instead of a dining table and a cat playground over the TV. | Main bedroom and bedroom 2 become one room |
| **Bayshore Residence** | Warm coastal Japandi. One oak wall at the door, the Titanic in a museum case. | As built |
| **Harbour Riad** | A Moroccan house by the sea: walnut, clay plaster, star lanterns, the Titanic in a horseshoe arch. | As built, with plaster arches in three openings |

Wall changes need an HDB permit and an HDB-registered contractor, and the household shelter cannot be altered. Which walls are concrete is read from how thick the brochure draws them, so have a contractor confirm it against HDB's structural plan. The prayer corners assume the top of the plan faces north, so check the qibla on site.

## Walking around

| | Computer | Phone or tablet |
|---|---|---|
| Look | Drag | Drag |
| Move | Click a spot on the floor, or `W A S D` | Tap a spot on the floor, or use the thumbstick |
| Day or night | `N` | The sun and moon button |
| See the whole flat | `M` | The model button |
| Open the bookcase in White Star | `F` | Tap the prompt |

## Building your own

The builder starts from an empty flat, or from any of the six designs with all of its own furniture. Drag pieces about, change what they are made of, paint rooms or single walls, and check that it all works.

- **Light** is worked out live: the sun for any hour in March, June, September or December, daylight bouncing round the rooms, and every lamp with its own brightness and warmth. *Compare this view in four lights* puts four scenes side by side.
- **Walls** shows which walls may come down. Tap one to see what it is and why. Light partitions can be taken down, given an opening, a doorway or a glass panel; concrete, outside walls, bathroom walls and the household shelter stay. False walls can be drawn anywhere, solid, glass or with a door.
- **Smart** tries out a smart home: curtains and blinds that open and close, mood lighting, one-tap moments, rules that follow the sun and prayer times, a robot vacuum that plans its route round the furniture, and a whole day at home in just over a minute.
- **Check** measures the narrowest point on the way from the front door to every room, looks for overlaps, doors that cannot open and beds, sofas and desks nobody can reach, and says which changes need HDB's approval.
- Flats save themselves in the browser. *Share* packs a flat into a link.

| | Computer | Tablet or phone |
|---|---|---|
| Move a piece | Drag it | Tap it, then drag it |
| Turn it | `R` (`Shift+R` the other way), or the mouse wheel while dragging | The turn button |
| Nudge | Arrow keys, `Shift` for 1 cm | |
| Copy, remove | `Ctrl+D`, `Delete` | The buttons |
| Undo, redo | `Ctrl+Z`, `Ctrl+Y` | The buttons |
| Dollhouse, plan, walk | `1` `2` `3` | The view buttons; press one again to see the whole flat |

## Run it locally

There is no build step. GitHub Pages serves this folder as it is.

```bash
python tools/serve.py
```

Then open http://127.0.0.1:8765.

## How it is made

Everything comes from one description of each design in `design/`, so the photos, the floor plans and the walkthrough always agree.

```
design/         walls, furniture and materials of the six designs (metres, y up)
  catalogue.js  the builder's own furniture and finishes
  presets.js    how each design comes apart into pieces for the builder
js/             the website and the walkthrough (three.js from jsDelivr)
  designs.js    names, words and camera spots, used by the site and by Blender
  build.js      the builder: panels, dragging, checks, saving
  stage.js      its 3D side, light.js its live light, home.js its smart home
css/            styles
img/            photos, models and plans, rendered in Blender
models/         the walkthrough: packed geometry with baked day and night light
  p/, presets/  the builder's pieces, and each design as a preset
textures/       material scans and artwork
tools/          the pipeline below
```

To rebuild after changing a design (needs Node, Python with Pillow, numpy and OpenCV, and Blender 5):

```bash
npm install
python tools/fetch_assets.py            # once: CC0 models and scans
node tools/export.mjs                   # design/ -> build/dN.json
node tools/onfoot.mjs                   # can you walk to every room? worth knowing before baking
node tools/canvas_export.mjs            # artwork, drawn in a headless Chrome
python tools/textures.py                # textures/

blender -b --factory-startup -P tools/scene.py -- d1 --stills            # photos by day
blender -b --factory-startup -P tools/scene.py -- d1 --stills --night    # and by night
python tools/photos.py                  # img/

blender -b --factory-startup -P tools/scene.py -- d1 --bake              # light for the walkthrough
python tools/pack.py d1
node tools/pack.mjs d1                  # models/
```

`tools/all.ps1` runs the Blender half for every design in one go.

The builder's furniture is made from the same files, so rebuild it too when a design or `design/catalogue.js` changes:

```bash
node tools/pieces.mjs                                          # takes the designs apart
blender -b --factory-startup -P tools/pieces.py -- --missing   # models and pictures; --only a,b for some
python tools/pieces_pictures.py --tones
node tools/pieces_pack.mjs                                     # models/p, models/presets, img/p
node tools/builder_pictures.mjs                                # the pictures on its buttons, taken by the builder
```

`design/presets.js` names pieces by the line that places them. If a design gains or loses lines, `pieces.mjs` stops at the first one it no longer recognises.

Add `--cpu` to keep off the graphics card, `--scale 0.36 --samples 24` for quick test photos, and `--save` with `--stills` to write `blender/d1.blend`, a complete scene to open in Blender (about 30 MB each, so they stay out of the repository).

## Credits

Plants, some furniture and the material scans are from [Poly Haven](https://polyhaven.com), released under CC0. The walls are traced from HDB's brochure plan (`bayshore_oasis_4rm.jpg`) at 1.12 cm per pixel. LEGO is a trademark of the LEGO Group, which has nothing to do with this project.
