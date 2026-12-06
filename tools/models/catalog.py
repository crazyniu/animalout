from pathlib import Path

from cattle import make_cow
from field_objects import FIELD_OBJECTS
from farmhouse import make_farmhouse
from farm_props import bush, fence_run, hay_round, milk_can, pine, pond, rock, round_tree
from large_herd import make_bull, make_horse
from mascot import make_mascot
from mechanic_props import MECHANIC_PROPS
from pasture_details import grass_tuft, mushrooms, stump, sunflowers, trough
from props import flowers, hay_square, ufo
from wearables import WEARABLES


ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT/"client/assets/resources/models"
ART = ROOT/"art/approved/models"
PREVIEWS = ART/"previews"

# Order is also the reading order on the contact sheet.
ASSETS = {
    "cow_holstein": make_cow, "cow_black": make_cow, "cow_brown": make_cow, "calf": make_cow,
    "horse": make_horse, "bull": make_bull,
    "mascot_cow": make_mascot,
    "farmhouse": lambda _: make_farmhouse(standalone=True), "tree_round_a": round_tree, "tree_round_b": round_tree,
    "tree_round_c": round_tree, "pine_a": pine, "pine_b": pine, "bush": bush,
    "bush_flowering": bush, "bush_berries": bush, "milk_can": lambda _: milk_can(), "fence_2m": lambda _: fence_run(2,2),
    "hay_square": lambda _: hay_square(), "hay_round": lambda _: hay_round(),
    "rock_a": rock, "rock_b": rock, "flowers_white": flowers, "flowers_yellow": flowers, "flowers_pink": flowers,
    "mushrooms": mushrooms, "grass_tuft": grass_tuft, "sunflowers": sunflowers,
    "trough": trough, "stump": stump, "pond": lambda _: pond(), "ufo": lambda _: ufo(),
    **MECHANIC_PROPS,
}
ASSETS.update(FIELD_OBJECTS)
ASSETS.update(WEARABLES)
