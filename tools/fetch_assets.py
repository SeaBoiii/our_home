"""Downloads the CC0 models and material scans the designs use from Poly Haven
(https://polyhaven.com, public domain) into build/assets/, checking each file's
md5. Only the baked, web-sized results are committed.

    python tools/fetch_assets.py
"""
import concurrent.futures as cf
import hashlib
import json
import pathlib
import urllib.request

OUT = pathlib.Path(__file__).resolve().parent.parent / 'build' / 'assets'
UA = {'User-Agent': 'our-home-site-build/1.0'}
MODELS = '''anthurium_botany_01 calathea_orbifolia_01 pachira_aquatica_01 potted_plant_01 potted_plant_02
potted_plant_04 fern_02 dry_branches_medium_01 ceramic_vase_01 ceramic_vase_02 ceramic_vase_03 ceramic_vase_04
antique_ceramic_vase_01 throw_pillows_01 book_encyclopedia_set_01 wooden_bowl_01 wooden_bowl_02 classic_laptop
desk_lamp_arm_01 tea_set_01 wicker_basket_01 wicker_basket_02 brass_vase_01 brass_vase_03 dining_chair_02 sofa_02
sofa_03 modern_arm_chair_01 mid_century_lounge_chair vintage_electric_kettle food_lime_01 food_pears_asian_01
bar_chair_round_01 chess_set alarm_clock_01 modern_coffee_table_01'''.split()
TEXTURES = '''oak_veneer_01 oak_veneer_03 white_oak_veneer natural_walnut_veneer black_walnut_veneer_02 teak_veneer
herringbone_parquet laminate_floor_02 oak_wood_planks rough_linen cotton_jersey poly_wool_herringbone
fabric_leather_02 brown_leather marble_01 terrazzo_tiles white_plaster_02 dirty_carpet faux_fur_geometric
floor_tiles_06 crepe_satin'''.split()


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()


def listing(name):
    f = json.loads(get(f'https://api.polyhaven.com/files/{name}'))
    if name in MODELS:
        g = f['gltf']['1k']['gltf']
        files = {g['url'].rsplit('/', 1)[1]: g, **g['include']}
    else:
        files = {f'{part}.jpg': f[key]['2k']['jpg'] for key, part in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough')) if key in f}
    return [(OUT / name / rel, v['url'], v['md5']) for rel, v in files.items()]


def fetch(job):
    path, url, md5 = job
    if path.exists() and hashlib.md5(path.read_bytes()).hexdigest() == md5:
        return 0
    data = get(url)
    if hashlib.md5(data).hexdigest() != md5:
        raise ValueError(f'checksum mismatch: {url}')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return len(data)


if __name__ == '__main__':
    with cf.ThreadPoolExecutor(16) as ex:
        jobs = [j for js in ex.map(listing, MODELS + TEXTURES) for j in js]
        total = sum(ex.map(fetch, jobs))
    print(f'{len(jobs)} files, {total / 1e6:.0f} MB downloaded')
