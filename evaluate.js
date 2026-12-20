import {LocalEvaluator} from '@future-agi/agent-learning-kit/evals/local'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {scenarios} from './scenarios.js'
import {run} from './agent.js'

const evaluator = new LocalEvaluator({strictMode:true})
export function score(actual, expected) {
  const fields = ['intent','reason','flight','answer','events']
  const rows = fields.map(field => ({response: JSON.stringify(actual[field]) ?? 'missing',
    expected: JSON.stringify(expected[field]), caseSensitive:true, trim:false}))
  const batch = evaluator.evaluate('equals',rows)
  const checks = batch.results.eval_results
  if (batch.errors.length || batch.executedCloud.length || !batch.executedLocally.includes('equals') ||
      checks.length!==fields.length || checks.some(c=>![0,1].includes(c.output))) throw Error('Local evaluation failed')
  return Object.fromEntries(fields.map((name,i)=>[name,checks[i].output===1]))
}
export function evaluateCase({title,input,expected}) {
  // Reference labels are excluded from the agent input.
  const result=run(input)
  const checks=score(result.decision,expected)
  return {title,input,expected,...result,checks,passed:Object.values(checks).every(Boolean)}
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const custom=process.argv[2]
  const cases=custom ? JSON.parse(readFileSync(custom,'utf8')) : scenarios
  if (!Array.isArray(cases) || !cases.length) throw Error('Supply a non-empty array of cases')
  const results=cases.map(evaluateCase)
  const failures=results.filter(r=>!r.passed)
  for(const r of results) {
    console.log(r.passed?'PASS':'FAIL',r.title)
    if (!r.passed || custom) console.log(JSON.stringify({expected:r.expected,actual:r.decision,checks:r.checks,trace:r.trace},null,2))
  }
  console.log('Future AGI · local equals ·',results.length-failures.length,'/',results.length,'scenarios passed')
  if(failures.length) process.exitCode=1
}
