import {createServer} from 'node:http'
import {readFileSync,writeFileSync} from 'node:fs'
import {run} from './agent.js'
import {evaluateCase,score} from './evaluate.js'
import {scenarios} from './scenarios.js'

const template=readFileSync(new URL('./template.html',import.meta.url),'utf8')
function report() {
  const data=scenarios.map(c=>{
    const result=evaluateCase(c)
    const bad={...result.decision,answer:'Gate 99 (unverified)',events:['Gate 99','Gate 99']}
    return {...result,bad,badChecks:score(bad,c.expected)}
  })
  return template.replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
}
if(process.argv.includes('--report')) {
  writeFileSync(new URL('./FlightProof.html',import.meta.url),report())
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
