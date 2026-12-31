# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely>=2.2", "pyproj>=3.7", "numpy>=2"]
# ///
"""
Pack the borders of all socknar and provinces and embed them in public/socken-provins.html.

Usage:
    uv run scripts/embed_socken_geodata.py ~/Code/docx-reformat/geodata

The folder must contain the original files "socken.geojson" and "provins.geojson", which are
downloaded by add_socken_provins.py in the docx-reformat repo. This only has to be run again if
the source files or the packing below change. It replaces the content of <script id="geodata">.

Format (JSON, compressed with gzip, written as base64), one entry per layer:
    names: list of names
    arcs:  list of [left, right, x0, y0, dx1, dy1, dx2, dy2, ...]
Each arc is a border line with the same name on its whole left side and on its whole right side.
left and right are indices in names, or -1 where there is no polygon (e.g. the sea or abroad).
Coordinates are SWEREF 99 TM (x = easting, y = northing) in whole metres.
"""

import base64
import gzip
import json
import re
import sys
from pathlib import Path

import numpy as np
import shapely
from pyproj import Transformer

HTML = Path(__file__).parent.parent / "public" / "socken-provins.html"
# Layer -> (property with the name, simplification tolerance in metres). The province file is
# already simplified by 5 m by its author.
LAYERS = {"Socken": ("sockenstadnamn", 5), "Provins": ("landskap", 0)}

to_sweref = Transformer.from_crs(4326, 3006, always_xy=True)
packed = {}

for layer, (name_property, tolerance) in LAYERS.items():
    features = json.loads((Path(sys.argv[1]) / f"{layer.lower()}.geojson").read_bytes())["features"]
    names = sorted({f["properties"][name_property] for f in features})
    polygons = np.array([shapely.geometry.shape(f["geometry"]) for f in features])
    polygons = shapely.transform(polygons, lambda c: np.column_stack(to_sweref.transform(c[:, 0], c[:, 1])))
    # Neighbours must share the exact same border line. In the province file they overlap or leave
    # gaps that are some metres wide, because each province was simplified on its own.
    polygons = shapely.coverage_clean(polygons, gap_width=20)
    polygons = shapely.coverage_simplify(polygons, tolerance)

    # Exterior rings counterclockwise and holes clockwise: the polygon is to the left of every edge
    name_left_of = {}
    for feature, polygon in zip(features, polygons):
        name = names.index(feature["properties"][name_property])
        for part in shapely.get_parts(polygon):
            part = shapely.orient_polygons(part)
            for ring in shapely.get_rings(part):
                points = [tuple(p) for p in np.rint(shapely.get_coordinates(ring)).astype(int).tolist()]
                for a, b in zip(points, points[1:]):
                    if a != b:
                        name_left_of[a, b] = name

    # One direction per border edge. Borders between two areas with the same name are not needed.
    edges, neighbours = {}, {}
    for (a, b), left in name_left_of.items():
        right = name_left_of.get((b, a), -1)
        if left != right and (b, a) not in edges:
            edges[a, b] = left, right
            neighbours.setdefault(a, []).append(b)
            neighbours.setdefault(b, []).append(a)

    # Join the edges to long lines, which end where more than two edges meet or the names change
    def sides(a, b):
        return edges[a, b] if (a, b) in edges else edges[b, a][::-1] if (b, a) in edges else None

    arcs = []
    while edges:
        (a, b), (left, right) = next(iter(edges.items()))
        line = [a, b]
        del edges[a, b]
        for _ in range(2):  # Extend the end of the line, then turn it around and extend the other end
            while len(neighbours[line[-1]]) == 2:
                following = next((p for p in neighbours[line[-1]] if sides(line[-1], p) == (left, right)), None)
                if following is None:
                    break
                edges.pop((line[-1], following), None) or edges.pop((following, line[-1]))
                line.append(following)
            line.reverse()
            left, right = right, left
        steps = np.diff(np.array([(0, 0), *line]), axis=0)
        arcs.append([left, right, *steps.ravel().tolist()])

    packed[layer] = {"names": names, "arcs": arcs}
    print(f"{layer}: {len(names)} names, {len(arcs)} arcs, {sum(len(a) // 2 - 1 for a in arcs)} points")

data = json.dumps(packed, ensure_ascii=False, separators=(",", ":")).encode()
encoded = base64.b64encode(gzip.compress(data, 9, mtime=0)).decode()
html, count = re.subn(
    r'(<script id="geodata" type="text/plain">)[^<]*', lambda m: m[1] + encoded, HTML.read_text("utf-8")
)
assert count == 1, "The geodata tag was not found in the HTML file"
HTML.write_text(html, "utf-8")
print(f"Embedded {len(encoded) / 1e6:.2f} MB in {HTML}")
