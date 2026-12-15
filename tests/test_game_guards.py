"""Fast text guards for game fixes that the browser checks prove.

tests/browser/match-checks.cjs plays the game to prove each fix. These guards
run offline with the standard unittest command and keep the fixes in place.
"""
import re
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

    def test_the_field_goal_kick_drops_old_presses(self):
        body = re.search(r"function startKick\(\) \{(.*?)\n  \}", GAME, re.S)
        self.assertIsNotNone(body)
        self.assertIn("clearEdges();", body.group(1))

    def test_missing_three_message_names_the_real_path(self):
        lines = [line.strip() for line in GAME.splitlines() if "COULD NOT LOAD 3D" in line]
        self.assertEqual(len(lines), 1)
        self.assertIn("Check vendor/three.min.js", lines[0])


if __name__ == "__main__":
    unittest.main()
