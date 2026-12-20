// Only in-memory export. Do not install an OTLP or network exporter.
import {FITracer} from '@traceai/fi-core'
import {BasicTracerProvider, SimpleSpanProcessor, InMemorySpanExporter} from '@opentelemetry/sdk-trace-base'
const store = new InMemorySpanExporter()
const provider = new BasicTracerProvider({spanProcessors:[new SimpleSpanProcessor(store)]})
const tracer = new FITracer({tracer:provider.getTracer('flightproof')})

// Synchronous, single-threaded decisions. Avoid raw questions and passenger identifiers.
export function traced(name, fn) {
  const span = tracer.startSpan(name)
  let result
  try {
    result = fn((stage,detail)=>span.addEvent(stage,{detail:String(detail)}))
  } finally {
    span.end()
  }
  const completed = store.getFinishedSpans().find(s=>s.spanContext().spanId===span.spanContext().spanId)
  store.reset()
  if (!completed) throw new Error('Local trace missing')
  return {...result, telemetry:{
    name:completed.name, traceId:completed.spanContext().traceId,
    events:completed.events.map(e=>[e.name,e.attributes.detail])
  }}
}
