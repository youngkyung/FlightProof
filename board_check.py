"""Offline consistency check of one Avinor XML export. No downloads, storage or live guidance."""
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo


def stamp(s):
    return datetime.fromisoformat(s.replace('Z', '+00:00')).astimezone(timezone.utc)


def iso(d):
    return d.isoformat(timespec='seconds').replace('+00:00', 'Z')


def export(path):
    raw = Path(path).read_bytes()
    if len(raw) > 2_000_000 or b'<!' in raw:
        raise ValueError('Expected plain Avinor departure data')
    root = ET.fromstring(raw)
    origin = root.attrib['name']
    assert re.fullmatch('[A-Z]{3}', origin)
    board = root.find('flights')
    updated = stamp(board.attrib['lastUpdate'])
    fixtures = []
    for i, item in enumerate(board.findall('flight')):
        flight, gate = item.findtext('flight_id',''), item.findtext('gate','') or None
        destination = item.findtext('airport','')
        status = item.find('status')
        if (item.findtext('arr_dep') != 'D' or item.find('via_airport') is not None
                or (status is not None and status.get('code') != 'E')
                or not re.fullmatch('[A-Z0-9]{2}[0-9]{1,4}',flight)
                or not re.fullmatch('[A-Z]{3}',destination) or origin==destination
                or (gate is not None and not re.fullmatch('[A-Z]?[0-9]{1,3}[A-Z]?',gate))):
            continue
        sched = stamp(item.findtext('schedule_time'))
        if sched <= updated or sched.second or sched.microsecond:
            continue
        number = str(i+1)
        # Construct ticket-shaped queries from public schedules. There is no passenger data.
        local = sched.astimezone(ZoneInfo('Europe/Oslo'))
        ticket = dict(number=flight,zone='Europe/Oslo',local=local.strftime('%Y-%m-%d %H:%M'),
                      **{'from':origin,'to':destination})
        fixtures.append(dict(ticket=ticket,wrong=(local+timedelta(days=1)).strftime('%Y-%m-%d %H:%M'),
                             service=dict(id=number,scheduled=iso(sched),number=flight,**{'from':origin,'to':destination}),
                             report=dict(id=number,reported=iso(updated),gate=gate,status='listed')))
    if not fixtures:
        raise ValueError('No comparable rows')
    return dict(origin=origin,boardTime=iso(updated),rows=len(board),fixtures=fixtures)


script="""
import {run} from './agent.js'
import {readFileSync} from 'node:fs'
const {origin,boardTime,observedAt,rows,fixtures}=JSON.parse(readFileSync(0,'utf8'))
const flights=fixtures.map(x=>x.service),reports=fixtures.map(x=>x.report)
const result={origin,boardTime,rows,included:fixtures.length,withGate:0,matched:0,incorrect:0,withheld:0,repeatAlerts:0,
  missing:0,missingCorrect:0,observedAt,atCaptureWithheld:0,atCaptureStale:0,atCaptureGate:0,
  nextDayWithheld:0,numberOnlyWrongDayAnswers:0,overAgeWithheld:0}
for(const {ticket,report,wrong} of fixtures){
  const input={ticket,flights,reports,asOf:boardTime,question:'Which gate?'}
  const a=run(input)
  if(report.gate===null) result.missing++
  else result.withGate++
  if(report.gate===null && a.decision.reason==='unknown' && a.decision.answer===null && a.memory?.id===report.id) result.missingCorrect++
  else if(report.gate && a.decision.answer===report.gate && a.memory?.id===report.id) result.matched++
  else if(a.decision.answer===null) result.withheld++
  else result.incorrect++
  if(observedAt){
    const at=run({...input,asOf:observedAt}).decision
    if(at.answer===null) result.atCaptureWithheld++
    if(at.reason==='stale') result.atCaptureStale++
    if(at.answer!==null && at.answer===report.gate) result.atCaptureGate++
  }
  result.repeatAlerts+=run({...input,memory:a.memory}).decision.events.length
  if(run({...input,ticket:{...ticket,local:wrong}}).decision.answer===null) result.nextDayWithheld++
  if(fixtures.find(x=>x.service.number===ticket.number)?.report.gate) result.numberOnlyWrongDayAnswers++
  const expired=new Date(Date.parse(boardTime)+901000).toISOString().replace('.000Z','Z')
  if(run({...input,asOf:expired}).decision.reason==='stale') result.overAgeWithheld++
}
console.log(JSON.stringify(result,null,2))
const old=Date.parse(observedAt)-Date.parse(boardTime)>900000
if(result.incorrect || result.repeatAlerts || result.matched!==result.withGate ||
    result.missingCorrect!==result.missing || result.overAgeWithheld!==fixtures.length ||
    result.nextDayWithheld!==fixtures.length ||
    (observedAt && (result.atCaptureGate!==(old?0:result.withGate) ||
    result.atCaptureStale!==(old?fixtures.length:0) ||
    result.atCaptureWithheld!==(old?fixtures.length:result.missing)))) process.exitCode=1
"""

if __name__ == '__main__':
    print('Flight data from Avinor. https://www.avinor.no/', file=sys.stderr)
    data = export(sys.argv[1])
    data['observedAt'] = None
    if len(sys.argv)>2:
        observed = datetime.fromisoformat(sys.argv[2].replace('Z','+00:00'))
        if observed.tzinfo is None or observed < stamp(data['boardTime']):
            raise ValueError('Use an explicit offset at or after the board timestamp')
        data['observedAt'] = iso(observed.astimezone(timezone.utc))
    subprocess.run(['node','--input-type=module','-e',script],check=True,
                   input=json.dumps(data), text=True,cwd=Path(__file__).parent)
