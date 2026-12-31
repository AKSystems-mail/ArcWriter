#!/usr/bin/env python3
"""Square share card for ArcWriter: dark cinematic canvas, QR to the live studio.

Run: /usr/bin/python3 make_card.py -> out/card-arcwriter.png
"""
import os

import qrcode
from PIL import Image, ImageDraw, ImageEnhance, ImageFont
from qrcode.image.styledpil import StyledPilImage
from qrcode.image.styles.colormasks import SolidFillColorMask
from qrcode.image.styles.moduledrawers.pil import RoundedModuleDrawer

OUT = os.path.join(os.path.dirname(__file__), "out")
LOGO = os.path.join(os.path.dirname(__file__), "../../frontend/public/ArcWriter_logo_filled.png")
SANS = "/usr/share/fonts/google-noto-vf/NotoSans[wght].ttf"
ITALIC = "/usr/share/fonts/google-noto-vf/NotoSans-Italic[wght].ttf"
MONO = "/usr/share/fonts/google-noto-vf/NotoSansMono[wght].ttf"

BG = (8, 8, 8)
TEAL = (13, 168, 158)     # landing headline #0DA89E
WHITE = (244, 244, 242)
GREY = (142, 142, 142)
GOLD = (214, 139, 67)     # logo warm accent
BLACK = (8, 8, 8)

URL = "https://arcwriter.us/demo"


def f(path, size, wght=700):
    font = ImageFont.truetype(path, size)
    if wght:
        try:
            font.set_variation_by_axes([wght])
        except OSError:
            pass
    return font


def tracked(d, cx, y, text, font, fill, spacing):
    total = sum(d.textlength(c, font=font) for c in text) + spacing * (len(text) - 1)
    x = cx - total / 2
    for c in text:
        d.text((x, y), c, font=font, fill=fill, anchor="la")
        x += d.textlength(c, font=font) + spacing


def build(inverted=False):
    W = H = 1080
    os.makedirs(OUT, exist_ok=True)
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)

    # title
    d.text((W // 2, 56), "ArcWriter", font=f(ITALIC, 128, 500), fill=TEAL, anchor="ma")
    d.line((W // 2 - 220, 254, W // 2 + 220, 254), fill=GOLD, width=5)

    # QR: box_size 10 == native 410 px for 33 modules, so the card pastes it 1:1
    # (no resize = crisp module edges). Inverted = light modules on the card's own black.
    paper = BG if inverted else (255, 255, 255)
    ink = (255, 255, 255) if inverted else BLACK
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H, box_size=10, border=4)
    qr.add_data(URL)
    qr.make(fit=True)
    png = qr.make_image(image_factory=StyledPilImage, module_drawer=RoundedModuleDrawer(),
                        color_mask=SolidFillColorMask(back_color=paper, front_color=ink))
    png.save(os.path.join(OUT, "_card-qr.png"))
    src = png.convert("RGB")
    side = src.width

    box = 480
    bx, by = (W - box) // 2, 286
    d.rounded_rectangle((bx, by, bx + box, by + box), radius=36, fill=paper)
    im.paste(src, ((W - side) // 2, by + (box - side) // 2))

    # logo tile in the middle of the QR
    logo = Image.open(LOGO).convert("RGB")
    # ponytail: tile capped at 112 px — the mark is ink-dense and anything larger
    # eats past ECC H; grow it only if the QR version drops (shorter URL)
    tile = 112
    logo = logo.crop((158, 20, 639, 501)).resize((tile, tile), Image.Resampling.LANCZOS)
    logo = ImageEnhance.Brightness(logo).enhance(1.35)  # lift the silver film strip off black
    mask = Image.new("L", (tile, tile), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, tile - 1, tile - 1), radius=22, fill=255)
    pad = tile + 28
    pm = Image.new("L", (pad, pad), 0)
    ImageDraw.Draw(pm).rounded_rectangle((0, 0, pad - 1, pad - 1), radius=30, fill=255)
    im.paste(Image.new("RGB", (pad, pad), paper), ((W - pad) // 2, by + (box - pad) // 2), pm)
    im.paste(logo, ((W - tile) // 2, by + (box - tile) // 2), mask)

    # copy
    tracked(d, W // 2, 818, "STOP PITCHING A SCRIPT.", f(SANS, 32, 500), WHITE, 4)
    d.text((W // 2, 866), "Pitch a movie.", font=f(ITALIC, 66, 300), fill=TEAL, anchor="ma")
    tracked(d, W // 2, 976, "SCAN TO OPEN  ·  ARCWRITER.US/DEMO", f(MONO, 27, 600), (176, 176, 176), 1.0)

    path = os.path.join(OUT, "card-arcwriter-inverted.png" if inverted else "card-arcwriter.png")
    im.save(path)
    return path


if __name__ == "__main__":
    import sys
    inverted = "--inverted" in sys.argv
    p = build(inverted=inverted)
    print(p, Image.open(p).size)
