const accept = '.jpg,.jpeg,.png,.webp,.bmp,.mp4,.mov,.mkv,.webm,.avi'
const local = ['127.0.0.1','localhost'].includes(location.hostname) && location.port==='8040'
const safeImage = value => typeof value==='string' && value.length<=3_800_000 &&
  /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value)
const timeLabel = seconds => {
  const whole=Math.floor(seconds)
  return [Math.floor(whole/60),whole%60].map(x=>String(x).padStart(2,'0')).join(':')
}
function httpSource(value) {
  if (!value) return ''
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Укажите обычную HTTPS-ссылку на источник.')
  return url.href
}
function clean(row) {
  if (!row || typeof row!=='object') throw new Error('Некорректная карточка OCR.')
  const cut=(value, limit)=>typeof value==='string'?value.trim().slice(0,limit):''
  const options=Array.isArray(row.options)?row.options.slice(0,8).map(x=>cut(x,1000)).filter(Boolean):[]
  return {id:'vision-'+crypto.randomUUID(), text:cut(row.text,2000), options, raw:cut(row.raw,8000),
    correctHint:Number.isInteger(row.correctHint)&&row.correctHint>=0&&row.correctHint<options.length?row.correctHint:null,
    frame:safeImage(row.frame)?row.frame:'', evidenceFrame:safeImage(row.evidenceFrame)?row.evidenceFrame:'',image:safeImage(row.image)?row.image:'',
    ocr:Number.isFinite(row.ocr)?Math.max(0,Math.min(100,row.ocr)):0,
    source:httpSource(cut(row.source,2048)),name:cut(row.name,300),
    seconds:Number.isFinite(row.seconds)?Math.max(0,row.seconds):0, answerAt:Number.isFinite(row.answerAt)?Math.max(0,row.answerAt):null}
}
const key = row => (row.text || row.raw).toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim()

async function append(ctx, rows) {
  const drafts=ctx.state.vision ||= []
  const seen=new Map(drafts.map(row=>[key(row),row]))
  let count=0
  for (const row of rows.map(clean)) {
    const id=key(row)
    if (!id) continue
    const earlier=seen.get(id)
    if (earlier) {
      if (earlier.correctHint===null&&row.correctHint!==null&&earlier.options.join('\n')===row.options.join('\n')) {
        earlier.correctHint=row.correctHint
        earlier.answerAt=row.answerAt??row.seconds
        earlier.evidenceFrame=row.evidenceFrame||row.frame
      }
      continue
    }
    if (drafts.length>=180) break
    drafts.push(row)
    seen.set(id,row)
    count++
  }
  await ctx.save()
  return count
}

export function visionView({state,esc,button}) {
  return '<section class="card"><h2>Визуальный импорт</h2><p class="muted">OCR обрабатывает разрешённые материалы на твоём компьютере. Перед добавлением сверь текст, варианты, изображение и ответ по официальным ПДД.</p>'+
    '<form id="vision-form" class="fields"><label>Ссылка на источник, если есть<input id="vision-source" type="url" placeholder="https://…"></label>'+
    '<label>Начальный таймкод, секунд<input id="vision-offset" type="number" min="0" step="1" value="0"></label>'+
    '<label>Интервал кадров<select id="vision-frequency"><option value="1">1 секунда</option><option value="2" selected>2 секунды</option><option value="3">3 секунды</option></select></label>'+
    '<label>Локальные видео или кадры<input id="vision-files" type="file" multiple accept="'+accept+'" '+(!local?'disabled':'')+'></label>'+
    (local?'<label>Папка с последовательностью кадров<input id="vision-folder" type="file" webkitdirectory multiple></label>':'<p>Для OCR запусти start-ocr.cmd на Windows. Сюда можно перенести JSON с черновиками.</p>')+
    '<label>Импортировать JSON черновиков OCR<input id="vision-json" type="file" accept=".json,application/json"></label>'+
    '</form><p id="vision-status" role="status"></p><div class="actions">'+
    (local?button('Распознать выбранные файлы','db-vision-run','','primary'):'')+
    button('Загрузить JSON черновиков','db-vision-load')+button('Скачать JSON черновиков','db-vision-export')+'</div>'+
    '<h3>Очередь проверки · '+(state.vision?.length||0)+'</h3>'+
    (state.vision||[]).map((row,i)=>'<div class="topic-row">'+esc(row.text||'Не удалось выделить вопрос')+' · '+esc(timeLabel(row.seconds))+
      button('Сверить','db-vision-open',i)+button('Отклонить','db-vision-reject-confirm',i)+'</div>').join('')+'</section>'
}
export async function visionAction(action,value,ctx,editor,download) {
  const {state,showModal,button,esc,notify,modal}=ctx
  const status=document.querySelector('#vision-status')
  if(action==='db-vision-run'){
    if(!local)return
    const files=[...document.querySelector('#vision-files').files,...document.querySelector('#vision-folder').files]
      .sort((a,b)=>a.name.localeCompare(b.name,'ru',{numeric:true}))
    if(!files.length||files.length>45)throw new Error('Выбери от 1 до 45 файлов за один запуск.')
    const source=httpSource(document.querySelector('#vision-source').value)
    const interval=Number(document.querySelector('#vision-frequency').value)
    const offset=Math.max(0,Number(document.querySelector('#vision-offset').value)||0)
    const control=document.querySelector('[data-action=db-vision-run]')
    control.disabled=true
    let count=0
    const errors=[]
    try {
      for(const [index,file] of files.entries()){
        status.textContent='Обработка '+(index+1)+' из '+files.length+' · '+file.name
        try {
          const type=/\.[a-z0-9]+$/i.exec(file.name)?.[0]||''
          const response=await fetch('api/visual-import',{method:'POST',body:file,
            headers:{'X-PDD-Local':'1','X-PDD-Type':type,'X-PDD-Interval':String(interval)}})
          const data=await response.json().catch(()=>({error:'Открой тренажёр через start-ocr.cmd.'}))
          if(!response.ok)throw new Error(data.error)
          const still=/^\.(jpe?g|png|webp|bmp)$/i.test(type)
          count+=await append(ctx,data.drafts.map(row=>({...row,name:file.name,source,
            seconds:row.seconds+offset+(still?index*interval:0),answerAt:Number.isFinite(row.answerAt)?row.answerAt+offset:null})))
        } catch(error){errors.push(file.name+' — '+error.message)}
      }
      ctx.render()
      document.querySelector('#vision-status').textContent='Добавлено черновиков: '+count+(errors.length?'. '+errors.slice(0,3).join('; '):'')
    } finally {control.disabled=false}
    return
  }
  if(action==='db-vision-load'){
    const file=document.querySelector('#vision-json').files[0]
    if (!file||file.size>45_000_000) throw new Error('Выбери JSON OCR размером до 45 МБ.')
    const data=JSON.parse(await file.text())
    if(data.kind!=='pdd-vision-v1'||!Array.isArray(data.drafts)||data.drafts.length>180)throw new Error('Некорректный JSON с черновиками.')
    const count=await append(ctx,data.drafts)
    ctx.render()
    notify('Добавлено черновиков: '+count)
    return
  }
  if(action==='db-vision-export')return download('pdd-vision-drafts.json',{kind:'pdd-vision-v1',drafts:state.vision||[]})
  const row=state.vision?.[Number(value)]
  if(!row)return
  if(action==='db-vision-reject-confirm')return showModal('<h2>Отклонить черновик?</h2>'+button('Отклонить','db-vision-reject',value))
  if(action==='db-vision-reject'){
    state.vision.splice(Number(value),1)
    await ctx.save()
    modal.close()
    ctx.render()
    return
  }
  if(action==='db-vision-open'){
    const hint=row.correctHint===null?'Выделенный ответ не распознан.':'OCR отметил вариант '+(row.correctHint+1)+'. Проверь по кадру и по ПДД.'
    return showModal('<h2>Сверка кадра</h2><p>'+esc(row.name)+' · '+timeLabel(row.seconds)+' · '+row.ocr+'% оценка OCR</p>'+
      (row.source?'<p><a target="_blank" rel="noopener noreferrer" href="'+esc(row.source)+'">Открыть источник</a></p>':'')+
      (row.frame?'<img class="zoom" src="'+row.frame+'" alt="Целый кадр для сверки">':'')+
      (row.evidenceFrame?'<p>Подсветка варианта · '+timeLabel(row.answerAt??row.seconds)+'</p><img class="zoom" src="'+row.evidenceFrame+'" alt="Кадр с подсветкой ответа">':'')+
      (row.image?'<p>Предполагаемая область дорожной ситуации</p><img class="zoom" src="'+row.image+'" alt="Предложенная обрезка кадра">':'')+
      '<pre style="white-space:pre-wrap">'+esc(row.raw)+'</pre><p>'+hint+'</p>'+
      button('Открыть карточку для проверки','db-vision-card',value,'primary'))
  }
  if(action==='db-vision-card')return editor({id:row.id,text:row.text,options:row.options,source:row.source,
    timecode:timeLabel(row.seconds),image:row.image,verified:false},ctx,{draftIndex:Number(value)})
}
