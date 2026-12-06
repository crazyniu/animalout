from pathlib import Path

from cattle import make_cow
from farmhouse import make_farmhouse
from farm_props import bush, fence_run, hay_round, milk_can, pine, pond, rock, round_tree
from mascot import make_mascot
from props import flowers, hay_square, ufo


ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT/"client/assets/resources/models"
ART = ROOT/"art/approved/models"
PREVIEWS = ART/"previews"

# Order is also the reading order on the contact sheet.
ASSETS = {
    "cow_holstein": make_cow, "cow_black": make_cow, "cow_brown": make_cow, "calf": make_cow,
    "mascot_cow": make_mascot,
    "farmhouse": lambda _: make_farmhouse(standalone=True), "tree_round_a": round_tree, "tree_round_b": round_tree,
    "tree_round_c": round_tree, "pine_a": pine, "pine_b": pine, "bush": bush,
    "bush_flowering": bush, "milk_can": lambda _: milk_can(), "fence_2m": lambda _: fence_run(2,2),
    "hay_square": lambda _: hay_square(), "hay_round": lambda _: hay_round(),
    "rock_a": rock, "rock_b": rock, "flowers_white": flowers, "flowers_yellow": flowers, "flowers_pink": flowers,
    "pond": lambda _: pond(), "ufo": lambda _: ufo(),
}
