const fs=require('fs'),D='/home/claude/my-phone-/island/';const T=new Function(fs.readFileSync(D+'texts.js','utf8')+';return TXT')();const h=fs.readFileSync(D+'index.html','utf8');
const vid=new Function(h.match(/const vid=.*$/m)[0].split(/\r/)[0]+';return vid')();const [F1,M1]=new Function(h.match(/^const F1=.*$/m)[0]+';return[F1,M1]')();
const o={},add=(s,k)=>{const b=s.replace(/^\{[nol]\}, /,'');if(!b)return;if(/[{]/.test(b))throw s;const i=vid(b);if(o[i]&&o[i].s!=b)console.error('clash',o[i].s,'|',b);o[i]={s:b,k}};
Object.values(T.JOKES).flat().forEach(s=>add(s,'j'));for(const k of[0,2,3,4,5,6])Object.values(T.FUNRES[k]).flat().forEach(s=>add(s,'r'));
T.MIND.forEach(m=>{add(`${m.join(' או ')}? לנסות לבחור כולם אותו דבר, בלי לדבר!`,'m');m.forEach(x=>add(x,'o'))});T.ACTS.forEach(s=>add(s,'a'));T.VOTE.forEach(s=>add(s,'v'));T.ALL.forEach(s=>add(s,'l'));T.CHAR.forEach(s=>add('זה היה: '+s,'c'));
add('הצגה בלי מילים! השאר מנחשים בטלפון.','x');add(h.match(/f\.k==0\?'([^']+)'/)[1],'x');[...new Set([...F1,...M1,'ורוד','כחול','לבן','שחור'])].forEach(s=>add(s,'n'));
fs.writeFileSync('/tmp/ph/list.json',JSON.stringify(o));console.log(Object.keys(o).length);
