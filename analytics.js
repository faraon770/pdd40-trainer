import { isCorrected, isDue, topicMastery } from './engine.js'

export const periods = {all:'За всё время', today:'Сегодня', yesterday:'Вчера', week:'Последние 7 дней'}
const calendar = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Qyzylorda',year:'numeric',month:'2-digit',day:'2-digit'})
export const localDay = time => calendar.format(time)
export function addStudyTime(progress,start,end){
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return
  const byDay=progress.studyByDay??={}
  while(start<end){
    const day=localDay(start)
    const midnight=Date.parse(day+'T00:00:00+05:00')+86400000
    const stop=Math.min(end,midnight)
    byDay[day]=(byDay[day]||0)+stop-start
    start=stop
  }
}
export function summarize(bank, progress, period='all', now=Date.now()) {
  const day=localDay(now)
  const since = localDay(now-(period==='week'?6:period==='yesterday'?1:0)*86400000)
  const until = period==='yesterday'?since:day
  const inside = time=>period==='all'||(localDay(time)>=since && localDay(time)<=until)
  const events=(progress.events||[]).filter(e=>inside(e.at))
  const items=Object.values(progress.items)
  const attempts=period==='all'?items.reduce((n,i)=>n+(i.attempts||0),0):events.length
  const correct=period==='all'?items.reduce((n,i)=>n+(i.correct||0),0):events.filter(e=>e.correct).length
  const totals=(field)=>items.reduce((n,i)=>n+(i[field]||0),0)
  const exams=progress.history.filter(e=>e.exam&&inside(e.at))
  const unique=period==='all'?items.filter(i=>i.attempts).length:new Set(events.map(e=>e.id)).size
  const wrongUnique=period==='all'?items.filter(i=>i.errors).length:new Set(events.filter(e=>!e.correct).map(e=>e.id)).size
  const groups=new Map()
  for(const q of bank){if(!groups.has(q.category))groups.set(q.category,[]);groups.get(q.category).push(q)}
  function group(questions){
    const mastery=topicMastery(questions,progress,now)
    if(period==='all')return mastery
    const ids=new Set(questions.map(q=>q.id))
    const rows=events.filter(e=>ids.has(e.id))
    return {...mastery,solved:new Set(rows.map(e=>e.id)).size,correct:rows.filter(e=>e.correct).length,errors:rows.filter(e=>!e.correct).length}
  }
  return {attempts,correct,unique,wrongUnique,errors:attempts-correct,exams,
    elapsed:period==='all'?totals('elapsedMs'):events.reduce((n,e)=>n+(e.elapsedMs||0),0),
    studyTime:(period==='all'?(progress.studyBaseline||0):0)+Object.entries(progress.studyByDay||{}).filter(([day])=>period==='all'||(day>=since&&day<=until)).reduce((n,[,ms])=>n+ms,0),
    corrected:items.filter(i=>i.errors&&isCorrected(i)).length,
    pending:items.filter(i=>i.errors&&!isCorrected(i)).length,
    due:items.filter(i=>isDue(i,progress.answers,now)).length,
    topics:[...groups].map(([name,qs])=>[name,group(qs)]),
    visual:group(bank.filter(q=>q.image)), legacy:totals('attempts')>(progress.events||[]).length}
}
