import { LIMIT } from "./coordinates.js"

// Scalar algebra for length projections and shrinking cuts. A cut at
// position p requires proof that p is in range before it can be the floor.
// A projected width does not check, replace or cancel a producer.
export function projection(offset, low = 0, high = Infinity) {
    return { offset: low === high ? 0 : offset, low, high }
}

export function resize(grow,relative,n) {
    // A successful contraction can consume at most M positions.
    // It cannot cancel an earlier producer's capacity obligation.
    if (relative && !grow && n) return projection(-n,0,Math.max(0,LIMIT-n))
    if (relative) return projection(grow ? n : -n)
    return grow ? projection(0,n) : projection(0,0,n)
}

export function project(map, n) {
    return Math.max(map.low, Math.min(n + map.offset, map.high))
}

export function compose(a, b) {
    return projection(a.offset + b.offset, project(b, a.low), project(b, a.high))
}

// Last nonnegative input at which this (integer) map is at most n.
// A saturated map can meet the test everywhere or nowhere.
export function through(map,n) {
    return map.high<=n ? Infinity : map.low>n ? -1 : Math.max(-1,n-map.offset)
}

export function plus(a, b) {
    return { low: a.low + b.low, high: a.high + b.high }
}

function clamp(n,floor,ceiling) {
    return Math.max(floor,Math.min(n,ceiling))
}

// A cut projects two different functions, one per end of its input
// interval. A lower loss is not the amount definitely removed. Do not
// replace this by the sum of two independently bounded output widths.
export function cuts(a,b) {
    return {
        low:Math.max(b.low,a.low-b.loss),
        high:clamp(a.high-b.removed,b.base,b.high),
        loss:a.loss+b.loss, removed:a.removed+b.removed,
        base:clamp(a.base-b.removed,b.base,b.high)
    }
}

export function allowance(distance,rooms) {
    rooms.sort((a,b)=>a-b)
    let slack=Math.max(0,distance-1)
    for (let i=0;i<rooms.length;i++) {
        const share=Math.floor(slack/(rooms.length-i))
        if (rooms[i]>share) return share
        slack-=rooms[i]
    }
    return Infinity
}

// The caller has already established a common producer.
export function affineDeletion(input,output) {
    const difference=input.low-output.low
    if (input.high-output.high===difference && input.offset-output.offset===difference)
        return difference
}

// Rejoining complementary selections consumes the shared input width.
// A deletion can shrink both bounds. No addition of separate maxima.
export function remainder(source, start, end) {
    if (start === end) return source
    const low = Math.max(0, end.low - start.high), high = Math.max(0, end.high - start.low)
    return { low: Math.max(start.low, source.low - high), high: source.high - low }
}

// A contiguous settled run acts on one incoming width interval. The
// projections of its prefixes are constant from the first saturation on.
// Store partial products in opposite directions, so a new preceding cut
// and release of the last answer have amortized constant arithmetic cost.
const identity = projection(0)
export class WidthRun {
    front = []
    rear = []

    prepend(map, question) {
        const first = this.front.at(-1)
        this.front.push({ map, question, total: first ? compose(map, first.total) : map })
    }

    // Retire the maximal fixed suffix. A caller dispatches decided answers
    // in issue order only after this calculation, in the current transition.
    resolve(low, high, take) {
        while (this.front.length || this.rear.length) {
            const a = this.front.at(-1)?.total ?? identity, b = this.rear.at(-1)?.total ?? identity
            const answer = project(b, project(a, low))
            if (answer !== project(b, project(a, high))) break
            if (!this.rear.length) {
                let total
                while (this.front.length) {
                    const item = this.front.pop()
                    item.total = total = total ? compose(total, item.map) : item.map
                    this.rear.push(item)
                }
            }
            take(this.rear.pop().question, answer)
        }
    }
}
