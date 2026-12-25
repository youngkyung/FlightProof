// Both the browser demo and the Node service use the same decision code.
import {traced} from './trace.js'
import {decide} from './docs/engine.js'
export {classify} from './docs/engine.js'

export function run(input) {
  return traced('flightproof.support',record=>decide(input,record))
}
