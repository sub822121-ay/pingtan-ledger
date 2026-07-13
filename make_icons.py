#!/usr/bin/env python3
"""產生 PWA 圖示：靛藍圓角底 + 白色長條圖圖案。"""
from PIL import Image, ImageDraw

INDIGO = (67, 56, 202, 255)      # #4338ca
BAR = (255, 255, 255, 255)
ACCENT = (165, 180, 252, 255)    # #a5b4fc


def draw_icon(size, maskable=False):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    radius = 0 if maskable else int(size * 0.22)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=INDIGO)

    # maskable 圖案需縮進安全區（約 80%）
    pad = size * (0.30 if maskable else 0.24)
    w = size - pad * 2
    base_y = size - pad
    bar_w = w * 0.22
    gap = (w - bar_w * 3) / 2

    heights = [0.45, 0.75, 1.0]
    colors = [ACCENT, BAR, ACCENT]
    for i, (h, c) in enumerate(zip(heights, colors)):
        x0 = pad + i * (bar_w + gap)
        y0 = base_y - w * h
        d.rounded_rectangle([x0, y0, x0 + bar_w, base_y], radius=bar_w * 0.3, fill=c)

    return img


draw_icon(192).save("icons/icon-192.png")
draw_icon(512).save("icons/icon-512.png")
draw_icon(512, maskable=True).save("icons/icon-maskable-512.png")
print("icons generated")
