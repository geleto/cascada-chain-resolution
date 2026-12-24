import {r,modes,context,observe,status,flush,normalize,assert,mutation} from './probe-lib.mjs';
import fs from 'node:fs';
const failures=[];let checkpoints=0, cases=0;
let seed=0x29f37; const random=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)%n};
const args=[-4,-2,-1,0,1,2,3,4,6,Infinity];
const consumers=[
 ['point0',(a,c)=>r.lookupPath(a,[0],c)], ['point2',(a,c)=>r.lookupPath(a,[2],c)],
 ['last',(a,c)=>r.run(a,[],'at',[-1],c,{})], ['length',(a,c)=>r.lookupPath(a,['length'],c)],
 ['includes',(a,c)=>r.run(a,[],'includes',['C',1],c,{})],
 ['indexOf',(a,c)=>r.run(a,[],'indexOf',['C'],c,{})],
 ['lastIndexOf',(a,c)=>r.run(a,[],'lastIndexOf',['C',-2],c,{})],
 ['export',(a,c)=>r.export(a,[],c)], ['join',(a,c)=>r.run(a,[],'join',['|'],c,{})],
 ['hasError',(a,c)=>r.hasError(a,[],c)],['getErrors',(a,c)=>r.getErrors(a,[],c)],
 ['cursor',(a,c)=>{let end=1;const cur=r.iterate(a,[],c,{windowEnd:end,onSkip(_first,_last,_cause,count){cur.setWindow(0,end+=count);}});const result=cur.next().then(async step=>step.done?{done:true}:{index:await step.index,value:await r.export(step.value,[],c)});return result;}],
];
function make(p,mode) {
 const ctx=context('readers'), controls=Array.from({length:4},()=>Promise.withResolvers());
 const wrap=v=>new r.Chain(v,ctx,mode); let a=wrap(p.base.slice());
 const input=x=>typeof x==='object'&&x?.q!==undefined?controls[x.q].promise:x;
 for(const op of p.ops) {
  if(op.method==='assign'){r.assignPath(a,[op.at],input(op.value),ctx);}
  else if(op.method==='delete'){r.deletePath(a,[op.at],ctx);}
  else a=wrap(r.run(a,[],op.method,op.args.map(input),ctx,{}));
 }
 return {ctx,a,controls,deliver(q,v){controls[q].resolve(v?.fail?r.validationError(v.fail,{execution:ctx.execution,errorContext:v.fail},r.ERROR_KIND.OperationInputFailed):v);}};
}
const programs=[];
for(let i=0;i<180;i++){
 const ops=[];
 const type=random(3);
 if(type===0)ops.push({method:'concat',args:[{q:0},['C']]});
 if(type===1)ops.push({method:'toSpliced',args:[{q:0},{q:1},'X']});
 if(type===2)ops.push({method:'copyWithin',args:[{q:0},{q:1},3]});
 for(let j=0;j<1+random(3);j++){
  const m=random(9),x=args[random(args.length)],y=args[random(args.length)];
  ops.push(m===0?{method:'slice',args:[x,y]}:m===1?{method:'toReversed',args:[]}:m===2?{method:'fill',args:['Y',x,{q:2}]}:m===3?{method:'copyWithin',args:[x,0,{q:2}]}:m===4?{method:'toSpliced',args:[{q:2},1,'Z']}:m===5?{method:'assign',at:'length',value:4}:m===6?{method:'delete',at:2}:m===7?{method:'concat',args:[['D']]}:{method:'slice',args:[0,1]});
 }
 const values=type===0?[random(2)?['B']:[],1,random(5),0]:[args[random(args.length)],random(4),random(5),0];
 if(process.env.AUDIT_FAILURES)values[random(3)]={fail:'failed-'+i};
 const order=random(2)?[0,1,2]:[2,1,0];
 programs.push({base:i%3===0?['A',,'C']:['A','B','C'],ops,values,order});
}
if(process.env.AUDIT_CASE)programs.splice(0,programs.length,JSON.parse(process.env.AUDIT_CASE));
for(const [mn,mode]of modes) for(let pi=0;pi<programs.length;pi++)for(const [cn,consume]of consumers){
 const p=programs[pi], early=make(p,mode), both=make(p,mode);
 const old=observe(consume(early.a,early.ctx)), paired=observe(consume(both.a,both.ctx));
 for(let step=0;step<p.order.length;step++){
  const q=p.order[step]; for(const run of [early,both])run.deliver(q,p.values[q]);
  await flush();
  // The early-only execution is sampled BEFORE any fresh observation elsewhere.
  const before=status(old), bbefore=status(paired);
  const fresh=make(p,mode);
  for(let past=0;past<=step;past++){fresh.deliver(p.order[past],p.values[p.order[past]]);await flush();}
  const now=observe(consume(fresh.a,fresh.ctx)), bnow=observe(consume(both.a,both.ctx));
  await flush();checkpoints++;
  const after=status(now);
  if(before.state==='pending'&&after.state!=='pending'||before.state!=='pending'&&after.state!=='pending'&&JSON.stringify(before)!==JSON.stringify(after)){
   const f={mn,pi,cn,step,p,before,fresh:after,pairedBefore:bbefore,pairedAfter:status(paired),newPaired:status(bnow)};failures.push(f);console.log('DIFFERENCE '+JSON.stringify(f));
  }
 }
 cases++;
 if(failures.length>=12)break;
}
fs.writeFileSync(new URL(process.env.AUDIT_FAILURES?'./readers-failures-credited-results.json':'./readers-credited-results.json',import.meta.url),JSON.stringify({cases,checkpoints,failures},null,2));
console.log(JSON.stringify({cases,checkpoints,failures:failures.length}));
