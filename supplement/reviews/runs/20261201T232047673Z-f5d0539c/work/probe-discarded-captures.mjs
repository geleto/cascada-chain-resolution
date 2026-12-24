import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
if(!global.gc)throw Error('Requires --expose-gc');
const tick=()=>new Promise(setImmediate),collect=async()=>{for(let i=0;i<12;i++){await tick();global.gc()}},observe=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
function setup(config){
 const {mode,route,delivery,keep,reader}=config,ctx={execution:new r.Execution(),errorContext:'discarded Array capture'},w=v=>new r.Chain(v,ctx,mode),clear=c=>r.assignPath(c,[],null,ctx);
 const leaf=function discardedLeaf(){},child={tag:0},raw=[child,'B',leaf],source=w(r.import(raw,ctx)),old=keep==='history'?r.capturePath(source,[],ctx):undefined,alias=w(r.lookupPath(source,[0],ctx));
 const start=Promise.withResolvers(),count=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),body=Promise.withResolvers(),cv=delivery==='ready'?0:delivery==='sync'?ready(0):count.promise??count;
 const edited=w(r.run(source,[],'toSpliced',[start.promise,cv],ctx,{}));
 const required=keep==='point'?w(r.run(edited,[],'at',[2],ctx,{})):undefined;
 if(route==='overwrite')r.assignPath(edited,[2],'T',ctx);
 const entry=route==='entry'?observe(r.enter(edited,[],ctx,{mayPoisonScope:false,maximumCount:1},()=>body.promise)):undefined;
 let cursor,step;if(reader!=='none'){
  const crop=w(r.run(edited,[],'slice',[0,1],ctx,{}));cursor=r.iterate(crop,[],ctx,{windowEnd:1,onSkip(){}});
  if(reader==='issued')step=observe(cursor.next());cursor.return();clear(crop);
 }
 clear(source);clear(edited);
 return{ctx,alias,old,required,start,count,body,entry,step,cursor,refs:{leaf:new WeakRef(leaf),source:new WeakRef(raw),child:new WeakRef(child)}};
}
const rows=[],bad=[];
for(const mode of[1,2])for(const route of['plain','overwrite','entry'])for(const delivery of['ready','sync','native','ordered'])for(const keep of['none','history','point'])for(const reader of['none','returned','issued']){
 const config={mode,route,delivery,keep,reader};let x=setup(config);x.start.resolve(2);x.body.resolve();await tick();await tick();
 const add=(key,pass,actual)=>{if(!pass)bad.push({config,key,actual})};
 add('entry-close',!x.entry||x.entry.done,{});add('prefix-step',!x.step||x.step.done&&!x.step.error,{});
 r.assignPath(x.alias,['tag'],9,x.ctx);
 if(x.step?.done&&!x.step.error){let item=x.step.value.value;add('alias',await r.lookupPath(item,['tag'],x.ctx)===0,{});r.assignPath(item,[],null,x.ctx);item=undefined;x.step=undefined}
 await collect();
 const keepLeaf=keep!=='none';add(keepLeaf?'retained-opposite':route+'-release',!!x.refs.leaf.deref()===keepLeaf,{alive:!!x.refs.leaf.deref()});
 // Required point legitimately owns the selector until it yields the leaf.
 if(x.required&&['native','ordered'].includes(delivery))add('required-pending',r.isPending(r.lookupPath(x.required,[],x.ctx),x.ctx),{});
 x.count.resolve(0);await tick();await tick();
 if(x.required){add('point-value',await r.lookupPath(x.required,[],x.ctx)===x.refs.leaf.deref(),{});r.assignPath(x.required,[],null,x.ctx);x.required=undefined}
 if(x.old){add('history-value',await r.lookupPath(x.old,[2],x.ctx)===x.refs.leaf.deref(),{});r.assignPath(x.old,[],null,x.ctx);x.old=undefined}
 r.assignPath(x.alias,[],null,x.ctx);x.alias=undefined;await collect();
 add('settled-release',!x.refs.leaf.deref()&&!x.refs.source.deref()&&!x.refs.child.deref(),{leaf:!!x.refs.leaf.deref(),source:!!x.refs.source.deref(),child:!!x.refs.child.deref()});
 if(x.cursor)add('return-terminal',(await x.cursor.next()).done,{});rows.push(config);x=undefined;
}
const p=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:rows.length,failed:failures.length,failures:failures.slice(0,24)}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'overwritten-point-release':p('ownership','Retired overwritten point baselines keep no payload recipe while an unused splice count stays pending',['overwrite-release']),
 'closed-entry-release':p('ownership','A closed and discarded bounded entry releases its source before an unused splice count arrives',['entry-release']),
 'plain-discard-opposite':p('ownership','The same partial producer and optional returned cursor without point overwrite or entry release discarded data',['plain-release']),
 'live-capture-opposite':p('ownership','Live historical sources and actually required point futures retain exact data until delivery; every final holder release collects',['retained-opposite','point-value','history-value','settled-release']),
 'discarded-capture-progress':p('progress','Closing unused entries and issued prefix pulls does not wait for count; genuinely required rear point does',['entry-close','prefix-step','required-pending','return-terminal']),
 'discarded-capture-aliases':p('representation and identity','Issued child captures preserve old tag across independently mutated aliases',['alias'])
}}));
