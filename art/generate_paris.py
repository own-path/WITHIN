"""Convert Ville de Paris ODbL street centerlines and arrondissements."""
import argparse
import json
import pathlib
import struct
from generate_toronto import simplify

LON,LAT=2.29449,48.85837

def project(lon,lat):
    return round((lon-LON)*73225/8),round((LAT-lat)*111172/8)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('input',type=pathlib.Path)
    args=parser.parse_args()
    target=pathlib.Path(__file__).resolve().parent.parent/'dist/assets/paris'
    target.mkdir(parents=True,exist_ok=True)
    roads=[]
    for record in json.loads((args.input/'roads.json').read_text())['features']:
        g=record.get('geometry')
        if not g:
            continue
        properties=record['properties']
        code=properties.get('c_desi','')
        kind=3 if code in ('AV','AVENUE','BD','BOULEVARD','QUAI') else 1
        if code in ('PASSAGE','SENTIER','ALLEE','ALLÉE'):
            kind=0
        lines=g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]
        for line in lines:
            points=simplify([project(*p[:2]) for p in line],.9)
            roads.extend((*a,*b,kind,0) for a,b in zip(points,points[1:]) if a!=b)
    limits=list(zip(*[r[:2] for r in roads]))
    bounds=[min(limits[0]),min(limits[1]),max(limits[0]),max(limits[1])]
    (target/'streets.bin').write_bytes(b''.join(struct.pack('<hhhhBB',*row) for row in roads))
    districts=[]
    for record in json.loads((args.input/'districts.json').read_text())['features']:
        g=record['geometry']
        polygons=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
        rings=[simplify([project(*p[:2]) for p in polygon[0]],1.2) for polygon in polygons]
        name=record['properties'].get('l_ar') or record['properties'].get('l_aroff') or 'Paris'
        districts.append({'name':name,'rings':rings})
    # River corners follow the Seine's west-to-east bends at this scale.
    river=[[-950,540],[-720,490],[-505,378],[-347,245],[-216,132],[-96,57],[-25,-13],
           [54,-47],[167,-89],[256,-117],[319,-105],[405,-69],[490,-26],[607,70],[723,180],[980,291]]
    (target/'city.json').write_text(json.dumps({'size':88,'bounds':bounds,'districts':districts,'routes':[],
       'river':river},separators=(',',':'),ensure_ascii=False))
    print(f'{len(roads):,} street segments, {len(districts)} arrondissements')

if __name__=='__main__':
    main()
