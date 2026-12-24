export const methods = [
  'at', 'includes', 'indexOf', 'lastIndexOf', 'slice', 'splice',
  'toSpliced', 'copyWithin', 'fill', 'flat', 'join',
]

export function numericFixture(method, bound, unused = false) {
  const values = method === 'flat' ? [[7, 8], 9] : method === 'join' ? [7, 7] : [7, 8, 9]
  let args
  switch (method) {
    case 'includes':
    case 'indexOf':
    case 'lastIndexOf':
      args = [7, bound]
      break
    case 'splice':
    case 'toSpliced':
      args = [bound, 1]
      break
    case 'copyWithin':
      args = [0, bound, 2]
      break
    case 'fill':
      args = [5, bound, 2]
      break
    default:
      args = [bound]
  }
  return { base: unused ? [] : values, args }
}
