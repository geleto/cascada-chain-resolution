// Claims compose. A test of a range on a shared backing, for instance, owes
// both the new value and the old physical isolation control. Locate private
// dependencies by the independent frozen SITES/PRIVATE inventory.
export const claims = {
    demand: ['D17/D32', 'Keep the argument that can still change this answer, with both ordinary and skipped failure. Drop conversions of irrelevant inputs.', 'deadlines members typing comparison veto'],
    status: ['D5/D9/D10', 'Preserve the selected attributed Error and independent membership. Include omitted evidence, the terminal report, rejection and retained uses before exact collection.', 'leaves counts members views typing'],
    edit: ['D17/D26', 'Compare both outputs, surviving occurrences, insertion order, seam evidence and earlier captures. Replace policy-selected edits with one indexed recovery.', 'projection fixed gaps history'],
    points: ['D25/D30', 'Separate resize!, read-only name rejections, other non-index names, failed keys, bounded replacement, flagging an in-range hole and a miss without growth. Preserve sparse presence and rejection on the issued receiver.', 'assignment sparse-points paths migration'],
    widths: ['§5.4/D17/D31', 'Keep parked and fresh bounds and clipped selections at each step. Replace possible index growth by actual pending width. A bounded point cannot alone change it.', 'history progress methods migration'],
    identity: ['D23', 'Measure effective publication on both the selected and enclosing identities, including rejection and repair. Keep the genuine no-op.', 'paths migration history assignment'],
    modes: ['D24', 'Check the literal misuse before conversion. For a transform use an authorized private owner and distinguish its direct result from that owner.', 'paths migration'],
    policy: ['D33', 'Start ordered. Select views explicitly, retain the producer view through handoff and require independent alias, receiver and operand controls.', 'handoff paths expansion'],
    cursor: ['D28/D33', 'Keep first eligible delivery, refusal and surviving issued pull. Compare bounded grants, metadata and ordered effects. Retire a chosen tie-break.', 'credit views open migration'],
    limits: ['D12', 'Separate producer capacity from invalid resize and diagnostic-list overflow. Compare pre-proof commitments with later access and the baseline on repair.', 'capacity late producers huge'],
    depth: ['D11/D12', 'Classify occurrences on the active path. Keep cyclic, finite, failed skeleton, depth-zero and real count controls.', 'expansion huge'],
    order: ['D6/D7', 'Keep demand, stable permutation, zero-comparison and whole-result failure. Distinguish the typed veto.', 'sort veto'],
    membership: ['D18/D19/D32', 'Keep guaranteed membership and directed start restrictions. Include moving matches, typed disjointness and ordinary gaps.', 'membership comparison protected'],
    native: ['§5.17/D30', 'Use native results on the common domain. Split explicit growth and the identical unresized program. Keep dense copies and the negative miss.', 'native migration'],
    generated: ['§7.2', 'Keep the issued generator choices, coverage dimensions and complete terminal queries. Split changed setup, failure, acknowledgment and public execution.', 'grammar migration sparse-points'],
    storage: ['§5.9/§8.3', 'Keep the physical placement, COW, parent, counter, capture and retirement assertions. Retire representation checks only after the replacement probe fires.', 'handoff migration', '6'],
    entry: ['§5.9/D30', 'Keep issued selection, nested order, acknowledgment, scope, preflight and repair. Enter alone does not grow the Array. Preserve a blocked prefix.', 'paths migration', '4,6'],
    work: ['§5.7/§5.8', 'Keep the bound and lifetime at the original scale, with a working and muted probe. Discard internal totals once the same visits or release are checked.', 'work progress', '5,6'],
    host: ['§6', 'Keep dispatch, authority and reflection on the actual receiver. Native external assignment retains native bounds. Keep a managed Array with external children separate.', 'paths handoff migration', '6'],
    kernel: ['§6/§8.3', 'Keep supported kernel claims and their negative controls at the same causal boundary. Re-anchor moved faults and instrumentation there.', '', '6']
}

const families = {
    demand:'argument-demand consumption preparation range-preparation',
    status:'captured-status complete-collection error-handoff shared-diagnostics generated-failures',
    edit:'interval partial-captures partial-splice placement-remaps range-identity range-preparation range-recovery splice-reference',
    points:'length native-equivalence view open-append',
    widths:'length partial-captures transition-capture',
    identity:'range-identity transition-capture',
    cursor:'iteration open-append range-preparation',
    limits:'capacity-layout',
    depth:'flat flat-contributions flat-prefix flat-work',
    order:'sort-boundaries',
    membership:'membership-history search search-ordering',
    native:'native-equivalence',
    generated:'generated-failures interaction-audit review-regressions',
    storage:'backing-producers history-storage view view-action-boundaries placement-remaps',
    work:'flat-work history-storage range-work review-work structural-work',
    host:'intrinsic-boundaries view-action-boundaries'
}

export function programClaims(file) {
    const name = file.split('/').at(-1).split('.')[0]
    const main = /^test\/array-.*\.test\.js$/.test(file)
    const result = new Set()
    if (main) {
        for (const [family,list] of Object.entries(families)) {
            if (list.split(' ').includes(name.slice(6))) result.add(family)
        }
        if (!result.size) throw Error('Review ' + file)
    }
    if (/^array-|^flat-|^finite-flat/.test(name) && !main) {
        if (/flat/.test(name)) result.add('depth')
        if (/membership|point/.test(name)) result.add('membership')
        if (/range|remap|excluded|shrinking|held/.test(name)) result.add('edit')
        if (/history/.test(name)) result.add('widths')
        if (/iteration|cursor/.test(name)) result.add('cursor')
        if (/model|architecture|audit|surface|sequences/.test(name)) result.add('generated')
        if (/fixtures/.test(file)) result.add('work')
    }
    if (/external|invocation|reflection|declaration|managed-capture|preparation-authority/.test(name)) result.add('host')
    if (/ownership|storage|parent|publication|version|placement|refcount|isolation/.test(name)) result.add('storage')
    if (/entry|enter|scope|repair|path-operations|promise-path/.test(name)) result.add('entry')
    if (/identity|lineage/.test(name)) result.add('identity')
    if (/lifetime|release|retention|work|loaders|depth/.test(name)) result.add('work')
    if (/generated|sequences|differential|publication-model|publication-pairs/.test(name)) result.add('generated')
    return [...result.size ? result : ['kernel']]
}

export function siteClaims(site) {
    const result = []
    const {kind,category} = site
    if (['CHAIN_MODE','bindingMode','capturePath'].includes(kind)) result.push('policy')
    if (['onSkip','appendMissingOutput','bindingMode'].includes(kind)) result.push('cursor')
    if (kind === 'run' || kind === 'InvalidArrayOperation') result.push('modes')
    if (['assignPath','deletePath','repairPath','enter','poisonPath'].includes(kind)) {
        result.push('entry')
        if (['index','expression','length'].includes(category)) result.push('points')
    }
    if (kind === 'InvalidArrayLength') result.push('limits')
    return result
}

// Guard numbers belong only to the corrected 344-row snapshot. A matching
// phase-1 value check cannot retire a live guard or its fault.
const groups = {
    edit: '1-8 12-14 16-46 84-86 90-92 243 246',
    cursor: '9-11 38 45-46 242 244-245',
    points: '15 21 72 75 250 279 321 324-326 328',
    identity: '85 166 172-173 222-224 227-229 246 290 311 314-322 330-335',
    widths: '15 18 20 22 30-33 72 77 99-100 220-221 250 279 282 312-313 339',
    demand: '74-75 79-82 94-96 99-100 112-113 218 251-254 340-341',
    order: '41 94-95',
    status: '21 24-25 42 76 132-134 138 155 164 203-205 208 237 243-245 285-295',
    membership: '16 45-46 205-206 212 216-217 239 322',
    depth: '196-203 209-211 213-215',
    limits: '74 199 214-215 340',
    entry: '47 60 65 151 159 166 219 222 225-232 249 285-287 290 315-321 324-329 344',
    storage: '2-8 17 70-71 87-89 97-98 105-111 124 140 168 207-208 225 230-232 235 238-242 247-250 260-284 291-300 342-343',
    host: '48-58 61-63 66-68 93 101-104 115-131 135-137 139-153 156-163 165 167-171 174-180 188-190 219 287 289 323 332-338',
    generated: '76'
}
const replacements = [
    ['9-11','migration.handoff: wrong call, then held Complete concat, close, saved child and rejecting part vs an Error payload'],
    ['15 250','migration.clipped: explicit resize, held replacement and shared sparse prefix vs bounded miss'],
    ['21 24-25 38','projection: keep indexed losses and displaced gaps. Complete refuses traversal only. Compare a removed result and an unaffected slice'],
    ['70-71','work: count actual prefix visits, retained values and probes on an occupied tail. Backing identity alone is incidental'],
    ['75','assignment: pending with hit vs dense rejected copy. Keep release while placement choice is held'],
    ['90','paths: ordinary interval recovery vs whole blocker. Keep pre-publication refusal distinct from a failed bound'],
    ['199 214-215','huge and capacity: full finite width and early producer overflow vs a retained small capture. Keep release before exact causes'],
    ['242 244-245','open and views: compact indexed losses vs D11 missing parts. Keep the saved diagnostic on repair. Remove old skip batches and policy-selected output'],
    ['290','paths: clearing own status vs appending one unplaced Error, leaving descendants alone'],
    ['298-300','storage: imported-data protection and necessary work, with shared and sole owners. Keep the kernel rules for physical writes where required']
]
function contains(list,n) {
    return list.split(' ').some(item => {
        const [lo,hi=lo] = item.split('-').map(Number)
        return lo <= n && n <= hi
    })
}

export function guardClaims(g) {
    const families = Object.keys(groups).filter(k => contains(groups[k],g.n))
    if (/releas|depth|retain|compact|bound|unregister|history|visit|compress|stack|work/.test(g.guards + g.id)) {
        families.push('work')
    }
    const replacement = replacements.find(([list]) => contains(list,g.n))?.[1]
    return { families:families.length ? families : ['kernel'], replacement }
}
