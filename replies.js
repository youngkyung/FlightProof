// Structured fixtures, never free text or an inferred boarding time.
// All replies are synthetic. The caller retains state only for one trip.
export function replyDesk() {
  const time=s=>{
    if(typeof s!=='string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(s))return NaN
    const day=new Date(s.slice(0,10)+'T00:00Z')
    return Number.isFinite(+day)&&day.toISOString().slice(0,10)===s.slice(0,10)?Date.parse(s):NaN
  }
  const asLocal=(v,z)=>{
    const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit',hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
    const p=Object.fromEntries(fmt.formatToParts(v).map(t=>[t.type,t.value]))
    return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute
  }
  const prefs={
    desk:'Show this question to the airline desk.',
    stay:'Stay at your gate. Use airline chat if available.',
    written:'Request a written reply through the airline’s help channel.'
  }
  function question(q) {
    return typeof q==='string' && /^(?:what time do (?:we|i) board|when do (?:we|i) board|(?:when|what time) does boarding (?:begin|start)|boarding time)\??$/i.test(q.trim())
  }
  // Use a verified snapshot and a unique scheduled leg; never a printed gate alone.
  function open(input,initial,channel='desk') {
    const m=initial?.memory, t=input?.ticket, now=time(input?.asOf)
    if(!m || !t || !Array.isArray(input.flights) || !Object.hasOwn(prefs,channel) ||
       initial.decision?.reason!=='verified'||!['delayed','scheduled'].includes(m.status)||
       !Number.isFinite(now) || !(time(m.reported)<=now && time(m.reported)>=now-900000))return null
    const legs=input.flights.filter(x=>x?.id===m.id)
    if(legs.length!==1)return null
    const f=legs[0], stamp=time(f.scheduled), num=f.number?.replace(/\s/g,'').toUpperCase()
    if(!num||num!==initial.decision.flight||f.from!==t.from||f.to!==t.to||!Number.isFinite(stamp)||
       typeof t.zone!=='string'||!t.zone)return null
    try{if(asLocal(stamp,t.zone)!==t.local)return null}catch{return null}
    const departure=time(m.estimate??(m.status==='scheduled'?f.scheduled:null))
    if(!(departure>now))return null
    const scope=[m.id,num,t.from,t.to,stamp,t.zone].join('|')
    const prompt=(channel==='written'?'Please confirm in writing':'Please confirm')+
      ' when boarding starts for '+num+' from '+t.from+' to '+t.to+', booked for '+t.local+
      ' ('+t.zone+').'+(channel==='stay'?' I cannot leave the gate.':'')+' Please give the boarding time separately.'
    return {scope,channel,prompt,next:prefs[channel],flight:num,from:t.from,to:t.to,zone:t.zone,
      booked:stamp,reported:time(m.reported),gate:m.gate,now,departure}
  }
  function check(ctx,r,prior=null,record=()=>{}){
    const flight=ctx?.flight??null
    const finish=(reason,answer=null,state=null)=>{
      record('Decision',reason)
      return {decision:{intent:'boardingStart',reason,flight,answer,events:[]},state}
    }
    if(!ctx || !r || typeof r!=='object')return finish('no_context')
    if(prior && prior.scope!==ctx.scope)return finish('wrong_context')
    if(r.number!==ctx.flight || r.from!==ctx.from || r.to!==ctx.to ||
       time(r.scheduled)!==ctx.booked)return finish('wrong_leg')
    record('Trip','Flight, route and scheduled instant match')
    if(r.source!=='airline' || r.field!=='boardingStart')return finish('wrong_evidence')
    const stamp=time(r.issued), boarding=time(r.value)
    if(!Number.isFinite(stamp)||stamp>ctx.now||stamp<ctx.now-900000||stamp<ctx.reported||
       (prior && stamp<prior.stamp))return finish('outside_window')
    if(r.gate!==undefined && (!ctx.gate||r.gate!==ctx.gate))return finish('gate_conflict')
    if(!Number.isFinite(boarding)||boarding<=ctx.now||boarding>=ctx.departure||
       boarding%60000!==0)return finish('invalid_time')
    record('Evidence','Explicit boarding start, inside the active window')
    const state={scope:ctx.scope,stamp,boarding,ack:false,conflict:false}
    if(prior && stamp===prior.stamp && (prior.conflict||boarding!==prior.boarding))
      return finish('conflict',null,{...state,boarding:null,conflict:true})
    const same=prior?.boarding===boarding
    const answer=asLocal(boarding,ctx.zone)+' '+ctx.zone
    return finish(same?'repeat':prior?.boarding?'corrected':'matched',answer,
       {...state,ack:Boolean(same && prior.ack)})
  }
  function confirm(result) {
    if(!result?.state||!result.decision.answer||result.state.conflict)return null
    return {...result.state,ack:true}
  }
  return {question,open,check,confirm}
}
