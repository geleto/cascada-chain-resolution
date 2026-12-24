import * as r from '../source/src/index.js'

const ctx = { execution: new r.Execution(), errorContext: 'at example' }
const chain = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
const known = r.validationError('known', ctx, r.ERROR_KIND.OperationInputFailed)
const late = r.validationError('late', ctx, r.ERROR_KIND.OperationInputFailed)
const tail = Promise.withResolvers()
const output = chain(r.run(chain([7]), [], 'at', [[known, tail.promise]], ctx, {}))

const calls = []
const host = new r.ContextChain({
  sink: r.externalState({ signal(answer) { calls.push(answer); tail.resolve(late) } }),
}, ctx, { sink: {} })
const sent = r.run(host, ['sink'], 'signal', [r.hasError(output, [], ctx)], ctx, { mutationScopeDepth: 1 })

// At quiescence, record whether the sole producer ran. Release the missing input for diagnosis.
process.once('beforeExit', () => {
  console.log('Host calls before manual release', [...calls])
  tail.resolve(late)
})
setImmediate(() => {})
await sent
const error = await r.getErrors(output, [], ctx)
console.log('Final host calls', calls)
console.log('Exact collection contains both inputs', error.errors.includes(known) && error.errors.includes(late))
