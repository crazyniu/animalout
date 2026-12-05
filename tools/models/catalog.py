from pathlib import Path

from cattle import make_cow
from farmhouse import make_farmhouse
from props import bush, fence, flowers, hay_round, hay_square, pine, pond, rock, round_tree, ufo


ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT/"client/assets/resources/models"
ART = ROOT/"art/approved/models"
PREVIEWS = ART/"previews"

# Order is also the reading order on the contact sheet.
ASSETS = {
    "cow_holstein": make_cow, "cow_black": make_cow, "cow_brown": make_cow, "calf": make_cow,
    "farmhouse": lambda _: make_farmhouse(), "tree_round_a": round_tree, "tree_round_b": round_tree,
    "pine_a": pine, "pine_b": pine, "bush": lambda _: bush(), "fence_2m": lambda _: fence(),
    "hay_square": lambda _: hay_square(), "hay_round": lambda _: hay_round(),
    "rock_a": rock, "rock_b": rock, "flowers_white": flowers, "flowers_yellow": flowers, "flowers_pink": flowers,
    "pond": lambda _: pond(), "ufo": lambda _: ufo(),
}
