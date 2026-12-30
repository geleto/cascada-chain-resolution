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
let over=0
for (const {name,form,samples} of healthy.rows) {
    const base=paired.rows.filter(r=>r.name===name && r.form===form)
    for (const [i,s] of samples.entries()) {
        const {us,bytes,maxUs,maxBytes}=budget(name,form,s.n)
        assert.deepEqual(s.limit,{us,bytes,maxUs,maxBytes})
        const value=key=>median(base.map(r=>r.samples[i][key]))
        if (s.over) over++
        row(name+" "+form,s.n,pair(us,bytes),pair(value("us"),value("allocated")),
            pair(maxUs,maxBytes),pair(s.us,s.allocated),s.micros.join(" "),s.bytes.join(" "))
    }
}
show("\nStandalone medians over a limit total",over,"of 45. A public pass remains due at integration.")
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
