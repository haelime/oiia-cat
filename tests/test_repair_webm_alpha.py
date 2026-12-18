from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

from scripts.repair_webm_alpha import fill_frame


class RepairWebmAlphaTests(unittest.TestCase):
    def test_fills_a_transparent_gap_with_neighboring_cat_color(self) -> None:
        with TemporaryDirectory() as temporary_directory:
            root = Path(temporary_directory)
            rgb_path = root / "rgb.png"
            alpha_path = root / "alpha.png"
            output_path = root / "output.png"

            rgb = Image.new("RGB", (7, 7), "white")
            alpha = Image.new("L", (7, 7), 0)
            cat_colors = {}
            for y in range(2, 5):
                for x in range(1, 6):
                    color = (40 + x * 9, 55 + y * 7, 28 + x + y)
                    cat_colors[(x, y)] = color
                    rgb.putpixel((x, y), color)
                    alpha.putpixel((x, y), 255)

            rgb.putpixel((3, 3), (255, 255, 255))
            alpha.putpixel((3, 3), 0)
            rgb.save(rgb_path)
            alpha.save(alpha_path)

            changed = fill_frame(rgb_path, alpha_path, output_path)
            output = Image.open(output_path).convert("RGBA")

            self.assertEqual(changed, 1)
            self.assertEqual(output.getpixel((3, 3))[3], 255)
            self.assertIn(output.getpixel((3, 3))[:3], cat_colors.values())
            self.assertEqual(output.getpixel((0, 0)), (255, 255, 255, 0))
            self.assertEqual(output.getpixel((2, 3))[:3], cat_colors[(2, 3)])


if __name__ == "__main__":
    unittest.main()
