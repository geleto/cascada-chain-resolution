import * as D from "./describe.js"

// Only arity and the issued operation enter this pass. The returned
// description also tells preparation which positions can be payloads.
export function lower(name,arity) {
    const edit=(op,roles,port=D.RECEIVER,dense=false,signed=false,counted=false) =>
        D.description(D.EDIT,op,roles,port,dense,signed,counted)
    const all=role=>Array(arity).fill(role)
    const control=()=>all(D.CONTROL)
    switch (name) {
    case "concat": return edit(D.JOIN,all(D.PART),D.RESULT)
    case "slice":
    case "sliceCount": return edit(D.SELECT,control(),D.RESULT,false,false,name==="sliceCount")
    case "splice":
    case "toSpliced": {
        const parts=all(D.ITEM)
        parts.fill(D.CONTROL,0,Math.min(2,arity))
        return edit(D.REPLACE,parts,name==="splice" ? D.BOTH : D.RESULT,name==="toSpliced")
    }
    case "reverse": return edit(D.REFLECT,[])
    case "toReversed": return edit(D.REFLECT,[],D.RESULT,true)
    case "with": return edit(D.ASSIGN,[D.CONTROL,D.ITEM],D.RESULT,true,true)
    case "setAt": return edit(D.ASSIGN,[D.CONTROL,D.ITEM],D.RECEIVER,false,true)
    case "deleteAt": return edit(D.REMOVE,[D.CONTROL],D.RECEIVER,false,true)
    case "growTo":
    case "growBy": return edit(D.GROW,[D.CONTROL],D.RECEIVER,false,false,name==="growBy")
    case "trimTo":
    case "trimBy": return edit(D.TRIM,[D.CONTROL],D.RECEIVER,false,false,name==="trimBy")
    case "push": return edit(D.APPEND,all(D.ITEM))
    case "unshift": return edit(D.PREPEND,all(D.ITEM))
    case "pop": return edit(D.TAKE_LAST,[])
    case "shift": return edit(D.TAKE_FIRST,[])
    case "fill":
    case "fillCount": return edit(D.FILL,[D.ITEM,...control().slice(1)],D.RECEIVER,false,false,name==="fillCount")
    case "copyWithin":
    case "copyWithinCount": return edit(D.COPY,control(),D.RECEIVER,false,false,name==="copyWithinCount")
    case "flat": return D.description(D.FLAT,D.EXPAND,control(),D.RESULT)
    case "sort":
    case "toSorted": return D.description(D.SORT,D.PERMUTE,all(D.COMPARATOR),
        name==="sort" ? D.RECEIVER : D.RESULT,name==="toSorted")
    }
    throw new Error("Unimplemented Array operation: "+name)
}

export const assignment=D.description(D.EDIT,D.ASSIGN,[D.KEY,D.ITEM],D.RECEIVER)
export const deletion=D.description(D.EDIT,D.REMOVE,[D.KEY],D.RECEIVER)
export const lengthWrite=D.description(D.EDIT,D.LENGTH,[D.CONTROL],D.RECEIVER)
export const repair=D.description(D.EDIT,D.REPAIR,[],D.RECEIVER)
export const open=D.description(D.OPEN,D.ISSUE,[],D.RECEIVER)
export const missing=D.description(D.OPEN,D.MISSING_PART,[D.ITEM],D.RECEIVER)
