"""Fast text guards for game fixes that the browser checks prove.

tests/browser/match-checks.cjs plays the game to prove each fix. These guards
run offline with the standard unittest command and keep the fixes in place.
"""
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
GAME = (ROOT / "game.js").read_text(encoding="utf-8")


class GameGuards(unittest.TestCase):
    def test_every_storage_call_is_inside_a_try(self):
        lines = [line.strip() for line in GAME.splitlines() if "localStorage." in line]
        self.assertTrue(lines)
        bare = [line for line in lines if "try {" not in line]
        self.assertEqual(bare, [], "localStorage used without try/catch")


if __name__ == "__main__":
    unittest.main()
