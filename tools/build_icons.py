"""Generate the PWA PNG icons without third-party dependencies."""
import math, struct, zlib, sys
from pathlib import Path
out=Path(sys.argv[1] if len(sys.argv)>1 else ".")/"icons"
out.mkdir(parents=True,exist_ok=True)
def rgb(h): return tuple(bytes.fromhex(h))
BG,DISC,PAPER,EDGE,INK,LINE,STAMP=map(rgb,["172b25","234337","f3e7cf","bfa278","243d33","8f8b70","b84c39"])
receipt=[(151,99),(361,99),(361,411),(326,391),(291,411),(256,391),(221,411),(186,391),(151,411)]
def inside(x,y,pts):
    result=False
    for i,(ax,ay) in enumerate(pts):
        bx,by=pts[i-1]
        if (ay>y)!=(by>y) and x<(bx-ax)*(y-ay)/(by-ay)+ax: result=not result
    return result
def segment(x,y,ax,ay,bx,by,r):
    dx,dy=bx-ax,by-ay
    t=max(0,min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)))
    return (x-ax-t*dx)**2+(y-ay-t*dy)**2<=r*r
def pix(x,y,mask):
    if mask: x,y=(x-256)/.86+256,(y-256)/.86+256
    c=DISC if (x-256)**2+(y-256)**2<=205**2 else BG
    if not inside(x,y,receipt): return c
    c=PAPER
    for ax,ay,bx,by,col in [(184,151,328,151,INK),(184,174,280,174,INK),(184,314,328,314,LINE),(184,339,272,339,LINE),(184,362,296,362,LINE)]:
        if segment(x,y,ax,ay,bx,by,5): c=col
    if (x-256)**2+(y-249)**2<=2500:
        c=STAMP
        if 246<=y<=280 and ((x-256)/36)**2+((y-246)/34)**2<=1: c=PAPER
        if 223<=y<=236 and .6<((x-256)/25)**2+((y-236)/14)**2<=1.2: c=PAPER
        if segment(x,y,267,230,303,201,3) or segment(x,y,276,234,313,205,3): c=PAPER
    return c
def chunk(t,data): return struct.pack(">I",len(data))+t+data+struct.pack(">I",zlib.crc32(t+data)&0xffffffff)
def generate(n,file,mask=False):
    data=bytearray()
    for y in range(n):
        data.append(0)
        for x in range(n):
            samples=[pix((x+a)*512/n,(y+b)*512/n,mask) for a,b in [(0.25,0.25),(0.75,0.25),(0.25,0.75),(0.75,0.75)]]
            data.extend(sum(c[k] for c in samples)//4 for k in range(3))
    file.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",n,n,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(data,9))+chunk(b"IEND",b""))
for size in (192,512):generate(size,out/f"icon-{size}.png")
generate(512,out/"maskable-512.png",True)
