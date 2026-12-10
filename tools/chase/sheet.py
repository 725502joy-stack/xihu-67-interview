import sys, glob, os
from PIL import Image
ts=sys.argv[2].split(',')
fs=[f'_out/still_{float(t):.2f}.png' for t in ts]
W,H=960,540; im=Image.new('RGB',(W*2,H*((len(fs)+1)//2)))
for i,f in enumerate(fs): im.paste(Image.open(f).convert('RGB').resize((W,H)),((i%2)*W,(i//2)*H))
im.save(sys.argv[1],quality=88)
