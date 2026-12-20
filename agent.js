// Standalone passenger support agent. No network client or delivery permissions.
import {traced} from './trace.js'
const examples = {
  gate: ['Where is my gate', 'Which gate should I go to', 'Did my gate change', 'Has the gate changed', 'gate number', 'gate'],
  time: ['What time will it leave', 'When do we depart', 'How late is my departure', 'Is my flight delayed'],
  status: ['Is my flight cancelled', 'Show flight status', 'What changed', 'Can I still fly', 'Is it canceled', 'is it cancelled', 'flight status'],
  alerts: ['Notify me of changes', 'Any new alerts', 'Should I get a notification'],
}
const stop = new Set('is are me should did when we it where to do will of my a what any can the how i which'.split(' '))
const words = s => (s.toLowerCase().match(/[a-z]+/g) ?? []).filter(w => !stop.has(w))
const training = Object.entries(examples).flatMap(([label, texts]) =>
  texts.map(text => ({label, terms:new Set(words(text))})))
const weights = new Map(training.flatMap(d => [...d.terms]).map(w =>
  [w, 1 + Math.log(training.length / training.filter(d => d.terms.has(w)).length)]))

// IDF-weighted nearest neighbour. Unfamiliar or competing requests abstain.
export function classify(question) {
  if (typeof question !== 'string' || question.length>200) return 'unsupported'
  const query = new Set(words(question.replace(/\b(?:[A-Za-z][A-Za-z0-9]|[0-9][A-Za-z])[- ]?\d{1,4}[A-Za-z]?\b/g, ' ')))
  if (/\b(arriv\w*|landing|land|tomorrow|yesterday|today|tonight|next|return|inbound|yday|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|\d[./-]\d/i.test(question)) return 'unsupported'
  if (query.has('gate') && ['time','late','delayed','cancelled','canceled','alerts'].some(w=>query.has(w))) return 'unsupported'
  if (['book','rebook','buy','pay','refund','cancel','purchase','upgrade','ignore'].some(w=>query.has(w))) return 'unsupported'
  const norm = set => Math.sqrt([...set].reduce((n,w)=>n+(weights.get(w) ?? 2)**2,0))
  if (![...query].some(w=>weights.has(w) && !['go','new','change','flight'].includes(w))) return 'unsupported'
  const scores = {}
  for (const {label,terms} of training) {
    const dot = [...terms].filter(w=>query.has(w)).reduce((n,w)=>n+weights.get(w)**2,0)
    scores[label] = Math.max(scores[label] || 0, dot/(norm(query)*norm(terms) || 1))
  }
  const [first,next] = Object.entries(scores).sort((a,b)=>b[1]-a[1])
  return first[1] >= .48 && first[1]-next[1] >= .12 ? first[0] : 'unsupported'
}

function instant(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(s)) return NaN
  const date = new Date(s.slice(0,10)+'T00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==s.slice(0,10)) return NaN
  return Date.parse(s)
}
function local(ms, zone) {
  const fields = new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(ms)
  const p = Object.fromEntries(fields.map(({type,value})=>[type,value]))
  return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute
}
const number = s => String(s ?? '').toUpperCase().replace(/\s/g,'')
const validNumber = s => /^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(s)
const gateOK = s => s === null || (/^[A-Z]?\d{1,3}[A-Z]?$/.test(s) && typeof s === 'string')
function snapshot(report) {
  if (report.status==='cancelled') return {status:'cancelled',gate:null,eta:null}
  if (!['scheduled','delayed'].includes(report.status) || !gateOK(report.gate)) return null
  const eta = report.estimate == null ? null : instant(report.estimate)
  if (eta !== null && !Number.isFinite(eta)) return null
  return {status:report.status,gate:report.gate,eta}
}
const key = x => JSON.stringify(x)

export function run(input) {
  return traced('flightproof.support',record=>decide(input,record))
}

const advice = {
  outside_scope:'Ask about the selected ticket only. For a booking change, contact the airline.',
  ambiguous:'Confirm the flight number and local departure with the airline before choosing a service.',
  unknown:'The latest report omits this detail. Check the airport display.',
  different_flight:'Select the ticket for that flight first.',
  stale:'The report has expired. Check the airport display.',
  no_match:'Check the route and departure date on the booking.',
  no_report:'No current report for this flight. Check with the airline.',
  check_reinstatement:'Ask the airline to confirm reinstatement.',
  out_of_order:'Waiting for a newer update. Check the airport display.',
  conflict_or_invalid:'The evidence is inconsistent. Check with the airline.'
}
function decide(input,record) {
  const {ticket:t, flights, reports, asOf, question} = input
  const now = instant(asOf)
  const trace=[]
  const step=(a,b)=>{trace.push([a,b]);record(a,b)}
  const intent=classify(question)
  step('Intent',intent)
  const finish = (reason, flight=null, answer=null, events=[]) => {
    step('Decision',reason)
    const help = reason==='verified' ? null : advice[reason] ?? 'Check the booking details with the airline.'
    return {decision:{intent,reason,flight,answer,events},trace,help}
  }
  if (intent==='unsupported') return finish('outside_scope')
  if (!t || !Array.isArray(flights) || !Array.isArray(reports) || flights.some(x=>!x) || reports.some(x=>!x) ||
      !Number.isFinite(now) || typeof t.zone!=='string' || !t.zone || !/^[A-Z]{3}$/.test(t.from) || !/^[A-Z]{3}$/.test(t.to) ||
      t.from===t.to || (number(t.number) && !validNumber(number(t.number)))) return finish('invalid_input')
  try { local(now,t.zone) } catch { return finish('invalid_input') }
  const candidates=flights.filter(f=>f.from===t.from && f.to===t.to && validNumber(number(f.number)) &&
    (!number(t.number) || number(t.number)===number(f.number)) &&
    Number.isFinite(instant(f.scheduled)) && local(instant(f.scheduled),t.zone)===t.local)
  step('Schedule lookup',candidates.length+' matching service(s) at '+t.local+' '+t.zone)
  if (candidates.length!==1) return finish(candidates.length ? 'ambiguous' : 'no_match')
  const f=candidates[0]
  if (!f.id || flights.filter(x=>x.id===f.id).length!==1) return finish('ambiguous')
  const flight=number(f.number)
  const named = question.toUpperCase().match(/\b(?:[A-Z][A-Z0-9]|[0-9][A-Z])[- ]?\d{1,4}[A-Z]?\b/g) ?? []
  if (named.some(n=>number(n.replace('-',''))!==flight)) return finish('different_flight')
  const timeline=new Map()
  for (const r of reports) {
    const ts=instant(r.reported)
    if (r.id!==f.id || !Number.isFinite(ts) || ts>now) continue
    const value=snapshot(r)
    // Equal timestamps with inconsistent payloads are not resolved by input order.
    if (!timeline.has(ts)) timeline.set(ts,value)
    else if(key(timeline.get(ts))!==key(value)) timeline.set(ts,null)
  }
  const times=[...timeline.keys()].sort((a,b)=>a-b)
  const last=times.at(-1)
  step('Carrier history',times.length+' distinct report time(s) for '+f.id)
  if (last===undefined) return finish('no_report',flight)
  if (now-last>15*60000) return finish('stale',flight)
  const state=timeline.get(last)
  if (!state || (state.eta!==null && (Math.abs(state.eta-instant(f.scheduled))>48*3600000 ||
      (state.status==='delayed' && state.eta<=instant(f.scheduled))))) return finish('conflict_or_invalid',flight)
  // Evaluate one polling window. The previous accepted state is supplied separately.
  const prior=input.memory
  if (prior && (instant(prior.reported)>now || prior.id!==f.id || !Number.isFinite(instant(prior.reported)) || !snapshot(prior)))
    return finish('invalid_memory',flight)
  const before=prior && snapshot(prior)
  // A missing field cannot be used for an answer. Remember the last value only
  // for duplicate suppression when an intermittent field reappears.
  const seenGate=before?.gate ?? prior?.lastGate
  const seenEstimate=before?.eta ?? (prior?.status==='delayed' ? prior?.lastEstimate : null)
  const prevTime=prior && instant(prior.reported)
  if (prior && (last<prevTime || (last===prevTime && key(before)!==key(state)))) return finish('out_of_order',flight)
  if (prior && before.status==='cancelled' && state.status!=='cancelled') return finish('check_reinstatement',flight)
  const changed=[]
  if (state.status==='cancelled') {
    if (before?.status!=='cancelled') changed.push('cancelled')
  } else {
    if (state.gate && before && seenGate!==state.gate) changed.push('gate '+state.gate)
    if (state.eta!==null && state.eta!==(seenEstimate ?? instant(f.scheduled)))
      changed.push('departure '+local(state.eta,t.zone))
    if (state.status!==before?.status && (state.status==='delayed' || before?.status==='delayed') &&
        !changed.some(x=>x.startsWith('departure '))) changed.push(state.status)
  }
  const events=changed.length ? [flight+' '+t.from+' · '+changed.join(' / ')] : []
  step('Alert policy',events.length ? 'One consolidated update' : 'No new actionable change')
  const departure=state.eta ?? (state.status==='scheduled'?instant(f.scheduled):null)
  let answer=state.status
  if (state.status!=='cancelled') {
    if (intent==='gate') answer=state.gate
    if (intent==='time') answer=departure===null ? null : local(departure,t.zone)+' '+t.zone
    if (intent==='alerts') answer=events[0] ?? 'no new alerts'
  }
  const result=finish(answer===null?'unknown':'verified',flight,answer,events)
  result.memory={id:f.id,reported:new Date(last).toISOString().replace('.000Z','Z'),status:state.status,
    lastGate:state.status==='cancelled' ? null : state.gate ?? seenGate ?? null,
    lastEstimate:state.status==='delayed' ? state.eta ?? seenEstimate ?? null : null,
    gate:state.gate,estimate:state.eta===null?null:new Date(state.eta).toISOString().replace('.000Z','Z')}
  return result
}
