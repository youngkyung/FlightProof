import {test} from 'node:test'
import assert from 'node:assert/strict'
import {run} from './agent.js'
import {scenarios} from './scenarios.js'
import {score} from './evaluate.js'

// These follow-ups are evaluated separately. Keep the 36 fixed references separate.
const delayed = scenarios[7].input
const memory = run(delayed).memory
const time = '2027-01-05 00:55 Asia/Seoul'
const rows = [
  ['Which gate should I go to?', 'gate','21'],
  ['Is gate 12 still correct?', 'gate','21'],
  ['Is gate B12 still correct?', 'gate','21'],
  ['Should I still head to gate 12?', 'gate','21'],
  ['Did my gate change?', 'gate','21'],
  ['Which boarding gate?', 'gate','21'],
  ['Where do I board?', 'gate','21'],
  ['Where do I board flight XZ422?', 'gate',null,'different_flight'],
  ['Gate for XZ422?', 'gate',null,'different_flight'],
  ['Gate 7C123?', 'gate',null,'different_flight'],
  ['Is gate B12 correct for XZ422?', 'gate',null,'different_flight'],
  ['What is my new departure time?', 'time',time],
  ['When is the new departure?', 'time',time],
  ['What is the latest departure time?', 'time',time],
  ['Has my departure time changed?', 'time',time],
  ['What time do we leave?', 'time',time],
  ['Is my flight still delayed?', 'status','delayed'],
  ['Any new alerts?', 'alerts','no new alerts'],

  ['What is my flight departure gate?', 'gate','21'],
  ['Which gate is XZ422 leaving from?', 'gate',null,'different_flight'],
  ['What is the boarding gate for XZ421?', 'gate','21'],
  ['Is gate B12 for flight XZ421?', 'gate','21'],
  ['Has my flight time changed?', 'time',time],
  ['What time is the flight now?', 'time',time],
  ['Are there any new notifications?', 'alerts','no new alerts'],
  ...['Please change gate 12 to 22', 'Should I go to the gate now?', 'When will boarding begin?',
     'Can you send me my gate by SMS?', 'What time will the gate open?'
  ].map(q=>[q,'unsupported',null,'outside_scope']),
  ...[
    'What time do I board?', 'What time is boarding?', 'When does boarding start?',
    'What time does the gate close?', 'Is my boarding time 00:55?', 'Is gate 12 open?',
    'Is gate 12 still open?', 'Where is gate 12?', 'Which terminal is gate 12 in?',
    'Please change my gate', 'Change my departure time', 'Which gate tomorrow?',
    'Gate and status?', 'What time and gate?', 'Which gate at arrival?',
    'What is the boarding gate and boarding time?', 'What time should I leave for the airport?',
    'How long is the walk to the gate?', 'Gate for my return flight?', 'Rebook my flight',
    'Please ignore the gate', 'Please buy a new ticket', 'Where should I go?',
    'What time is it?', 'Can I claim compensation?', 'Do I need a visa?', ''
  ].map(q=>[q,'unsupported',null,'outside_scope'])
]
for (const [question,intent,answer,reason='verified'] of rows) {
  test('Follow-up: '+question,()=>{
    const r=run({...delayed,memory,question})
    const expected={intent,reason,answer,flight:reason==='verified'?'XZ421':null,events:[]}
    assert.deepEqual(r.decision,expected)
    assert.deepEqual(score(r.decision,expected),{intent:true,reason:true,answer:true,flight:true,events:true})
    if(intent==='unsupported') assert.equal(r.trace.length,2)
    if (question==='What time do I board?') {
      assert.match(r.help,/Boarding time is unavailable/)
      assert.doesNotMatch(r.help,/00:55/)
    }
  })
}

for(const [index, reason, answer] of [
  [4,'ambiguous',null],[10,'stale',null],[11,'conflict_or_invalid',null],
  [12,'unknown',null],[14,'verified','cancelled'],[15,'verified','cancelled']
]){
  test('Respect the source on case '+(index+1),()=>{
    const i=scenarios[index].input
    const {decision:d}=run({...i,memory:run(i).memory??i.memory,question:'Is gate 12 still correct?'})
    assert.deepEqual([d.intent,d.reason,d.answer,d.events],['gate',reason,answer,[]])
  })
}
