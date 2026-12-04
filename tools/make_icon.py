"""Writes app/icon.png: a small layered-mountain icon. Pure Python, no dependencies."""
import math, random, struct, sys, zlib

W, H = 512, 512
random.seed(7)

def ridge(base, amp, rough):
    n = 64
    ys = [0.0] * (n + 1)
    ys[0], ys[n] = base - random.random() * amp * .5, base - random.random() * amp * .5
    step, scale = n, amp
    while step > 1:
        half = step // 2
        for i in range(half, n, step):
            ys[i] = (ys[i - half] + ys[i + half]) / 2 + (random.random() - .5) * scale
        scale *= rough
        step = half
    return lambda x: ys[min(n - 1, int(x / W * n))] * (1 - (x / W * n % 1)) + ys[min(n, int(x / W * n) + 1)] * (x / W * n % 1)

def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

layers = [
    (ridge(250, 190, .55), (44, 59, 85)),
    (ridge(320, 140, .52), (30, 43, 64)),
    (ridge(390, 100, .5), (20, 30, 45)),
    (ridge(450, 60, .48), (10, 15, 23)),
]
rows = []
for y in range(H):
    row = bytearray([0])
    for x in range(W):
        t = y / H
        c = mix((6, 10, 18), (40, 52, 78), min(1, t * 1.3))
        g = math.exp(-(((x - 300) / 260) ** 2 + ((y - 300) / 140) ** 2))
        c = mix(c, (240, 164, 108), .28 * g)
        if (x - 360) ** 2 + (y - 110) ** 2 < 30 ** 2 and (x - 372) ** 2 + (y - 102) ** 2 > 27 ** 2:
            c = (233, 238, 248)
        for f, col in layers:
            if y >= f(x):
                c = col
        row += bytes(c)
    rows.append(bytes(row))

def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0)) + \
      chunk(b'IDAT', zlib.compress(b''.join(rows), 9)) + chunk(b'IEND', b'')
open(sys.argv[1] if len(sys.argv) > 1 else 'app/icon.png', 'wb').write(png)
