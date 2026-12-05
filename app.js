import { MODES, EXAM, validateImport, selectQuestions, newProgress, recordAnswer, scoreSession, readiness, remainingSeconds, isDue, mastery, prepareQuestion, WEAK_CATEGORIES } from './engine.js'
import { loadState, storeState } from './storage.js'
import { settingsView, settingsAction, categories } from './settings.js'

const main = document.querySelector('main')
const modal = document.querySelector('#modal')
const modalBody = document.querySelector('#modal-content')
const examDate = () => localStorage.getItem('pdd-exam-date') || ''
const routes = {home:'Главная', tests:'Тесты', errors:'Ошибки', stats:'Статистика', settings:'Настройки'}
const icons = {
  home:'M3 10 12 3l9 7v11H3z M9 21v-7h6v7',
  tests:'M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5',
  errors:'M12 3 2 21h20z M12 9v5 M12 17h.01',
  stats:'M3 3v18h18 M8 17v-5 M13 17V8 M18 17V5',
  settings:'M4 7h16 M4 17h16 M9 3v8 M15 13v8'
}
const icon = name => '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>'
document.querySelector('#nav').innerHTML = Object.entries(routes).map(([id,label])=>'<a href="#'+id+'">'+icon(id)+label+'</a>').join('')
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))
const button = (label, action, value='', css='') => '<button class="'+css+'" data-action="'+action+'" data-value="'+esc(value)+'">'+esc(label)+'</button>'
const head = (title, sub) => '<header class="heading"><h1>'+title+'</h1><p class="muted">'+sub+'</p></header>'
const format = new Intl.NumberFormat('ru-RU',{ maximumFractionDigits:1 })
let state, original, result, noticeTimer, saveQueue = Promise.resolve()
const route = () => location.hash.slice(1) || 'home'
const dateKey = (now = Date.now()) => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Qyzylorda',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now))
const stat = (label,value,sub='') => '<div class="card stat"><span class="muted">'+label+'</span><strong class="value">'+value+'</strong><span class="muted">'+sub+'</span></div>'
const plan = [
  ['10:00','Вспомнить правила','15 вопросов без вариантов · ошибки · нормативы','recall',15],
  ['14:00','Подтянуть слабые темы','20 вопросов · разбор ответов','adaptive',20],
  ['18:00','Разобрать дорожные ситуации','20 сложных вопросов','difficult',20],
  ['21:00','Пройти экзамен','40 вопросов · дорожные схемы · 40 минут','visual',40]
]
function schedule(day) {
  const examDay = examDate()
  return day === examDay ? [['10:00','Лёгкое повторение','10 вопросов без таймера','review',10]] : plan
}
function notify(message) {
  document.querySelector('#status').textContent = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(()=>document.querySelector('#status').textContent='',4300)
}
function save() {
  const snapshot = structuredClone(state)
  saveQueue = saveQueue.catch(()=>{}).then(()=>storeState(snapshot))
  saveQueue.catch(()=>notify('Ошибка сохранения. Экспортируйте резервную копию.'))
  return saveQueue
}
function bank() {
  return original.filter(q=>!state.hidden.includes(q.id) && !state.custom.some(item=>item.id===q.id)).concat(state.custom)
}
function render() {
  const page = route()
  document.querySelector('#section').textContent = routes[page] || (page === 'run' ? 'Тренировка' : 'Результат')
  document.querySelectorAll('#nav a').forEach(link=>{
    if (link.hash === '#'+page) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  })
  const views = {home,tests,errors,stats,settings:()=>settingsView(ctx()),run:sessionView,result:resultView}
  main.innerHTML = (views[page] || home)()
  tick()
}
function overview() {
  const exams = state.progress.history.filter(item=>item.exam)
  const items = state.progress.items
  const topics = Object.entries(bank().reduce((acc,q)=>{
    const i = items[q.id]
    if (i?.attempts) {
      const t = acc[q.category] ||= {attempts:0,correct:0,errors:0}
      t.attempts += i.attempts
      t.correct += i.correct
      t.errors += i.errors
    }
    return acc
  },{})).sort((a,b)=>b[1].errors-a[1].errors)
  const totals = Object.values(items).reduce((t,i)=>({correct:t.correct+(i.correct||0), errors:t.errors+(i.errors||0), elapsed:t.elapsed+(i.elapsedMs||0), attempts:t.attempts+(i.attempts||0)}),{correct:0,errors:0,elapsed:0,attempts:0})
  return {exams,items,topics,...totals}
}
function chart(exams) {
  if (!exams.length) return '<p class="empty">Первый результат появится после экзамена.</p>'
  return '<div class="chart" aria-label="Последние результаты">'+exams.slice(-12).map(e=>'<div class="bar" title="'+esc(dateKey(e.at))+'"><b>'+e.score+'</b><i style="height:'+Math.max(2,e.score/40*100)+'px"></i><small>'+esc(dateKey(e.at).slice(8))+'</small></div>').join('')+'</div>'
}
function home() {
  const examDay = examDate()
  const day = dateKey()
  const days = Math.max(0, Math.round((Date.parse(examDay)-Date.parse(day))/86400000))
  const {exams,topics,correct,errors,attempts} = overview()
  const streak = readiness(exams)
  const weak = topics.filter(([,t])=>t.errors).map(([name])=>name)
  const recommendations = (weak.length ? weak : WEAK_CATEGORIES).slice(0,4)
  const count = bank().filter(q=>q.verified).length
  return head('Личный кабинет','Теория вождения · Казахстан')+
    '<section class="hero"><div class="eyebrow">Теория вождения</div><h2>'+(examDay?(days?'До экзамена — '+days+' дн.':day === examDay?'Сегодня экзамен':'Дата экзамена прошла'):'Подготовка к экзамену')+'</h2><p>Цель — пять разных экзаменов подряд с результатом от 37 из 40.</p><div class="actions">'+button('Быстрая тренировка','start','quick','primary')+button('Начать экзамен','start','exam','quiet')+resume()+'</div></section>'+
    '<div class="grid">'+stat('Последний экзамен',exams.length?exams.at(-1).score+'/40':'—','История тренажёра')+
    stat('Лучший экзамен',exams.length?Math.max(...exams.map(e=>e.score))+'/40':'—','История тренажёра')+
    stat('Средний результат',exams.length?format.format(exams.reduce((n,e)=>n+e.score,0)/exams.length)+'/40':'—','По полным экзаменам')+
    stat('Правильные ответы',attempts?Math.round(correct/attempts*100)+'%':'—',attempts+' решено · '+errors+' ошибок')+'</div>'+
    '<div class="board"><section class="card"><div class="panel-title"><h2>План на сегодня</h2><span class="muted">'+esc(day.slice(8)+'.'+day.slice(5,7))+'</span></div>'+
    (examDay && day>examDay?'<p class="empty">Период подготовки завершён. Тренировки доступны в разделе «Тесты».</p>':schedule(day).map(([time,label,desc],i)=>'<div class="plan-row"><input id="plan-'+i+'" type="checkbox" data-plan="'+i+'" '+(state.plan[day]?.[i]?'checked':'')+'><label for="plan-'+i+'"><strong>'+label+'</strong><small>'+desc+'</small></label><time>'+time+'</time>'+button('Начать','plan',i)+'</div>').join(''))+
    '</section><section class="card"><h2>Готовность</h2><p><strong>'+streak+' / 5</strong> экзаменов подряд на 37+</p><progress aria-label="Готовность к экзамену" max="5" value="'+streak+'"></progress><p class="muted">'+topics.length+' тем с ответами · '+count+' проверенных вопросов</p><h3>На сегодня</h3><p>'+esc(recommendations.join(' · '))+'</p>'+button('Тренировать слабые темы','start','adaptive')+'</section>'+
    '<section class="card"><h2>Динамика результатов</h2>'+chart(exams)+'</section><section class="card"><h2>Мой экзамен</h2><p><label for="exam-date">Дата экзамена</label></p><input id="exam-date" type="date" value="'+esc(examDay)+'"></section></div>'
}
function resume() {
  return state.active ? button('Продолжить попытку','resume','','quiet') : ''
}
function tests() {
  return head('Тесты','Выберите режим подготовки')+'<div class="actions">'+resume()+'</div><div class="modes">'+Object.entries(MODES).map(([id,mode])=>'<button class="mode" data-action="'+(id==='topic'?'topics':'start')+'" data-value="'+id+'"><strong>'+esc(mode.label)+'</strong><small>'+(mode.exam?'40 вопросов · 40 мин':mode.recall?'Вспомните ответ самостоятельно':'До '+mode.size+' вопросов')+'</small></button>').join('')+'</div>'
}
function errors() {
  const {items}=overview()
  const rows = bank().filter(q=>items[q.id]?.errors).sort((a,b)=>items[b.id].errors-items[a.id].errors)
  return head('Работа над ошибками','Повторите задания с ошибками и закрепите сложные правила.')+
  '<div class="actions">'+button('Начать разбор','start','mistakes','primary')+button('К повторению','start','review')+'</div>'+
  '<section class="card">'+(rows.length?rows.map(q=>'<details><summary>'+esc(q.text)+' <span class="muted">· '+items[q.id].errors+' ошибок</span></summary>'+explain(q)+'</details>').join(''):'<p class="muted">После первого неверного ответа вопрос появится здесь.</p>')+'</section>'
}
function stats() {
  const examDay = examDate()
  const {exams,items,topics,correct,errors,elapsed,attempts}=overview()
  const solved=Object.values(items).filter(i=>i.attempts).length
  const due=Object.values(items).filter(i=>isDue(i,state.progress.answers)).length
  const visual=bank().filter(q=>q.image).reduce((sum,q)=>sum+(items[q.id]?.attempts||0),0)
  const passStreak=[...exams].reverse().findIndex(e=>!e.passed)
  const learned=Object.values(items).filter(i=>mastery(i,state.progress.answers)==='Усвоено').length
  const day=dateKey()
  const start = dateKey(Date.now() - 14 * 86400000)
  const journal=[]
  for(let time=Date.parse(start);time<=Math.min(Date.parse(day),examDay ? Date.parse(examDay) : Date.parse(day));time+=86400000){
    const key=new Date(time).toISOString().slice(0,10)
    schedule(key).forEach(([hour,title],i)=>{
      const late=Date.now()>=Date.parse(key+'T'+hour+':00+05:00')
      if(state.plan[key]?.[i]||late)journal.push('<div class="topic-row">'+esc(key)+' '+hour+' · '+title+' · '+(state.plan[key]?.[i]?'Выполнено':'Пропущено')+'</div>')
    })
  }
  return head('Статистика','История подготовки и освоение тем')+'<div class="grid">'+
  stat('Ответы',attempts,correct+' верно · '+errors+' ошибок')+stat('Уникальные задания',solved,learned+' усвоено · '+due+' к повторению')+
  stat('Среднее время',attempts?format.format(elapsed/attempts/1000)+' с':'—',visual+' визуальных · '+(attempts-visual)+' текстовых')+
  stat('Серия зачётов',passStreak<0?exams.length:passStreak,exams.length?'Худший балл '+Math.min(...exams.map(e=>e.score))+'/40':'Порог 32/40')+'</div>'+
  '<div class="board"><section class="card"><h2>Результаты экзаменов</h2>'+chart(exams)+[...exams].reverse().map(e=>'<details><summary>'+esc(dateKey(e.at))+' · '+e.score+'/40 · '+(e.passed?'Зачёт':'Ниже порога')+'</summary>'+ (e.details||[]).filter(d=>!d.correct).map(d=>'<p>'+esc(d.q.text)+'</p>'+explain(d.q)).join('')+'</details>').join('')+'</section>'+
  '<section class="card"><h2>По темам</h2>'+ (topics.length?topics.map(([name,t])=>'<div class="topic-row"><strong>'+esc(name)+'</strong><span class="muted">'+Math.round(t.correct/t.attempts*100)+'% · '+t.errors+' ошибок</span></div>').join(''):'<p class="empty">Пока нет ответов.</p>')+'</section>'+
  '<section class="card"><h2>Журнал плана</h2>'+(journal.reverse().join('')||'<p class="empty">Здесь появятся выполненные и пропущенные задания.</p>')+'</section></div>'
}
function explain(q) {
  return '<p><strong>Правильный ответ</strong> · '+esc(q.options[q.correct])+'</p><p>'+esc(q.explanation)+'</p>'+(q.source?.startsWith('https://')?'<p><a rel="noopener" target="_blank" href="'+esc(q.ruleLink || q.source)+'">'+esc(q.rule||'Источник')+'</a>'+ (q.timecode?' · '+esc(q.timecode):'')+'</p>':'')
}
function showModal(html) {
  modalBody.innerHTML=html
  if (!modal.open) modal.showModal()
}
function start(mode,settings={}) {
  if (state.active) {
    showModal('<h2>Есть незавершённая попытка</h2><p>Продолжить её или начать новую? Незавершённые ответы экзамена не попадут в историю.</p><div class="actions">'+button('Продолжить','resume','','primary')+button('Начать новую','replace',JSON.stringify({mode,settings}))+'</div>')
    return
  }
  begin(mode,settings)
}
function begin(mode, settings) {
  const examDay = examDate()
  let questions=selectQuestions(bank(),mode,state.progress,settings)
  if (!questions.length && mode==="review" && dateKey()===examDay) questions=selectQuestions(bank(),"quick",state.progress,settings)
  if (!questions.length) {
    notify(MODES[mode]?.exam?'Для этого экзамена требуется 40 подходящих проверенных вопросов.':'В этом режиме пока нет подходящих заданий.')
    return
  }
  const now=Date.now()
  state.active={mode,questions,index:0,answers:{},marked:{},shown:{},known:{},repeated:[],visited:{0:true},started:now, opened:now, deadline:MODES[mode].exam?now+EXAM.minutes*60000:null}
  if(modal.open)modal.close()
  save()
  location.hash='run'
  render()
}
function sessionView() {
  const s=state.active
  if(!s)return head('Тренировка','Выберите режим в разделе «Тесты».')
  const q=s.questions[s.index]
  const mode=MODES[s.mode]
  const hasAnswer=Object.hasOwn(s.answers,s.index)
  const locked=!mode.exam && hasAnswer
  const selected=s.answers[s.index]
  return '<section class="session"><div class="session-top"><div><span class="eyebrow muted">'+esc(mode.label)+'</span><h1>Вопрос '+(s.index+1)+' / '+s.questions.length+'</h1></div>'+(mode.exam?'<time class="timer" id="clock" aria-label="Оставшееся время"></time>':'')+'</div>'+
  '<div class="pagination" aria-label="Вопросы">'+s.questions.map((item,i)=>'<button data-action="goto" data-value="'+i+'" '+(i===s.index?'aria-current="true" ':'')+'class="'+(Object.hasOwn(s.answers,i)?'answered':'')+'" aria-label="Вопрос '+(i+1)+(s.marked[i]?', отмечен':'')+'">'+(i+1)+(s.marked[i]?'·':'')+'</button>').join('')+'</div>'+
  '<article class="card question"><p class="eyebrow muted">'+esc(q.category)+'</p><h2>'+esc(q.text)+'</h2>'+
  (q.image?'<button class="fig" data-action="zoom"><img src="'+esc(q.image)+'" alt="'+esc(q.imageAlt || 'Дорожная схема задания')+'"></button>':'')+
  (mode.recall?(s.shown[s.index]?explain(q)+(!locked?'<div class="actions">'+button('Вспомнил верно','answer',q.correct,'primary')+button('Ошибся','answer',-1)+'</div>':''):button('Показать ответ','reveal','','primary')):
  '<div class="options">'+q.options.map((option,i)=>'<button class="option '+(locked&&i===q.correct?'good':locked&&i===selected?'bad':'')+'" data-action="answer" data-value="'+i+'" aria-pressed="'+(selected===i)+'" '+(locked?'disabled':'')+'><span>'+String.fromCharCode(65+i)+'</span>'+esc(option)+'</button>').join('')+'</div>'+
  (locked?'<div class="'+(selected===q.correct?'good':'bad')+'">'+(selected===q.correct?'Верно':'Ошибка')+'</div>'+explain(q):''))+
  '<div class="actions">'+button(s.marked[s.index]?'Снять отметку':'Отметить','mark')+(!mode.exam?button(state.progress.items[q.id]?.favorite?'Убрать из избранного':'В избранное','favorite'):'')+'</div></article>'+
  '<div class="actions">'+button('Назад','goto',Math.max(0,s.index-1))+
  (s.index<s.questions.length-1?button(hasAnswer?'Дальше':'Пропустить','goto',s.index+1,'primary'):'')+button('Завершить','confirm','','quiet')+'</div></section>'
}
function finish() {
  const s=state.active
  if(!s)return
  const scored=scoreSession(s.questions,Array.from({length:s.questions.length},(_,i)=>s.answers[i]))
  const exam=Boolean(MODES[s.mode].exam)
  const at=Date.now()
  const details=s.questions.map((q,i)=>({q, response:s.answers[i]??null,correct:s.answers[i]===q.correct,elapsedMs:s.known[i]||0}))
  if(exam)details.forEach(({q,response,elapsedMs},index)=>{
    if(s.visited?.[index]) (state.progress.items[q.id] ||= {}).seen=true
    recordAnswer(state.progress,q,response,{now:at,elapsedMs})
  })
  result={...scored,exam,at,details,mode:s.mode}
  if(exam)state.progress.history.push(result)
  state.active=null
  if(modal.open)modal.close()
  save()
  location.hash='result'
  render()
}
function resultView() {
  const r=result || state.progress.history.at(-1)
  if(!r)return head('Результаты','Завершите первую тренировку.')
  return head(r.score+' / '+r.total,r.exam?(r.passed?'Экзамен пройден':'Проходной порог — 32 из 40'):'Тренировка завершена')+
  '<div class="actions">'+button('К тестам','tests','','primary')+'</div><article class="card"><h2>Разбор ответов</h2>'+
  r.details.map((d,i)=>'<details '+(!d.correct?'open':'')+'><summary><span class="'+(d.correct?'good':'bad')+'">'+(d.correct?'Верно':'Ошибка')+'</span> · '+(i+1)+'. '+esc(d.q.text)+'</summary><p>Ваш ответ · '+esc(d.q.options[d.response] ?? 'Пропущено')+'</p>'+explain(d.q)+'</details>').join('')+'</article>'
}
function tick() {
  const end=state?.active?.deadline
  if(!end)return
  const secs=remainingSeconds(end)
  if(!secs){finish();return}
  const clock=document.querySelector('#clock')
  if(clock)clock.textContent=String(Math.floor(secs/60)).padStart(2,'0')+':'+String(secs%60).padStart(2,'0')
}
function ctx() { return {state, bank:bank(), esc, head, button, notify, save, render, showModal, modal} }
document.addEventListener('click',async event=>{
  const target=event.target.closest('button[data-action]')
  if(!target||!state)return
  const {action,value}=target.dataset
  const s=state.active
  const q=s?.questions[s.index]
  if(action.startsWith('db-')){await settingsAction(action,value,ctx());return}
  if(action==='start')return start(value)
  if(action==='replace'){const {mode,settings}=JSON.parse(value);return begin(mode,settings)}
  if(action==='plan'){const entry=schedule(dateKey())[Number(value)];return start(entry[3],{size:entry[4],daily:true})}
  if(action==='resume'){if(modal.open)modal.close();location.hash='run';render();return}
  if(action==='tests'){location.hash='tests';return}
  if(action==='topics')return showModal('<h2>Тренировка по теме</h2><div class="modes">'+categories.map(cat=>button(cat,'topic',cat)).join('')+'</div>')
  if(action==='topic'){modal.close();return start('topic',{category:value})}
  if(!s)return
  if(s.deadline && Date.now()>=s.deadline)return finish()
  if(action==='zoom')return showModal('<img class="zoom" src="'+esc(q.image)+'" alt="Дорожная схема задания в увеличении">')
  if(action==='confirm')return showModal('<h2>Завершить попытку?</h2><p>Ответов: '+Object.keys(s.answers).length+' из '+s.questions.length+'.</p>'+button('Завершить и показать результат','finish','','primary'))
  if(action==='finish')return finish()
  if(action==='goto'){s.index=Number(value);s.opened=Date.now();(s.visited ||= {})[s.index]=true}
  if(action==='mark')s.marked[s.index]=!s.marked[s.index]
  if(action==='reveal')s.shown[s.index]=true
  if(action==='favorite'){
    const item=state.progress.items[q.id] ||= {}
    item.favorite=!item.favorite
  }
  if(action==='answer'){
    if(!MODES[s.mode].exam && Object.hasOwn(s.answers,s.index))return
    const response=Number(value)<0?null:Number(value)
    const elapsedMs=Date.now()-s.opened
    s.answers[s.index]=response
    s.known[s.index]=(s.known[s.index]||0)+elapsedMs
    s.opened=Date.now()
    if(!MODES[s.mode].exam){
      recordAnswer(state.progress,q,response,{elapsedMs,selfMiss:response===null})
      if(['adaptive','mistakes','review','recall'].includes(s.mode)){
        const pending=s.questions.slice(s.index+1)
        const ready=bank().find(item=>{
          const progress=state.progress.items[item.id]
          return item.verified && Number.isInteger(progress?.dueAfter) &&
            isDue(progress,state.progress.answers) &&
            !(s.repeated || []).includes(item.id) && !pending.some(next=>next.id===item.id)
        })
        if(ready){
          (s.repeated ||= []).push(ready.id)
          s.questions.splice(s.index+1,0,prepareQuestion(ready))
        }
      }
    }
  }
  save()
  render()
  if(action==='goto')main.querySelector('.question h2')?.scrollIntoView({block:'nearest'})
  if(action==='answer'||action==='goto')main.querySelector('.question h2')?.setAttribute('tabindex','-1')
  if(action==='answer'||action==='goto')main.querySelector('.question h2')?.focus({preventScroll:true})
})
document.addEventListener('change',event=>{
  if(event.target.id==='exam-date'){
    localStorage.setItem('pdd-exam-date',event.target.value)
    render()
    return
  }
  if(event.target.dataset.plan===undefined)return
  const day=dateKey()
  state.plan[day] ||= {}
  state.plan[day][event.target.dataset.plan]=event.target.checked
  save()
})
function applyTheme(mode) {
  document.documentElement.dataset.theme=mode
  localStorage.setItem('pdd-theme',mode)
  document.querySelector('#theme').textContent=mode==='dark'?'Светлая тема':'Тёмная тема'
}
applyTheme(localStorage.getItem('pdd-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))
document.querySelector('#theme').onclick=()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark')
window.addEventListener('hashchange',()=>{if(state){render();window.scrollTo(0,0);main.focus({preventScroll:true})}})
setInterval(tick,250)
async function init() {
  const fetchBank=async path=>{
    const response=await fetch(path)
    if(!response.ok)throw new Error('Не удалось загрузить '+path)
    return response.json()
  }
  const [text,visual,saved]=await Promise.all([fetchBank('questions.json'),fetchBank('visual.json'),loadState()])
  const parsed=validateImport([...text,...visual].map(q=>({...q,ruleLink:q.ruleLink||q.ruleUrl||q.source})))
  if(parsed.errors.length)throw new Error(parsed.errors.join(' '))
  original=parsed.questions
  state=saved || {progress:newProgress(),custom:[],hidden:[],plan:{},materials:[],active:null}
  render()
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>notify('Офлайн-установка недоступна на этом адресе.'))
}
init().catch(error=>{console.error(error);main.textContent='Ошибка загрузки. Запустите локальный сервер и обновите страницу.'})
