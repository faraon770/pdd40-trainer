import { upgradeSession } from './session-upgrade.js'
import { summarize, periods, addStudyTime } from './analytics.js'
import { mistakeList, mastery, isCorrected } from './engine.js'
import { MODES, EXAM, validateImport, selectQuestions, newProgress, recordAnswer, scoreSession, readiness, remainingSeconds, isDue, prepareQuestion, WEAK_CATEGORIES, CONFIDENCE, ERROR_REASONS, MASTERY_STAGES, advanceMastery, recordFeedback, readinessMetrics, instructorMode, ruleKey } from './engine.js'
import { loadState, storeState } from './storage.js'
import { settingsView, settingsAction, categories } from './settings.js'

const main = document.querySelector('main')
const modal = document.querySelector('#modal')
const modalBody = document.querySelector('#modal-content')
const examDay = () => state?.reminder?.date || localStorage.getItem('pdd-exam-date') || ''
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
  ['10:00','Повторение ошибок без подсказок','До 10 вопросов · 5–10 минут','recall',10],
  ['12:00','Повторение нормативов','До 10 карточек · 5–10 минут','flashcards',10],
  ['14:00','Изучение слабых тем','До 20 вопросов · 15–30 минут','adaptive',20],
  ['16:00','Проверка запоминания','До 8 вопросов · 5–10 минут','retention',8],
  ['18:00','Сложные дорожные ситуации','До 20 вопросов · 15–30 минут','visualPractice',20],
  ['21:00','Полный пробный экзамен','40 вопросов · 40 минут','exam',40],
  ['22:00','Разбор ошибок и закрепление','До 10 вопросов · 5–10 минут','mistakes',10],
]
function schedule(day) {
  const timeAt=index=>/^([01]\d|2[0-3]):[0-5]\d$/.test(state.reminder?.times?.[index]||'')?state.reminder.times[index]:plan[index][0]
  return day === examDay() ? [[timeAt(0),'Лёгкое повторение','До 10 вопросов без таймера','review',10]] :
    plan.map((entry,index)=>[timeAt(index),...entry.slice(1)])
}
function nextAppointment(day,now=Date.now()) {
  const available=schedule(day).map((entry,index)=>({entry,index,at:Date.parse(day+'T'+entry[0]+':00+05:00')}))
    .filter(item=>!state.plan[day]?.[item.index]).sort((a,b)=>a.at-b.at)
  return available.find(item=>item.at>=now) ?? available.at(-1)
}
function planSummary(day) {
  const entries=schedule(day)
  const done=entries.filter((_,i)=>state.plan[day]?.[i]).length
  const next=nextAppointment(day)
  let streak=0
  for(let offset=0;offset>=-9;offset--){
    const key=new Date(Date.parse(day)+offset*86400000).toISOString().slice(0,10)
    if(key<'2026-12-05'||examDay() && key>examDay())continue
    if(!schedule(key).every((_,i)=>state.plan[key]?.[i])) {
      if(offset<0)break
      continue
    }
    streak++
  }
  const nextText=next?.at>=Date.now()
    ? 'Следующее · '+next.entry[1]+' в '+next.entry[0]
    : next ? 'Осталось сегодня · '+next.entry[1] : 'Всё запланированное на сегодня выполнено.'
  const missed=entries.filter((entry,index)=>!state.plan[day]?.[index] && Date.now()>=Date.parse(day+'T'+entry[0]+':00+05:00')).length
  return '<p>'+done+' / '+entries.length+' выполнено · '+Math.round(100*done/entries.length)+'% · '+streak+' дн. подряд</p><p class="muted">'+esc(nextText)+
    (next?.at>=Date.now()?' · <span id="next-lesson" data-at="'+next.at+'"></span>':'')+' · '+missed+' пропущено</p>'+
    (next?button('Начать следующее занятие','plan',next.index,'primary'):'')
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
let player, reviewScenes=[]
function closePlayer(){
  player?.dispose?.()
  player=null
}
async function playRoad(host,q,reveal){
  closePlayer()
  const ticket=player={host,q,reveal}
  try{
    const {mountPlayer}=await import('./player3d.js')
    if(player!==ticket||!host.isConnected)return
    ticket.dispose=mountPlayer(host,q,reveal)
  }catch(error){
    if(player!==ticket)return
    host.innerHTML='<p>3D недоступно. Показан кадр условия.</p>'+staticFigure(q)
  }
}
modal.addEventListener('close',()=>{if(player && modal.contains(player.host))closePlayer()})
function render() {
  const page = route()
  document.querySelector('#section').textContent = routes[page] || (page === 'run' ? 'Тренировка' : 'Результат')
  document.querySelectorAll('#nav a').forEach(link=>{
    if (link.hash === '#'+page) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  })
  const views = {home,tests,errors,stats,settings:()=>settingsView(ctx()),run:sessionView,result:resultView}
  reviewScenes=[]
  main.innerHTML = (views[page] || home)()
  const host=main.querySelector('[data-scene]')
  if(host){
    const q=state.active.questions[state.active.index]
    const reveal=host.dataset.scene==='solution'
    if(player?.q===q && player.reveal===reveal)host.replaceWith(player.host)
    else playRoad(host,q,reveal)
    main.querySelector('.pagination [aria-current]')?.scrollIntoView({block:'nearest',inline:'center'})
  }else if(player&&!modal.contains(player.host))closePlayer()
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
  const day = dateKey()
  const days = Math.max(0, Math.round((Date.parse(examDay())-Date.parse(day))/86400000))
  const {exams,topics} = overview()
  const streak = readiness(exams)
  const { measured, level, completed, totalRules } = readinessMetrics(bank(),state.progress)
  const dueCount = Object.values(state.progress.items).filter(item=>isDue(item,state.progress.answers)).length
  const weak = topics.filter(([,t])=>t.errors).map(([name])=>name)
  const recommendations = (weak.length ? weak : WEAK_CATEGORIES).slice(0,4)
  const count = bank().filter(q=>q.verified).length
  return head('Личный кабинет','Теория вождения · Казахстан')+
    '<section class="hero"><div class="eyebrow">Экзамен · '+esc(examDay()||'дата не указана')+'</div><h2>'+(examDay()?(days?'До экзамена — '+days+' дн.':day === examDay()?'Сегодня экзамен':'Дата экзамена прошла'):'Подготовка к экзамену')+'</h2><p>Цель — пять разных экзаменов подряд с результатом от 37 из 40.</p><div class="actions">'+button('Что мне сейчас делать?','instructor','','primary')+button('Начать персональную тренировку','start','adaptive','quiet')+button('Мои вопросы с иллюстрациями','archive-menu','','quiet')+button('Дорожные ситуации 3D','start','animated','quiet')+button('Быстрая тренировка','start','quick','quiet')+button('Начать экзамен','start','exam','quiet')+resume()+'</div></section>'+
    dashboard()+
    '<div class="board"><section class="card"><div class="panel-title"><h2>План на сегодня</h2><span class="muted">'+esc(day.slice(8)+'.'+day.slice(5,7))+'</span></div>'+
    (examDay() && day>examDay()?'<p class="empty">Период подготовки завершён. Тренировки доступны в разделе «Тесты».</p>':planSummary(day)+schedule(day).map(([time,label,desc],i)=>'<div class="plan-row"><input id="plan-'+i+'" type="checkbox" disabled '+(state.plan[day]?.[i]?'checked':'')+'><label for="plan-'+i+'"><strong>'+label+'</strong><small>'+desc+'</small></label><time>'+time+'</time>'+button('Начать','plan',i)+'</div>').join(''))+
    '</section><section class="card"><h2>Готовность</h2><p><strong>'+(measured===null?'—':measured+'%')+'</strong> · '+esc(level)+'</p><progress aria-label="Готовность к экзамену" max="100" value="'+(measured??0)+'"></progress><p>'+streak+' / 5 экзаменов подряд на 37+ · '+dueCount+' вопросов к повторению</p><p class="muted">PDD Mastery 100 · '+completed+' / '+totalRules+' правил освоено</p><p class="muted">'+topics.length+' тем с ответами · '+count+' проверенных вопросов</p><h3>Слабые темы</h3><p>'+esc(recommendations.join(' · '))+'</p>'+button('Тренировать слабые темы','start','adaptive')+'</section>'+
    '<section class="card"><h2>Динамика результатов</h2>'+chart(exams)+'</section></div>'
}
function resume() {
  return state.active ? button('Продолжить попытку','resume','','quiet') : ''
}
function tests() {
  return head('Тесты','Выберите режим подготовки')+'<div class="actions">'+resume()+'</div><div class="modes">'+Object.entries(MODES).map(([id,mode])=>'<button class="mode" data-action="'+(id==='topic'?'topics':'start')+'" data-value="'+id+'"><strong>'+esc(mode.label)+'</strong><small>'+(mode.exam?'40 вопросов · 40 мин':mode.recall?'Вспомните ответ самостоятельно':'До '+mode.size+' вопросов')+'</small></button>').join('')+'</div>'
}
let period='all', errorGroup='all', errorTopic=''
const errorGroups={all:'Все ошибки',new:'Новые',repeat:'Повторяющиеся',critical:'Критические',today:'За сегодня',visual:'По изображениям',numeric:'По нормативам',corrected:'Исправленные',mastered:'Усвоенные правила'}
const options=(dict,current)=>Object.entries(dict).map(([k,v])=>'<option value="'+esc(k)+'" '+(k===current?'selected':'')+'>'+esc(v)+'</option>').join('')
function dashboard(){
  const data=summarize(bank(),state.progress,period)
  const today=summarize(bank(),state.progress,'today')
  const exams=data.exams, scores=exams.map(e=>e.score)
  const passed=exams.filter(e=>e.passed).length
  const rows=[['Всего ответов',data.attempts],['Уникальных вопросов',data.unique],['Правильных ответов',data.correct],['Неправильных ответов',data.errors],['Уникальных ошибок',data.wrongUnique],['Точность',data.attempts?Math.round(100*data.correct/data.attempts)+'%':'—'],['Экзаменов',exams.length],['Сдано',passed],['Провалено',exams.length-passed],['Лучший результат',scores.length?Math.max(...scores)+'/40':'—'],['Средний результат',scores.length?format.format(scores.reduce((a,b)=>a+b,0)/scores.length)+'/40':'—'],['Последний результат',scores.length?scores.at(-1)+'/40':'—'],['Общее время обучения',format.format(data.studyTime/60000)+' мин']]
  const group=([name,t])=>'<div class="topic-row"><strong>'+esc(name)+'</strong><span>'+t.solved+' / '+t.available+' решено · '+t.correct+' верно · '+t.errors+' ошибок<br><b class="knowledge '+esc(t.color)+'">'+esc(t.level)+'</b> · освоение '+t.percent+'% · '+t.review+' к повторению</span></div>'
  return '<section class="card"><div class="panel-title"><h2>Статистика подготовки</h2><label>Период <select data-period>'+options(periods,period)+'</select></label></div>'+
    (data.legacy?'<p class="muted">Ответы из прежней версии учтены в итогах за всё время. Детализация по дням доступна с обновления.</p>':'')+
    '<div class="metrics">'+rows.map(([label,value])=>stat(label,value)).join('')+'</div><p>Сегодня · '+today.attempts+' ответов · '+today.errors+' ошибок</p><p>Сейчас · '+data.corrected+' исправлено · '+data.pending+' неусвоенных вопросов с ошибками · '+data.due+' к повторению</p>'+
    '<details><summary>По темам и изображениям</summary><p class="muted">Количество ответов показано за выбранный период, уровень освоения — на сегодня.</p>'+group(['Вопросы с изображениями',data.visual])+data.topics.map(group).join('')+'</details></section>'
}
function errors(){
  const rows=mistakeList(bank(),state.progress,{filter:errorGroup,category:errorTopic||undefined})
  const names=[...new Set(bank().map(q=>q.category))]
  return head('Работа над ошибками','Выберите ошибки для повторения или начните персональный тест.')+
    '<div class="actions">'+button('Уничтожение ошибок','start','destroy','primary')+button('Повторить все ошибки','error-run','all')+button('Ошибки за сегодня','error-run','today')+button('Последние ошибки','error-run','recent')+button('Самые сложные','error-run','hard')+'</div>'+
    '<section class="card"><label>Категория ошибок <select data-error-group>'+options(errorGroups,errorGroup)+'</select></label> <label>Тема <select data-error-topic>'+options(Object.fromEntries([['','Все темы'],...names.map(n=>[n,n])]),errorTopic)+'</select></label> '+button('Повторить выбранные вопросы','error-run','selected')+
    rows.map(q=>{
      const i=state.progress.items[q.id]
      const when=i.lastWrongAt||(!i.lastCorrect?i.lastAt:null)
      return '<details><summary>'+esc(q.text)+' · '+i.errors+' ош.</summary>'+figure(q)+
      '<p>Ваш неверный ответ · '+esc(i.lastWrongAnswer??(!i.lastCorrect?i.lastAnswer:null)??'Ответ не записан')+'</p>'+explain(q)+
      '<p>Последняя ошибка · '+(when?esc(dateKey(when)):'Дата не записана')+'</p><p>Повторение · '+(Number.isInteger(i.dueAfter)?'после пяти других вопросов':i.dueAt?esc(new Date(i.dueAt).toLocaleString('ru-RU',{timeZone:'Asia/Qyzylorda'})):'не назначено')+'</p><p>'+esc(mastery(i,state.progress.answers))+'</p></details>'
    }).join('')+(rows.length?'':'<p>В этой группе пока нет вопросов.</p>')+'</section>'
}
function figure(q){
  if(!q.scene)return staticFigure(q)
  const index=reviewScenes.push(q)-1
  return staticFigure(q)+button('Посмотреть разбор в 3D','road-review',index)
}
function staticFigure(q){
  return q.image?'<button class="fig" data-action="zoom" aria-label="Увеличить изображение"><img loading="lazy" src="'+esc(q.image)+'" alt="'+esc(q.imageAlt||'Иллюстрация к заданию')+'"></button>':''
}
function stats() {
  const {items}=overview()
  const {exams,correct,errors,elapsed,attempts,unique:solved,visual:visualGroup}=summarize(bank(),state.progress,period)
  const due=Object.values(items).filter(i=>isDue(i,state.progress.answers)).length
  const visual=visualGroup.correct+visualGroup.errors
  const passStreak=[...exams].reverse().findIndex(e=>!e.passed)
  const readinessData=readinessMetrics(bank(),state.progress)
  const day=dateKey()
  const start='2026-12-05'
  const journal=[]
  for(let time=Date.parse(start);time<=Math.min(Date.parse(day),Date.parse(examDay()||day));time+=86400000){
    const key=new Date(time).toISOString().slice(0,10)
    schedule(key).forEach(([hour,title],i)=>{
      const late=Date.now()>=Date.parse(key+'T'+hour+':00+05:00')
      if(state.plan[key]?.[i]||late)journal.push('<div class="topic-row">'+esc(key)+' '+hour+' · '+title+' · '+(state.plan[key]?.[i]?'Выполнено':'Пропущено')+'</div>')
    })
  }
  return head('Статистика','История подготовки и освоение тем')+dashboard()+'<div class="grid">'+
  stat('Ответы',attempts,correct+' верно · '+errors+' ошибок')+stat('Уникальные задания',solved,due+' к повторению')+
  stat('Среднее время',attempts?format.format(elapsed/attempts/1000)+' с':'—',visual+' визуальных · '+(attempts-visual)+' текстовых')+
  stat('Серия зачётов',passStreak<0?exams.length:passStreak,exams.length?'Худший балл '+Math.min(...exams.map(e=>e.score))+'/40':'Порог 32/40')+'</div>'+
  '<div class="board"><section class="card"><h2>Показатели готовности</h2>'+Object.entries(readinessData.metrics).map(([name,score])=>'<div class="topic-row"><strong>'+esc(name)+'</strong><span>'+(score===null?'Нет данных':score+'%')+'</span></div>').join('')+'<p class="muted">Общая оценка учитывает все семь показателей. Для показателей без измерений вклад пока нулевой.</p></section><section class="card"><h2>Результаты экзаменов</h2>'+chart(exams)+[...exams].reverse().map(e=>'<details><summary>'+esc(dateKey(e.at))+' · '+e.score+'/40 · '+(e.passed?'Зачёт':'Ниже порога')+'</summary>'+ (e.details||[]).filter(d=>!d.correct).map(d=>'<p>'+esc(d.q.text)+'</p>'+explain(d.q)).join('')+'</details>').join('')+'</section>'+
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
  let questions=selectQuestions(bank(),mode,state.progress,settings)
  if (MODES[mode]?.exam && questions.length) {
    const previous = state.progress.history
      .filter(item => item.exam && Array.isArray(item.details))
      .slice(-3)
      .map(item => item.details.map(detail => detail.q.id))
    const sameOrder = ids => previous.some(order => order.length === ids.length && order.every((id,index) => id === ids[index]))
    let attempts = 0
    while (sameOrder(questions.map(question => question.id)) && attempts < 8) {
      questions = selectQuestions(bank(),mode,state.progress,settings)
      attempts++
    }
  }
  if (!questions.length && mode==="review" && dateKey()===examDay()) questions=selectQuestions(bank(),"quick",state.progress,settings)
  if (!questions.length && settings.daily && ['retention','mistakes'].includes(mode)) {
    mode='recall'
    questions=selectQuestions(bank(),mode,state.progress,settings)
  }
  if (!questions.length) {
    notify(MODES[mode]?.exam?'Для этого экзамена требуется 40 подходящих проверенных вопросов.':'В этом режиме пока нет подходящих заданий.')
    return
  }
  const now=Date.now()
  state.active={mode,questions,index:0,answers:{},marked:{},shown:{},known:{},repeated:[],visited:{0:true},started:now, opened:now, deadline:MODES[mode].exam?now+EXAM.minutes*60000:null,
    initialErrors:mode==='destroy'?questions.filter(q=>state.progress.items[q.id]?.errors && !isCorrected(state.progress.items[q.id])).map(q=>q.id):null,planQuestionIds:settings.planSlot ? questions.map(question=>question.id) : null,planSlot:settings.planSlot}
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
  const stage=q.masteryStage
  const recall=mode.recall || stage===2
  const heading=stage==null ? 'Вопрос '+(s.index+1)+' / '+s.questions.length : 'Этап '+(stage+1)+' / 5 · '+MASTERY_STAGES[stage]
  const reveal=!mode.exam && (locked||s.shown[s.index]||stage===0)
  const image=q.scene?'<div class="road" data-scene="'+(reveal?'solution':'intro')+'">Загрузка 3D…</div>':staticFigure(q)
  if(stage===0)return '<section class="session">'+head(heading,mode.label)+'<article class="card question"><p class="eyebrow muted">'+esc(q.category)+'</p><h2>'+esc(q.text)+'</h2>'+image+explain(q)+'<div class="actions">'+button('Перейти к проверке','mastery-understood','','primary')+'</div></article></section>'
  const prompt=s.mode==='explain'||stage===2?'<label>Сформулируйте правило своими словами<textarea rows="3" data-recall-draft>'+esc(s.drafts?.[s.index])+'</textarea></label>':
    s.mode==='findError'?'<p class="muted">Определите, соблюдает ли водитель правила в показанной ситуации.</p>':''
  const contrast=s.mode==='similar'&&locked?s.questions.find(item=>item.category===q.category && ruleKey(item)!==ruleKey(q)):null
  return '<section class="session"><div class="session-top"><div><span class="eyebrow muted">'+esc(mode.label)+'</span><h1>'+heading+'</h1></div>'+(mode.exam?'<time class="timer" id="clock" aria-label="Оставшееся время"></time>':'')+'</div>'+
  '<div class="pagination" aria-label="Вопросы">'+s.questions.map((item,i)=>'<button data-action="goto" data-value="'+i+'" '+(i===s.index?'aria-current="true" ':'')+'class="'+(Object.hasOwn(s.answers,i)?'answered':'')+'" aria-label="Вопрос '+(i+1)+(s.marked[i]?', отмечен':'')+'">'+(i+1)+(s.marked[i]?'·':'')+'</button>').join('')+'</div>'+
  '<article class="card question"><p class="eyebrow muted">'+esc(q.category)+'</p>'+(q.scene?image:'')+'<h2>'+esc(q.text)+'</h2>'+
  (q.scene?'':image)+prompt+
  (recall?(s.shown[s.index]?explain(q)+(!locked?'<div class="actions">'+button('Вспомнил верно','answer',q.correct,'primary')+button('Ошибся','answer',-1)+'</div>':''):button('Показать ответ','reveal','','primary')):
  '<div class="options">'+q.options.map((option,i)=>'<button class="option '+(locked&&i===q.correct?'good':locked&&i===selected?'bad':'')+'" data-action="answer" data-value="'+i+'" aria-pressed="'+(selected===i)+'" '+(locked?'disabled':'')+'><span>'+String.fromCharCode(65+i)+'</span>'+esc(option)+'</button>').join('')+'</div>'+
  (locked?'<div class="'+(selected===q.correct?'good':'bad')+'">'+(selected===q.correct?'Верно':'Ошибка')+'</div>'+explain(q):''))+
  (contrast?'<details><summary>Сравнить с похожим правилом</summary><p>'+esc(contrast.text)+'</p>'+explain(contrast)+'</details>':'')+
  (locked?feedbackView(s,q,selected):'')+
  '<div class="actions">'+button(s.marked[s.index]?'Снять отметку':'Отметить','mark')+(!mode.exam?button(state.progress.items[q.id]?.favorite?'Убрать из избранного':'В избранное','favorite'):'')+'</div></article>'+
  '<div class="actions">'+button('Назад','goto',Math.max(0,s.index-1))+
  (s.index<s.questions.length-1?button(hasAnswer?'Дальше':'Пропустить','goto',s.index+1,'primary'):'')+button('Завершить','confirm','','quiet')+'</div></section>'
}
function feedbackView(session, question, response) {
  const feedback=session.feedback?.[session.index] ?? {}
  const reason=feedback.reason || state.progress.items[question.id]?.lastReason
  const confidence='<div class="actions" aria-label="Уверенность">'+Object.entries(CONFIDENCE).map(([key,label])=>
    '<button data-action="confidence" data-value="'+key+'" aria-pressed="'+(feedback.confidence===key)+'">'+esc(label)+'</button>').join('')+'</div>'
  return '<section><h3>Уверенность в ответе</h3>'+confidence+(response===question.correct?'':
    '<label>Причина ошибки <select data-error-reason aria-label="Причина ошибки">'+Object.entries(ERROR_REASONS)
      .map(([key,label])=>'<option value="'+key+'" '+(reason===key?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label><p class="muted">Предложенная причина уточняется по вашей оценке.</p>')+'</section>'
}
function finish() {
  const s=state.active
  if(!s)return
  const scored=scoreSession(s.questions,Array.from({length:s.questions.length},(_,i)=>s.answers[i]))
  const exam=Boolean(MODES[s.mode].exam)
  const at=Date.now()
  const details=s.questions.map((q,i)=>({q, response:s.answers[i]??null,correct:s.answers[i]===q.correct,elapsedMs:s.known[i]||0,feedback:s.feedback?.[i]}))
  if(exam)details.forEach(({q,response,elapsedMs},index)=>{
    if(s.visited?.[index]) (state.progress.items[q.id] ||= {}).seen=true
    recordAnswer(state.progress,q,response,{now:at,elapsedMs})
  })
  result={...scored,exam,at,details,mode:s.mode,initialErrors:s.initialErrors, corrected:s.initialErrors?.filter(id=>isCorrected(state.progress.items[id])).length}
  if(exam)state.progress.history.push(result)
  if(s.planSlot && s.planQuestionIds.every(id=>s.questions.some((question,index)=>question.id===id && Object.hasOwn(s.answers,index))))
    (state.plan[s.planSlot.day] ||= {})[s.planSlot.index]=true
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
  (r.initialErrors?'<p>Ошибок было · '+r.initialErrors.length+' · исправлено · '+r.corrected+' · осталось · '+(r.initialErrors.length-r.corrected)+' · освоено · '+Math.round(100*r.corrected/Math.max(1,r.initialErrors.length))+'%</p>':'')+
  '<div class="actions">'+button('К тестам','tests', '',r.mode==='mastery'?'':'primary')+(r.mode==='mastery'?button('Продолжить освоение','start','mastery','primary'):'')+'</div><article class="card"><h2>Разбор ответов</h2>'+
  r.details.map((d,i)=>'<details '+(!d.correct?'open':'')+'><summary><span class="'+(d.correct?'good':'bad')+'">'+(d.correct?'Верно':'Ошибка')+'</span> · '+(i+1)+'. '+esc(d.q.text)+'</summary><p>Ваш ответ · '+esc(d.q.options[d.response] ?? 'Пропущено')+'</p>'+figure(d.q)+(d.feedback?.confidence?'<p>Уверенность · '+esc(CONFIDENCE[d.feedback.confidence])+'</p>':'')+(!d.correct&&d.feedback?.reason?'<p>Причина · '+esc(ERROR_REASONS[d.feedback.reason])+'</p>':'')+explain(d.q)+'</details>').join('')+'</article>'
}
function tick() {
  const lesson=document.querySelector('#next-lesson')
  if(lesson){
    const remaining=Math.ceil((Number(lesson.dataset.at)-Date.now())/60000)
    const text=remaining>0?'через '+remaining+' мин':'время занятия'
    if(lesson.textContent!==text)lesson.textContent=text
  }
  const end=state?.active?.deadline
  if(!end)return
  const secs=remainingSeconds(end)
  if(!secs){finish();return}
  const clock=document.querySelector('#clock')
  if(clock)clock.textContent=String(Math.floor(secs/60)).padStart(2,'0')+':'+String(secs%60).padStart(2,'0')
}
function ctx() { return {state, bank:bank(), esc, head, button, notify, save, render, showModal, modal, examDate:examDay()} }
function startPlan(index) {
  const day=dateKey()
  const entry=schedule(day)[index]
  if (!entry || examDay() && day>examDay()) {
    location.hash='home'
    return
  }
  start(entry[3],{size:entry[4],daily:true,planSlot:{day,index}})
}
document.addEventListener('click',async event=>{
  const target=event.target.closest('button[data-action]')
  if(!target||!state)return
  const {action,value}=target.dataset
  const s=state.active
  const q=s?.questions[s.index]
  if(action.startsWith('db-')){await settingsAction(action,value,ctx());return}
  if(action==='road-review'){
    const review=reviewScenes[Number(value)]
    showModal('<div class="road"></div>'+explain(review))
    return playRoad(modalBody.querySelector('.road'),review,true)
  }
  if(action==='zoom'){const img=target.querySelector('img');return showModal(button('Увеличить ×2','zoom-scale')+'<div class="zoom-box"><img class="zoom" src="'+esc(img.src)+'" alt="'+esc(img.alt)+'"></div>')}
  if(action==='zoom-scale'){const box=modalBody.querySelector('.zoom-box');const enlarged=box.classList.toggle('enlarged');target.textContent=enlarged?'Уменьшить':'Увеличить ×2';target.setAttribute('aria-pressed',enlarged);return}
  if(action==='error-run'){const filter=value==='selected'?errorGroup:value;const category=value==='selected'?errorTopic||undefined:undefined;const ids=mistakeList(bank(),state.progress,{filter,category}).map(q=>q.id);if(!ids.length)return notify('В этой группе пока нет вопросов.');return start('mistakes',{filter,category,ids,size:['recent','hard'].includes(value)?Math.min(10,ids.length):ids.length})}
  if(action==='archive-menu'||action==='start'&&value==='archive'){
    const all=bank().filter(q=>/^archive-r\d{2}-q\d{2}$/.test(q.id))
    const disputed=all.filter(q=>q.reviewOnly)
    return showModal('<h2>Мои вопросы с иллюстрациями</h2><p>'+all.length+' карточек. Ответы взяты из вашего архива.</p><div class="actions">'+button('Все разделы','archive-run','all','primary')+Array.from({length:8},(_,i)=>button('Раздел '+(i+1),'archive-run',String(i+1))).join('')+'</div><h3>Требуют сверки · '+disputed.length+'</h3>'+disputed.map(q=>'<details><summary>'+esc(q.text)+'</summary>'+staticFigure(q)+explain(q)+'</details>').join(''))
  }
  if(action==='archive-run'){
    modal.close()
    return start('archive',value==='all'?{}:{ids:bank().filter(q=>q.id.startsWith('archive-r'+value.padStart(2,'0')+'-')).map(q=>q.id)})
  }
  if(action==='start')return start(value)
  if(action==='instructor'){
    const next=nextAppointment(dateKey())
    return start(instructorMode(bank(),state.progress,{missedMode:next?.at<=Date.now()?next.entry[3]:null}))
  }
  if(action==='replace'){const {mode,settings}=JSON.parse(value);return begin(mode,settings)}
  if(action==='plan')return startPlan(Number(value))
  if(action==='resume'){if(modal.open)modal.close();location.hash='run';render();return}
  if(action==='tests'){location.hash='tests';return}
  if(action==='topics')return showModal('<h2>Тренировка по теме</h2><div class="modes">'+categories.map(cat=>button(cat,'topic',cat)).join('')+'</div>')
  if(action==='topic'){modal.close();return start('topic',{category:value})}
  if(!s)return
  if(s.deadline && Date.now()>=s.deadline)return finish()
  if(action==='mastery-understood' && q.masteryStage===0){
    if(advanceMastery(state.progress,q,0))return begin('mastery',{})
  }
  if(action==='confidence' && !MODES[s.mode].exam && Object.hasOwn(s.answers,s.index)){
    const feedback=(s.feedback ||= {})[s.index] ||= {}
    feedback.confidence=value
    recordFeedback(state.progress,q,s.answers[s.index],value,feedback.reason,q.masteryStage)
  }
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
      const correct=recordAnswer(state.progress,q,response,{elapsedMs,selfMiss:response===null,recall:MODES[s.mode].recall || q.masteryStage===2})
      if(q.masteryStage!=null && correct)advanceMastery(state.progress,q,q.masteryStage)
      if(!correct)((s.feedback ||= {})[s.index] ||= {}).reason=state.progress.items[q.id].lastReason
      if(!MODES[s.mode].exam && s.mode!=='archive' && s.mode!=='animated' && s.mode!=='destroy' && s.mode!=='mastery' && !s.planSlot){
        const pending=s.questions.slice(s.index+1)
        const ready=bank().find(item=>{
          const progress=state.progress.items[item.id]
          return item.verified && item.options.length===4 && Number.isInteger(progress?.dueAfter) &&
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
  if(action==='goto')(main.querySelector('.road')||main.querySelector('.question h2'))?.scrollIntoView({block:'nearest'})
  if(action==='answer'||action==='goto')main.querySelector('.question h2')?.setAttribute('tabindex','-1')
  if(action==='answer'||action==='goto')main.querySelector('.question h2')?.focus({preventScroll:true})
})
document.addEventListener('change',event=>{
  if(event.target.matches('[data-period]')){period=event.target.value;return render()}
  if(event.target.matches('[data-error-group]')){errorGroup=event.target.value;return render()}
  if(event.target.matches('[data-error-topic]')){errorTopic=event.target.value;return render()}
  if(event.target.matches('[data-error-reason]')){
    const session=state.active
    const question=session?.questions[session.index]
    if(!question || MODES[session.mode].exam || !Object.hasOwn(session.answers,session.index))return
    const feedback=(session.feedback ||= {})[session.index] ||= {}
    feedback.reason=event.target.value
    recordFeedback(state.progress,question,session.answers[session.index],null,feedback.reason)
    save()
    return
  }
})
document.addEventListener('input',event=>{
  if(!event.target.matches('[data-recall-draft]')||!state.active)return
  (state.active.drafts ||= {})[state.active.index]=event.target.value.slice(0,1500)
  save()
})
function applyTheme(mode) {
  document.documentElement.dataset.theme=mode
  localStorage.setItem('pdd-theme',mode)
  document.querySelector('#theme').textContent=mode==='dark'?'Светлая тема':'Тёмная тема'
}
applyTheme(localStorage.getItem('pdd-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))
document.querySelector('#theme').onclick=()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark')
let readingSince=null
function trackStudy(){
  const now=Date.now()
  if(readingSince!==null && state){
    addStudyTime(state.progress,readingSince,now)
    save()
  }
  readingSince=state && !document.hidden && (route()==='run'&&state.active||route()==='result'&&result)?now:null
}
document.addEventListener('visibilitychange',trackStudy)
window.addEventListener('pagehide',()=>{trackStudy();readingSince=null})
setInterval(trackStudy,30000)
function routeUpdate() {
  if(!state)return
  trackStudy()
  const planLink=/^#plan-([0-6])$/.exec(location.hash)
  if(planLink){
    window.history.replaceState(null,'','#home')
    render()
    startPlan(Number(planLink[1]))
    return
  }
  render()
  window.scrollTo(0,0)
  main.focus({preventScroll:true})
}
window.addEventListener('hashchange',routeUpdate)
setInterval(tick,250)
async function init() {
  const fetchBank=async path=>{
    const response=await fetch(path)
    if(!response.ok)throw new Error('Не удалось загрузить '+path)
    return response.json()
  }
  const [text,visual,saved,illustrations,animated,archive]=await Promise.all([fetchBank('questions.json'),fetchBank('visual.json'),loadState(),fetchBank('illustrations.json'),fetchBank('animated.json'),fetchBank('archive.json')])
  const parsed=validateImport([...text,...visual,...animated,...archive].map(q=>({...q,image:illustrations[q.id]||q.image,ruleLink:q.ruleLink||q.ruleUrl||q.source})))
  if(parsed.errors.length)throw new Error(parsed.errors.join(' '))
  original=parsed.questions
  state=saved || {progress:newProgress(),custom:[],hidden:[],plan:{},materials:[],active:null}
  upgradeSession(state.active,bank())
  if(state.progress.studyBaseline===undefined)state.progress.studyBaseline=Object.values(state.progress.items).reduce((n,i)=>n+(i.elapsedMs||0),0)
  if(state.planVersion!==2){
    for(const [day,entries] of Object.entries(state.plan ?? {})){
      if(day!==examDay())state.plan[day]=Object.fromEntries([0,2,4,5]
        .map((target,prior)=>[target,entries[prior]]).filter(([,checked])=>checked))
    }
    state.planVersion=2
    save()
  }
  routeUpdate()
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>notify('Офлайн-установка недоступна на этом адресе.'))
}
init().catch(error=>{console.error(error);main.textContent='Ошибка загрузки. Запустите локальный сервер и обновите страницу.'})

