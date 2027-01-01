// Explanations label discrepancies *after* evaluation. A program can
// contribute to several groups. Each group links an opposing input.
import { rules } from '../reference/array-worlds/index.mjs'
import { instructions } from '../reference/array-worlds/program/inputs.mjs'

export const reasons={
    reflected:['§2, §5.4, D11','edge-held','edge-reject',3,
        'A retained footer proves the same point through reversal. At rejection the marker belongs to the failed part.',
        {at:'K / mutated / writes'}],
    ordered:['D33, D28, D13','role-missing','role-payload',3,
        'The selected list counts indexed Errors and the optional terminal separately. No old skip or end rejection substitutes for a binding.',
        {at:'issue / before'}],
    credit:['E6, D33, §5.17','fixed-1','fixed-2',3,
        'Release surviving occurrences in the grant. Keep rank, presence, source and payload independently. A later exit still orders effects.',
        {at:'drained / r.0.value'}],
    closed:['D33, §5.17','metadata-close','metadata-close',3,
        'Closing retains requests and saved fields on the captured version. A position visited later by the owner cannot change that receipt.',
        {at:'order / s.byRank',witnessMode:'Stream'}],
    refusal:['D33, D11, §5.17','release-reject-2-concat','release-reject-3-concat',3,
        'Admission consumes structural loss. A prefix terminal collects omitted causes on demand. A marker-free cut can start independently.',
        {at:'K / r.0'}],
    rank:['§5.17 step.index, D33','issuer-hit','issuer-miss',6,
        'The earlier Stream and Complete readers omit this step field. Each delivered binding now has a zero-based logical rank, independent of sealing and the payload.',
        {at:'K / r.0.length'}],
    selection:['D33, D23','save-empty','save-empty',3,
        'Changing the selected policy creates a logical identity. Re-selecting it or retaining a child preserves that identity.',
        {at:'issue / sibling',witnessMode:'Stream'}],
    growth:['D30, D23','key-set-end','key-set-first',3,
        'A bounded write uses the issued length. A miss records a rejection. A correction cannot consume a later append.',
        {at:'K / a.has'}],
    bracket:['D25, D20','nested-length-key','delete-length-record-literal',6,
        'A disclosed non-index name rejects assignment. Deleting length or a method also records a rejection. The Array stays usable. Records retain ordinary properties.',
        {at:'J / has',controlAt:'issue / bad'}],
    resize:['D25, D31','length-edit-zero','bounds-resize',3,
        'An exact resize returns the published receiver or a control Error. Only the old assignment acknowledged immediately.',
        {at:'issue / write',controlAt:'issue / resize'}],
    acknowledgement:['D20, D30','key-set-syncError','key-set-sync',6,
        'Assignment and deletion acknowledge issuance with undefined. The failed placement, status or rejection is observed separately.',
        {at:'issue / a.errors'}],
    signed:['D30, D9','signed-copy-far','signed-copy-dense',4,
        'A missed signed replacement returns a dense copy carrying a rejection. Ordinary failures damage only eligible cells.',
        {at:'issue / first'}],
    prefix:['D30, §5.9','path-broken','path-in-range',6,
        'A broken out-of-range prefix records the attempt. A failed in-range path can flag a hole. Neither grows the Array.',
        {at:'issue / old.n'}],
    status:['E5, D9, D33','capture-slot-marker','capture-slot-value',6,
        'Visible lookup, retained placement and structural duty are independent. Repair a reached flag without visiting unrelated baselines.',
        {at:'issue / before.errors'}],
    expansion:['D11, D9, D33','program-six-reject','program-six-held',3,
        'An unavailable expanded part can become an indexed marker with its own structural role. A retained payload has no such role.',
        {at:'K.issue / old.has'}],
    supplier:['D9, D10, D30, §5.17','failed-slice-members-held','failed-slice-members-ready',4,
        'A damaged cell collects the independent member evidence of all possible suppliers. Its Boolean can be certain before its exact diagnostic. Overwriting one damaged slot does not restore its neighbors.',
        {at:'issue / cause'}],
    selected:['D11, §5.4, D33','independent-reject','independent-zero',4,
        'The formerly blocking part failure is local to the selected positions. Keep the independent prefix, suffix and their own outstanding dependencies.',
        {at:'issue / front',controlAt:'issue / held'}],
    depth:['D11, D17, §5.17','flat-child-held','flat-empty-held',4,
        'Use the actual depth expansion or the failed-depth skeleton. A certain scalar survives. Empty and irrelevant controls need no conversion.',
        {at:'issue / b.has'}],
    omission:['D26, §5.17','insert-Scatter-reject','insert-Scatter-front',3,
        'An ordinary failed start omits the insertion, with one occurrence at its feasible gaps. Success can insert. The removed result has separate duties.',
        {at:'K / nine'}],
    compression:['§5.17, D9, D26','far-splice-bad','far-splice-hold',4,
        'Only a jointly removable candidate run compresses to one marker. A smaller removal allowance marks candidates individually.',
        {at:'K / bad'}],
    partition:['D26, D17, §5.17','gap-transfer-one','gap-transfer-none',4,
        'Cells and gaps use independent cuts, including both ties and zero-cell projections. Successful splice transfers evidence. A failed cut retains it locally.',
        {at:'issue / batch'}],
    fixed:['D17, D21, D33','copy-equal-fail','copy-equal-small',4,
        'A fixed destination can be established before its value. Read overlap from the predecessor. Equal data cannot hide a prescribed failing write.',
        {at:'K / point'}],
    count:['§5.6, D9, D10','erasure-two-first','erasure-one-first',4,
        'Compare possible obstructing positions separately from exact attributed leaves, a point, gaps and receiver rejections.',
        {at:'issue / b.has'}],
    clipping:['D9, D17, §5.4','clip-reject','clip-zero',4,
        'A failed cut on [1] marks the candidate cell. The appended 9 remains outside it. Both the rear of the full cut and the front of the reversed suffix give 9 even on rejection.',
        {at:'K / conditional'}],
    covering:['D9, D17, §5.6','fill-rear-fail','fill-rear-zero',4,
        'The slice or expansion retains a regional failure. Fill replaces the covered cells with 0. An independent append and an in-bounds point survive. Recheck rear selection after the later write.',
        {at:'K / fill / writes'}],
    mixed:['D9, D19, D26','audit-fh-K','audit-fh-P',4,
        'A failed start leaves a regional result with an omitted insertion and marked deletion candidates. A search from 4 must account for the occupied terminal gap even when no indexed cell matches.',
        {at:'P / hit'}],
    issuance:['D17, D23, §5.2, §5.7','audit-f5-2','audit-f5-8',4,
        'Issue the copy, batch or returned receiver before all positions settle. Reversals preserve the captured ends and each appended suffix has its own known rear even while an earlier width is pending.',
        {at:'issue / r0',controlAt:'issue / b.n'}],
    cuts:['D17, §5.4, §5.9','probe32-bounded--3','probe32-bounded-1',4,
        'Keep the earlier selection, issued handle and retained end independent of length. Use bounded membership and the actual cut for each removal and later point.',
        {at:'issue / removed / writes'}],
    search:['D18, D19, D26','search-failure','search-success',4,
        'A known eligible match can finish includes. Untyped failures obstruct an otherwise unproved miss. Ordered search owes the first obstruction.',
        {at:'P / miss'}],
    authority:['D24','plain-push','mutating-includes',6,
        'A missing bang leaves the owner alone. An extra bang fails at mutation scope. Both diagnostics precede control conversion.',
        {at:'issue / result'}],
    conversion:['D32, D5, D17','conversion-held-repeated','conversion-valid-string',4,
        'An implicitly joined control has one use. Preserve attribution, relevance and the ordinary failed-start duty independently of cause deduplication.',
        {at:'K / a.errors'}],
    sorting:['D6, D7, D26','sort-gap-sort!-numeric-span','sort-gap-sort!-throw-span',4,
        'A sorting write redistributes gap support and owes its comparisons. Required failure blocks the whole sort. A comparison-free permutation ignores the comparator.',
        {at:'issue / cause'}],
    repair:['D3, D23, §5.9','child-damage-clean-P','child-clean-clean-P',6,
        'Repair clears the rejection and restores status. Append all unplaced causes in one slot when it fits. Identity follows actual writes. A later sibling can be independent.',
        {at:'P / same'}],
    destinations:['§5.9, D23','destination-repair-failed','destination-repair-zero',6,
        'Select the held destination first. The exact receiver, its predecessor, repair and sibling access can finish at different times.',
        {at:'K / count'}],
    coordinates:['§5.4, §5.16','coord-signed-allBad-1-J','coord-many-unreachable-0-J',5,
        'Check the source and length separately. A multi-clamp precision concession applies only when widening loses the proof.',
        {at:'K / bad'}],
    thresholds:['§5.4, §8.2','width-fall-raw-K','width-rise-raw-J',5,
        'Re-evaluate the exact threshold after each width change. Compare pending and fresh questions on the same captured version.',
        {at:'P / lower'}],
    routing:['§6 routes, D33','eq-rear-length-0','eq-rear-clean-0',6,
        'Transport a captured use transparently under the stated preconditions. Preserve visible status, selected neighbors and independent control prerequisites.',
        {at:'issue / length'}],
    publication:['D21, D23, D26, §5.5','share-one-hold','share-none-hold',3,
        'A prescribed length write separates identity immediately. The insertion can still be omitted. An irrelevant start holds neither the no-item batch nor its projection.',
        {at:'issue / batch'}],
    scalar:['D9, D11, §5.2','remove-rejected-pop!','remove-ok-pop!',4,
        'A removed Error or failed part is distinct from failure of the receiver. Preserve the earlier capture and complete each scalar separately.',
        {at:'K / item'}],
    cycles:['D21, D33','singleton-backedge','singleton-backedge',4,
        'A policy change copies the root identity. A native cycle still points at the old import. Explicit self-insertion reads the earlier version.',
        {at:'K / all',witnessMode:'Stream'}]
}

// Prefer the actual observation and operation. A settled answer retains
// its basis. The program clause and reviewed witness families distinguish
// downstream reads that share a rule, such as a length after two edits.
const byClause=new Map([
    ['§2','reflected'],['D8','fixed'],['D24','authority'],['D32','conversion'],
    ['D3','repair'],['§5.9','destinations'],['§8.2','thresholds'],['§5.6','count'],
    ['§5.7','issuance'],['E8','sorting']
])
export function cause(p,{q,comparison,seen,point},model) {
    const {id,clause}=p
    const name=q.split('.')[0]
    const rule=point?.basis ?? point?.clause
    const ops=instructions(p)
    const has=method => ops.some(c => c[1]===method)
    const op=ops.find(c => c[0]===q)?.[1]
    if (ops.some(([key,op,,address]) => key===q && op==='set' && address==='length')) return 'resize'
    if ((id.startsWith('key-delete-') && q==='identity') ||
        (id==='failed-delete-empty' && q==='a.has')) return 'bracket'
    if (rule===rules.assignment && (op==='set' || op==='delete')) return 'acknowledgement'
    if (rule===rules.authority) return 'authority'
    if (model.readers[name] && /\.\d+\.index$/.test(q) && seen?.$==='undefined' && comparison==='changed') return 'rank'
    if (model.readers[name] || op==='close') {
        if (op==='close' || /^(metadata-|body-)/.test(id)) return 'closed'
        if (clause==='E6' || has('grant') ||
            /^(moving|rank|fixed|held|optional|presence)-/.test(id)) return 'credit'
        if (/^(release|admission|program-six|save|terminal)-/.test(id)) return 'refusal'
        if (has('flat')) return 'depth'
        return 'ordered'
    }
    if (byClause.has(clause)) return byClause.get(clause)
    if (rule===rules.sort || q.startsWith('host.') || has('sort!') || has('toSorted')) return 'sorting'
    if (clause==='D21' && has('flat')) return 'cycles'
    if (clause==='D23') {
        if (has('pop!') || has('shift!')) return 'scalar'
        if (has('splice!')) return 'publication'
    }
    if (clause==='D25') return has('slice') ? 'partition' : 'bracket'
    if (clause==='D11' && has('flat')) return 'depth'
    if (clause==='§6.routes') return has('includes') ? 'search' : 'routing'
    if (clause==='§7.1') {
        if (has('missing')) return 'expansion'
        if (p.family==='crossings') return 'count'
    }
    if (has('flag')) return 'status'
    if (clause==='D17' && has('fill!')) {
        const presence=ops.some(([,method,,arg]) => method==='fill!' && arg?.$==='undefined')
        return presence ? 'fixed' : 'covering'
    }
    if (clause==='D17' && has('toSpliced') && has('includes')) return 'mixed'
    if (clause==='D17' && has('lastIndexOf')) return 'search'
    if (clause==='E6') {
        if (has('indexOf') || has('includes')) return 'search'
        if (has('splice!')) return 'compression'
    }
    if (clause==='D30' && has('with')) return 'signed'
    if (clause==='D30' && has('splice!') && !has('set') && !has('delete')) return 'compression'

    // Families below vary which earlier input supplies the disputed
    // observation even for identical instruction sequences.
    if (rule===rules.identity && id.startsWith('save-')) return 'selection'
    if (/^(failed-slice-members-|payload-failed-|failed-cover-|supplier-)/.test(id)) return 'supplier'
    if (/^(probe29|path-)/.test(id)) return 'prefix'
    if (clause==='D30' || id.startsWith('held-final-')) return 'growth'
    if (id.startsWith('moving-') && q!=='insert' && q!=='before') return 'growth'
    if (/^(independent-|optional-(zero|one|fail)|coordinate-order-|coord-tighter-fail-|empty-projection-)/.test(id)) return 'selected'
    if (p.family==='coordinates') return 'coordinates'
    if (/^(insert-|moving-|later-|surround-|double-|fixed-|loss-insert|audit-payload|conditional-|footer-)/.test(id)) return 'omission'
    if (/^(loss-|bounded-deletion|audit-flat-write)/.test(id)) return 'compression'
    if (/^(save-|program-six-|admission-|release-|skip-|terminal-input|one-tail-|narrow-)/.test(id)) return 'expansion'
    if (/^(collapse-|cut-gap-|empty-gap-|gaps?-|rear-order-|remap-gap|repeat-cut-|replace-gap-|resize-support-|split-|terminal-gap|tie-|zero-evidence-)/.test(id)) return 'partition'
    if (id.startsWith('clip-')) return 'clipping'
    if (/^(audit-f[456ag]-|audit-revisit$)/.test(id)) return 'issuance'
    if (/^(audit-f3-|probe32-|metadata-close$)/.test(id)) return 'cuts'
    throw Error('Unclassified '+comparison+' in '+id+' / '+q+' ('+rule+')')
}
