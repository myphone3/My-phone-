import sys,json,os;sys.path.insert(0,'/tmp/ph/run2')
from taste import parrot
import soundfile as sf
L=json.load(open('/tmp/ph/list.json'));O='/tmp/ph/m4';os.makedirs(O,exist_ok=True);bad=[]
for i,x in L.items():
    parrot(x['s'],f'{O}/{i}.mp3','2',x['k']=='n');d=sf.info(f'{O}/{i}.mp3.b.wav').duration
    if d<.25 or d>14 or d/len(x['s'])>.35 and len(x['s'])>8:bad.append((x['s'],d))
print('made',len(L),'odd lengths',bad,flush=True)
from asrlib import hear,cer
c=[]
for i,x in [t for t in L.items() if t[1]['k'] in 'jravl'][::7]:
    h=hear(f'{O}/{i}.mp3');v=cer(x['s'],h);c.append(v)
    if v>.1:print(round(v,2),x['s'],'=>',h,flush=True)
print('avg',round(sum(c)/len(c),3),len(c))
