import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from './agent.js'
import {scenarios} from './scenarios.js'
import {score} from './evaluate.js'

// Separate follow-up suite. Written to test errors discovered after the film.
const late = scenarios[7].input
const asked = {...late, memory:run(late).memory}
const booked = '2027-01-05 00:10 Asia/Seoul'
const updated = '2027-01-05 00:55 Asia/Seoul'
const cases = [
  ['What gate is flight 422?',null],
  ['Gate for flight 421?',null],
  ['What is my gate at JFK?',null],
  ['Which gate at NRT?',null],
  ['Which gate in Tokyo?',null],
  ['What is the gate for the flight to LAX?',null],
  ['Which gate should I go to in Paris?',null],
  ['What gate for my 13:45 flight?',null],
  ['What is the original departure time?',booked,'ticketTime'],
  ['What is the scheduled departure time?',booked,'ticketTime'],
  ['When was I meant to depart?',booked,'ticketTime'],
  ['What gate was on my ticket?','12','ticketGate'],
  ['What gate is on my boarding pass?','12','ticketGate'],
  ['What was my original gate?','12','ticketGate'],
  ['What time is printed on my ticket?',booked,'ticketTime'],
  ['Which boarding gate for XZ421?','21','gate'],
  ['Which gate at ICN?','21','gate'],
  ['What is the gate for XZ421 to NRT?','21','gate'],
  ['Is gate 12 still correct?','21','gate'],
  ['What is my new departure time?',updated,'time'],
  ['What is the original and current departure time?',null],
  ['What time is boarding on my ticket?',null],
  ['Is my printed gate still correct?',null],
  ['Change my original departure time',null]
]
for(const [question,answer,intent] of cases) test('Source and scope · '+question,()=>{
  const {decision,source} = run({...asked,question})
  if(answer===null) {
    assert.equal(decision.answer,null)
    assert.deepEqual(decision.events,[])
    return
  }
  const ref={intent,reason:'verified',flight:'XZ421',answer,events:[]}
  assert.deepEqual(decision,ref)
  assert.ok(Object.values(score(decision,ref)).every(Boolean))
  assert.equal(source,intent.startsWith('ticket')?'ticket':'report')
})

test('On the first poll, identify a change from the printed gate just once',()=>{
  const input={...late,memory:undefined}
  const update=run(input)
  assert.deepEqual(update.decision.events,scenarios[7].expected.events)
  assert.deepEqual(run({...input,memory:update.memory}).decision.events,[])
})
test('A printed value never replaces missing or cancelled current guidance',()=>{
  for(const idx of [10,12,14]){
    const input=scenarios[idx].input
    const d=run({...input,question:'What was my original gate?'})
    assert.equal(d.decision.answer,idx===14?'cancelled':null)
    assert.notEqual(d.source,'ticket')
  }
})
test('A missing original gate cannot be backfilled with an airport update',()=>{
  const d=run({...asked,ticket:{...asked.ticket,printedGate:null},question:'What gate was on my ticket?'})
  assert.equal(d.decision.answer,null)
})
test('Mixed and other-flight queries do not reveal the wrong printed detail',()=>{
  for(const question of ['What is the original departure time for XZ422?', 'What is the gate on my ticket at JFK?', 'What was my gate and original departure time?'])
    assert.equal(run({...asked,question}).decision.answer,null)
})
test('A later confirmed gate can be announced again after an intervening gate',()=>{
  const back=run({...asked,reports:[{...late.reports[0],gate:'12',reported:'2027-01-04T14:56Z'}]})
  assert.deepEqual(back.decision.events,['XZ421 ICN · gate 12'])
})
test('Unsupported text and unknown bookings do not become a tool request',()=>{
  assert.equal(run(null).decision.reason,'invalid_input')
  assert.equal(run({...asked,question:'Please book the original departure time'}).decision.answer,null)
})
import {replay} from './replay.js'
test('One journey, six incoming packets, three actionable previews',()=>{
  const r=replay()
  assert.equal(r.passed,6)
  assert.equal(r.previews,3)
  assert.equal(r.naivePreviews,6)
  assert.equal(r.naiveWrongOrUnsupported,1)
})
test('A board listing can supply a gate without confirming on-time status',()=>{
  const t={...asked,reports:[{...late.reports[0],reported:'2027-01-04T14:55Z',status:'listed',estimate:null}]}
  for(const question of ['Flight status','What time do we leave?']) {
    assert.equal(run({...t,question}).decision.answer,null)
    assert.deepEqual(run({...t,question}).decision.events,[])
  }
  assert.equal(run({...t,question:'What gate?'}).decision.answer,'21')
})

test('Do not use departure for document history, baggage, seat or payment times',()=>{
  for(const question of ['What time is printed for bag drop?', 'When was my ticket printed?',
    'When was my original seat assigned?', 'What time was my ticket issued?',
    'When did I pay for my original seat?', 'What time is my original luggage drop?']){
    const d = run({...asked,question}).decision
    assert.equal(d.answer,null,question)
    assert.deepEqual(d.events,[])
  }
})
