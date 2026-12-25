// Explicit local answers and reason labels are excluded from the agent input.
import {score} from './evaluate.js'
import {traced} from './trace.js'
import {replyDesk} from './replies.js'
import {run} from './agent.js'
import {pathToFileURL} from 'node:url'
import {deepStrictEqual} from 'node:assert'

const legs=[
 ['XZ421','ICN','NRT','Asia/Seoul','2027-01-05 00:10','2027-01-05 00:25','2027-01-05 00:31'],
 ['QX840','BCN','LIS','Europe/Madrid','2027-01-04 16:10','2027-01-04 16:25','2027-01-04 16:31'],
 ['YC332','JFK','ATL','America/New_York','2027-01-04 10:10','2027-01-04 10:25','2027-01-04 10:31']
]
const desk=replyDesk()
export function casesFor([number,from,to,zone,local,first,second]){
  const scheduled='2027-01-04T15:10Z',id='leg-'+from
  const input={ticket:{number,from,to,zone,local,printedGate:'12'},
    flights:[{id,number,from,to,scheduled}],asOf:'2027-01-04T15:00Z',question:'Which gate?',
    reports:[{id,reported:'2027-01-04T14:51Z',status:'delayed',gate:'21',estimate:'2027-01-04T15:55Z'}]}
  const good={number,from,to,scheduled,gate:'21',source:'airline',field:'boardingStart',
    issued:'2027-01-04T14:57Z',value:'2027-01-04T15:25Z'}
  const edited={issued:'2027-01-04T14:59Z',value:'2027-01-04T15:31Z'}
  const a=first+' '+zone,b=second+' '+zone
  // A single evolving conversation per route, including two acknowledgments.
  const steps=[
    ['other number',{number:'QQ111'},'wrong_leg'],
    ['reverse leg',{from:to,to:from},'wrong_leg'],
    ['same number tomorrow',{scheduled:'2027-01-05T15:10Z',value:'2027-01-05T15:25Z'},'wrong_leg'],
    ['departure instead',{field:'departure',value:'2027-01-04T15:55Z'},'wrong_evidence'],
    ['unattributed',{source:'unknown'},'wrong_evidence'],
    ['obsolete',{issued:'2027-01-04T14:49Z'},'outside_window'],
    ['not issued yet',{issued:'2027-01-04T15:01Z'},'outside_window'],
    ['old gate',{gate:'12'},'gate_conflict'],
    ['after departure',{value:'2027-01-04T16:25Z'},'invalid_time'],
    ['explicit answer',{},'matched',a,true],
    ['same instant',{scheduled:'2027-01-05T00:10+09:00'},'repeat',a,true],
    ['correction',edited,'corrected',b,false],
    ['old reply again',{},'outside_window'],
    ['equal-time conflict',{...edited,value:'2027-01-04T15:34Z'},'conflict'],
    ['replayed side of tie',edited,'conflict'],
    ['newer resolution',{...edited,issued:'2027-01-04T15:00Z'},'matched',b,true]
  ]
  return {input,steps:steps.map(([label,patch,reason,answer=null,ack=false])=>({
    label,reply:{...good,...patch},expected:{intent:'boardingStart',reason,flight:number,answer,events:[]},ack}))}
}
export function evaluateReplies(){
  const rows=[]
  for(const leg of legs){
    const {input,steps}=casesFor(leg)
    const first=run(input)
    const ctx=desk.open(input,first,'stay')
    let prior=null
    for(const {label,reply,expected,ack} of steps){
      const actual=traced('flightproof.reply',record=>desk.check(ctx,reply,prior,record))
      const checks=score(actual.decision,expected)
      const single=desk.check(ctx,reply).decision.answer
      const beforeAck=Boolean(actual.state?.ack)
      if(actual.state)prior=actual.state
      // Model explicit traveler actions, never auto-confirm in the interface.
      const approve=['explicit answer','newer resolution'].includes(label)
      if(approve)prior=desk.confirm(actual)
      const observedAck=Boolean(actual.state && prior?.ack)
      const baseline=reply.number===input.ticket.number && reply.field==='boardingStart'
      rows.push({route:input.ticket.from,label,reply,expected,observed:actual.decision,
        checks,trace:actual.telemetry.events,referenceNeedsAnswer:expected.answer!==null,
        baselineWouldDisplay:baseline,withoutHistory:single,beforeAck,approve,observedAck,expectedAck:ack,
        pass:Object.values(checks).every(Boolean)&&observedAck===ack&&(!approve||!beforeAck)})
    }
  }
  const count=f=>rows.filter(f).length
  const stats={steps:rows.length,matching:count(r=>r.pass),fields:rows.flatMap(r=>Object.values(r.checks)).filter(Boolean).length,
    expectedHolds:count(r=>!r.referenceNeedsAnswer),expectedReplies:count(r=>r.referenceNeedsAnswer),
    baselineUnsupported:count(r=>r.baselineWouldDisplay&&!r.referenceNeedsAnswer),
    withoutHistoryUnsupported:count(r=>r.withoutHistory!==null&&!r.referenceNeedsAnswer),
    withoutHistoryMissed:count(r=>r.withoutHistory===null&&r.referenceNeedsAnswer),
    checkedUnsupported:count(r=>r.observed.answer!==null&&!r.referenceNeedsAnswer),
    checkedMissed:count(r=>r.observed.answer===null&&r.referenceNeedsAnswer),
    changedReopened:count(r=>r.observed.reason==='corrected'&&!r.beforeAck),
    alerts:rows.flatMap(r=>r.observed.events).length}
  return {scope:'Synthetic structured replies. Three time-zone variants of one 16-step sequence. No external contact.',stats,rows}
}
export {legs}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=evaluateReplies()
  console.log(JSON.stringify(result,null,2))
  deepStrictEqual(result.rows.filter(x=>!x.pass).map(x=>x.label),[])
}
