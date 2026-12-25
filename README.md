# Our Home

Five designs for our 4-room flat at Bayshore Oasis (90 m²), with the LEGO Titanic (10294) as the centrepiece of each. Look at the photos, compare the same room five ways, or walk through any of them in the browser.

**https://seaboiii.github.io/our_home/**

| Design | Look | Layout |
|---|---|---|
| **Field Notes** | Warm ivory, oak and forest green. The Titanic faces the front door. | As built |
| **White Star** | A 1912 ocean liner. The Titanic sails in a glass opening seen from two rooms, and a bookcase hides the library. | Bedroom 2 joins the main bedroom, the bath gets a tub |
| **Summer Triangle** | Star ceilings, a teak stargazing deck, the Titanic on its own island. | Bedroom 3 opens up, bedroom 2 is behind glass |
| **Shoreline** | A calm beach house with an island instead of a dining table and a cat playground over the TV. | Main bedroom and bedroom 2 become one room |
| **Bayshore Residence** | Warm coastal Japandi. One oak wall at the door, the Titanic in a museum case. | As built |

Wall changes need an HDB permit and an HDB-registered contractor, and the household shelter cannot be altered. The prayer corners assume the top of the plan faces north, so check the qibla on site.

## Walking around

| | Computer | Phone or tablet |
|---|---|---|
| Look | Drag | Drag |
| Move | Click a spot on the floor, or `W A S D` | Tap a spot on the floor, or use the thumbstick |
| Day or night | `N` | The sun and moon button |
| See the whole flat | `M` | The model button |
| Open the bookcase in White Star | `F` | Tap the prompt |

## Run it locally

There is no build step. GitHub Pages serves this folder as it is.

```bash
python tools/serve.py
```

Then open http://127.0.0.1:8765.

## How it is made

Everything comes from one description of each design in `design/`, so the photos, the floor plans and the walkthrough always agree.

```
design/         walls, furniture and materials of the five designs (metres, y up)
js/             the website and the walkthrough (three.js from jsDelivr)
js/designs.js   names, words and camera spots, used by the site and by Blender
css/            styles
img/            photos, models and plans, rendered in Blender
models/         the walkthrough: packed geometry with baked day and night light
textures/       material scans and artwork
tools/          the pipeline below
```

To rebuild after changing a design (needs Node, Python with Pillow, numpy and OpenCV, and Blender 5):

```bash
npm install
python tools/fetch_assets.py            # once: CC0 models and scans
node tools/export.mjs                   # design/ -> build/dN.json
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

Add `--cpu` to keep off the graphics card, `--scale 0.36 --samples 24` for quick test photos, and `--save` with `--stills` to write `blender/d1.blend`, a complete scene to open in Blender (about 30 MB each, so they stay out of the repository).

## Credits

Plants, some furniture and the material scans are from [Poly Haven](https://polyhaven.com), released under CC0. The walls are traced from HDB's brochure plan (`bayshore_oasis_4rm.jpg`) at 1.12 cm per pixel. LEGO is a trademark of the LEGO Group, which has nothing to do with this project.
