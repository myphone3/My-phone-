import sys,json,os,subprocess;sys.path.insert(0,'/tmp/ph/run2')
import voice;from voice import P,phon,Piper;from fixph import fx
import soundfile as sf,numpy as np
V={'1':('michael',1.20,1.08,(6.5,.0045)),'2':('michael',1.32,1.12,(7,.006)),'3':('shaul',1.28,1.22,(6.5,.005))} # voice, pitch, length, quaver (Hz, depth)
M={}
def parrot(s,out,v,name=False):
    b,pt,ls,ex=V[v];m=M.get(b) or M.setdefault(b,Piper(f'/tmp/ph/{b}.onnx','/tmp/ph/model.config.json'))
    d,p=phon(s,name);p=fx(p);a,r=m.create(p,is_phonemes=True,length_scale=ls,noise_scale=.667,noise_w=.75)
    k=np.where(np.abs(a)>.01*np.abs(a).max())[0];a=a[max(0,k[0]-500):k[-1]+(900 if name else 2500)];t=out+'.wav';sf.write(t,a,r)
    w=out+'.b.wav'
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',t,'-af',f'asetrate={int(r*pt)},aresample=24000,atempo={1/pt:.4f},highpass=f=140,equalizer=f=1800:t=q:w=1.4:g=3,equalizer=f=3400:t=q:w=1.4:g=3',  '-ac','1','-c:a','pcm_f32le',w],check=True)
    y,q=sf.read(w,dtype='float32');
    assert np.isfinite(y).all() and np.abs(y).max()<4,s
    f,dp=ex;n=np.arange(len(y));y=np.interp(n+dp*q/(2*np.pi*f)*np.sin(2*np.pi*f*n/q),n,y).astype('float32')
    e=y[np.abs(y)>.02*np.abs(y).max()];y=y*(.17/np.sqrt((e**2).mean()));y=np.tanh(y*1.1)/1.1;y*=min(1,.93/np.abs(y).max());sf.write(w,y,q,subtype='PCM_16')
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-ac','1','-b:a','64k',out],check=True)
    return p
