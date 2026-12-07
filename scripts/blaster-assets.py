"""Downloads Blaster's CC0 assets from Poly Haven (polyhaven.com) into blaster-raw/ (not committed).
Run: python3 -I scripts/blaster-assets.py   then: bash scripts/blaster-pack.sh   (compresses into public/blaster)."""
import json, os, sys, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'blaster-raw')
UA = {'User-Agent': 'game-asset-fetch/1.0'}

MODELS = ('Barrel_01 barrel_03 wooden_crate_02 wooden_military_crate ammo_box metal_jerrycan old_tyre '
          'concrete_road_barrier covered_car namaqualand_boulder_02 modular_electricity_poles quiver_tree_01 '
          'dead_tree_trunk shrub_02 propane_tank modular_fort_01 compost_bags service_pistol '
          'bolt_action_rifle_7_62 stick_grenade utility_box_01 '
          'fern_02 shrub_01 shrub_03 root_cluster_01 tree_stump_01 wooden_ladder wooden_barrels_01 '
          'jacaranda_tree island_tree_02 dead_tree_trunk_02 pachira_aquatica_01 calathea_orbifolia_01 anthurium_botany_01 shrub_02 shrub_04 '
          # desert town
          'namaqualand_cliff_01 namaqualand_boulder_04 searsia_burchellii quiver_tree_02 '
          # snowy pass
          'fir_tree_01 fir_sapling_medium pine_sapling_small rock_moss_set_01 rock_moss_set_02 boulder_01 tree_stump_02 pine_roots').split()
TEXTURES = ('aerial_sand sandy_gravel_02 clay_plaster rough_plaster_brick_02 damaged_plaster '
            'large_sandstone_blocks_01 weathered_brown_planks rusty_metal_02 rusty_corrugated_iron '
            'bark_brown_02 brown_mud_leaves_01 mossy_rock green_rough_planks '
            'red_sandstone_wall white_stucco cracked_red_ground dry_ground_01 sandstone_brick_wall_01 brown_planks_09 '
            'snow_02 wood_trunk_wall dark_rock').split()
# Sky light (1k HDR) and, for the ones seen as backdrops, the photo (tonemapped JPG).
SKIES = {'kloofendal_48d_partly_cloudy_puresky': True, 'kloofendal_28d_misty': False, 'goegap': True, 'snowy_hillside': True}

def get(url, path):
    if os.path.exists(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA)) as r, open(path + '.part', 'wb') as f:
        f.write(r.read())
    os.rename(path + '.part', path)

def files(asset):
    return json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{asset}', headers=UA)))

for m in MODELS:
    g = files(m)['gltf']['1k']['gltf']
    get(g['url'], f'{ROOT}/models/{m}/{m}.gltf')
    for rel, inc in g.get('include', {}).items():
        get(inc['url'], f'{ROOT}/models/{m}/{rel}')
    print('model', m, flush=True)
for t in TEXTURES:
    f = files(t)
    for kind in ('Diffuse', 'nor_gl', 'arm'):
        get(f[kind]['1k']['jpg']['url'], f'{ROOT}/textures/{t}/{kind}.jpg')
    print('texture', t, flush=True)
for sky, photo in SKIES.items():
    h = files(sky)
    get(h['hdri']['1k']['hdr']['url'], f'{ROOT}/sky/{sky}_1k.hdr')
    if photo:
        get(h['tonemapped']['url'], f'{ROOT}/sky/{sky}.jpg')
    print('sky', sky, flush=True)
