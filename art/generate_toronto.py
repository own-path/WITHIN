"""Compile City of Toronto open data into the playable city map."""
import argparse
import collections
import csv
import io
import json
import math
import pathlib
import sqlite3
import struct
import zipfile

LON, LAT = -79.3871, 43.6426
SCALE = 8
ROUTE_NUMBERS = {1, 2, 29, 35, 36, 52, 54, 60, 85, 86, 97, 116, 121, 501, 504, 509, 510, 511}
ROAD_KIND = {201100:4, 201101:3, 201200:3, 201201:3, 201300:2, 201400:2, 201500:1,
             201700:0, 201801:2, 201803:0, 202001:5, 203001:6, 204001:0, 206001:7}


def project(lon, lat):
    return (round((float(lon) - LON) * 80560 / SCALE), round((LAT - float(lat)) * 111120 / SCALE))


def simplify(points, tolerance):
    if len(points) <= 2:
        return points
    (x, y), (tx, ty) = points[0], points[-1]
    dx, dy = tx - x, ty - y
    sq = dx * dx + dy * dy
    far, split = tolerance * tolerance, None
    for i, (px, py) in enumerate(points[1:-1], 1):
        t = max(0, min(1, ((px - x) * dx + (py - y) * dy) / sq)) if sq else 0
        distance = (px - (x + t * dx)) ** 2 + (py - (y + t * dy)) ** 2
        if distance > far:
            far, split = distance, i
    return simplify(points[:split + 1], tolerance)[:-1] + simplify(points[split:], tolerance) if split else [points[0], points[-1]]


def centreline(path):
    db = sqlite3.connect(path)
    table, = db.execute("select table_name from gpkg_geometry_columns").fetchone()
    for geom, code, status in db.execute(f'SELECT geom, FEATURE_CODE, CENTRELINE_STATUS FROM "{table}"'):
        if code not in ROAD_KIND or status in ('PENDING', 'DELETED') or not geom:
            continue
        envelope = (geom[3] >> 1) & 7
        pos = 8 + (0, 32, 48, 48, 64)[envelope]

        def geometry():
            nonlocal pos
            order = '<' if geom[pos] == 1 else '>'
            shape, n = struct.unpack_from(order + 'II', geom, pos + 1)
            pos += 9
            if shape == 5:
                for _ in range(n):
                    yield from geometry()
            elif shape == 2:
                line = [project(*point) for point in struct.iter_unpack(order + 'dd', geom[pos:pos + n * 16])]
                pos += n * 16
                yield line

        for line in geometry():
            points = simplify(line, 1.1)
            for a, b in zip(points, points[1:]):
                if a != b:
                    yield (*a, *b, ROAD_KIND[code], 0)


def records(archive, table):
    with archive.open(table + '.txt') as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding='utf-8-sig'))


def transit(path):
    archive = zipfile.ZipFile(path)
    routes = {r['route_id']: r for r in records(archive, 'routes') if r['route_short_name'].isdigit()
              and int(r['route_short_name']) in ROUTE_NUMBERS}
    trips = collections.defaultdict(collections.Counter)
    representative = {}
    for trip in records(archive, 'trips'):
        if trip['route_id'] in routes and trip['shape_id']:
            key = trip['route_id'], trip['direction_id']
            trips[key][trip['shape_id']] += 1
            representative[(key, trip['shape_id'])] = trip
    patterns = [representative[(key, options.most_common(1)[0][0])] for key, options in trips.items()]
    shapes = {trip['shape_id']: [] for trip in patterns}
    for row in records(archive, 'shapes'):
        if row['shape_id'] in shapes:
            shapes[row['shape_id']].append((int(row['shape_pt_sequence']),project(row['shape_pt_lon'],row['shape_pt_lat'])))
    selected = {trip['trip_id']: [] for trip in patterns}
    for time in records(archive, 'stop_times'):
        if time['trip_id'] in selected:
            selected[time['trip_id']].append((int(time['stop_sequence']), time['stop_id']))
    stop_geo = {s['stop_id']: s for s in records(archive, 'stops')}
    output = []
    for trip in patterns:
        route = routes[trip['route_id']]
        shape = simplify([point for _,point in sorted(shapes[trip['shape_id']])],.9)
        stops = []
        last = -1
        for _,stop_id in sorted(selected[trip['trip_id']]):
            row = stop_geo[stop_id]
            x,z = project(row['stop_lon'],row['stop_lat'])
            idx = min(range(max(0,last),len(shape)),key=lambda i:(shape[i][0]-x)**2+(shape[i][1]-z)**2)
            # A stop may lie mid-segment on long straight roads. Insert its projected
            # path vertex below so every retained stop can be served in sequence.
            stops.append({'name':row['stop_name'], 'x':x,'z':z})
            last = idx
        if len(stops)<2 or len(shape)<2:
            continue
        stride = max(1,math.ceil((len(stops)-1)/12))
        sampled = stops[::stride]
        if stops[-1] is not sampled[-1]:
            sampled.append(stops[-1])
        # Keep transfer points and the downtown starting station boardable.
        sampled.extend(stop for stop in stops if ('station' in stop['name'].lower() or
                       math.hypot(stop['x'],stop['z'])<68) and stop not in sampled)
        sampled = [stop for stop in stops if stop in sampled]
        output.append(dict(id=route['route_short_name']+'-'+trip['direction_id'],
                           number=route['route_short_name'], name=route['route_long_name'],
                           destination=trip['trip_headsign'], mode={'0':'streetcar','1':'subway','3':'bus'}[route['route_type']],
                           shape=shape, stops=sampled))
    return sorted(output,key=lambda r:(int(r['number']),r['id']))


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('input',type=pathlib.Path)
    args=parser.parse_args()
    p=args.input
    target=pathlib.Path(__file__).resolve().parent.parent/'dist/assets/toronto'
    target.mkdir(parents=True,exist_ok=True)
    roads=list(centreline(p/'roads.gpkg'))
    bounds=[min(r[0] for r in roads),min(r[1] for r in roads),max(r[0] for r in roads),max(r[1] for r in roads)]
    (target/'streets.bin').write_bytes(b''.join(struct.pack('<hhhhBB',*row) for row in roads))
    districts=[]
    geo=json.loads((p/'districts.json').read_text())
    for feature in geo['features']:
        g=feature['geometry']
        polygons=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
        rings=[]
        for polygon in polygons:
            ring=simplify([project(*coords[:2]) for coords in polygon[0]],1.7)
            if len(ring)>=4:
                rings.append(ring)
        if rings:
            districts.append({'name':feature['properties']['AREA_NAME'].rsplit(' (',1)[0], 'rings':rings})
    routes=transit(p/'ttc.zip')
    (target/'city.json').write_text(json.dumps({'size':88,'bounds':bounds,'districts':districts,'routes':routes},separators=(',',':')))
    print(f'{len(roads):,} street segments, {len(districts)} neighbourhoods, {len(routes)} route directions')


if __name__=='__main__':
    main()
