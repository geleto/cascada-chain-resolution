// Diagnostic loader for the private experiment. Its edits exist only in process memory.
import {registerHooks} from 'node:module'
registerHooks({load(url,context,next){
  const got=next(url,context)
  if(!url.endsWith('/array-occurrences.js'))return got
  const anchor='if (!node.resumeChoice) {'
  let source=String(got.source)
  if(!source.includes(anchor))throw new Error('Missing probe anchor')
  source=source.replace('import { UnreadLayout }','import { UnreadLayout, retainOperands }').replace(anchor,anchor+`
                    if (current.operands && !node.probeRelease) {
                        node.probeRelease = retainOperands(current.operands, ctx)
                        this.releases.add(node.probeRelease)
                    }`)
  return {...got,source}
}})