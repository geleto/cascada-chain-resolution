// Expand value deltas up to and including one named checkpoint. No runtime imports.
export function at(trace, phase) {
    const state = {}
    for (const [name, changes] of trace) {
        Object.assign(state, changes)
        if (name === phase) return state
    }
    throw new Error("Unknown checkpoint " + phase)
}
