// Generate the evidence tables from one serial run. The measured baseline
// is a fixed input. A new run must never recalibrate its own budgets.
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import { budget,median,ratio } from "./budgets.mjs"
import { exponent } from "./rope.mjs"
import baseline from "./baseline.json" with { type: "json" }

const load=name=>JSON.parse(readFileSync(new URL("../../logs/phase2/pilot-"+name+".json",import.meta.url),"utf8").trim())
const healthy=load("healthy"),counts=load("healthy-counts"),paired=load("public-healthy")
const widths=load("width-counts"),publicWidth=load("width-kernel"),standalone=load("width")
const dense=load("dense"),rope=load("rope")
const show=console.log
const row=(...xs)=>show("| "+xs.join(" | ")+" |")
const head=(...xs)=>{
    show("")
    row(...xs)
    row(...xs.map(()=>"---"))
}
const ms=v=>Math.round(v*1000)/1000
const pair=(x,y)=>ms(x)+" / "+ms(y)
const settings=["count","repeats","samplingInterval","sizes","fixtures"]
for (const key of settings) assert.deepEqual(paired[key],baseline[key])
function split(rows) {
    return ["micros","bytes"].map(key=>median(rows.flatMap(r=>r.samples.map(s=>
        ratio(Math.max(...s[key]),Math.min(...s[key]))))))
}
show("# Phase 2 measurements")
show("\nGenerated from the isolated [pilot trials](README.md) on",healthy.cpu+", Node",healthy.node+".",
    "The [original run](baseline.json) fixes the budgets. Each public column takes the median of the three mode medians.",
    "A held payload is slot 0 and a held producer is the upstream slice end. A settled point has no write.",
    "The two copies preserve the receiver. Overwrite and append both write.")
show("\n## Healthy calls")
show("\nEach cell gives microseconds / sampled bytes per execution. The last columns list all five elapsed samples and all three allocation samples for the standalone pilot. The pilot constructs the pure input and evaluates held cases at both checkpoints. The public pair includes execution, reception, ownership and publication. See the [method and limits](../../docs/array-engine-architecture.md#healthy-path-budget).")
show("\nMedian slowest / fastest spread in time and allocation respectively was",split(baseline.rows).join(" and "),"for the calibration,",split(paired.rows).join(" and "),"for the repeat and",split(healthy.rows).join(" and "),"for the pilot.")
head("Case","N","Calibration","Public repeat","Ceiling","Pilot","Time samples","Byte samples")
let over=0,publicTime=0,publicBytes=0,pairedTime=0,pairedBytes=0
const relative=[],drift=[]
for (const {name,form,samples} of healthy.rows) {
    const base=paired.rows.filter(r=>r.name===name && r.form===form)
    for (const [i,s] of samples.entries()) {
        const {us,bytes,maxUs,maxBytes}=budget(name,form,s.n)
        assert.deepEqual(s.limit,{us,bytes,maxUs,maxBytes})
        const value=key=>median(base.map(r=>r.samples[i][key]))
        assert.equal(base.length,3)
        assert(base.every(r=>r.samples[i].n===s.n))
        if (s.over) over++
        const time=value("us"),allocation=value("allocated")
        if (time>maxUs) publicTime++
        if (allocation>maxBytes) publicBytes++
        if (s.us>time*maxUs/us) pairedTime++
        if (s.allocated>allocation*maxBytes/bytes) pairedBytes++
        drift.push([ratio(time,us),ratio(allocation,bytes)])
        relative.push([ratio(s.us,time),ratio(s.allocated,allocation)])
        row(name+" "+form,s.n,pair(us,bytes),pair(value("us"),value("allocated")),
            pair(maxUs,maxBytes),pair(s.us,s.allocated),s.micros.join(" "),s.bytes.join(" "))
    }
}
const middle=list=>[0,1].map(i=>median(list.map(x=>x[i]))).join(" / ")
show("\nOf",relative.length,"matched rows,",over,"exceeded a fixed limit in the standalone pilot.",
    "For the unchanged public repeat,",publicTime,"exceeded a time limit and",publicBytes,
    "exceeded an allocation limit.")
show("\nMedian ratios across matched rows for elapsed time / sampled allocation were",
    middle(drift),"for the public repeat relative to calibration and",middle(relative),
    "for the standalone pilot relative to the public repeat. These are separate processes in one run.",
    "Applying the same multipliers to the public repeat for comparison gives",pairedTime,
    "pilot time excesses and",pairedBytes,"allocation excesses. The fixed limits still govern.",
    "The public repeat measures session drift. The standalone pilot omits kernel work.",
    "An alternating comparison of both complete public routes remains due at integration.")
show("\n### Work and growth")
show("\nGrowth is pilot time / bytes at 16 cells relative to 4. The remaining columns give pilot work at 8, including initial construction. A held case includes one shared input contribution. Projection work and open questions count even when the input later succeeds. No trial constructs a structural set, marker, view projection, cursor or capacity monitor, or parks a reader on the pure scan.")
head("Case","Growth","Spans / branches","Transfers / links","Point / Shape","Blockers / choices","Ready at issue","Tail at issue")
for (const [i,r] of counts.rows.entries()) {
    const {cost:c,controls:x}=r.samples[1]
    assert.equal(r.name,healthy.rows[i].name)
    assert.equal(r.form,healthy.rows[i].form)
    const waits=Object.entries(x.wait).filter(([,wait])=>wait).map(([key])=>key)
    row(r.name+" "+r.form,pair(...healthy.rows[i].growth),pair(c.spans,c.joins),pair(c.steps,c.links),
        pair(c.points,c.shapes),pair(c.blockers,c.alternatives),waits.length?"waiting on "+waits.join(", "):"yes",x.rear ?? "pending")
}

show("\n## Rope, builder and rejoin")
show("\nTimes are median milliseconds per construction including the two restrictions and rejoin. The repeated case uses a single run and 50,000 calls per batch. Both implementations use the same placement inputs. Counts list joins, spans, branches and restrictions. Work and elapsed exponents are separate least-squares fits of log cost on log N.")
head("Data","N","Old ms","Pilot ms","Ratio","Old counts","Pilot counts")
for (const job of rope.jobs) for (const s of job.rows) {
    const counters=widths.trees.find(t=>t.n===s.n && t.repeat===job.repeated)
    row(job.repeated?"repeated":"dense",s.n,s.before,s.after,s.ratio,...counters.totals.map(t=>Object.values(t).join(" ")))
}
head("Data","Elapsed old / new","Visits old / new")
for (const job of rope.jobs) {
    const counts=widths.trees.filter(t=>t.repeat===job.repeated)
    const work=i=>exponent(counts,t=>Object.values(t.totals[i]).reduce((a,b)=>a+b))
    row(job.repeated?"repeated":"dense",pair(job.before,job.after),pair(work(0),work(1)))
}

show("\n## Shrinking widths")

show("\nFirst compare with the incumbent numeric provider alone. It rejoins a projected suffix with its protected prefix using the original continuations, without public command or storage work. It retains all 2H answers and checks every value. Use the same sizes and delivery order as the standalone trial. Its medians cover 12 trials. The two additional public harnesses have identical propagation counters. For timing, the second takes its cut and slack arithmetic from the pilot. Both deliver each count on a separate turn. The public columns give medians over 20 runs per size and variant across two process orders. The standalone projection runs in isolation. After three warmups take the median across 12 batches of 256 histories at each size, alternating the order. Include all samples in both the per-call medians and the batch means. Each pair is issuance / settlement. Times are milliseconds. Visit counts include export in settlement.")
head("N","Numeric incumbent","Standalone median","Standalone mean","Public","Substitution","Public visits","Pure visits","Public / pure peaks","Pure notifications / batches")
const history=widths.histories.filter(x=>x.count===3 && !x.points)
for (const [i,a] of publicWidth.rows.entries()) {
    const b=standalone[i],p=publicWidth.original[i],h=history[i],o=publicWidth.numeric[i]
    assert.deepEqual(p,publicWidth.substitution[i])
    assert.deepEqual(p,widths.baseline[i])
    for (const list of publicWidth.samples) assert.equal(list.filter(x=>x.n===a.n).length,20)
    assert.equal(a.n,b.n)
    assert.equal(b.batch,256)
    assert.equal(b.samples.length,12)
    assert.equal(o.n,b.n)
    assert.equal(o.samples.length,12)
    row(a.n,pair(o.issue,o.settle),pair(b.issue,b.settle),pair(b.meanIssue,b.meanSettle),
        pair(a.issue0,a.settle0),pair(a.issue1,a.settle1),pair(p.issued.visits,p.settled.visits+p.exported.visits),
        pair(h.issued.visits,h.settled.visits+h.exported.visits),pair(p.peak.total,h.peak),
        pair(h.settled.notifications,h.settled.dispatches))
}
const [i0,i1,s0,s1]=publicWidth.slopes
const slope=rows=>pair(exponent(rows,r=>r.issued.visits),exponent(rows,r=>r.settled.visits+r.exported.visits))
const elapsed=(rows,issue="issue",settle="settle")=>pair(exponent(rows,x=>x[issue]),exponent(rows,x=>x[settle]))
show("\nFitted issuance / settlement exponents for elapsed time were",elapsed(publicWidth.numeric),
    "for the numeric incumbent,",elapsed(standalone),"for standalone medians,",
    elapsed(standalone,"meanIssue","meanSettle"),"for standalone means,",pair(i0,s0),
    "for the public incumbent and",pair(i1,s1),"with arithmetic substituted.",
    "The visit exponents were",slope(publicWidth.original),
    "for both public variants and",slope(history),"for the standalone projection.")

show("\n### Historical one-slot Range")
show("\nThe growing control has one deletion per push pair. The mixed control also prepends and trims. Each retains a push result and answers an additional point per version. Bounds and notifications exclude Rope work. The structural column adds joins, restrictions, seeks, spans, branches and closures. The peak includes all the outstanding modeled scalar answers. Zero remain at release.")
head("Case","Lengths","H","Point requests","Width visits","Seeks","Structural","Peak","Notifications","Batches")
for (const x of [...widths.histories,...widths.stress]) if (x.points) {
    const phases=[x.issued,x.settled,x.exported]
    const sum=keys=>phases.reduce((n,p)=>n+keys.reduce((a,k)=>a+p[k],0),0)
    row(x.count===3?"shrinking":x.trim?"mixed":"growing",x.lengths?"yes":"no",x.n,x.ranges.slots,
        sum(["visits"]),sum(["seeks"]),sum(["joins","cuts","seeks","spans","branches","closed"]),
        x.peak,x.settled.notifications,x.settled.dispatches)
    assert.equal(x.live,0)
}
show("\n## Dense physical capture")
show("\nThe 100,000-cell public harness uses an untimed route check followed by 16 measurements per job and mode in two process orders. The mapping uses the same kernel copier and consumes the pilot destinations. Each pair gives median elapsed / CPU milliseconds. Elapsed and CPU ratios use the incumbent as denominator.")
head("Job","Mode","Incumbent","Mapping","Elapsed ratio","CPU ratio")
for (const s of dense.rows) row(s.job,s.mode,pair(s.initial.elapsed,s.initial.cpu),
    pair(s.candidate.elapsed,s.candidate.cpu),s.elapsedRatio,s.cpuRatio)

show("\n## Composed edits and retained captures")
show("\n[Review trials](README.md#composed-edits-and-retained-captures) exercise the pure engine outside the frozen cases. Each run includes all issued checkpoints. Each order counts one legal reader history. A matching sample earns no timing credit.")
show("\nRefinement counts each follow-up as a separate program and each policy as a run.",
    "Interleavings uses 392 edit sequences with six combinations of outcomes and delivery order per sequence, 108 runs over moving or overlapping inputs, 126 runs over held property names and 144 checks of arity and control conversion.")
head("Controls","Program IDs","Runs","Reader orders","Effects","Exact questions","Required waits","Sample matches","Sample waits")
for (const name of ["refinement","interleavings"]) {
    const {ids,variants,orders,effects,questions:q}=load(name)
    row("["+name+"]("+name+".mjs)",ids,variants,orders,effects,q.exact,q.requiredWait,q.sampleMatch,q.sampleWait ?? 0)
}
const overwrite=load("overwrite")
const checkpoints=load("checkpoints"),suppliers=load("suppliers"),credit=load("credit")
show("\n[Checkpoint refinement](checkpoints.mjs) compared",checkpoints.programs,
    "composed histories against independent completions at",checkpoints.comparisons,
    "checkpoints. In",checkpoints.refinements,"single deliveries, no previously decided answer became pending.",
    "The samples can disprove early answers. Separate tests establish deadlines.",
    "[Selection bounds](composition-review.mjs) covered",load("composition-review").signedCuts,
    "width intervals and signed cuts.",
    "[Credit](credit.mjs) compared",credit.residuals,
    "alternative selections and residual grants with the independent cursor.",credit.batches,"checks accepted several residual bindings per grant.",
    credit.roles,"checks distinguished the extra Error from a stored one.")
const {reduced,pairs,sampled,joint}=load("long-histories")
show("\n[Longer histories](long-histories.mjs) exercised",reduced.count,"variations of reduced failures,",
    pairs,"pairs of equivalent commands and",sampled.count,"seeded histories of four to seven edits.",
    "The seeded histories included",sampled.sorts,"with sorting and",sampled.aliases,"with reused captures.",
    "A further",joint.count,"histories held multiple arguments of one command.",
    "Across the reduced and seeded histories,",reduced.checkpoints+sampled.checkpoints+joint.checkpoints,
    "checkpoints tracked",reduced.bindings+sampled.bindings+joint.bindings,"accepted bindings in the three views.")
const cursor=load("cursor-refinement")
show("\n[Cursor refinement](cursor-refinement.mjs) checked",cursor.orders,"pull orders over",cursor.variants,
    "runs. Each previously delivered field had to survive later control deliveries.")
show("\n[Supplier checks](suppliers.mjs) visited",suppliers.reads,
    "placement on a dense 100,000-cell pending write including one point read.",
    "A graph with 64 shared forks required",suppliers.diamond,
    "edit evaluations. Eleven reads before and after placement certification evaluated",suppliers.certified,
    "edits. In",suppliers.retained,
    "range cases, the pending reader released all unrequested and delivered slots before the next wake.",
    "In",suppliers.widths,"length cases, the reader released the original Array and spent inputs",
    "while another input stayed pending. Both completion and cancellation released the final input.")
show("\n[Overwrite](overwrite.mjs) checked",overwrite.trials,"literal cases and",overwrite.pairs,
    "pairs of equivalent literal and compressed layouts, including sparse write destinations. It also checked",
    overwrite.intervals,"intervals against native writes across all feasible widths.")
const consumers=load("consumers"), a=load("demand"), compact=load("compact")
show("\nThe scalar and view driver made",consumers.comparisons,"all-ready comparisons plus",consumers.aliases,
    "alias checks. The compact test used up to",Math.max(...compact.strides),"repetitions and",
    Math.max(...compact.patterns),"pattern entries. It also checked",compact.finite,"finite cycle expansions.")
const [distinct,repeated]=load("reports").offsets
show("\n[Moving gaps](reports.mjs) checked",distinct,"edit and cut combinations with distinct leaves and",repeated,
    "with one repeated leaf. Each comparison uses all possible prefix widths and the failed endpoint.",
    "The compact contraction and insertion control used",compact.translated,"source cells.")
const b=load("supply")
show("\n[Parked readers](supply.mjs) followed",b.schedules,"schedules through",b.checkpoints,
    "port checkpoints. They compared",b.fields,"scalar fields and",b.intervals,
    "ranges against the issued scan. The live evaluator collapsed",b.collapsed,
    "ports. These checks cover delivery given a changed input. The public kernel must still supply those notifications.")
show("\n[Scalar reader work](observer-work.mjs) starts at [1] and inserts 7 at each held start.",
    "One reader observes each prefix. All starts settle at zero. Issue and wake counts measure actual edit evaluations.",
    "Questions include initial reads. Bands count ErrorBound visits. Attachments include every registration of a blocker on a reader.",
    "All active attachments return to zero. Consecutive readers can share one projection within a delivery.",
    "With forward delivery, installing newest first still gives cubic wake-time edit counts. Repeated blocker registrations grow cubically in either order.")
head("Reader","N","Install","Deliver","Issue edits","Wake edits","Questions","Bands","Attachments","Peak active")
for (const x of load("observer-work").rows)
    row(x.field==="has" ? "hasError" : "loopLength",x.n,x.late ? "newest" : "oldest",
        x.reverse ? "reverse" : "forward",x.issue,x.edits,x.questions,x.bands,x.attachments,x.peak)
const widthsLive=load("live-widths")
show("\n[Installed length readers](live-widths.mjs) use one chain of prefix cuts shared by 32 readers or one reader per retained prefix. Install the readers in the stated order before delivering any inputs. Input reads include installation. Updates count shared block edges. Checks count reconsidered groups of readers.")
head("Edit","N","Install","Deliver","Readers","Registrations","Input reads","Block joins","Updates","Checks","Deliveries")
for (const x of widthsLive.rows)
    row(x.operation,x.n,x.newest ? "newest" : x.operation==="concat" ? "oldest" : "shared",
        x.reverse ? "reverse" : "forward",x.readers,x.registrations,x.reads,x.joins,
        x.updates,x.checks,x.deliveries)
show("\nAfter one cancellation and a zero-width proof, all other wakes left the input read count at",
    widthsLive.release+".",widthsLive.agreement,
    "checkpoint comparisons included negative ends, failure, zero-width parts and overflow.",
    widthsLive.selected,"further checks distinguished a selected producer from a received failure.",
    "Closing and reopening readers exercised",widthsLive.reopen,"more prefix checks.",
    widthsLive.mixed,"mixed-history checkpoints used the issued evaluator as the independent scan.",
    widthsLive.focused,"focused checks covered supplied operands, reader conditions and failure.",
    widthsLive.wrapped,"comparisons crossed nested links and",widthsLive.proofs,"checked direct proof delivery and cancellation.")
show("\n[Preserved widths](live-widths.mjs) count actual provider resolutions with one installed reader after every edit. Linked operands use a chain of N held concatenations. The second use of a shared operand contributes its full width. Delivery adds no further link resolutions.")
head("History","N","Initial state","Resolutions","Operand reads")
for (const x of widthsLive.skips) row(x.op,x.n,x.pending ? "held slice" : "fixed",x.resolutions,"–")
for (const x of widthsLive.linked) row(x.repeated ? "shared child" : "child",x.n,
    x.late ? "held link" : "known link",x.visits,x.inputs)
show("\nEach run below retained every prefix. Slice endpoints decrease in issuance order. Push and pop insert one edit into a concat history. Shared and distinct producers stay open on supplied empty Arrays. Proof steps count descents to locate a failure.")
head("History","N","Deliver","Input reads","Registrations","Updates","Checks","Proof steps","Deliveries")
for (const x of widthsLive.combined)
    row(x.operation,x.n,x.reverse ? "reverse" : "forward",x.reads,x.registrations,x.updates,x.checks,x.proofs,x.deliveries)
show("\nThe retained port visited",a.provider.cold,"issued links cold and",a.provider.resumed,
    "after automatic collapse. The history test used",a.history,"held writes interleaved with appends.")
head("Source length","Point workload including early stop, slot reads","Narrow width and point workload, slot reads")
for (const [i,r] of a.points.entries()) {
    assert.equal(r.n,a.narrow[i].n)
    row(r.n,r.slots,a.narrow[i].slots)
}
show("\nDistinct reachable choice records after visiting every destination of a copy with a held source start")
head("Input length","Choice records")
for (const {n,choices} of a.choices) row(n,choices)
show("\nReachable weak targets on the removed splice port. Length and range readers share the live capture. The range can still select the second cell. The first cell and the inserted argument are already unreachable while the count is held. The same handle survives settlement.")
head("Stage","Argument","Excluded","Selected","Original edit binding")
for (const [stage,r] of Object.entries(a.lifetime)) row(stage,r.argument,r.excluded,r.selected,r.binding)
