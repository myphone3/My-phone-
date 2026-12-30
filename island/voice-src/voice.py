import sys,json,os,re,subprocess;sys.path.insert(0,'/tmp/ph/run2')
from phonikud_onnx import Phonikud
from phonikud import phonemize
from piper_onnx import Piper
import soundfile as sf,numpy as np
P=Phonikud('/tmp/ph/phonikud-1.0.int8.onnx');M={}
fix=json.load(open('/tmp/ph/fix.json'))
N='[\u0591-\u05c7|]*'
def phon(s,name=False):
    d=fix.get(s) or P.add_diacritics(s if s[-1] in '.!?' else s+('!' if name else '.'))
    if 'שבע' in s:d=re.sub(f'ש{N}ב({N})ע',lambda m:m.group(0).replace('\u05c2','\u05c1'),d)
    d=re.sub(f'כ{N}ב{N}ש{N}ה(?![\u05d0-\u05ea])[\u0591-\u05c7]*','כִּבְשָׂה',d)
    return d,re.sub('ʃevˈa|ʃˈeeva','ʃˈeva',phonemize(d)).replace('benˈi!','bˈeni!').replace('moʃelˈe!','mˈojʃele!')
def make(s,out,v='shaul',pitch=1.1,ls=1.1,nw=.6,ns=.5,name=False,ph=None):
    m=M.get(v) or M.setdefault(v,Piper(f'/tmp/ph/{v}.onnx','/tmp/ph/model.config.json'))
    d,p=phon(s,name);a,r=m.create(ph or p,is_phonemes=True,length_scale=ls,noise_scale=ns,noise_w=nw)
    k=np.where(np.abs(a)>.01*np.abs(a).max())[0];a=a[max(0,k[0]-500):k[-1]+(900 if name else 2500)]
    t=out+'.wav';sf.write(t,a,r)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',t,'-af',f'asetrate={r}*{pitch},aresample=24000,atempo={1/pitch:.4f},highpass=f=90,equalizer=f=3000:t=q:w=1.2:g=2.5,acompressor=threshold=-16dB:ratio=2.2:attack=12:release=160:makeup=3,loudnorm=I=-15:TP=-1.2:LRA=9,aresample=24000','-ac','1','-b:a','64k',out],check=True)
    return d,p
