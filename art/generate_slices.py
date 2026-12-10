"""Draw orthographic pixel views and carve playable sprite stacks."""
import argparse
import pathlib
import subprocess
import sys

from PIL import Image, ImageDraw


def sheet(name, width, length, height, rows, top_paint, edge_paint, target):
    """Use the same row spans in every elevation so the silhouettes agree."""
    top = Image.new("RGB", (width, length), "white")
    top_paint(ImageDraw.Draw(top), width, length)
    views = [top]
    for heading, span in (("side", length), ("front", width), ("back", width)):
        view = Image.new("RGB", (span, height), "white")
        draw = ImageDraw.Draw(view)
        for y in range(height):
            count, color = rows(heading, y, span)
            x = (span - count) // 2
            draw.line((x, y, x + count - 1, y), fill=color)
        edge_paint(heading, draw, span)
        views.append(view)

    plate = Image.new("RGB", (sum(v.width * 6 + 50 for v in views) + 50, height * 6 + 100), "white")
    x = 50
    for view in views:
        plate.paste(view.resize((view.width * 6, view.height * 6), Image.Resampling.NEAREST), (x, 50))
        x += view.width * 6 + 50
    output = target / (name + "-views.png")
    plate.save(output)
    return output


def tower_rows(heading, y, _span):
    if y < 6:
        width, colors = 4, ("#a9a28b", "#b5ad94", "#8b8b79")
    elif y < 17:
        widths = [9, 17, 24, 25, 25, 25, 24, 21, 17, 12, 7]
        width = widths[y - 6]
        colors = ("#343c41", "#484d49", "#3b4246") if 9 <= y <= 11 else ("#9c9780", "#b2a88d", "#777d72")
    else:
        width = 5 + int(max(0, y - 41) * .73)
        colors = ("#888879", "#a9a38d", "#6f7770")
    return width, colors[("side", "front", "back").index(heading)]


def tower_top(draw, width, length):
    draw.ellipse((0, 0, width - 1, length - 1), fill="#918b77")
    draw.ellipse((2, 2, width - 3, length - 3), fill="#aaa188")


def tower_details(heading, draw, width):
    x = width // 2
    draw.line((x - 1, 18, x - 1, 56), fill="#b7ac92")
    for offset in (-9, -5, -1, 3, 7):
        draw.line((x + offset, 10, x + offset + 1, 11), fill="#c8b388" if heading != "back" else "#898571")
    draw.rectangle((x-2, 55, x+1, 59), fill="#464f4d")


def traveler_rows(heading, y, span):
    if y < 4:
        return ([6, 8, 8, 7][y], "#373028")
    if y < 7:
        return (7, "#a37d62" if heading != "back" else "#4e4032")
    if y < 10:
        return (span-2, "#d6c6a1")
    return (span, "#dfd2ab" if heading != "back" else "#b7a786")


def traveler_top(draw, width, length):
    draw.rounded_rectangle((0, 0, width-1, length-1), radius=2, fill="#d9c9a2")


def traveler_details(heading, draw, width):
    x = width // 2
    draw.line((x+1, 8, x+1, 17), fill="#b4a584")
    if heading == "side":
        draw.rectangle((2, 12, 5, 16), fill="#a95842")
        draw.line((3, 12, 4, 12), fill="#c17b5d")
    if heading == "front":
        draw.point((x+1, 5), fill="#332d28")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("skill", type=pathlib.Path)
    parser.add_argument("inspection", type=pathlib.Path)
    args = parser.parse_args()
    args.inspection.mkdir(parents=True, exist_ok=True)
    root = pathlib.Path(__file__).resolve().parent.parent
    assets = root / "dist" / "assets"
    assets.mkdir(parents=True, exist_ok=True)
    source = [
        ("cn-tower", 25, 25, 60, tower_rows, tower_top, tower_details, ["--round"]),
        ("traveler", 10, 8, 18, traveler_rows, traveler_top, traveler_details, []),
    ]
    for name, width, length, depth, rows, top, details, extras in source:
        views = sheet(name, width, length, depth, rows, top, details, args.inspection)
        subprocess.run([
            sys.executable, str(args.skill / "scripts" / "views_to_slices.py"),
            str(views), str(assets / (name + ".png")), "--slices", str(depth),
            "--order", "reading", "--top-nose", "down", "--shade", "0",
            "--dark-thresh", "0", "--preview", str(args.inspection / (name + "-check.png")),
            *extras,
        ], check=True)
