// Pure boundary decisions on the finite grammar. Status is distinct from
// ordinary Error data. No kernel ownership, entry gates or host invocation.
import { Site, failed, report } from './uses.mjs'
import { Sequence, Masked, literal, nativeExport, prepareHost, repair, version, placementAt, entries } from './data.mjs'
import { bracket } from './points.mjs'
import { methods, mutators, run } from './index.mjs'

const array = v => v instanceof Sequence
const unmask = v => v instanceof Masked ? v.data : v
export const lookup = v => v instanceof Masked ? v.flag : array(v) && v.status ? v.status : v
const blocked = v => failed(lookup(v))

function get(parent,key) {
    if (array(parent)) {
        if (key === 'length') return parent.length
        const c = parent.cells[key]
        return c?.flag ? new Masked(c.data,c.flag,c.present) : c?.data
    }
    return placementAt(parent,key)?.value
}

function put(parent,key,child) {
    if (array(parent)) {
        const cells = parent.cells.slice()
        const previous = cells[key]
        cells[key] = { ...previous, data:unmask(child), flag:child instanceof Masked ? child.flag : null }
        return version(parent,{cells})
    }
    const previous = get(parent,key)
    if (child instanceof Masked && !placementAt(parent,key)) child = new Masked(child.data,child.flag,false)
    const out = Object.fromEntries(entries(parent))
    if (previous instanceof Masked && !previous.present && child === undefined) {
        delete out[key]
        return out
    }
    return { ...out, [key]:child }
}

export function capture(root, path = [], placement = true, source = 'lookup') {
    let v = root
    for (const key of path) {
        v = lookup(v)
        if (failed(v)) return v
        // A broken prefix never consumes its suffix, even a failed key.
        if (v == null) return new Site(source).failure('NullLookup')
        if (typeof v !== 'object') return new Site(source).failure('ScalarLookup')
        if (failed(key)) return key
        if (typeof key !== 'string' && typeof key !== 'number') return new Site(source).failure('InvalidPathSegment')
        v = get(v,key)
    }
    return placement ? v : lookup(v)
}

export function restore(value,limit,options) {
    return repair(unmask(value),limit,options)
}

function block(value,cause) {
    return new Masked(value,report([cause]))
}

function miss(owner, cause) {
    return version(owner,{ rejects:[...owner.rejects,report([cause])] })
}

// Path selects the receiver (or installation parent for assign/delete).
// Key carries *only* the compiler's final-key fact. A computed earlier
// segment never changes the interpretation of a final static length.
export function command(root,path,name,args = [],options = {}) {
    const { source = name, site = new Site(source), scope = path.length, preflight = null,
        limit, staticKey = false, repairFirst = false, bang = name === 'host' || mutators.has(name) } = options
    const ack = name === 'assign' || name === 'delete'
    const fixing = name === 'repair'
    const mutating = ack || fixing || bang || name === 'flag'
    const publications = [], writes = []
    let veto = false, error = null, result, actions = [], called = false
    function fail(value,i,cause) {
        result = cause
        if (fixing || !mutating || repairFirst && i < scope) return value
        error = cause
        return i <= scope ? block(value,cause) : value
    }
    function visit(value,i,present = true) {
        if (i === path.length && name === 'flag') {
            result = args[0]
            writes.push('flag:'+path.join('.'))
            return block(unmask(value),result)
        }
        if (i === scope && preflight) {
            result = preflight
            if (fixing || repairFirst || !mutating || blocked(value)) return value
            return block(value,preflight)
        }
        if (i === scope && repairFirst) {
            const fixed = restore(value,limit,options)
            if (!Object.is(fixed,value)) publications.push('repair')
            value = fixed
        }
        if (i === path.length && fixing) return restore(value,limit,options)
        if (blocked(value)) {
            result = lookup(value)
            return value
        }
        if (value==null || typeof value !== 'object') {
            if (i<path.length || ack) return fail(value,i,site.failure(value==null ? 'NullLookup' : 'ScalarLookup'))
            // Absent and present undefined both read as undefined. Only
            // the latter selects a receiver for method dispatch.
            const kind = !present ? 'NullLookup' : bang ? 'UnsupportedMutation' :
                typeof value === 'string' ? 'MissingFunction' : 'NotAFunction'
            return fail(value,i,site.failure(kind))
        }
        let after = value
        if (i < path.length) {
            const key = path[i]
            if (array(value) && key === 'length') {
                if (fixing && i+1 === path.length) return value
                if (!mutating && i+1 === path.length) return fail(value,i,site.failure('NotAFunction'))
                return fail(value,i,site.failure(mutating && !fixing ? 'PropertyValidation' : 'ScalarLookup'))
            }
            const k = array(value) ? bracket(key,limit ?? 0xffffffff,site) : key
            if (failed(k)) {
                if (array(value) && k.skip && !fixing && mutating) {
                    result = k
                    veto = true
                    return miss(value,k)
                }
                return fail(value,i,k)
            }
            if (typeof k !== 'number' && typeof k !== 'string') return fail(value,i,site.failure('InvalidPathSegment'))
            if (array(value) && k >= value.length) {
                if (fixing && i+1 === path.length) return value
                if (fixing || !mutating) return fail(value,i,site.failure('NullLookup'))
                result = site.failure('PropertyValidation','bounds:'+k)
                if (i >= scope) return fail(value,i,result)
                error = result
                return miss(value,result)
            }
            const before = get(value,k)
            const present = array(value) ? value.cells[k].present :
                before instanceof Masked ? before.present : before!==undefined || Boolean(placementAt(value,k))
            const child = visit(before,i+1,present)
            if (!Object.is(child,before)) after = put(value,k,child)
        } else if (name === 'host') {
            const invocation = prepareHost(options.external ? undefined : value,args)
            const failure = invocation.result || options.throws || (failed(options.returned) && options.returned)
            actions = invocation.actions
            if (failure) return fail(value,i,report([failure]))
            // Independent result admission follows successful receiver adoption.
            result = options.importFailure ?? options.returned
            if (mutating && !options.external) after = Object.fromEntries(entries(value))
        } else if (array(value)) {
            if (!ack && !methods.includes(name)) return fail(value,i,site.failure('MissingFunction'))
            let op = name, inputs = args
            if (staticKey && ack && args[0] === 'length') {
                op = name === 'assign' ? 'length' : 'deleteLength'
                inputs = args.slice(1)
            }
            const out = run(value,op,inputs,{...options,site,source})
            called = out.changed
            actions = out.actions
            writes.push(...out.writes)
            after = out.after
            result = out.result
            error = out.fault
            veto = out.veto
        } else if (ack) {
            const [k,v] = args
            if (failed(k)) return fail(value,i,k)
            if (!['string','number'].includes(typeof k)) return fail(value,i,site.failure('InvalidPathSegment'))
            const invalid = name === 'assign' && k === 'then' && typeof v === 'function'
            if (invalid || options.refusal && (name === 'assign' || placementAt(value,k))) {
                const problem = invalid ? site.failure('PropertyValidation') : options.refusal
                if (options.scope !== undefined && scope <= i) return fail(value,i,problem)
                return put(value,k,block(get(value,k),problem))
            }
            if (name === 'assign') after = { ...Object.fromEntries(entries(value)), [k]:v }
            else if (placementAt(value,k)) {
                after = Object.fromEntries(entries(value))
                delete after[k]
            }
        } else return fail(value,i,site.failure(placementAt(value,name) ? 'NotAFunction' : 'MissingFunction'))
        return error && i === scope && i < path.length ? block(after,error) : after
    }
    const after = visit(root,0)
    const changed = !Object.is(after,root)
    if (changed && (!repairFirst || !publications.length || called || actions.length || error || veto)) {
        publications.push(name)
    }
    return { after, changed, result:ack ? undefined : result, actions, writes, publications, veto }
}

// Managed method decisions for receiver-retained, already prepared and
// detached Arrays. The receiver copy is private until successful adoption.
export function managedCopies(receiver, prepared, arg) {
    const input = nativeExport(arg)
    if (failed(input)) return input
    const kept = version(receiver)
    return { kept, saved:kept, prepared, returned:kept, newItems:new Sequence([]),
        detached:literal(input,'detached') }
}
