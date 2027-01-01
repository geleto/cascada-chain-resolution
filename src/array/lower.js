import * as D from "./describe.js"

// Only arity and the issued operation enter this pass. The returned
// description also tells preparation which positions can be payloads.
const edit=(op,roles,port=D.RECEIVER,dense=false,signed=false,counted=false) =>
    D.description(D.EDIT,op,roles,port,dense,signed,counted)
const controls=(n,limit)=>Array(Math.min(limit,n)).fill(D.CONTROL)
const search=op=>n=>D.reader(op,n>1 && op!==D.LAST_OFFSET ? [D.NEEDLE,D.CONTROL] : [D.NEEDLE])
const splice=dense=>n=>edit(D.REPLACE,Array(n).fill(D.ITEM).fill(D.CONTROL,0,2),
    dense ? D.RESULT : D.BOTH,dense)
const select=counted=>n=>edit(D.SELECT,controls(n,2),D.RESULT,false,false,counted)
const change=(op,counted=false)=>()=>edit(op,[D.CONTROL],D.RECEIVER,false,false,counted)
const fill=counted=>n=>edit(D.FILL,[D.ITEM,...controls(n,3).slice(1)],D.RECEIVER,false,false,counted)
const copy=counted=>n=>edit(D.COPY,controls(n,3),D.RECEIVER,false,false,counted)
const sort=dense=>n=>D.description(D.SORT,D.PERMUTE,n ? [D.COMPARATOR] : [],
    dense ? D.RESULT : D.RECEIVER,dense)

// The same vocabulary determines dispatch and read-only property names.
// View filters use separate syntax and do not reserve Array properties.
const methods=Object.freeze({
    at:()=>D.reader(D.AT,[D.CONTROL]),
    hasOwnAt:()=>D.reader(D.OWN,[D.CONTROL]),
    lengthAtLeast:()=>D.reader(D.AT_LEAST,[D.CONTROL]),
    loopLength:()=>D.reader(D.LOOP_LENGTH,[]),
    includes:search(D.INCLUDES),
    indexOf:search(D.FIRST),
    lastIndexOf:search(D.LAST),
    lastOffsetOf:search(D.LAST_OFFSET),
    join:n=>D.reader(D.TEXT,controls(n,1)),
    toString:()=>D.reader(D.TEXT,[]),
    concat:n=>edit(D.JOIN,Array(n).fill(D.PART),D.RESULT),
    slice:select(false), sliceCount:select(true),
    splice:splice(false), toSpliced:splice(true),
    reverse:()=>edit(D.REFLECT,[]),
    toReversed:()=>edit(D.REFLECT,[],D.RESULT,true),
    with:()=>edit(D.ASSIGN,[D.CONTROL,D.ITEM],D.RESULT,true,true),
    setAt:()=>edit(D.ASSIGN,[D.CONTROL,D.ITEM],D.RECEIVER,false,true),
    deleteAt:()=>edit(D.REMOVE,[D.CONTROL],D.RECEIVER,false,true),
    resize:change(D.RESIZE),
    growTo:change(D.GROW), growBy:change(D.GROW,true),
    trimTo:change(D.TRIM), trimBy:change(D.TRIM,true),
    push:n=>edit(D.APPEND,Array(n).fill(D.ITEM)),
    unshift:n=>edit(D.PREPEND,Array(n).fill(D.ITEM)),
    pop:()=>edit(D.TAKE_LAST,[]),
    shift:()=>edit(D.TAKE_FIRST,[]),
    fill:fill(false), fillCount:fill(true),
    copyWithin:copy(false), copyWithinCount:copy(true),
    flat:n=>D.description(D.FLAT,D.EXPAND,controls(n,1),D.RESULT),
    sort:sort(false), toSorted:sort(true)
})

export function lower(name,arity) {
    if (Object.hasOwn(methods,name)) return methods[name](arity)
    switch (name) {
    case "ordered": return D.reader(D.VIEW,[],D.ORDERED)
    case "prefix": return D.reader(D.VIEW,[],D.PREFIX)
    case "complete": return D.reader(D.VIEW,[],D.COMPLETE)
    }
    throw new Error("Unimplemented Array operation: "+name)
}

export const assignment=D.description(D.EDIT,D.ASSIGN,[D.KEY,D.ITEM],D.RECEIVER)
export const deletion=Object.freeze({...D.description(D.EDIT,D.REMOVE,[D.KEY],D.RECEIVER),
    readOnly:key=>key==="length" || Object.hasOwn(methods,key)})
export const repair=D.description(D.EDIT,D.REPAIR,[],D.RECEIVER)
export const open=D.description(D.OPEN,D.ISSUE,[],D.RECEIVER)
export const missing=D.description(D.OPEN,D.MISSING_PART,[D.ITEM],D.RECEIVER)
