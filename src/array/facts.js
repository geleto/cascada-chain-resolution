// Captured uses. Outcomes apply to one control *after* its conversion.
// They never describe an execution or a product of choices.
import { union, block, common, evidence, combine, alternative, identities } from "./evidence.js"

export const OK=1, ORDINARY=2, SKIP=4
export const NUMBER=1, STRING=2, BOOLEAN=4, OTHER=8, ANY=NUMBER|STRING|BOOLEAN|OTHER
export const MISSING=1, LOST=2
export const ORDERED=1, PREFIX=2, COMPLETE=3
export const WAIT=Object.freeze({pending:true})
export const HOLE=Object.freeze({present:false})
export const ABSENT=Object.freeze({present:false, outside:true})

// Compare one field after projecting each alternative. For example,
// two different input widths can select the same empty output.
export function agree(values) {
    return values.every(v=>Object.is(v,values[0])) ? values[0] : WAIT
}

export function payload(value) {
    return {present:true,value}
}

export function held(blockers,domain=ANY,outcomes=OK|ORDINARY|SKIP) {
    return {present:true,blockers,domain,outcomes}
}

export function failed(origins,domain=ANY,outcomes=ORDINARY,diagnostic) {
    return {present:true,origins,domain,outcomes,diagnostic}
}

export function marker(origins,role,structural=origins) {
    return {...failed(origins),role,structural}
}

export function flag(cell,ownFailure) {
    return {...cell,ownFailure}
}

export function clear(cell) {
    if (!cell.ownFailure) return cell
    const {ownFailure,...occupant}=cell
    return occupant
}

export function dense(cell) {
    if (cell.present) return cell
    if (cell.choices) return reduceUses(cell,dense,choice)
    return {...cell,present:true}
}

export function domainOf(value) {
    switch (typeof value) {
    case "number": return NUMBER
    case "string": return STRING
    case "boolean": return BOOLEAN
    default: return OTHER
    }
}

export const options = use => use.outcomes ?? OK
export const failure = use => !(options(use)&OK)
export const veto = use => options(use)===SKIP
export const permission = use => options(use)===SKIP ? true : options(use)&SKIP ? WAIT : false
export const scalar = use => use.domain !== undefined && !(use.domain & OTHER)
export const keyOf = use => use.domain ?? domainOf(use.value)

// The producer performs validation. A fresh filter transforms that
// result, never the shared diagnostic. A fallback is an already checked
// success. Preserve only the dependencies this use still needs.
export function expected(input,domain,fallback) {
    if (failure(input)) {
        if (fallback) return fallback
        if (input.choices) return reduceUses(input,x=>expected(visible(x),domain),choice)
        const result=failed(input.origins,domain,SKIP,input.diagnostic)
        if (input.original) result.original=input.original
        if (input.blockers) result.blockers=input.blockers
        if (input.producer) result.producer=input.producer
        return result
    }
    if (input.blockers) return held(input.blockers,domain,fallback ? OK : OK|SKIP)
    return input
}

function equal(a,b) {
    return a===b || a?.size!==undefined && a.size===b?.size && common(a,b)?.size===a.size
}

// Publication and view changes can give two captures distinct identities
// while both still share every placement. Anonymous captures use the
// captured version itself until the owner supplies a publication key.
const identity=x=>x.id ?? x.array ?? x.record

// A provider can give the same captured Array a different projection.
// Preserve the issuance identity even when it was implicit on the input.
export function projectedArray(use,array) {
    return {...use,id:identity(use),array}
}

export function sameIdentity(a,b) {
    if (a===b) return true
    if (a.id===WAIT || b.id===WAIT) return WAIT
    return identity(a)===identity(b)
}

// D5 is stricter than diagnostic equality. Test origins only after the
// cheaper fields, and never flatten either use for the comparison.
export function agrees(a,b) {
    if (a===b) return true
    if (a===WAIT || b===WAIT || a.choices || b.choices || a.selector || b.selector) return false
    return Object.is(a.value,b.value) && (!(a.array || b.array || a.record || b.record) || sameIdentity(a,b)===true) &&
        a.domain===b.domain && options(a)===options(b) &&
        a.blockers===b.blockers && a.producer===b.producer && a.repair===b.repair && a.diagnostic===b.diagnostic &&
        a.disposition===b.disposition && equal(a.original ?? a.origins,b.original ?? b.origins)
}

// After complete collection the provider supplies the retained leaf or
// compound and its representatives. Earlier independent selections keep
// their own evidence. Do not retain spent uses through a displayed leaf.
export function delivered(use,diagnostic,representatives) {
    const result=failed(representatives,use.domain,options(use),diagnostic)
    if (use.original || use.origins.size!==representatives.size)
        result.original=use.original ?? identities(use.origins)
    if (use.disposition) result.disposition=use.disposition
    if (use.producer) result.producer=use.producer
    return result
}

export function visible(cell) {
    return cell.ownFailure ?? cell
}

export function sources(cell) {
    let refs=cell.origins
    if (cell.members) refs=union(refs,cell.members)
    if (cell.structural && cell.structural!==refs) refs=union(refs,cell.structural)
    if (cell.ownFailure) refs=union(refs,cell.ownFailure.origins)
    return refs
}

// Destructive recovery consumes status and occupant together. Each
// can still owe a cause even when the visible failure is certain.
export function sourceBlockers(cell) {
    // A choice of successful scalar uses can vary in value but
    // contributes no Error to a destructive recovery.
    if (cell.choices && options(cell)===OK && scalar(cell)) return
    let pending=cell.blockers
    if (cell.members?.blockers) pending=block(pending,cell.members.blockers)
    if (cell.structural?.blockers) pending=block(pending,cell.structural.blockers)
    if (cell.ownFailure?.blockers) pending=block(pending,cell.ownFailure.blockers)
    return pending
}

// Value agreement alone cannot establish the identity of a moving
// occurrence. A fixed slot can still bind by position.
export function unnamed(x) {
    if (x?.token===undefined) return x
    const {token,coordinate,relativeStep,...cell}=x
    return cell
}

// One selector is retained iff the selected *use* still differs.
// A narrower observer can obtain agreement without acquiring that duty.
export function choice(a,b,selector) {
    if (a===b) return a
    if (a.present===b.present && a.outside===b.outside && a.ownFailure===b.ownFailure && a.members===b.members &&
        a.role===b.role && a.structural===b.structural && a.mayMark===b.mayMark && agrees(a,b))
        return a.token===b.token && a.coordinate===b.coordinate ? a : unnamed(a)
    const x=a.agreed ?? visible(a), y=b.agreed ?? visible(b)
    const markedA=a.marked ?? !!a.structural, markedB=b.marked ?? !!b.structural
    const commonUse=agrees(x,y)
    const shared=common(x.origins,y.origins)
    const sameFailure=failure(x) && failure(y) && shared && !x.blockers && !y.blockers &&
        shared.size===x.origins.size && shared.size===y.origins.size
    return {
        choices:[a,b], selector,
        present:a.present===b.present ? a.present : undefined,
        domain:keyOf(x)|keyOf(y),outcomes:options(x)|options(y),
        origins:shared, structural:common(a.structural,b.structural),
        marked:markedA && markedB, mayMark:markedA || markedB || a.mayMark || b.mayMark,
        diagnostic:x.diagnostic===y.diagnostic ? x.diagnostic : undefined,
        blockers:commonUse ? x.blockers : sameFailure ? undefined : block(selector,block(x.blockers,y.blockers)),
        disposition:options(x)===options(y) ? block(x.disposition,y.disposition) : selector,
        agreed:commonUse ? x : undefined
    }
}

// A held selection may follow another one. This is a DAG of remaining
// suppliers, not a tree of possible executions. Do not recurse down a
// command history or revisit a shared supplier in the same reduction.
export function reduceUses(root,read,meet) {
    if (!root.choices) return read(root)
    const done=new Map(), stack=[root]
    while (stack.length) {
        const node=stack.at(-1)
        if (node.choices) {
            const [a,b]=node.choices
            if (!done.has(a)) {stack.push(a);continue}
            if (!done.has(b)) {stack.push(b);continue}
            done.set(node,meet(done.get(a),done.get(b),node.selector))
        } else done.set(node,read(node))
        stack.pop()
    }
    return done.get(root)
}

// A packed region can guarantee presence without deciding which
// supplier occupies a slot. Keep that selector distinct from payload
// blockers on a known placement.
export function unresolvedSlot(selector,present,mayMark) {
    return {...held(selector),selector,present:present ? true : undefined,mayMark}
}

export function needsSelection(cell) {
    return cell.choices || cell.selector || cell.present===undefined
}

export function placementBlockers(cell) {
    return block(cell.selector,cell.blockers)
}

// Deletion, reversal and sparse copying all consume an own flag,
// including on a hole. Keep the deciding selector on possible activity.
export function occupied(x) {
    if (!x || x.present || x.ownFailure) return !!x
    if (!x.choices) return x.present===false ? false : x.blockers
    return reduceUses(x,occupied,(a,b,selector)=>a===b ? a :
        block(selector,block(a===true ? undefined : a || undefined,b===true ? undefined : b || undefined)))
}

export function selected(cell) {
    if (!cell.choices) return visible(cell)
    return cell.agreed ?? WAIT
}

// Collapse a collection of *failed uses* to one result use. One skippable
// control prevents this operation. Only all-skippable contributors give
// its direct failure permission to prevent the next operation.
export function failures(controls,domain=ANY) {
    let vetoed=false, certain=false, ordinary=false, possibleOrdinary=false, possibleSkip=false
    let refs, possible, blockers, disposition, original, vetoBlockers
    for (const control of controls) {
        const outcomes=options(control)
        if (outcomes===OK) continue
        vetoed ||= outcomes===SKIP
        if (outcomes&SKIP && outcomes!==SKIP)
            vetoBlockers=block(vetoBlockers,control.disposition ?? control.blockers)
        ordinary ||= outcomes===ORDINARY
        possibleOrdinary ||= !!(outcomes&ORDINARY)
        possibleSkip ||= !!(outcomes&SKIP)
        certain ||= !(outcomes&OK)
        if (original || control.original)
            original=union(original ?? identities(refs),control.original ?? identities(control.origins))
        refs=union(refs,control.origins)
        possible=union(possible,control.possible ?? control.origins)
        blockers=block(blockers,control.blockers)
        if (outcomes&ORDINARY) disposition=block(disposition,control.disposition ?? control.blockers)
    }
    const outcomes=(certain ? 0 : OK) | (possibleOrdinary ? ORDINARY : 0) | (!ordinary && possibleSkip ? SKIP : 0)
    const result=failed(refs,domain,outcomes)
    if (original) result.original=original
    if (possible!==refs) result.possible=possible
    if (blockers) result.blockers=blockers
    if (disposition && !ordinary && possibleSkip) result.disposition=disposition
    return {vetoed,vetoBlockers:vetoed ? undefined : vetoBlockers,result}
}

// Boolean and exact collection can finish at different transitions.
export function evidenceOf(cell) {
    // A retained flag masks the ordinary occupant (including a pending
    // occupant). The structural duty survives that mask. Destructive
    // recovery uses sources() instead, since it consumes both roles.
    if (cell.ownFailure)
        return combine(evidenceOf(cell.ownFailure),cell.structural && evidence(cell.structural))
    if (cell.choices) return reduceUses(cell,evidenceOf,alternative)
    const refs=union(cell.origins,cell.members)
    return refs || cell.blockers && options(cell)!==OK ?
        evidence(refs,union(refs,cell.possible),cell.blockers) : undefined
}

export function compare(cell,needle,strict=false) {
    if (strict && cell.present===false) return false
    const use=cell.agreed ?? visible(cell)
    if (!cell.choices && !cell.structural && !cell.ownFailure && !(keyOf(use)&keyOf(needle))) return false
    if (strict && cell.present===undefined && !cell.choices) return WAIT
    const left=cell.choices
    if (needle.agreed) needle=needle.agreed
    // An unresolved selection on both sides can still require their
    // correlation. Never form a product of two independent supplier sets.
    if (left && needle.choices) return WAIT
    if (left) return reduceUses(cell,x=>compare(x,needle,strict),sameComparison)
    if (needle.choices) return reduceUses(needle,x=>compare(cell,x,strict),sameComparison)
    if (use.blockers || needle.blockers) return WAIT
    if (failure(use) || failure(needle)) return union(use.origins,needle.origins) ?? WAIT
    if (use.array || needle.array || use.record || needle.record) return sameIdentity(use,needle)
    return use.value===needle.value || (!strict && Number.isNaN(use.value) && Number.isNaN(needle.value))
}

function sameComparison(a,b) {
    if (a===b) return a
    return a?.size && b?.size && equal(a,b) ? a : WAIT
}
