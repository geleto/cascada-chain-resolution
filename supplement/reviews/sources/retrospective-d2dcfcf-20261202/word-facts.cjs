const assert = require('node:assert/strict')
const { registerHooks } = require('node:module')
const mode = process.env.CASCADA_WORD_TRIAL
assert(['baseline', 'lazy', 'eager'].includes(mode))
let loaded = 0
globalThis.wordTrialCounter = { calls: 0, evaluated: 0 }
const counts = globalThis.wordTrialCounter
process.on('exit', () => {
    assert.equal(loaded, 1)
    console.log('WORD_TRIAL ' + JSON.stringify({ mode, ...counts }))
})

const names = [
    ['wordHasSymbols', 'flatSymbols'],
    ['wordHasTerms', 'flatTerms'],
    ['wordNeedsOffset', 'flatFuture'],
]

function rewrite(original) {
    if (mode === 'baseline') {
        return names.reduce((text, [name, key]) => {
            const needle = 'function ' + name + '(word) {\n    return word.' + key + ' ??='
            assert(text.includes(needle))
            return text.replace(needle, 'function ' + name + '(word) {\n' +
                '    globalThis.wordTrialCounter.calls++\n' +
                '    if (word.' + key + ' === undefined) globalThis.wordTrialCounter.evaluated++\n' +
                '    return word.' + key + ' ??=')
        }, original)
    }
    const first = original.indexOf('function wordHasSymbols(word)')
    const last = original.indexOf('function restrictWord(word, first, end)')
    assert(first > 0 && last > first)
    const predicates = mode === 'lazy' ? `
function wordFact(word, property, leaf) {
    globalThis.wordTrialCounter.calls++
    if (word[property] !== undefined) return word[property]
    globalThis.wordTrialCounter.evaluated++
    const shifted = word.placement?.flatShift
    return word[property] = shifted ? wordFact(shifted.word, property, leaf) :
        word.left ? wordFact(word.left, property, leaf) || wordFact(word.right, property, leaf) :
        leaf(word.placement)
}
const hasSymbol = placement => Boolean(placement?.flatNode)
const hasTerm = placement => Boolean(placement?.flatTerm)
const needsOffset = placement => Boolean(placement?.flatTerm || placement?.flatFuture)
const wordHasSymbols = word => wordFact(word, "flatSymbols", hasSymbol)
const wordHasTerms = word => wordFact(word, "flatTerms", hasTerm)
const wordNeedsOffset = word => wordFact(word, "flatFuture", needsOffset)
` : `
const HAS_SYMBOL = 1, HAS_TERM = 2, NEEDS_OFFSET = 4
function wordFacts(word) {
    globalThis.wordTrialCounter.calls++
    if (word.flatAllFacts !== undefined) return word.flatAllFacts
    globalThis.wordTrialCounter.evaluated++
    const placement = word.placement
    const shifted = placement?.flatShift
    if (shifted) return word.flatAllFacts = wordFacts(shifted.word)
    if (word.left) return word.flatAllFacts = wordFacts(word.left) | wordFacts(word.right)
    return word.flatAllFacts = (placement?.flatNode ? HAS_SYMBOL : 0) |
        (placement?.flatTerm ? HAS_TERM | NEEDS_OFFSET : placement?.flatFuture ? NEEDS_OFFSET : 0)
}
const wordHasSymbols = word => Boolean(wordFacts(word) & HAS_SYMBOL)
const wordHasTerms = word => Boolean(wordFacts(word) & HAS_TERM)
const wordNeedsOffset = word => Boolean(wordFacts(word) & NEEDS_OFFSET)
`
    return original.slice(0, first) + predicates + '\n' + original.slice(last)
}

const profilePath = process.env.CASCADA_WORD_PROFILE
function profile(source) {
    if (!profilePath) return source
    const records = []
    globalThis.wordTrialProfile = (name, word, operation) => {
        const before = counts.evaluated
        const value = operation(word)
        records.push([name, word.length, value, counts.evaluated - before])
        return value
    }
    process.on('exit', () => require('node:fs').writeFileSync(profilePath, JSON.stringify(records)))
    const first = source.indexOf('function shiftWord(word, offset)')
    const preds = source.indexOf('\n}', first) + 2
    const last = source.indexOf('function restrictWord(word, first, end)')
    assert(first > 0 && preds > first && last > preds)
    function callSites(text) {
        return names.reduce((s, [name]) => s.replaceAll(name + '(', 'profile_' + name + '('), text)
    }
    const wrappers = names.map(([name]) => 'function profile_' + name + '(word) { return globalThis.wordTrialProfile("' +
        name + '", word, ' + name + ') }').join('\n')
    return callSites(source.slice(0,preds)) + source.slice(preds,last) + wrappers + '\n' + callSites(source.slice(last))
}

registerHooks({ load(url, context, nextLoad) {
    const source = nextLoad(url, context)
    if (!url.endsWith('/src/array-flat.js')) return source
    loaded++
    return { ...source, source: profile(rewrite(Buffer.from(source.source).toString('utf8').replace(/\r\n/g, '\n'))) }
} })
