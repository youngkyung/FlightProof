import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from './agent.js'
import {scenarios} from './scenarios.js'
import {replyDesk} from './replies.js'
import {sampleReplies} from './case-replies.js'
import {evaluateReplies,legs,casesFor} from './reply-evaluation.js'
const desk=replyDesk(),ticket=scenarios[7].input,initial=run(ticket)
const ctx=desk.open(ticket,initial), good=sampleReplies()[2][1]
const result=evaluateReplies()
for(const {route,label,observed,expected,checks,pass,trace} of result.rows) {
  test('Structured reply · '+route+' · '+label,()=>{
    assert.deepEqual(observed,expected)
    assert.equal(Object.values(checks).filter(Boolean).length,5)
    assert.equal(pass,true)
    assert.equal(trace.at(-1)[1],expected.reason)
  })
}
test('Refuse unsupported or misleading requests before preparing the boarding-start question',()=>{
  assert.ok(desk.question('What time do I board?'))
  assert.ok(desk.question('When does boarding start?'))
  for(const q of ['What time does boarding close?', 'When do I board XZ422?', 'Boarding time tomorrow?', 'Cancel my ticket',null])
    assert.equal(desk.question(q),false)
})
test('No verified active trip means no reply workflow',()=>{
  for(const t of [{...ticket,flights:[]},{...ticket,asOf:'2027-01-04T17:00Z'},{...ticket,flights:[...ticket.flights,ticket.flights[2]]},
     {...ticket,reports:[{...ticket.reports[0],status:'cancelled'}]}])assert.equal(desk.open(t,run(t)),null)
  assert.equal(desk.check(null,good).decision.answer,null)
})
test('An explicit reason changes the next step without changing the flight or other tickets',()=>{
  const stay=desk.open(ticket,initial,'stay'), written=desk.open(ticket,initial,'written')
  assert.notEqual(stay.prompt,ctx.prompt)
  assert.equal(stay.scope,ctx.scope)
  assert.match(stay.prompt,/cannot leave the gate/)
  assert.match(stay.next,/stay at your gate/i)
  assert.doesNotMatch(stay.next,/desk/i)
  assert.match(written.prompt,/in writing/)
  assert.equal(desk.open(ticket,initial).channel,'desk')
  assert.equal(desk.open(ticket,initial,'toString'),null)
})
test('Unmatched, mixed or invalid evidence can never be confirmed',()=>{
  for(const patch of [{issued:'2027-02-30T14:56Z'},{gate:undefined,field:'departure'},{value:null},{value:'2027-01-04T15:00Z'},{value:'2027-01-04T15:55Z'},{value:'2027-01-04T15:25:35Z'},{scheduled:'invalid'},{source:'ticket'},{number:null}]){
    const r=desk.check(ctx,{...good,...patch})
    assert.equal(r.decision.answer,null)
    assert.equal(desk.confirm(r),null)
  }
})
test('A valid reply is not an acknowledgment and changes no flight or ticket data',()=>{
  const copy=structuredClone(ticket)
  const r=desk.check(ctx,good)
  assert.equal(r.state.ack,false)
  const state=desk.confirm(r)
  assert.equal(state.ack,true)
  assert.equal(r.state.ack,false)
  assert.deepEqual(ticket,copy)
  assert.deepEqual(run(ticket).decision,initial.decision)
  assert.equal(desk.check(ctx,good,state).state.ack,true)
  const second=casesFor(legs[1])
  assert.equal(desk.check(desk.open(second.input,run(second.input)),second.steps[9].reply,state).decision.reason,'wrong_context')
})
test('Two conflicting answers stay withheld in either order until a later confirmation',()=>{
  const conflicts=[4,5].map(n=>sampleReplies()[n][1])
  for(const [a,b] of [conflicts,[...conflicts].reverse()]){
    const conflict=desk.check(ctx,b,desk.check(ctx,a).state)
    assert.equal(conflict.decision.answer,null)
    assert.equal(desk.confirm(conflict),null)
    assert.equal(desk.check(ctx,a,conflict.state).decision.answer,null)
    assert.match(desk.check(ctx,sampleReplies()[6][1],conflict.state).decision.answer,/00:31/)
  }
})
test('Only the checked value can appear and the seven demo steps work together',()=>{
  let prior=null
  assert.deepEqual(sampleReplies().map(([,sample])=>{
    const r=desk.check(ctx,sample,prior)
    if(r.state)prior=desk.confirm(r)??r.state
    return r.decision.reason
  }),['wrong_leg','wrong_evidence','matched','repeat','corrected','conflict','matched'])
})

test('The same check without prior replies fails on all three time zones',()=>{
  assert.deepEqual(result.stats,{steps:48,matching:48,fields:240,expectedHolds:36,expectedReplies:12,
    baselineUnsupported:30,withoutHistoryUnsupported:9,withoutHistoryMissed:0,checkedUnsupported:0,
    checkedMissed:0,changedReopened:3,alerts:0})
})
