"""Fast text guards that keep known game fixes in place.

tests/browser/match-checks.cjs plays the game to prove the fixes that change
behaviour. These guards run offline with the standard unittest command.
"""
import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
GAME = (ROOT / "game.js").read_text(encoding="utf-8")
PAGE = (ROOT / "index.html").read_text(encoding="utf-8")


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

    def test_rotate_overlay_fits_a_tablet(self):
        heading = re.search(r'<div id="rotate">.*?<h2>(.*?)</h2>', PAGE, re.S)
        self.assertIsNotNone(heading)
        self.assertNotIn("PHONE", heading.group(1))

    def test_character_screen_says_player_not_guy(self):
        self.assertEqual(GAME.count("PICK YOUR GUY"), 0)
        self.assertEqual(PAGE.count("PICK YOUR GUY"), 0)
        title = re.search(r'<h2 id="chartitle">(.*?)</h2>', PAGE)
        self.assertIsNotNone(title)
        self.assertEqual(title.group(1), "PICK YOUR PLAYER")
        # Four lines in game.js set the heading, and one of them names two texts.
        self.assertEqual(GAME.count("PICK YOUR PLAYER"), 5)


if __name__ == "__main__":
    unittest.main()
