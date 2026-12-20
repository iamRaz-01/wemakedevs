"""Clean solid cream backgrounds from /web/public/art/*.png using numpy + Python stdlib PNG.

Note: Uses numpy (and Pillow if available; falls back to pure-stdlib PNG codec when Pillow is absent
so zero network downloads are needed).
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
import shutil
import struct
import zlib
import numpy as np

ART_DIR = Path(__file__).resolve().parents[1] / "web" / "public" / "art"
ORIGINALS_DIR = ART_DIR / "originals"

DIST_THRESHOLD = 18.0
HALO_DIST_MAX = 58.0
PADDING_PX = 8
MAX_WIDTH = 1200
TARGET_MAX_BYTES = 300 * 1024


def _decode_png_rgba(path: Path) -> np.ndarray:
    """Decode an 8-bit RGB or RGBA non-interlaced PNG into an (H, W, 4) uint8 numpy array."""
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path} is not a valid PNG file.")

    pos = 8
    idat = bytearray()
    w = h = color_type = 0
    while pos < len(data):
        ln, ctype = struct.unpack(">I4s", data[pos : pos + 8])
        chunk = data[pos + 8 : pos + 8 + ln]
        pos += 12 + ln
        if ctype == b"IHDR":
            w, h, bd, color_type, comp, filt, inter = struct.unpack(">IIBBBBB", chunk)
            if bd != 8 or color_type not in (2, 6) or inter != 0:
                raise ValueError(f"Unsupported PNG format in {path}: bd={bd}, ct={color_type}, inter={inter}")
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break

    bpp = 4 if color_type == 6 else 3
    raw = zlib.decompress(bytes(idat))
    row_len = w * bpp
    stride = row_len + 1

    out = bytearray(h * row_len)
    prev_row = bytearray(row_len)

    for y in range(h):
        in_off = y * stride
        ftype = raw[in_off]
        src = raw[in_off + 1 : in_off + 1 + row_len]
        cur = bytearray(row_len)

        if ftype == 0:
            cur[:] = src
        elif ftype == 1:
            for i in range(bpp):
                cur[i] = src[i]
            for i in range(bpp, row_len):
                cur[i] = (src[i] + cur[i - bpp]) & 0xFF
        elif ftype == 2:
            for i in range(row_len):
                cur[i] = (src[i] + prev_row[i]) & 0xFF
        elif ftype == 3:
            for i in range(bpp):
                cur[i] = (src[i] + (prev_row[i] >> 1)) & 0xFF
            for i in range(bpp, row_len):
                cur[i] = (src[i] + ((cur[i - bpp] + prev_row[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(bpp):
                cur[i] = (src[i] + prev_row[i]) & 0xFF
            for i in range(bpp, row_len):
                a = cur[i - bpp]
                b = prev_row[i]
                c = prev_row[i - bpp]
                p = a + b - c
                pa = abs(p - a)
                pb = abs(p - b)
                pc = abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                cur[i] = (src[i] + pr) & 0xFF
        else:
            raise ValueError(f"Unknown PNG filter type {ftype}")

        out[y * row_len : (y + 1) * row_len] = cur
        prev_row = cur

    arr = np.frombuffer(bytes(out), dtype=np.uint8).reshape((h, w, bpp))
    if bpp == 3:
        alpha = np.full((h, w, 1), 255, dtype=np.uint8)
        arr = np.concatenate([arr, alpha], axis=2)
    return arr.copy()


def _png_chunk(ctype: bytes, payload: bytes) -> bytes:
    crc = zlib.crc32(ctype + payload) & 0xFFFFFFFF
    return struct.pack(">I", len(payload)) + ctype + payload + struct.pack(">I", crc)


def _encode_png_rgba(img: np.ndarray) -> bytes:
    """Encode (H, W, 4) uint8 RGBA image using adaptive Sub/Up scanline filters."""
    h, w, _ = img.shape
    raw_rows = bytearray()
    zero_row = np.zeros((w, 4), dtype=np.int16)

    for y in range(h):
        cur = img[y].astype(np.int16)
        prev = img[y - 1].astype(np.int16) if y > 0 else zero_row

        # Filter 1 (Sub) vs Filter 2 (Up): pick smaller sum of absolute deltas
        sub = cur.copy()
        sub[1:] = (cur[1:] - cur[:-1]) & 0xFF
        up = (cur - prev) & 0xFF

        # Fast byte-level entropy proxy (center around 128 signed)
        s_sub = int(np.minimum(sub, 256 - sub).sum())
        s_up = int(np.minimum(up, 256 - up).sum())
        if s_up <= s_sub:
            raw_rows.append(2)
            raw_rows.extend(up.astype(np.uint8).tobytes())
        else:
            raw_rows.append(1)
            raw_rows.extend(sub.astype(np.uint8).tobytes())

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), level=9)
    return b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", ihdr) + _png_chunk(b"IDAT", idat) + _png_chunk(b"IEND", b"")


def _quantize_rgba_to_png8(img: np.ndarray, max_colors: int = 255) -> bytes:
    """Quantize RGBA image to <=256 RGBA palette entries (PLTE + tRNS) for compact <300KB PNG."""
    h, w, _ = img.shape
    flat = img.reshape(-1, 4)
    opaque_mask = flat[:, 3] > 0
    fg = flat[opaque_mask]

    if len(fg) == 0:
        plte = b"\x00\x00\x00"
        trns = b"\x00"
        idx_map = np.zeros((h, w), dtype=np.uint8)
    else:
        buckets = (
            ((fg[:, 0].astype(np.uint32) >> 3) << 15)
            | ((fg[:, 1].astype(np.uint32) >> 3) << 10)
            | ((fg[:, 2].astype(np.uint32) >> 3) << 5)
            | (fg[:, 3].astype(np.uint32) >> 3)
        )
        uniq, counts = np.unique(buckets, return_counts=True)
        order = np.argsort(-counts)
        top_n = min(max_colors, len(uniq))
        chosen = uniq[order[:top_n]]
        centroids = np.stack(
            [
                (((chosen >> 15) & 31) << 3) + 4,
                (((chosen >> 10) & 31) << 3) + 4,
                (((chosen >> 5) & 31) << 3) + 4,
                ((chosen & 31) << 3) + 4,
            ],
            axis=1,
        ).astype(np.float32)

        step = max(1, len(fg) // 40000)
        sample = fg[::step].astype(np.float32)
        for _ in range(4):
            dists = ((sample[:, None, :] - centroids[None, :, :]) ** 2).sum(axis=2)
            labels = np.argmin(dists, axis=1)
            for k in range(top_n):
                pts = sample[labels == k]
                if len(pts) > 0:
                    centroids[k] = pts.mean(axis=0)

        centroids_u8 = np.clip(np.round(centroids), 0, 255).astype(np.uint8)
        fg_idx = np.empty(len(fg), dtype=np.uint8)
        chunk_sz = 50000
        cent_f = centroids_u8.astype(np.float32)
        for i in range(0, len(fg), chunk_sz):
            sub = fg[i : i + chunk_sz].astype(np.float32)
            d = ((sub[:, None, :] - cent_f[None, :, :]) ** 2).sum(axis=2)
            fg_idx[i : i + chunk_sz] = np.argmin(d, axis=1).astype(np.uint8) + 1

        idx_flat = np.zeros(len(flat), dtype=np.uint8)
        idx_flat[opaque_mask] = fg_idx
        idx_map = idx_flat.reshape((h, w))

        palette_rgb = np.vstack([np.array([[0, 0, 0]], dtype=np.uint8), centroids_u8[:, :3]])
        palette_a = np.concatenate([np.array([0], dtype=np.uint8), centroids_u8[:, 3]])
        plte = palette_rgb.tobytes()
        trns = palette_a.tobytes()

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 3, 0, 0, 0)
    # Try Filter 0 (None) and Filter 2 (Up) and keep whichever compresses smaller
    candidates: list[bytes] = []
    for ftype in (0, 2):
        raw_rows = bytearray()
        if ftype == 0:
            for y in range(h):
                raw_rows.append(0)
                raw_rows.extend(idx_map[y].tobytes())
        else:
            zero_r = np.zeros(w, dtype=np.int16)
            for y in range(h):
                cur = idx_map[y].astype(np.int16)
                prev = idx_map[y - 1].astype(np.int16) if y > 0 else zero_r
                raw_rows.append(2)
                raw_rows.extend(((cur - prev) & 0xFF).astype(np.uint8).tobytes())
        idat = zlib.compress(bytes(raw_rows), level=9)
        candidates.append(
            b"\x89PNG\r\n\x1a\n"
            + _png_chunk(b"IHDR", ihdr)
            + _png_chunk(b"PLTE", plte)
            + _png_chunk(b"tRNS", trns)
            + _png_chunk(b"IDAT", idat)
            + _png_chunk(b"IEND", b"")
        )
    return min(candidates, key=len)


def _flood_fill_edges(eligible: np.ndarray) -> np.ndarray:
    """Fast scanline 4-connected flood fill seeded from every eligible border pixel."""
    h, w = eligible.shape
    visited = np.zeros((h, w), dtype=bool)
    seeds: list[tuple[int, int]] = []

    for x in range(w):
        if eligible[0, x]:
            seeds.append((0, x))
        if eligible[h - 1, x]:
            seeds.append((h - 1, x))
    for y in range(1, h - 1):
        if eligible[y, 0]:
            seeds.append((y, 0))
        if eligible[y, w - 1]:
            seeds.append((y, w - 1))

    q: deque[tuple[int, int]] = deque(seeds)
    for sy, sx in seeds:
        if visited[sy, sx]:
            continue
        q.append((sy, sx))
        while q:
            y, x = q.popleft()
            if visited[y, x] or not eligible[y, x]:
                continue
            # Expand full contiguous horizontal run on row y
            lx = x
            while lx > 0 and eligible[y, lx - 1] and not visited[y, lx - 1]:
                lx -= 1
            rx = x
            while rx + 1 < w and eligible[y, rx + 1] and not visited[y, rx + 1]:
                rx += 1
            visited[y, lx : rx + 1] = True

            if y > 0:
                above_row = eligible[y - 1, lx : rx + 1] & (~visited[y - 1, lx : rx + 1])
                in_span = False
                for dx, ok in enumerate(above_row):
                    if ok and not in_span:
                        q.append((y - 1, lx + dx))
                        in_span = True
                    elif not ok:
                        in_span = False
            if y + 1 < h:
                below_row = eligible[y + 1, lx : rx + 1] & (~visited[y + 1, lx : rx + 1])
                in_span = False
                for dx, ok in enumerate(below_row):
                    if ok and not in_span:
                        q.append((y + 1, lx + dx))
                        in_span = True
                    elif not ok:
                        in_span = False
    return visited


def _dilate8(mask: np.ndarray) -> np.ndarray:
    """8-connected 1-pixel morphological dilation in numpy."""
    h, w = mask.shape
    padded = np.pad(mask, 1, mode="constant", constant_values=False)
    out = np.zeros((h, w), dtype=bool)
    for dy in range(3):
        for dx in range(3):
            out |= padded[dy : dy + h, dx : dx + w]
    return out


def _box_blur_3x3(arr: np.ndarray) -> np.ndarray:
    """3x3 box average for 2D float32 array with zero border padding."""
    h, w = arr.shape
    padded = np.pad(arr, 1, mode="edge")
    acc = np.zeros((h, w), dtype=np.float32)
    for dy in range(3):
        for dx in range(3):
            acc += padded[dy : dy + h, dx : dx + w]
    return acc / 9.0


def _remove_bg_and_soften(img: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Sample corner cream, flood-fill outside bg, remove cream halo, and feather edge by 1px."""
    h, w, _ = img.shape
    rgb = img[:, :, :3].astype(np.float32)
    orig_alpha = img[:, :, 3].astype(np.float32) / 255.0

    corners = np.array(
        [
            img[0, 0, :3],
            img[0, w - 1, :3],
            img[h - 1, 0, :3],
            img[h - 1, w - 1, :3],
        ],
        dtype=np.float32,
    )
    bg_rgb = np.median(corners, axis=0)
    dist = np.linalg.norm(rgb - bg_rgb[None, None, :], axis=2)

    eligible = (dist <= DIST_THRESHOLD) | (orig_alpha <= 0.04)
    outside_bg = _flood_fill_edges(eligible)

    alpha = np.where(outside_bg, 0.0, orig_alpha).astype(np.float32)
    fg = alpha > 0.0

    # Identify 1px outer silhouette ring (ring1) & 2nd ring (ring2) adjacent to outside_bg
    outside_dilated_1 = _dilate8(outside_bg)
    ring1 = fg & outside_dilated_1
    outside_dilated_2 = _dilate8(outside_bg | ring1)
    ring2 = fg & outside_dilated_2 & (~ring1)
    rim = ring1 | ring2

    # Remove light halo pixels that blend between cream background and outline colors
    halo_mask = rim & (dist < HALO_DIST_MAX)
    # Estimate foreground coverage t along cream-blended boundary
    cov = np.clip((dist - DIST_THRESHOLD) / (HALO_DIST_MAX - DIST_THRESHOLD), 0.0, 1.0)
    alpha = np.where(halo_mask, alpha * cov, alpha)

    # Decontaminate RGB on remaining partial-alpha / rim pixels so no pale cream fringe sits on plum
    decontam_mask = (ring1 | halo_mask) & (alpha > 0.02)
    # Build blurred interior foreground color (using solid pixels deeper than ring1) for clean spill
    solid_fg = fg & (~ring1) & (~halo_mask)
    solid_w = np.where(solid_fg, 1.0, 0.0).astype(np.float32)
    w_blur = np.maximum(_box_blur_3x3(_box_blur_3x3(solid_w)), 1e-4)
    clean_rgb = np.empty_like(rgb)
    for c in range(3):
        ch_sum = _box_blur_3x3(_box_blur_3x3(rgb[:, :, c] * solid_w))
        clean_rgb[:, :, c] = ch_sum / w_blur

    # Un-premultiply matte against bg_rgb, blending toward nearby interior color when coverage is low
    safe_cov = np.maximum(cov, 0.25)
    unmatted = np.clip(
        (rgb - (1.0 - safe_cov[:, :, None]) * bg_rgb[None, None, :]) / safe_cov[:, :, None],
        0.0,
        255.0,
    )
    mix_to_clean = np.where(halo_mask & (cov < 0.7), 0.65, 0.25).astype(np.float32)
    fixed_rgb = np.where(
        decontam_mask[:, :, None],
        unmatted * (1.0 - mix_to_clean[:, :, None]) + clean_rgb * mix_to_clean[:, :, None],
        rgb,
    )

    # Soften alpha edge by 1 pixel along ring1 without blurring solid interior
    feathered = 0.45 * alpha + 0.55 * _box_blur_3x3(alpha)
    alpha = np.where(ring1, np.minimum(alpha, feathered), alpha)
    alpha = np.where(alpha < (6.0 / 255.0), 0.0, alpha)

    alpha_u8 = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)
    rgb_u8 = np.where(alpha_u8[:, :, None] > 0, np.clip(np.round(fixed_rgb), 0, 255).astype(np.uint8), 0)
    return np.dstack([rgb_u8, alpha_u8]), bg_rgb


def _crop_and_pad(img: np.ndarray, pad: int = PADDING_PX) -> np.ndarray:
    alpha = img[:, :, 3]
    ys, xs = np.where(alpha > 0)
    if len(ys) == 0:
        return img
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    cropped = img[y0:y1, x0:x1]
    ch, cw, _ = cropped.shape
    out = np.zeros((ch + 2 * pad, cw + 2 * pad, 4), dtype=np.uint8)
    out[pad : pad + ch, pad : pad + cw] = cropped
    return out


def _resize_premul_bilinear(img: np.ndarray, max_width: int = MAX_WIDTH) -> np.ndarray:
    """Downscale width > max_width using premultiplied-alpha separable bilinear resampling."""
    h, w, _ = img.shape
    if w <= max_width:
        return img
    new_w = max_width
    new_h = max(1, int(round(h * (new_w / w))))

    # Premultiply RGB by alpha before resampling to avoid edge halos
    a = img[:, :, 3:4].astype(np.float32) / 255.0
    pm = np.concatenate([img[:, :, :3].astype(np.float32) * a, a], axis=2)

    # Smooth slightly before >1.5x downsampling with 3x3 box pass to prevent aliasing
    if w / new_w >= 1.4:
        for ch in range(4):
            pm[:, :, ch] = _box_blur_3x3(pm[:, :, ch])

    ys = np.linspace(0, h - 1, new_h, dtype=np.float32)
    xs = np.linspace(0, w - 1, new_w, dtype=np.float32)
    y0 = np.floor(ys).astype(np.int32)
    x0 = np.floor(xs).astype(np.int32)
    y1 = np.minimum(y0 + 1, h - 1)
    x1 = np.minimum(x0 + 1, w - 1)
    wy = (ys - y0)[:, None, None]
    wx = (xs - x0)[None, :, None]

    # Row interpolation then column interpolation
    row_interp = pm[:, x0, :] * (1.0 - wx) + pm[:, x1, :] * wx
    res = row_interp[y0, :, :] * (1.0 - wy) + row_interp[y1, :, :] * wy

    out_a = np.clip(res[:, :, 3:4], 0.0, 1.0)
    safe_a = np.maximum(out_a, 1e-4)
    out_rgb = np.where(out_a > (2.0 / 255.0), np.clip(res[:, :, :3] / safe_a, 0.0, 255.0), 0.0)
    out_a_u8 = np.clip(np.round(out_a * 255.0), 0, 255).astype(np.uint8)
    out_rgb_u8 = np.where(out_a_u8 > 0, np.clip(np.round(out_rgb), 0, 255).astype(np.uint8), 0)
    return np.concatenate([out_rgb_u8, out_a_u8], axis=2)


def _has_cream_on_border(img: np.ndarray, bg_rgb: np.ndarray) -> bool:
    h, w, _ = img.shape
    border_pixels = np.concatenate(
        [img[0, :, :], img[h - 1, :, :], img[:, 0, :], img[:, w - 1, :]],
        axis=0,
    )
    visible = border_pixels[border_pixels[:, 3] > 0]
    if len(visible) == 0:
        return False
    dists = np.linalg.norm(visible[:, :3].astype(np.float32) - bg_rgb[None, :], axis=1)
    return bool((dists <= 28.0).any())


def main() -> None:
    ORIGINALS_DIR.mkdir(parents=True, exist_ok=True)
    for src in sorted(p for p in ART_DIR.iterdir() if p.is_file() and p.suffix.lower() == ".png"):
        backup = ORIGINALS_DIR / src.name
        if not backup.exists():
            shutil.copy2(src, backup)

    png_files = sorted(p for p in ORIGINALS_DIR.iterdir() if p.is_file() and p.suffix.lower() == ".png")
    if not png_files:
        print("No PNG files found in", ORIGINALS_DIR)
        return

    print(f"{'OLD NAME':<14} {'NEW NAME':<14} {'DIMENSIONS':<12} {'SIZE':>10} {'MODE':<10} {'CREAM ON BORDER'}")
    print("-" * 78)

    for backup in png_files:
        raw_img = _decode_png_rgba(backup)
        cleaned, bg_rgb = _remove_bg_and_soften(raw_img)
        cropped = _crop_and_pad(cleaned, pad=PADDING_PX)
        resized = _resize_premul_bilinear(cropped, max_width=MAX_WIDTH)

        out_name = backup.name.lower().replace(" ", "-")
        out_path = ART_DIR / out_name

        png_bytes = _encode_png_rgba(resized)
        mode = "RGBA32"
        if len(png_bytes) > TARGET_MAX_BYTES:
            for pal_n in (255, 128, 80, 48, 32):
                q_bytes = _quantize_rgba_to_png8(resized, max_colors=pal_n)
                if len(q_bytes) < len(png_bytes):
                    png_bytes = q_bytes
                    mode = f"PNG8({pal_n})"
                if len(png_bytes) <= TARGET_MAX_BYTES:
                    break

        out_path.write_bytes(png_bytes)
        border_cream = _has_cream_on_border(resized, bg_rgb)
        h, w, _ = resized.shape
        kb = len(png_bytes) / 1024.0
        print(
            f"{backup.name:<14} {out_name:<14} {f'{w}x{h}':<12} {f'{kb:.1f} KB':>10} {mode:<10} {'YES' if border_cream else 'No'}"
        )


if __name__ == "__main__":
    main()
