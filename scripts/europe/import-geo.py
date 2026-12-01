#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["ijson==3.4.0.post0", "numpy==2.5.5", "shapely==2.1.2"]
# ///
"""Import pinned WGS84 sources into small, static European atlas layers."""

import argparse
import hashlib
import json
from pathlib import Path
from math import dist
from tempfile import TemporaryDirectory
from urllib.request import urlretrieve
from zipfile import ZipFile

import ijson
from shapely import box, make_valid, set_precision
from shapely.errors import GEOSException
from shapely.geometry import MultiLineString, MultiPolygon, Point, mapping, shape
from shapely.geometry.polygon import orient

OUTPUT = Path(__file__).resolve().parents[2] / "data/europe/geo"
NATURAL_EARTH = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/"
CLIOPATRIA = (
    "https://raw.githubusercontent.com/Seshat-Global-History-Databank/"
    "cliopatria/04b4e06bb4cce4f4834a057efbd23d4453619256/cliopatria.geojson.zip"
)
CLIOPATRIA_SHA256 = "20d8e38baf8ea958d149883bc9b8e10f72c703bfdc79cb655b4fe16534c2f003"
CLIOPATRIA_CREDIT = (
    "Bennett et al., Cliopatria v0.2.2, Seshat Global History Databank "
    "(Scientific Data 12, 247, 2025)"
)
LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/"
CLIP = box(-35, 21, 65, 75.5)
ROUND_TO = 4

# This 1989 record includes an Allied administration sector in Berlin.
# It belongs to neither French national territory nor a national German polygon.
BERLIN_FRENCH_SECTOR = Point(13.33, 52.57)
PALETTE = (
    "#e4a44f", "#7bb7a5", "#d88c88", "#9aaee0", "#bb9aca", "#9eb66f",
    "#f2cf76", "#74acd0", "#dfaa82", "#a993d2", "#d6a2bd", "#b3cda1",
)
NATURAL_LAYERS = {
    "land": (
        "land", "e874b27a51d146452be360cafb3cc50c86001074a67d534113e6534682f9826b",
        "Polygon", 0.016,
    ),
    "borders": (
        "admin_0_boundary_lines_land",
        "2faac4f6b34386f3d21b6e018cf151f241f00e5c936d44dd17d7d9bfb147fa48",
        "LineString", 0.013,
    ),
    "rivers": (
        "rivers_lake_centerlines", "f286e0ce978fde999ca2d7a78c764be08542e19b63cded52b05c12d5173ccc51",
        "LineString", 0.016,
    ),
    "lakes": (
        "lakes", "d350b75978b26fe839b797c2c529b2fb8f47fb3983c03f4964e36d5df9378a52",
        "Polygon", 0.016,
    ),
    "relief": (
        "geography_regions_polys", "33396643d8f0eed408e80bf5ca43dcdb7993f790fdc4eadae311660f8b91fe76",
        "Polygon", 0.024,
    ),
}
MOUNTAINS = {
    "ALPS": "阿爾卑斯山脈",
    "URAL MOUNTAINS": "烏拉山脈",
    "CAUCASUS MTS.": "高加索山脈",
    "CARPATHIAN MOUNTAINS": "喀爾巴阡山脈",
    "PYRENEES": "庇里牛斯山脈",
    "Lesser Caucasus": "小高加索山脈",
    "Balkan Mts.": "巴爾幹山脈",
    "Dinaric Alps": "迪納拉山脈",
    "APENNINES": "亞平寧山脈",
    "ATLAS MOUNTAINS": "阿特拉斯山脈",
    "SCANDINAVIAN MOUNTAINS": "斯堪地那維亞山脈",
}


def source_file(cache, url, expected):
    path = cache / url.rsplit("/", 1)[1]
    if not path.exists():
        temp_path = path.with_suffix(path.suffix + ".part")
        urlretrieve(url, temp_path)
        temp_path.replace(path)
    with path.open("rb") as source:
        actual = hashlib.file_digest(source, "sha256").hexdigest()
    if actual != expected:
        raise ValueError(f"{path.name} checksum differs from its pinned input: {actual}")
    return path


def expand_geometry(geometry, primary_type):
    if geometry.is_empty:
        return
    if geometry.geom_type == primary_type:
        yield geometry
    else:
        for part in getattr(geometry, "geoms", ()):
            yield from expand_geometry(part, primary_type)


def round_coordinates(coordinates):
    if isinstance(coordinates[0], (float, int)):
        return [round(component, ROUND_TO) for component in coordinates]
    return [round_coordinates(component) for component in coordinates]


def geometry_in_view(geometry, primary_type, tolerance):
    source = shape(geometry)
    if source.is_empty:
        return None
    xmin, ymin, xmax, ymax = source.bounds
    west, south, east, north = CLIP.bounds
    if xmax < west or ymax < south or xmin > east or ymin > north:
        return None
    valid = source if source.is_valid else make_valid(source)
    clipped = valid.intersection(CLIP).simplify(tolerance, preserve_topology=True)
    parts = list(expand_geometry(clipped, primary_type))
    if not parts:
        return None
    multi = MultiPolygon(parts) if primary_type == "Polygon" else MultiLineString(parts)
    try:
        rounded = set_precision(multi, 10 ** -ROUND_TO)
    except GEOSException:
        rounded = set_precision(make_valid(multi), 10 ** -ROUND_TO)
    parts = list(expand_geometry(rounded, primary_type))
    if not parts:
        return None
    if primary_type == "Polygon":
        parts = [orient(part, sign=1.0) for part in parts]
        final = parts[0] if len(parts) == 1 else MultiPolygon(parts)
    else:
        final = parts[0] if len(parts) == 1 else MultiLineString(parts)
    result = mapping(final)
    result["coordinates"] = round_coordinates(result["coordinates"])
    if not shape(result).is_valid:
        raise ValueError("Output geometry became invalid after clipping and rounding")
    return result


def collection(features, metadata):
    return {"type": "FeatureCollection", "metadata": metadata, "features": features}


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n",
        encoding="utf-8",
    )


def natural_properties(layer, original, index):
    props = {key.lower(): value for key, value in original.items()}
    kind = props["featurecla"]
    if layer == "rivers" and kind != "River":
        return None
    if layer == "lakes" and kind == "Reservoir":
        return None
    if layer == "relief" and props["name"] not in MOUNTAINS:
        return None
    name = props.get("name_en") or props.get("name")
    rank = props.get("scalerank")
    result = {
        "id": f"{layer}-{index}",
        "sourceId": "natural-earth",
        "kind": kind.split(" (")[0],
    }
    if props.get("ne_id") is not None:
        result["sourceFeatureId"] = props["ne_id"]
    if name:
        result["name"] = name
    if rank is not None:
        result["rank"] = rank
    if layer == "relief":
        result["name"] = props["name"].title()
        result["nameZh"] = MOUNTAINS[props["name"]]
    if layer == "borders":
        result["disputed"] = not kind.startswith("International boundary")
    return result


def import_natural_earth(cache, output):
    for layer, (stem, checksum, primary_type, tolerance) in NATURAL_LAYERS.items():
        url = f"{NATURAL_EARTH}ne_50m_{stem}.geojson"
        path = source_file(cache, url, checksum)
        features = []
        for index, feature in enumerate(json.loads(path.read_text(encoding="utf-8"))["features"]):
            props = natural_properties(layer, feature["properties"], index)
            if props is None or feature["geometry"] is None:
                continue
            geometry = geometry_in_view(feature["geometry"], primary_type, tolerance)
            if geometry is not None:
                if layer == "relief":
                    point = shape(geometry).representative_point()
                    props["coord"] = round_coordinates((point.x, point.y))
                features.append({"type": "Feature", "properties": props, "geometry": geometry})
        write_json(output / f"{layer}.geojson", collection(features, {
            "sourceId": "natural-earth",
            "attribution": "Made with Natural Earth",
            "license": "Public domain",
            "licenseUrl": "https://www.naturalearthdata.com/about/terms-of-use/",
            "sourceUrl": url,
            "changes": f"Clipped to atlas extent, simplified at {tolerance} degrees and rounded.",
        }))
        print(f"{layer}: {len(features)} features")


def read_selections():
    path = Path(__file__).with_name("import-geo-snapshots.json")
    return json.loads(path.read_text(encoding="utf-8"))


def oklab(color):
    rgb = [int(color[index:index + 2], 16) / 255 for index in (1, 3, 5)]
    r, g, b = [value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4
               for value in rgb]
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def color_territories(features):
    # Include small gaps left by independent source reconstructions and simplification.
    labs = {color: oklab(color) for color in PALETTE}
    distance = {(a, b): dist(labs[a], labs[b])
                for a in PALETTE for b in PALETTE}
    geometry = [(feature, shape(feature["geometry"])) for feature in features]
    assigned = []
    for feature, polygon in sorted(geometry, key=lambda item: -item[1].area):
        neighbors = [color for other, color in assigned if polygon.distance(other) <= 0.18]
        used = [color for _, color in assigned]
        available = [color for color in PALETTE if color not in neighbors] or PALETTE
        color = max(available, key=lambda candidate:
                    min((distance[candidate, neighbor] for neighbor in neighbors), default=1)
                    - 0.015 * used.count(candidate))
        feature["properties"]["color"] = color
        assigned.append((polygon, color))


def historic_feature(selection, feature, year):
    name, polity_id, name_zh, role, *other = selection
    source = feature["geometry"]
    if year == 1989 and name == "French Fifth Republic":
        parts = list(expand_geometry(shape(source), "Polygon"))
        sovereign_parts = [part for part in parts if not part.covers(BERLIN_FRENCH_SECTOR)]
        if len(sovereign_parts) != len(parts) - 1:
            raise ValueError("1989 France: expected one non-sovereign Berlin geometry component")
        source = mapping(MultiPolygon(sovereign_parts))
    geometry = geometry_in_view(source, "Polygon", 0.025)
    if geometry is None:
        raise ValueError(f"{year}: {name} is outside the atlas extent")
    point = shape(geometry).representative_point()
    original = feature["properties"]
    props = {
        "id": f"{polity_id}-{year}",
        "polityId": polity_id,
        "name": other[0] if other else name.strip("()"),
        "nameZh": name_zh,
        "role": role,
        "sourceId": "cliopatria",
        "precision": "approximate",
        "sourceName": name,
        "sourceFromYear": original["FromYear"],
        "sourceToYear": original["ToYear"],
        "sourceWikidata": original.get("Wikidata") or None,
        "coord": round_coordinates((point.x, point.y)),
    }
    return {"type": "Feature", "properties": props, "geometry": geometry}


def import_cliopatria(cache, output):
    specs = read_selections()
    wanted = {spec["year"]: {item[0]: item for item in spec["features"]} for spec in specs}
    selected = {year: {} for year in wanted}
    archive = source_file(cache, CLIOPATRIA, CLIOPATRIA_SHA256)
    with ZipFile(archive) as zip_file, zip_file.open("cliopatria.geojson") as stream:
        for feature in ijson.items(stream, "features.item", use_float=True):
            original = feature["properties"]
            name = original["Name"]
            if original["Type"] != "POLITY":
                continue
            for year, names in wanted.items():
                if name not in names or not original["FromYear"] <= year <= original["ToYear"]:
                    continue
                if name in selected[year]:
                    raise ValueError(f"{year}: more than one source feature matches {name}")
                selected[year][name] = historic_feature(names[name], feature, year)

    manifest = []
    for spec in specs:
        year = spec["year"]
        missing = wanted[year].keys() - selected[year].keys()
        if missing:
            raise ValueError(f"{year}: missing pinned source features: {', '.join(sorted(missing))}")
        features = [selected[year][name] for name in wanted[year]]
        color_territories(features)
        entry = {
            "year": year,
            "path": f"{year}.geojson",
            "sourceId": "cliopatria",
            "precision": "approximate",
            "coverage": spec["coverage"],
            "coverageZh": spec["coverageZh"],
        }
        metadata = {
            **entry,
            "attribution": CLIOPATRIA_CREDIT,
            "license": "CC BY 4.0",
            "licenseUrl": LICENSE_URL,
            "sourceUrl": "https://github.com/Seshat-Global-History-Databank/cliopatria/tree/v0.2.2",
            "changes": (
                "Selected source records, classified relationships, clipped to the atlas extent, "
                "simplified at 0.025 degrees and rounded."
            ),
        }
        write_json(output / "snapshots" / entry["path"], collection(features, metadata))
        print(f"{year}: {len(features)} features")
        manifest.append(entry)
    write_json(output / "snapshots/index.json", manifest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Directory for checksum-verified source downloads")
    parser.add_argument("--output", type=Path, default=OUTPUT, help="Directory for generated atlas data")
    parser.add_argument("--layer", choices=["all", "base", "snapshots"], default="all")
    args = parser.parse_args()

    def run(cache):
        cache.mkdir(parents=True, exist_ok=True)
        if args.layer in ("all", "base"):
            import_natural_earth(cache, args.output)
        if args.layer in ("all", "snapshots"):
            import_cliopatria(cache, args.output)

    if args.cache is not None:
        run(args.cache)
    else:
        with TemporaryDirectory(prefix="europe-atlas-geo-") as temp_dir:
            run(Path(temp_dir))


if __name__ == "__main__":
    main()
