import test from 'node:test'
import assert from 'node:assert/strict'
import {summarize} from './analytics.js'
import {newProgress,recordAnswer} from './engine.js'

test('Статистика различает попытки, вопросы и ошибки на границе местных суток',()=>{
  const q={id:'a',category:'Разметка',verified:true,options:['a','b','c','d'],correct:0,image:'scenes/sign.svg'}
  const now=Date.parse('2026-12-06T00:01:00+05:00')
  const p=newProgress()
  recordAnswer(p,q,1,{now:now-120000,elapsedMs:4000})
  recordAnswer(p,q,1,{now,elapsedMs:3000})
  recordAnswer(p,q,0,{now,elapsedMs:2000})
  const t=summarize([q],p,'today',now)
  assert.deepEqual([t.attempts,t.unique,t.correct,t.errors,t.wrongUnique,t.visual.solved,t.elapsed],[2,1,1,1,1,1,5000])
  assert.equal(summarize([q],p,'yesterday',now).elapsed,4000)
  assert.equal(summarize([q],p,'week',now).attempts,3)
  delete p.events
  assert.equal(summarize([q],p,'all',now).attempts,3)
  assert.equal(summarize([q],p,'today',now).attempts,0)
  assert.equal(summarize([q],p,'all',now).legacy,true)
})
import {addStudyTime} from './analytics.js'
import {upgradeSession} from './session-upgrade.js'

test('Учитывает время занятия в двух местных календарных днях',()=>{
  const p=newProgress()
  const midnight=Date.parse('2026-12-06T00:00:00+05:00')
  addStudyTime(p,midnight-5000,midnight+2000)
  assert.deepEqual(p.studyByDay,{'2026-12-05':5000,'2026-12-06':2000})
  assert.equal(summarize([],p,'yesterday',midnight).studyTime,5000)
})

test('Прежняя попытка получает четвёртый ответ без сдвига выбора пользователя',()=>{
  const old={id:'q',options:['c','a','b'],correct:1}
  const session={questions:[old],answers:{0:2}}
  upgradeSession(session,[{id:'q',options:['a','b','c','d'],correct:0,image:'scenes/road.svg'}])
  const q=session.questions[0]
  assert.equal(q.options.length,4)
  assert.equal(q.options[q.correct],'a')
  assert.equal(q.options[session.answers[0]],'b')
  assert.equal(q.image,'scenes/road.svg')
})
