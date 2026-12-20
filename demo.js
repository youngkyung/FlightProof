import {run} from './agent.js'
import {scenarios} from './scenarios.js'
import {evaluateCase,score} from './evaluate.js'
import {pathToFileURL} from 'node:url'

export function demo() {
  const cases=scenarios.map(evaluateCase)
  const find=title=>cases.find(r=>r.title===title)
  const late=find('Delayed twice, one alert')
  const next={...late.input,question:'Which gate should I go to?',memory:late.memory}
  const gate={title:'A follow-up on the same ticket',input:next,...run(next)}
  const fault={...late.decision,answer:'Gate 99 (unverified)',events:['Gate 99','Gate 99']}
  const failed=score(fault,late.expected)
  if (failed.answer || failed.events || cases.some(r=>!r.passed)) throw Error('Demo regression')
  return {cases,gate,fault,failed,summary:{
    total:cases.length,
    passed:cases.filter(r=>r.passed).length,
    answered:cases.filter(r=>r.decision.reason==='verified').length,
    withheld:cases.filter(r=>r.decision.answer===null).length,
    checks:cases.reduce((n,r)=>n+Object.keys(r.checks).length,0)
  }}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=demo()
  if(process.argv.includes('--json')) console.log(JSON.stringify(result))
  else {
    for(const r of [result.cases[7],result.gate,result.cases[4],result.cases[11],result.cases[14]]){
      console.log('\n'+r.title+'  |  '+r.input.question)
      console.table(Object.fromEntries(r.telemetry.events))
      console.log(r.decision.answer ?? r.help,r.decision.events)
    }
    console.log('Future AGI • local equals • injected fault',result.failed)
    console.log(result.summary)
  }
}
