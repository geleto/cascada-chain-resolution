import {K,world,watch,control,tick} from './public.mjs'
const labels=['receive fill','export fill result','capture after fill','receive copyWithin','export copyWithin result','capture after copy','clone historical holder','delete index 1','point and exact queries']
async function program(f,mask,kind='native',flag=false,rev=true,mode=2,cross=false,editIndex=1){
 const w=world(cross?1:mode),ctx=w.op,err=K.validationError('mark',ctx('mark'),K.ERROR_KIND.OperationInputFailed)
 const a=w.chain(['A','B',,]);if(flag)K.poisonPath(a,[1],err,ctx('mark'))
 const cc=['X',1,0,1,0,2].map((v,i)=>control(mask&(1<<i)?kind:'ready',v)), args=cc.map(c=>c.input)
 const wrap=v=>w.chain(v,mode), clone=h=>K.capturePath(h,[],ctx('capture'),mode)
 const is=i=>f&(1<<i)
 const receipts=[]
 const fill=w.call(a,'fill',args.slice(0,3),true)
 if(is(0)||is(1)){const h=wrap(fill);if(is(1))receipts.push(w.exp(h))}
 const b=is(2)?clone(a):a
 const copy=w.call(b,'copyWithin',args.slice(3),true)
 if(is(3)||is(4)){const h=wrap(copy);if(is(4))receipts.push(w.exp(h))}
 const live=is(5)?clone(b):b
 const old=is(6)?clone(live):live
 if(is(7))K.deletePath(live,[editIndex],ctx('delete'))
 const seen=watch(w.exp(old))
 if(is(8)){receipts.push(w.read(old,2),K.getErrors(old,[],ctx('errors')))}
 for(const c of rev?cc.toReversed():cc){c.release();await Promise.resolve()}
 const a1=await seen.done,a2=await w.exp(old),p=await w.read(old,2)
 await Promise.all(receipts)
 const fmt=v=>v===err?'E':v
 return {f,mask,kind,flag,rev,mode,cross,editIndex,early:fmt(a1),late:fmt(a2),point:fmt(p),bad:JSON.stringify(fmt(a1))!==JSON.stringify(fmt(a2))}
}
const args=process.argv.slice(2)
if(args[0]==='scan'){
 const arr=[]
 for(let f=0;f<512;f++){
   if(f&128&&!(f&64))continue
   const v=await program(f,Number(args[1]||63))
   if(v.bad)arr.push(f)
 }
 const minimal=arr.filter(f=>arr.every(g=>g===f||(g&f)!==g))
 for(const f of minimal)console.log(JSON.stringify({f,features:labels.filter((_,i)=>f&(1<<i)),masks:await masks(f)}))
}else if(args[0]==='masks'){console.log(await masks(+args[1]))}
else console.log(JSON.stringify(await program(+(args[0]??511),+(args[1]??63),args[2],args[3]==='flag',args[4]!=='forward',+(args[5]??2),args[6]==='cross',+(args[7]??1))))
async function masks(f){
 const found=[]
 for(let m=0;m<64;m++)if((await program(f,m)).bad)found.push(m)
 return found.filter(m=>found.every(n=>n===m||(m&n)!==n))
}