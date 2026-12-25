// An operational question: which previews should a traveler see, in order?
// Same synthetic input for both policies. Labels are written before execution.
import {run} from './agent.js'
import {score} from './evaluate.js'
import {pathToFileURL} from 'node:url'
const ticket={number:'QX840',from:'BCN',to:'LIS',zone:'Europe/Madrid',local:'2027-01-12 10:30',printedGate:'B12'}
const schedule={id:'bcn',number:'QX840',from:'BCN',to:'LIS',scheduled:'2027-01-12T09:30Z'}
const report=(stamp,gate,delay=true)=>({id:'bcn',reported:'2027-01-12T08:'+stamp+'Z',gate,
  status:delay?'delayed':'scheduled',estimate:delay?'2027-01-12T10:05Z':null})
const initial=report('00','B12',false)
const changed=report('11','C7')
const restored=report('17','B12')
const stop={id:'bcn',reported:'2027-01-12T08:19Z',status:'cancelled',gate:null}
const history=[
  ['09:12',changed,'C7',['QX840 BCN · gate C7 / departure 2027-01-12 11:05']],
  ['09:13',report('08','B12',false),null,[],'out_of_order'],
  ['09:14',changed,'C7',[]],
  ['09:17',restored,'B12',['QX840 BCN · gate B12']],
  ['09:19',stop,'cancelled',['QX840 BCN · cancelled']],
  ['09:20',stop,'cancelled',[]]
]

export function replay() {
  let memory=initial, unsafe=0, previews=0, naivePreviews=0
  const rows=history.map(([at,packet,answer,alerts,reason='verified'])=>{
    const input={ticket,flights:[schedule],reports:[packet],question:'Which gate?',memory,
      asOf:'2027-01-12T'+at+':00+01:00'}
    const ref={flight:ticket.number,reason,answer,events:alerts,intent:'gate'}
    const r=run(input)
    // The comparison forwards every incoming message and ignores issue order.
    const naive=packet.status==='cancelled'?'cancelled':packet.gate
    naivePreviews++
    if (naive!==answer) unsafe++
    const checks=score(r.decision,ref)
    previews+=r.decision.events.length
    if(r.memory) memory=r.memory
    return {at,issued:packet.reported,naive,expected:ref,observed:r.decision,checks}
  })
  const passed=rows.filter(r=>Object.values(r.checks).every(Boolean)).length
  return {description:'Synthetic Barcelona sequence. No messages sent.',rows,passed,previews,naivePreviews,naiveWrongOrUnsupported:unsafe}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=replay()
  console.log(JSON.stringify(result,null,2))
  if(result.passed!==result.rows.length) process.exitCode=1
}
