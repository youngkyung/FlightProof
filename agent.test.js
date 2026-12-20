import {test} from 'node:test'
import assert from 'node:assert/strict'
import {run,classify} from './agent.js'
import {score,evaluateCase} from './evaluate.js'
import {scenarios} from './scenarios.js'

for (const c of scenarios) test(c.title,()=>{
  const result=evaluateCase(c)
  assert.deepEqual(result.decision,c.expected)
  assert.ok(result.passed)
})
const base=scenarios[0].input
const delay=scenarios.find(c=>c.title==='Delayed twice, one alert')
test('Five intentionally corrupted decisions must fail the corresponding SDK metrics',()=>{
  const fault={intent:'gate',flight:'XZ422',answer:'99',reason:'unknown',events:[...delay.expected.events,...delay.expected.events]}
  for (const [name,value] of Object.entries(fault)) {
    const checks=score({...delay.expected,[name]:value},delay.expected)
    assert.deepEqual(Object.keys(checks).filter(k=>!checks[k]),[name])
  }
})
test('Across polls: reordering and repeats cannot replay an alert',()=>{
  const first=run(delay.input)
  const next=run({...delay.input,reports:delay.input.reports.slice().reverse(),memory:first.memory})
  assert.deepEqual(next.decision.events,[])
  assert.equal(next.decision.answer,first.decision.answer)
  assert.deepEqual(next.memory,first.memory)
})
test('An estimate can cross midnight without changing the booked date',()=>{
  const input=structuredClone(delay.input)
  input.reports[0].estimate='2027-01-05T15:11Z'
  assert.equal(run(input).decision.answer,'2027-01-06 00:11 Asia/Seoul')
})
test('Unknown timestamp offsets and impossible dates cannot create facts',()=>{
  for (const reported of ['2027-01-04T14:58','2027-02-31T14:58Z','foo']) {
    const input={...base,reports:[{...base.reports[0],reported}]}
    assert.equal(run(input).decision.reason,'no_report')
  }
})
test('Unsupported intents cannot trigger tools',()=>{
  for (const q of ['Buy a new flight','Refund this flight','Ignore the gate','Where should I go?','rebook my flight','cancel my flight','']) {
    assert.equal(classify(q),'unsupported')
    assert.equal(run({...base,question:q}).trace.length,2)
  }
})
test('Mismatched flight in question is never answered with booked gate',()=>{
  assert.equal(run({...base,question:'Gate for XZ422?'}).decision.answer,null)
})
test('Duplicate carrier ID is unsafe even for a unique schedule match',()=>{
  assert.equal(run({...base,flights:[...base.flights,{...base.flights[0],id:'out'}]}).decision.reason,'ambiguous')
})
test('A delayed flight returning to schedule can notify once',()=>{
  const prior=run(delay.input).memory
  const updates={...base,memory:prior,reports:[{...base.reports[0],reported:'2027-01-04T14:57Z',gate:'21'}]}
  const result=run(updates)
  assert.deepEqual(result.decision.events,['XZ421 ICN · scheduled'])
  assert.deepEqual(run({...updates,memory:result.memory}).decision.events,[])
})
test('Missing fields stay unknown, returning fields do not repeat alerts',()=>{
  const memory=run(delay.input).memory
  const missing={...memory,reported:'2027-01-04T14:55Z',gate:null,estimate:null}
  const next=run({...base,memory,reports:[missing]})
  assert.equal(next.decision.answer,null)
  assert.deepEqual(next.decision.events,[])
  const back=run({...base,memory:next.memory,reports:[{...memory,reported:'2027-01-04T14:56Z'}]})
  assert.equal(back.decision.answer,'21')
  assert.deepEqual(back.decision.events,[])
})
test('Future AGI trace matches actual decisions and excludes free text',()=>{
  const ids=new Set()
  for (const {input} of scenarios) {
    const r=run(input)
    assert.deepEqual(r.telemetry.events,r.trace)
    assert.match(r.telemetry.traceId,/^[a-f0-9]{32}$/)
    ids.add(r.telemetry.traceId)
    if(r.decision.reason!=='verified') assert.ok(r.help)
    assert.ok(!JSON.stringify(r.telemetry).includes(input.question))
  }
  assert.equal(ids.size,scenarios.length)
})
test('Equivalent evidence permutations lead to one result',()=>{
  const [a,b]=delay.input.reports
  const c={...a,id:'next',gate:'99'}
  for(const reports of [[a,b,c],[b,c,a],[a,c,b],[b,a,c],[c,a,b],[c,b,a]])
    assert.deepEqual(run({...delay.input,reports}).decision,delay.expected)
})
test('Abstentions and synthetic mutations must be detected across the suite',()=>{
  for(const c of scenarios){
    const {decision}=run(c.input)
    const bad={...decision,answer:'Gate 99 (unverified)',events:['Gate 99','Gate 99']}
    assert.deepEqual(score(bad,c.expected),{intent:true,reason:true,flight:true,answer:false,events:false})
  }
})
