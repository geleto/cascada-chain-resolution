// The bit formula stays in the test. Build a plane with ordinary
// singleton losses, concatenation and a length-preserving flat image.
import * as S from "../../src/array/scatter.js"

export const range=n=>Array.from({length:n},(_,i)=>i)
export const bits=d=>range(d).map(i=>[[i,1]])

export function plane(d,width,column,clause,ref) {
    let length=width,set=S.loss(undefined,width,ref,column,column)
    const fields=new Map(clause)
    for (let i=0;i<d;i++) {
        const bit=fields.get(i)
        set=S.expand([{length,set:bit===1 ? undefined : set},
            {length,set:bit===0 ? undefined : set}],length*2)
        length*=2
    }
    return {length,width:length,set}
}

export const overlay=(outer,part)=>S.flatten(outer,[part],part.length)
