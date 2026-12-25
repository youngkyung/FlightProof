import {createServer} from 'node:http'
import {readFileSync,writeFileSync} from 'node:fs'
import {replyDesk} from './replies.js'
import {sampleReplies} from './case-replies.js'
import {run} from './agent.js'
import {replay} from './replay.js'
import {evaluateCase,score} from './evaluate.js'
import {scenarios} from './scenarios.js'

const template=readFileSync(new URL('./template.html',import.meta.url),'utf8')
function report(portable=false) {
  const engine=portable ? '(()=>{'+readFileSync(new URL('./docs/engine.js',import.meta.url),'utf8')
    .replaceAll('export function ','function ')+'\nreturn decide})()' : 'null'
  const data=scenarios.map(c=>{
    const result=evaluateCase(c)
    const bad={...result.decision,answer:'Gate 99 (unverified)',events:['Gate 99','Gate 99']}
    return {...result,bad,badChecks:score(bad,c.expected)}
  })
  if(portable) for(const item of data) {
    // The included trace was collected by Node. Browser follow-ups run the same
    // decision function, with no external requests and no fabricated span IDs.
    delete item.telemetry.traceId
  }
  return template.replace('/*REPLY*/',()=>replyDesk.toString()+'\n'+sampleReplies.toString())
    .replace('/*ENGINE*/',()=>engine)
    .replace('/*REPLAY*/',()=>JSON.stringify(replay()))
    .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
}
if(process.argv.includes('--web')){
  const portable=report(true)
    .replace('<title>', `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>`)
  writeFileSync(new URL('./docs/index.html',import.meta.url),portable)
} else if(process.argv.includes('--report')) {
  writeFileSync(new URL('./FlightProof.html',import.meta.url),report(true))
} else {
  const port=Number(process.env.PORT || 4391)
  createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; connect-src 'self'")
    if(req.headers.host!=='127.0.0.1:'+port) return res.writeHead(403).end()
    if(req.url==='/' && req.method==='GET') {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(report())
      return
    }
    if(req.url==='/ask' && req.method==='POST' && req.headers['content-type']==='application/json') {
      let body=''
      req.setEncoding('utf8')
      req.on('data',s=>{body+=s;if(body.length>2048)req.destroy()})
      req.on('end',()=>{
        try {
          const {index,question}=JSON.parse(body)
          if(!Number.isInteger(index)||!scenarios[index]||typeof question!=='string'||question.length>200) throw Error()
          // Replay the fixed first turn so separate browsers never share session state.
          const initial=scenarios[index].input
          const memory=run(initial).memory ?? initial.memory
          const result=run({...initial,question,memory})
          res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result))
        } catch {res.writeHead(400).end()}
      })
      return
    }
    res.writeHead(404).end()
  }).listen(port,'127.0.0.1',()=>console.log('FlightProof · http://127.0.0.1:'+port))
}
