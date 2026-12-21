"""python gps_gap.py DIRECTORY with Microsoft's Seattle gps_data.txt and road_network.zip."""
from collections import defaultdict
from datetime import datetime
from itertools import pairwise
from math import cos, radians, hypot, dist, ceil
from pathlib import Path
from statistics import mean
import sys
import zipfile


def xy(lon, lat):
    return ((float(lon)+122.1)*111195*cos(radians(47.6)), (float(lat)-47.6)*111195)


def kalman(values):
    # 1 Hz constant velocity, 5 m measurement sigma and 2 m/s² acceleration sigma
    x, v, p, c, q = values[0], 0, 25, 0, 400
    for observation in values[1:]:
        p, c, q = p+2*c+q+1, c+q+2, q+4
        residual = observation-x-v
        gain, vg = p/(p+25), c/(p+25)
        x, v = x+v+gain*residual, v+vg*residual
        p, c, q = (1-gain)*p, (1-gain)*c, q-vg*c
    return x, v


def cell(point):
    return tuple(int(t//40) for t in point)


def roads(path, wanted):
    index = defaultdict(list)
    with zipfile.ZipFile(path) as archive, archive.open('road_network.txt') as rows:
        next(rows)
        for row in rows:
            fields = row.decode().strip().split('\t')
            points = [xy(*s.split()) for s in fields[-1][11:-1].split(',')]
            for a,b in pairwise(points):
                i,j = cell(a)
                k,l = cell(b)
                for u in range(min(i,k),max(i,k)+1):
                    for w in range(min(j,l),max(j,l)+1):
                        if (u,w) in wanted:
                            index[u,w].append((a,b,fields[3]=='1'))
    return index


def match(point, velocity, index):
    speed = hypot(*velocity)
    if speed < 2:
        return point
    best, result = 20, point
    i,j = cell(point)
    for u in range(i-1,i+2):
        for w in range(j-1,j+2):
            for (x,y),(xx,yy),two_way in index.get((u,w), []):
                dx,dy = xx-x,yy-y
                length = hypot(dx,dy)
                if not length:
                    continue
                alignment = (dx*velocity[0]+dy*velocity[1])/(length*speed)
                if two_way:
                    alignment = abs(alignment)
                if alignment < 0.7:
                    continue
                t = min(1,max(0,((point[0]-x)*dx+(point[1]-y)*dy)/length**2))
                projected = x+t*dx,y+t*dy
                cost = dist(point, projected)+12*(1-alignment)
                if cost < best:
                    best, result = cost, projected
    return result


def forecast(history, h):
    state = [kalman(axis) for axis in zip(*history)]
    velocity = tuple(v for x,v in state)
    return (history[-1], tuple(b+h*(b-a) for a,b in zip(*history[-2:])),
            tuple(x+h*v for x,v in state), velocity)


def replay(root):
    samples = []
    for line in (root/'gps_data.txt').read_text().splitlines()[1:]:
        date,time,lat,lon,*_ = line.split()
        samples.append((datetime.strptime(date+' '+time,'%d-%b-%Y %H:%M:%S'),xy(lon,lat)))
    windows, wanted = [], set()
    for k in range(0,len(samples)-14,15):
        block = samples[k:k+15]
        if any((b[0]-a[0]).total_seconds()!=1 for a,b in pairwise(block)):
            continue
        points = [p for _,p in block]
        windows.append(points)
        for h in range(1,6):
            i,j = cell(forecast(points[:8],h)[2])
            wanted.update((u,w) for u in range(i-1,i+2) for w in range(j-1,j+2))
    index = roads(root/'road_network.zip',wanted)
    print('Windows',len(windows),'of',len(samples)//15)
    print('seconds method mean_m p95_m max_m gain_pct pass')
    for h in range(1,6):
        errors = defaultdict(list)
        for block in windows:
            hold, dr, kf, v = forecast(block[:8],h)
            for key,p in [('hold',hold),('DR',dr),('KF',kf),('KF+MM',match(kf,v,index))]:
                errors[key].append(dist(p,block[7+h]))
        for key,values in errors.items():
            gain = 100*(1-mean(values)/mean(errors['hold']))
            p95 = sorted(values)[ceil(.95*len(values))-1]
            print(h,key,*(round(x,2) for x in (mean(values),p95,max(values),gain)),p95<=15 and gain>=20)
    print('Return pairs within 55 m in 1 s',sum(dist(p[13],p[14])<=55 for p in windows))
    for name,actual in [('stop',(70,0)),('turn',(70,50)),('reverse',(20,0))]:
        print(name,'5s hold/DR/KF errors',*[round(dist(actual,p),2) for p in forecast([(10*i,0) for i in range(8)],5)[:3]])


if __name__ == '__main__':
    replay(Path(sys.argv[1]))
