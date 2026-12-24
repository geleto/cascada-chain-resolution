import fs from 'node:fs';
const h=JSON.parse(fs.readFileSync(new URL('./cursor.heapsnapshot',import.meta.url)));
const nf=h.snapshot.meta.node_fields,ef=h.snapshot.meta.edge_fields,nn=nf.length,en=ef.length;
const nt=h.snapshot.meta.node_types[0],et=h.snapshot.meta.edge_types[0],nodes=h.nodes,edges=h.edges,strings=h.strings;
const start=new Uint32Array(nodes.length/nn+1);let edge=0;
for(let i=0;i<nodes.length/nn;i++){start[i]=edge;edge+=nodes[i*nn+nf.indexOf('edge_count')]*en;}start[start.length-1]=edge;
const name=i=>`${nt[nodes[i*nn]]}:${strings[nodes[i*nn+1]]}#${nodes[i*nn+2]}`;
const ename=e=>et[edges[e]]==='element'||et[edges[e]]==='hidden'?String(edges[e+1]):strings[edges[e+1]];
const targets=[];
for(let i=0;i<start.length-1;i++)for(let e=start[i];e<start[i+1];e+=en)if(et[edges[e]]==='property'&&ename(e)==='id'&&strings[nodes[edges[e+2]+1]]==='UNIQUE_EXCLUDED_CHILD')targets.push(i);
const parents=new Int32Array(start.length-1).fill(-1),via=new Int32Array(start.length-1).fill(-1),q=[0];parents[0]=0;
for(let k=0;k<q.length;k++){const i=q[k];for(let e=start[i];e<start[i+1];e+=en){if(et[edges[e]]==='weak'||ename(e)?.includes('part of key'))continue;const dest=edges[e+2]/nn;if(parents[dest]>=0)continue;parents[dest]=i;via[dest]=e;q.push(dest);}}
for(const target of targets){const path=[];let i=target;while(i&&parents[i]>=0){path.push(`${name(parents[i])} --${et[edges[via[i]]]}:${ename(via[i])}--> ${name(i)}`);i=parents[i];}console.log(path.reverse().join('\n'));}

