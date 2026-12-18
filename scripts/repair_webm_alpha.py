"""Fill only transparent gaps inside original OIIA Cat frames.

RGB pixels and the existing exterior alpha mask are copied unchanged outside
the gaps. Each filled pixel receives its nearest opaque Cat pixel's color.
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path

from PIL import Image


TRANSPARENT_ALPHA = 128
BRIDGE_RADIUS = 12
NEIGHBOR_OFFSETS = (
    (-1, 0),
    (1, 0),
    (0, -1),
    (0, 1),
    (-1, -1),
    (1, -1),
    (-1, 1),
    (1, 1),
)


def nearest_colors(
    rgb: list[tuple[int, int, int]], alpha: bytearray, fill: bytearray, width: int, height: int
) -> dict[int, tuple[int, int, int]]:
    donors: dict[int, int] = {}
    pending: deque[int] = deque()

    for index, should_fill in enumerate(fill):
        if not should_fill:
            continue
        x = index % width
        y = index // width
        for offset_x, offset_y in NEIGHBOR_OFFSETS:
            neighbor_x = x + offset_x
            neighbor_y = y + offset_y
            if not (0 <= neighbor_x < width and 0 <= neighbor_y < height):
                continue
            neighbor = neighbor_y * width + neighbor_x
            if not fill[neighbor] and alpha[neighbor] >= TRANSPARENT_ALPHA:
                donors[index] = neighbor
                pending.append(index)
                break

    while pending:
        index = pending.popleft()
        x = index % width
        y = index // width
        for offset_x, offset_y in NEIGHBOR_OFFSETS:
            neighbor_x = x + offset_x
            neighbor_y = y + offset_y
            if not (0 <= neighbor_x < width and 0 <= neighbor_y < height):
                continue
            neighbor = neighbor_y * width + neighbor_x
            if fill[neighbor] and neighbor not in donors:
                donors[neighbor] = donors[index]
                pending.append(neighbor)

    missing = [index for index, should_fill in enumerate(fill) if should_fill and index not in donors]
    if missing:
        raise ValueError(f"Could not find neighboring Cat colors for {len(missing)} pixels")

    return {index: rgb[donor] for index, donor in donors.items()}


def fill_frame(rgb_path: Path, alpha_path: Path, destination: Path) -> int:
    rgb_image = Image.open(rgb_path).convert("RGB")
    alpha_image = Image.open(alpha_path).convert("L")
    if rgb_image.size != alpha_image.size:
        raise ValueError(f"Frame size mismatch: {rgb_path} and {alpha_path}")

    width, height = rgb_image.size
    rgb = list(rgb_image.get_flattened_data())
    alpha = bytearray(alpha_image.get_flattened_data())
    fill = bytearray(width * height)

    for index, value in enumerate(alpha):
        if value >= TRANSPARENT_ALPHA:
            continue

        x = index % width
        y = index // width
        opaque_left = any(
            alpha[y * width + neighbor_x] >= TRANSPARENT_ALPHA
            for neighbor_x in range(max(0, x - BRIDGE_RADIUS), x)
        )
        opaque_right = any(
            alpha[y * width + neighbor_x] >= TRANSPARENT_ALPHA
            for neighbor_x in range(x + 1, min(width, x + BRIDGE_RADIUS + 1))
        )
        opaque_above = any(
            alpha[neighbor_y * width + x] >= TRANSPARENT_ALPHA
            for neighbor_y in range(max(0, y - BRIDGE_RADIUS), y)
        )
        opaque_below = any(
            alpha[neighbor_y * width + x] >= TRANSPARENT_ALPHA
            for neighbor_y in range(y + 1, min(height, y + BRIDGE_RADIUS + 1))
        )
        bridged_gap = (opaque_left and opaque_right) or (opaque_above and opaque_below)

        if bridged_gap:
            fill[index] = 1

    colors = nearest_colors(rgb, alpha, fill, width, height)
    for index, color in colors.items():
        rgb[index] = color
        alpha[index] = 255

    destination.parent.mkdir(parents=True, exist_ok=True)
    output = Image.new("RGB", rgb_image.size)
    output.putdata(rgb)
    output.putalpha(Image.frombytes("L", rgb_image.size, bytes(alpha)))
    output.save(destination)
    return len(colors)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("rgb_frames", type=Path)
    parser.add_argument("alpha_frames", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()

    rgb_frames = sorted(args.rgb_frames.glob("frame-*.png"))
    alpha_frames = sorted(args.alpha_frames.glob("frame-*.png"))
    if not rgb_frames or [path.name for path in rgb_frames] != [path.name for path in alpha_frames]:
        raise SystemExit("RGB and alpha frame sequences must be non-empty and match")

    changed = sum(
        fill_frame(rgb, alpha, args.destination / rgb.name)
        for rgb, alpha in zip(rgb_frames, alpha_frames, strict=True)
    )
    print(
        f"Filled {changed} internal alpha pixels with neighboring Cat colors "
        f"across {len(rgb_frames)} frames"
    )


if __name__ == "__main__":
    main()
