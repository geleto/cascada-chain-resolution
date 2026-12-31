// An issue names roles, never a receiver value, a control outcome, or
// either output's live bindings. A result binds only the ports it needs.
export { ORDERED, PREFIX, COMPLETE } from "./facts.js"

export const ROPE=1, EDIT=2, OPEN=3, FLAT=4, SORT=5
export const SHAPE=1, RANGE=2, MEMBERS=3, ERROR_BOUND=4

export const JOIN=1, SELECT=2, REPLACE=3, REFLECT=4, ASSIGN=5, REMOVE=6,
    LENGTH=7, APPEND=8, PREPEND=9, REPAIR=10, FILL=11, COPY=12, EXPAND=13,
    PERMUTE=14, ISSUE=15, TAKE_FIRST=16, TAKE_LAST=17, MISSING_PART=18, GROW=19, TRIM=20

export const CONTROL=1, ITEM=2, PART=3, KEY=4, COMPARATOR=5, NEEDLE=6
// Readers consume questions. They never add a node to the issued history.
export const AT=21, OWN=22, AT_LEAST=23, LOOP_LENGTH=24, INCLUDES=25, FIRST=26,
    LAST=27, LAST_OFFSET=28, TEXT=29, VIEW=30
export function reader(operation,roles,policy) {
    return Object.freeze({operation,roles:Object.freeze(roles),policy})
}
export const BOTH=1, RESULT=2, RECEIVER=3

export function description(kind,operation,roles,port,dense=false,signed=false,counted=false) {
    return Object.freeze({kind,operation,roles:Object.freeze(roles),port,dense,signed,counted})
}

// The same link can be bound to independent outputs. The adapter is
// responsible for protecting what each still needs at the graph boundary.
export function bind(description,predecessor,inputs,port,context,shared) {
    return Object.freeze({description,predecessor,inputs:Object.freeze(inputs),port,context,shared})
}

export function link(issued) {
    return {issued,live:issued}
}
