// Builds the light models in arcade/khamsin/a/l2 from the full ones in arcade/khamsin/a. Run: npm i meshoptimizer && node khamsin-light.mjs (from arcade/tools). After a change, raise KEEP in game.js.
import fs from 'fs';import {MeshoptSimplifier as S} from 'meshoptimizer';await S.ready;
const A=new URL('../khamsin/a/',import.meta.url).pathname,O=A+'l2/';fs.mkdirSync(O,{recursive:true});
const rd=f=>{const b=fs.readFileSync(A+f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
class W{constructor(){this.p=[];this.n=0}add(t){while(this.n%4){this.p.push(Buffer.alloc(1));this.n++}const o=this.n,b=Buffer.from(t.buffer.slice(t.byteOffset,t.byteOffset+t.byteLength));this.p.push(b);this.n+=b.length;return o}out(){return Buffer.concat(this.p)}}
// simplify keeps original vertices; normals and uv take part in the error
function simp(pos,n,I,target,nor,uv,err,fine){if(I.length<=target)return I;let at=new Float32Array(n*5);for(let i=0;i<n;i++){for(let k=0;k<3;k++)at[i*5+k]=nor?nor[i*4+k]/127:0;for(let k=0;k<2;k++)at[i*5+3+k]=uv?uv[i*2+k]/65535:0}
 let r=I;for(const [e,fl] of fine?(fine==2?[[.0012,[]],[.003,[]]]:[[.01,[]],[.03,[]],[.06,['Prune']],[.12,['Prune']]]):[[err||.03,[]],[.06,['Prune','Permissive']],[.15,['Prune','Permissive']],[.4,['Prune','Permissive']]]){if(r.length<=target*1.25)break;const q=S.simplifyWithAttributes(I,pos,3,at,5,fine?[.5,.5,.5,3,3]:[.25,.25,.25,1,1],null,target,e,fl)[0];if(q.length<r.length&&q.length>target*.4)r=q}
 if(!fine&&r.length>target*1.6&&target<2500){const q=S.simplifySloppy(I,pos,3,null,target,.2)[0];if(q.length>target*.4)r=q}return new Uint32Array(r)}
function compact(I,n){const m=new Int32Array(n).fill(-1),L=[];const J=new Uint16Array(I.length);I.forEach((v,i)=>{if(m[v]<0){m[v]=L.length;L.push(v)}J[i]=m[v]});return[J,L]}
const sub=(a,L,k)=>{const r=new a.constructor(L.length*k);L.forEach((v,i)=>{for(let j=0;j<k;j++)r[i*k+j]=a[v*k+j]});return r};
let T0=0,T1=0;
function part(b,m,tgt,w,fine){const P=new Int16Array(b,m.P,m.n*3),N=new Int8Array(b,m.N,m.n*4),U=new Uint16Array(b,m.U,m.n*2),I=new Uint32Array(new Uint16Array(b,m.I,m.i));const f=new Float32Array(m.n*3);for(let i=0;i<f.length;i++)f[i]=P[i]*m.s;
 const R=simp(f,m.n,I,Math.min(I.length,tgt*3),N,U,0,fine);const[J,L]=compact(R,m.n);T0+=I.length/3;T1+=J.length/3;return{P:w.add(sub(P,L,3)),N:w.add(sub(N,L,4)),U:w.add(sub(U,L,2)),I:w.add(J),n:L.length,i:J.length,s:m.s}}
const CAR={p:5200,q:900,g:420,h:220,k:260,w:620,d:700,b:40};
const seen=new Set(Object.keys(JSON.parse(fs.readFileSync(A+'veh3.json'))));
for(const f of['veh3','veh','veh2']){const J=JSON.parse(fs.readFileSync(A+f+'.json')),b=rd(f+'.bin'),w=new W();for(const t in J){if(f!='veh3'&&seen.has(t)){delete J[t];continue}for(const k in J[t].m){const m=J[t].m[k];if(m)J[t].m[k]=part(b,m,(t=='police'||t=='taxi')&&k=='p'?6000:(t=='bus'||t=='truck')&&k=='p'?4600:CAR[k]||400,w,k=='q'?0:k=='p'?2:1)}
  // cars without a far shape get one
  if(!J[t].m.q&&J[t].m.p){J[t].m.q=part(b,JSON.parse(fs.readFileSync(A+f+'.json'))[t].m.p,620,w)}}
 fs.writeFileSync(O+f+'.json',JSON.stringify(J));fs.writeFileSync(O+f+'.bin',w.out());console.log(f,Object.entries(J).map(([t,o])=>t+':'+['p','q','w','g'].map(k=>o.m[k]?o.m[k].i/3:0).join('/')).join(' '),w.n)}
const PR={usp:600,m4:1300,gren:220,fboat:900,ship1:1100,ship2:1100,tower:800,chair:240,umb:200,bike:2600,jet:1500,sboat:2000,zod:1500,shA:3000,shB:2200,fruit:2600,till:700,creg:600};
for(const f of['prop','prop2']){const J=JSON.parse(fs.readFileSync(A+f+'.json')),b=rd(f+'.bin'),w=new W();for(const t in J)for(const k in J[t]){const m=J[t][k];if(m&&m.i)J[t][k]=part(b,m,k=='q'?700:PR[t]||800,w);else if(m)console.log('??',f,t,k,JSON.stringify(m).slice(0,80))}
 fs.writeFileSync(O+f+'.json',JSON.stringify(J));fs.writeFileSync(O+f+'.bin',w.out());console.log(f,Object.entries(J).map(([t,o])=>t+':'+Object.values(o).map(m=>m.i/3)).join(' '),w.n)}
{const J=JSON.parse(fs.readFileSync(A+'ppl2.json')),b=rd('ppl2.bin'),w=new W();for(const t in J.p){const m=J.p[t],n=m.v,P=new Int16Array(b,m.P,n*3),N=new Int8Array(b,m.N,n*4),U=new Uint16Array(b,m.U,n*2),B=new Uint8Array(b,m.B,n*4),w4=new Uint8Array(b,m.W,n*4),D=new Int8Array(b,m.D,n*4);const f=new Float32Array(n*3);for(let i=0;i<f.length;i++)f[i]=P[i]/15000;
  const lead=/^(f0|m0|m1|f1)$/.test(t),R=[lead?4600:3000,650].map((q,l)=>simp(f,n,new Uint32Array(new Uint16Array(b,m.I[l],m.i[l])),q*3,N,U,.03));const all=new Uint32Array(R[0].length+R[1].length);all.set(R[0]);all.set(R[1],R[0].length);const[K,L]=compact(all,n);const a=K.slice(0,R[0].length),c=K.slice(R[0].length);
  J.p[t]={v:L.length,P:w.add(sub(P,L,3)),N:w.add(sub(N,L,4)),U:w.add(sub(U,L,2)),B:w.add(sub(B,L,4)),W:w.add(sub(w4,L,4)),D:w.add(sub(D,L,4)),I:[w.add(a),w.add(c)],i:[a.length,c.length],g:m.g};process.stdout.write(t+':'+a.length/3+'/'+c.length/3+'/'+L.length+' ')}
 for(const k in J.c){const c=J.c[k];c.q=w.add(new Int16Array(b,c.q,c.n*88));c.t=w.add(new Float32Array(b,c.t,c.n*3))}
 fs.writeFileSync(O+'ppl2.json',JSON.stringify(J));fs.writeFileSync(O+'ppl2.bin',w.out());console.log('\nppl2',w.n)}
console.log(T0|0,'->',T1|0);
