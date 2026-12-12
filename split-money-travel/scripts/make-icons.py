#!/usr/bin/env python3
"""Minimal PNG icons: dark squircle, white card, green bar."""
from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "icons"
BG = (24, 24, 27, 255)
CARD = (250, 250, 250, 255)
GREEN = (34, 197, 94, 255)
INK = (24, 24, 27, 255)
MUTED = (113, 113, 122, 255)


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, width: int, height: int, pixels: bytearray) -> None:
    raw = b""
    stride = width * 4
    for y in range(height):
        raw += b"\x00" + bytes(pixels[y * stride : (y + 1) * stride])
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    path.write_bytes(png)


def blend(dst, i, color):
    dst[i : i + 4] = bytes(color)


def fill_rect(px, w, x0, y0, x1, y1, color):
    for y in range(max(0, y0), min(w, y1)):
        for x in range(max(0, x0), min(w, x1)):
            blend(px, (y * w + x) * 4, color)


def fill_round_rect(px, w, x0, y0, x1, y1, r, color):
    r = max(1, r)
    for y in range(max(0, y0), min(w, y1)):
        for x in range(max(0, x0), min(w, x1)):
            dx = 0
            dy = 0
            if x < x0 + r and y < y0 + r:
                dx, dy = x - (x0 + r), y - (y0 + r)
            elif x >= x1 - r and y < y0 + r:
                dx, dy = x - (x1 - r - 1), y - (y0 + r)
            elif x < x0 + r and y >= y1 - r:
                dx, dy = x - (x0 + r), y - (y1 - r - 1)
            elif x >= x1 - r and y >= y1 - r:
                dx, dy = x - (x1 - r - 1), y - (y1 - r - 1)
            if dx or dy:
                if dx * dx + dy * dy > r * r:
                    continue
            blend(px, (y * w + x) * 4, color)


def fill_circle(px, w, cx, cy, r, color):
    rr = r * r
    for y in range(max(0, cy - r), min(w, cy + r + 1)):
        for x in range(max(0, cx - r), min(w, cx + r + 1)):
            if (x - cx) ** 2 + (y - cy) ** 2 <= rr:
                blend(px, (y * w + x) * 4, color)


def make(size: int) -> bytearray:
    px = bytearray(size * size * 4)
    fill_round_rect(px, size, 0, 0, size, size, size // 5, BG)
    pad = size // 6
    card_x0, card_y0 = pad, pad + size // 18
    card_x1, card_y1 = size - pad, size - pad
    fill_round_rect(px, size, card_x0, card_y0, card_x1, card_y1, size // 10, CARD)
    bar_h = max(6, size // 14)
    fill_rect(px, size, card_x0, card_y1 - bar_h, card_x0 + int((card_x1 - card_x0) * 0.62), card_y1, GREEN)
    r = size // 14
    cy = card_y0 + (card_y1 - card_y0) // 2 - bar_h // 2
    gap = size // 9
    fill_circle(px, size, size // 2 - gap, cy, r, INK)
    fill_circle(px, size, size // 2 + gap, cy, r, MUTED)
    return px


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    for name, size in (("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180)):
        write_png(ROOT / name, size, size, make(size))
        print("wrote", ROOT / name)


if __name__ == "__main__":
    main()
