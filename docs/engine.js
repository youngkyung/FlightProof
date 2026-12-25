// Standalone passenger support agent. No network client or delivery permissions.
// A qualifier may change the subject of a question. Do not quietly assume
// the active booking applies to a different or only partially named service.
function matchesContext(text,ticket) {
  if (/\b(?:flight|service|number|for)\s*(?:no\.?\s*|#\s*)?\d{1,4}\b|\d{1,2}:\d{2}/i.test(text)) return false
  const route = text.toLowerCase()
    .replace(/\b(?:go|head|walk|proceed) to (?:the )?gate\b/g,'gate')
    .replace(/\b(?:on|in|from) (?:my |the )?(?:ticket|boarding pass)\b/g,'ticket')
  // Only exact departure and destination codes are supported. A city may
  // contain several airports. Never identify an airport by city alone.
  for (const [,preposition,label] of route.matchAll(/\b(at|in|from|to)\s+([a-z]+)\b/g)) {
    if (['my','the','a','our','gate','flight','this','go','do','we','i','depart','leave','board','head','take'].includes(label)) continue
    if (label.toUpperCase() !== (preposition==='to'?ticket.to:ticket.from)) return false
  }
  for (const [,code] of text.matchAll(/\b([A-Z]{3})\b/g)) {
    if (!['THE','NEW','FOR','CAN','WAS','DID','HAS','ARE','AND','OUR','NOT','NOW','GET','YOU','FLY','ANY','HOW','OLD'].includes(code)
        && code!==ticket.from && code!==ticket.to) return false
  }
  return true
}

function ticketIntent(question){
  const q=question.toLowerCase().trim().replace(/boarding pass/g,'ticket')
  if (!/\b(original(?:ly)?|scheduled|printed|meant to|on (?:my |the )?ticket|from (?:my |the )?ticket)\b/.test(q)) return null
  if (!/^(what|when|which|where|show|tell)\b/.test(q) ||
      /\b(and|now|still|current|changed|changes?|latest|today|new|updated|cancel\w*|alert\w*|board\w*|book\w*|check|terminal|start\w*|open\w*|clos\w*|arriv\w*|how|why|send|edit|ignore|buy|pay|refund|wheelchair|security|delay\w*)\b/.test(q))
    return 'unsupported'
  // A timestamp on a document may describe an issue date or another
  // service. Never answer those questions with a scheduled departure.
  if (/\b(bags?|baggage|luggage|drop|seat\w*|assign\w*|issued?|issuance|purchas\w*|bought|reserv\w*|meals?|fare|cost|refund\w*|valid\w*|buses?|train|security|lounge|return|payment|paid|connection|connecting|pickup|transfer)\b/.test(q) ||
      /\b(?:ticket|it)\s+(?:was\s+)?printed\b|\b(?:when|what time) (?:was|is|did) .{1,30}\bprint(?:ed)?\b/.test(q)) return 'unsupported'
  const gate=/\bgate\b/.test(q)
  const time=/\b(when|time|depart(?:ure)?|leave)\b/.test(q)
  if (gate===time) return 'unsupported'
  return gate?'ticketGate':'ticketTime'
}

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

// B12 can denote a gate. Keep service numbers such as 7C123 and XZ421 intact.
const withoutStand = text => text.replace(/\b(gate(?:\s+(?:no\.?|number))?)\s+[a-z]?\d{1,3}[a-z]?\b/gi,'$1')
function directIntent(question, query) {
  const text=question.toLowerCase().trim()
  const subject=text.replace(/\bdeparture gate\b/g,'gate')
    .replace(/\b(?:depart(?:ing|s)?|leaving) from\b/g,'from')
  // We do not know boarding times, locations within the airport, or gate opening hours.
  if (/^(?:please +)?(?:change|update|send|switch|move|reserve|find|assign|book|cancel)\b/.test(text) ||
      /\b(?:terminal|counter|check[ -]?in|baggage|luggage|claim|airport|leave home|security|walk\w*|map|directions?|locate|open\w*|clos\w*|boarded|bags?|sms|email|text|earliest|deadline|boarding starts|missed|rebooking|buying|bookings?|cutoff|duration|distance|visa|passport|boarding pass|compensation|fees?|costs?|fix|reschedul\w*|switch|move|edit|modify|update my)\b/.test(text) ||
      /\bchange\s+(?:my|our|the|this|that|a)\s+(?:gate|flight|departure)\b/.test(text) ||
      /\bwhere\s+(?:is|are|can i find)\s+(?:the\s+)?gate\s+[a-z]?\d/.test(text))
    return 'unsupported'
  const gate=query.has('gate')
  const board=/\bboard(?:ing|s)?\b/.test(text)
  const time=/\b(?:time|when|depart(?:ure|s|ing)?|leav(?:e|ing)|late|delay(?:ed)?)\b/.test(subject)
  const status=/\b(?:status|cancelled|canceled)\b/.test(text)
  const alerts=/\b(?:notifi\w*|notify|alerts?)\b/.test(text)
  if (board && !gate) {
    if (/^where\s+(?:do|should|can|will)\s+(?:i|we)\s+board(?:\s+(?:flight\s+)?[a-z0-9]{2}[- ]?\d{1,4}[a-z]?)?\s*[?.!]*$/.test(text)) return 'gate'
    return 'unsupported'
  }
  if (gate) {
    if (time || status || alerts || /\b(?:now|in time|how long|change to)\b/.test(text) || (board && !/\bboarding gate\b/.test(text))) return 'unsupported'
    if (/\b(?:platform|lounge|food|near|restaurant|seat|delay|access|bus|train|parking|taxi|shuttle|wheelchair|why|how far|connecting|connection|both|by|between|after|before)\b/.test(text)) return 'unsupported'
    if (/\bdeparture gate\b/.test(text)) return 'gate'
    if (/^(?:is|was|which|what|where|has|did|do|am|should|can|gate|my|boarding)\b/.test(text) &&
        /\b(?:still|correct|which|head|assigned|changed|boarding)\b/.test(text)) return 'gate'
  }
  if (alerts && !time && !status && !gate && /\b(?:any|new|check|show)\b/.test(text)) return 'alerts'
  if (time && (status || alerts)) return 'unsupported'
  if (!gate && !status && !alerts) {
    if (/\b(?:departure|flight)\s+time\b|\bwhen\s+(?:is|was|will|does)\b.*\bdeparture\b/.test(text)) return 'time'
    if (/^is\b.*\bdelayed\b/.test(text)) return 'status'
    if (/\bwhat time is (?:the |my )?flight\b/.test(text)) return 'time'
    if (query.has('time') && !/\b(?:depart\w*|leav\w*|take\s?off)\b/.test(text)) return 'unsupported'
  }
  return null
}

// IDF-weighted nearest neighbour. Unfamiliar or competing requests abstain.
export function classify(question) {
  if (typeof question !== 'string' || question.length>200) return 'unsupported'
  const query = new Set(words(withoutStand(question).replace(/\b(?:[A-Za-z][A-Za-z0-9]|[0-9][A-Za-z])[- ]?\d{1,4}[A-Za-z]?\b/g, ' ')))
  if (/\b(arriv\w*|landing|land|tomorrow|yesterday|today|tonight|next|return|inbound|yday|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|\d[./-]\d/i.test(question)) return 'unsupported'
  const printed=ticketIntent(question)
  if (printed) return printed
  if (query.has('gate') && ['time','late','delayed','cancelled','canceled','alerts'].some(w=>query.has(w))) return 'unsupported'
  if (['book','rebook','buy','pay','refund','cancel','purchase','upgrade','ignore'].some(w=>query.has(w))) return 'unsupported'
  const direct=directIntent(question,query)
  if (direct) return direct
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
  if (!['scheduled','delayed','listed'].includes(report.status) || !gateOK(report.gate)) return null
  if (report.status==='listed' && report.estimate!=null) return null
  const eta = report.estimate == null ? null : instant(report.estimate)
  if (eta !== null && !Number.isFinite(eta)) return null
  return {status:report.status,gate:report.gate,eta}
}
const key = x => JSON.stringify(x)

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
export function decide(input,record=()=>{}) {
  const malformed=!input || typeof input!=='object'
  if(malformed) input={}
  const {ticket:t, flights, reports, asOf, question} = input
  const now = instant(asOf)
  const trace=[]
  const step=(a,b)=>{trace.push([a,b]);record(a,b)}
  const intent=classify(question)
  step('Intent',intent)
  const finish = (reason, flight=null, answer=null, events=[]) => {
    step('Decision',reason)
    const boardingTime = reason==='outside_scope' && typeof question==='string' &&
      /\bboard(?:ing|s)?\b/i.test(question) && /\b(?:time|begin\w*|start\w*|when|at|early|close\w*)\b/i.test(question)
    const help = reason==='verified' ? null
      : boardingTime ? 'Boarding time is unavailable. Check your boarding pass or the airline display.'
      : advice[reason] ?? 'Check the booking details with the airline.'
    return {decision:{intent,reason,flight,answer,events},trace,help}
  }
  if (malformed) return finish('invalid_input')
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
  if (!matchesContext(question,t)) return finish('different_flight')
  const named = withoutStand(question).toUpperCase().match(/\b(?:[A-Z][A-Z0-9]|[0-9][A-Z])[- ]?\d{1,4}[A-Z]?\b/g) ?? []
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
  const seenGate=before?.gate ?? prior?.lastGate ?? (!prior && gateOK(t.printedGate) ? t.printedGate : null)
  const seenEstimate=before?.eta ?? (prior?.status==='delayed' ? prior?.lastEstimate : null)
  const prevTime=prior && instant(prior.reported)
  if (prior && (last<prevTime || (last===prevTime && key(before)!==key(state)))) return finish('out_of_order',flight)
  if (prior && before.status==='cancelled' && state.status!=='cancelled') return finish('check_reinstatement',flight)
  const changed=[]
  if (state.status==='cancelled') {
    if (before?.status!=='cancelled') changed.push('cancelled')
  } else {
    if (state.gate && (before || seenGate) && seenGate!==state.gate) changed.push('gate '+state.gate)
    if (state.eta!==null && state.eta!==(seenEstimate ?? instant(f.scheduled)))
      changed.push('departure '+local(state.eta,t.zone))
    if (state.status!=='listed' && state.status!==before?.status && (state.status==='delayed' || before?.status==='delayed') &&
        !changed.some(x=>x.startsWith('departure '))) changed.push(state.status)
  }
  const events=changed.length ? [flight+' '+t.from+' · '+changed.join(' / ')] : []
  step('Alert policy',events.length ? 'One consolidated update' : 'No new actionable change')
  const departure=state.eta ?? (state.status==='scheduled'?instant(f.scheduled):null)
  let answer=state.status==='listed'?null:state.status
  const printed=state.status!=='cancelled' && ['ticketGate','ticketTime'].includes(intent)
  if (state.status!=='cancelled') {
    if (intent==='ticketGate') answer=state.gate && gateOK(t.printedGate)?t.printedGate:null
    if (intent==='ticketTime') answer=t.local+' '+t.zone
    if (intent==='gate') answer=state.gate
    if (intent==='time') answer=departure===null ? null : local(departure,t.zone)+' '+t.zone
    if (intent==='alerts') answer=events[0] ?? 'no new alerts'
  }
  const source=answer===null?null:printed?'ticket':intent==='time'&&state.eta===null&&state.status==='scheduled'?'schedule':'report'
  if (printed) step('Source','Original ticket only. Not current guidance.')
  const result=finish(answer===null?'unknown':'verified',flight,answer,events)
  result.source=source
  if(printed && answer===null) result.help=state.gate?'No printed value is available. Check the original ticket.':'No current gate is confirmed. Check the airport display.'
  if(printed && answer!==null) result.help='Original ticket only. Do not use it as current guidance.'
  result.memory={id:f.id,reported:new Date(last).toISOString().replace('.000Z','Z'),status:state.status,
    lastGate:state.status==='cancelled' ? null : state.gate ?? seenGate ?? null,
    lastEstimate:state.status==='delayed' ? state.eta ?? seenEstimate ?? null : null,
    gate:state.gate,estimate:state.eta===null?null:new Date(state.eta).toISOString().replace('.000Z','Z')}
  return result
}
