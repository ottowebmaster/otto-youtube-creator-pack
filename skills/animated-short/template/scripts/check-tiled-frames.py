import subprocess,sys
import numpy as np
# Lists frames the renderer captured as a grid of repeated tiles.
#   python3 scripts/check-tiled-frames.py <video.mp4> [first_frame_number]
# Prints: <frames read> [<bad frame numbers>]
# Vertical 1080x1920: the original test (a 400x500 patch compared with the patch 413 px below it).
# Any other size (16:9 long-form): the frame is compared with itself shifted by H/8..H/2 px down and W/8..W/2 px
# across (quarter resolution); a frame that matches a shifted copy of itself almost exactly is a tiled capture.
# Like the vertical test it also flags plain, near-flat frames: look at them before re-rendering.
f=sys.argv[1]
n=int(sys.argv[2]) if len(sys.argv)>2 else 0
W,H=[int(x) for x in subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',f],capture_output=True,text=True,check=True).stdout.strip().strip(',').split(',')[:2]]
vertical=(W,H)==(1080,1920)
if vertical:
    p=subprocess.Popen(['ffmpeg','-nostdin','-loglevel','error','-i',f,'-f','rawvideo','-pix_fmt','gray','-'],stdout=subprocess.PIPE)
    w,h=W,H
else:
    w,h=W//4,H//4
    p=subprocess.Popen(['ffmpeg','-nostdin','-loglevel','error','-i',f,'-vf',f'scale={w}:{h}:flags=area','-f','rawvideo','-pix_fmt','gray','-'],stdout=subprocess.PIPE)
bad=[]
while True:
    b=p.stdout.read(w*h)
    if len(b)<w*h: break
    a=np.frombuffer(b,np.uint8).reshape(h,w).astype(np.int16)
    if vertical:
        d=np.abs(a[200:600,100:600]-a[613:1013,100:600]).mean()
        if d<4: bad.append(n)
    else:
        best=255.0
        for dy in range(h//8,h//2+1):
            best=min(best,float(np.abs(a[dy:]-a[:-dy]).mean()))
        for dx in range(w//8,w//2+1):
            best=min(best,float(np.abs(a[:,dx:]-a[:,:-dx]).mean()))
        if best<3: bad.append(n)
    n+=1
print(n,bad)
