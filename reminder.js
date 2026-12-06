export const slots = [
  ['10:00','Повторение ошибок без подсказок',10,10],
  ['12:00','Повторение нормативов',10,8],
  ['14:00','Изучение слабых тем',20,20],
  ['16:00','Проверка запоминания',8,10],
  ['18:00','Сложные дорожные ситуации',20,20],
  ['21:00','Полноценный пробный экзамен',40,40],
  ['22:00','Разбор ошибок',10,10]
]
const dayAt = (now,tz)=>new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
const utc = time=>new Date(time).toISOString().replace(/[-:]|\.\d{3}/g,'')
const escapeText = value=>String(value).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[;,]/g,'\\$&')
const validTime = input=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input)
const encoder = new TextEncoder()
function fold(line) {
  let part='', bytes=0
  const lines=[]
  for (const char of line) {
    const size=encoder.encode(char).length
    if (bytes+size>75) {lines.push(part);part=' ';bytes=1}
    part+=char
    bytes+=size
  }
  return [...lines,part].join('\r\n')
}

export function buildCalendar({date,times,quietFrom,quietTo,enabled,base,now=Date.now()}) {
  const today=dayAt(now,'Asia/Qyzylorda')
  const end=Date.parse(date)
  const start=Date.parse(today)
  if (!Number.isFinite(end)||end<start||end-start>31*86400000) throw Error('Выбери дату экзамена в пределах 31 дня.')
  if (!enabled) throw Error('Включи экспорт напоминаний.')
  const quiet = time => validTime(quietFrom)&&validTime(quietTo)&&quietFrom!==quietTo&&
    (quietFrom<quietTo?(time>=quietFrom&&time<quietTo):(time>=quietFrom||time<quietTo))
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PDD40//Study Calendar//RU','CALSCALE:GREGORIAN','X-WR-CALNAME:Подготовка к ПДД']
  let events=0
  for(let day=start;day<=end;day+=86400000){
    const key=new Date(day).toISOString().slice(0,10)
    const sequence=day===end?[[slots[0][0],'Лёгкое повторение',10,10]]:slots
    sequence.forEach(([initial,label,count,minutes],i)=>{
      const time=validTime(times?.[i])?times[i]:initial
      const starts=Date.parse(key+'T'+time+':00+05:00')
      if(quiet(time)||starts<=now)return
      const url=new URL('#plan-'+i,base).href
      const description=count+' вопросов · примерно '+minutes+' мин.\nНачать тренировку: '+url
      lines.push('BEGIN:VEVENT','UID:pdd40-'+key+'-'+i+'@pdd40.local','DTSTAMP:'+utc(now),
        'DTSTART:'+utc(starts),'DTEND:'+utc(starts+minutes*60000),'SUMMARY:'+escapeText(label),
        'DESCRIPTION:'+escapeText(description),'URL:'+url,'BEGIN:VALARM','ACTION:DISPLAY',
        'TRIGGER:PT0M','DESCRIPTION:'+escapeText(label+' · '+count+' вопросов · '+minutes+' мин.'),'END:VALARM','END:VEVENT')
      events++
    })
  }
  if(!events)throw Error('До экзамена нет будущих занятий вне тихих часов.')
  return lines.concat('END:VCALENDAR','').map(fold).join('\r\n')
}

export function reminderView({state,esc,button,examDate}) {
  const r=state.reminder||{}
  const date=examDate||''
  return '<section class="card"><h2>Напоминания на iPhone</h2><p>Скачай календарь занятий и импортируй его в отдельный календарь. Уведомления показывает Календарь iPhone.</p><div class="fields" id="reminder-fields">'+
    '<label><span>Включить экспорт напоминаний</span><input id="reminder-enabled" type="checkbox" '+(r.enabled!==false?'checked':'')+'></label>'+
    '<label>Дата экзамена<input id="reminder-date" type="date" value="'+esc(r.date||date)+'"></label>'+
    slots.map(([time,label],index)=>'<label>'+label+'<input type="time" data-clock="'+index+'" value="'+esc(r.times?.[index]||time)+'"></label>').join('')+
    '<label>Начало тихих часов<input id="reminder-from" type="time" value="'+esc(r.quietFrom||'23:00')+'"></label>'+
    '<label>Конец тихих часов<input id="reminder-to" type="time" value="'+esc(r.quietTo||'09:00')+'"></label>'+
    '<label>HTTPS-ссылка тренажёра для открытия занятий<input id="reminder-url" type="url" value="'+esc(r.url|| (location.protocol==='https:'?location.href.split('#')[0]:'https://faraon770.github.io/pdd40-trainer/'))+'"></label></div>'+
    '<div class="actions">'+button('Сохранить расписание','db-reminder-save')+button('Скачать календарь .ics','db-reminder-export','','primary')+'</div></section>'
}

export async function reminderAction(action,ctx){
  const dates=document.querySelector('#reminder-date').value
  const url=new URL(document.querySelector('#reminder-url').value)
  if(url.protocol!=='https:'||url.username||url.password)throw Error('Для календаря нужна HTTPS-ссылка.')
  const values={date:dates,times:[...document.querySelectorAll('[data-clock]')].map(el=>el.value),
    quietFrom:document.querySelector('#reminder-from').value,quietTo:document.querySelector('#reminder-to').value,
    enabled:document.querySelector('#reminder-enabled').checked,url:url.href}
  if(!values.times.every(validTime))throw Error('Укажи время всех занятий.')
  ctx.state.reminder=values
  await ctx.save()
  if(action==='db-reminder-save')return ctx.notify('Расписание сохранено.')
  const ics=buildCalendar({...values,base:url})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=UTF-8'}))
  link.download='pdd40-plan.ics'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}