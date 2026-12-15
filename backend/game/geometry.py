def intersects(wall, x, y, dx, dy):
    sx, sy = wall["x2"] - wall["x1"], wall["y2"] - wall["y1"]
    ox, oy = wall["x1"] - x, wall["y1"] - y
    det = sx * dy - dx * sy
    return (
        abs(det) > 1e-9
        and 0 < (sx * oy - ox * sy) / det <= 1
        and 0 <= (dx * oy - dy * ox) / det <= 1
    )
