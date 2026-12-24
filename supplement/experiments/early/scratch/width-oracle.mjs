import {r,context,observe,flush,assert} from './probe-lib.mjs';
import fs from 'node:fs';
let seed=0x83fe71;const random=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)%n;};
let checkpoints=0,answers=0;const faults=[];
function envelope(base,ops,delivered){
 let sizes=new Set([base]);
 for(const op of ops){
  const next=new Set();
  for(const n of sizes){
   const starts=typeof op.s==='number'?[op.s]:delivered.has(op.s)?[delivered.get(op.s)]:Array.from({length:n+1},(_,i)=>i);
   for(const raw of starts){const s=raw<0?Math.max(0,n+raw):Math.min(raw,n);
    const counts=typeof op.d==='number'?[op.d]:delivered.has(op.d)?[delivered.get(op.d)]:[0,n];
    for(const d of counts) next.add(n-Math.min(Math.max(d,0),n-s)+op.add);
   }
  }sizes=next;
 }
 return [Math.min(...sizes),Math.max(...sizes)];
}
function setup(program){
 const ctx=context('width-oracle'),signals=new Map();
 const input=x=>typeof x==='number'?x:(signals.has(x)||signals.set(x,Promise.withResolvers()),signals.get(x).promise);
 let a=new r.Chain(Array.from({length:program.base},(_,i)=>i),ctx,r.CHAIN_MODE.Unordered);const versions=[];
 for(const op of program.ops){a=new r.Chain(r.run(a,[],'toSpliced',[input(op.s),input(op.d),...Array(op.add).fill('X')],ctx,{}),ctx);versions.push(a);}
 return {ctx,signals,versions};
}
function question(run,at,k){const small=new r.Chain(r.run(run.versions[at],[],'slice',[0,k],run.ctx,{}),run.ctx);return observe(r.lookupPath(small,['length'],run.ctx));}
for(let p=0;p<180;p++){
 const program={base:2+random(5),ops:[]},events=[];
 for(let i=0;i<2+random(5);i++){
  const s=random(3)?'s'+i:random(8)-3,d=random(3)?'d'+i:random(4);
  program.ops.push({s,d,add:random(3)});
  if(typeof s==='string')events.push([s,random(8)-2]);
  if(typeof d==='string')events.push([d,random(4)]);
 }
 if(p%3===1)events.reverse();else if(p%3===2)events.sort((a,b)=>a[0].charCodeAt(0)-b[0].charCodeAt(0));
 const run=setup(program),delivered=new Map(),held=[];
 for(let at=0;at<program.ops.length;at++)for(let k=1;k<=program.base+2*program.ops.length+1;k++)held.push({at,k,o:question(run,at,k)});
 for(const [key,val]of events){
  delivered.set(key,val);run.signals.get(key).resolve(val);await flush();
  for(const h of held){
   const [lo,hi]=envelope(program.base,program.ops.slice(0,h.at+1),delivered),wantlo=Math.min(lo,h.k),wanthi=Math.min(hi,h.k);
   checkpoints++;
   if(h.o.state==='fulfilled'&&(h.o.value<wantlo||h.o.value>wanthi))faults.push({type:'unsound',program,events:[...delivered],h:{at:h.at,k:h.k},wantlo,wanthi,actual:h.o.value});
   // Only require exact fresh/early agreement; a generic interval envelope
   // is a soundness oracle, not a new requirement for a global proof solver.
   if(wantlo===wanthi){
    const fresh=setup(program);for(const [x,y]of delivered){fresh.signals.get(x).resolve(y);await flush();}
    const now=question(fresh,h.at,h.k);await flush();
    if(now.state==='fulfilled'&&h.o.state==='pending')faults.push({type:'stranded',program,events:[...delivered],h:{at:h.at,k:h.k},wantlo,wanthi,actual:now.value});
    if(h.o.state==='fulfilled')answers++;
   }
  }
  if(faults.length)break;
 }
 if(faults.length)break;
}
fs.writeFileSync(new URL('./width-oracle-results.json',import.meta.url),JSON.stringify({checkpoints,answers,faults},null,2));
console.log(JSON.stringify({checkpoints,answers,faults},null,2));
