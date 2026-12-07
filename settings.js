import { visionView, visionAction } from './vision.js'
import { reminderView, reminderAction } from './reminder.js'
import { validateImport, normalizedQuestion } from './engine.js'
export const categories = ['Общие положения ПДД','Обязанности водителей','Дорожные знаки','Дополнительные таблички','Дорожная разметка','Светофоры','Регулировщик','Перекрёстки','Приоритет движения','Трамваи','Маневрирование','Перестроение','Обгон','Скоростные ограничения','Остановка и стоянка','Железнодорожные переезды','Автомагистрали','Жилые зоны','Буксировка','Перевозка пассажиров','Перевозка грузов','Технические неисправности','Световые приборы','Первая помощь','Безопасность движения','Числовые нормативы','Пешеходы и пассажиры','Велосипеды и гужевой транспорт','Учебная езда']
const pull = (name, data) => {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function settingsView(ctx) {
  const {state,bank,esc,head,button}=ctx
  const verified=bank.filter(q=>q.verified).length
  return head('Настройки','База вопросов, учебные материалы и резервные копии.')+
    '<div class="board tools-board">'+visionView(ctx)+reminderView(ctx)+'</div>'+
    '<section class="card"><h2>База вопросов</h2><p>'+bank.length+' заданий · '+verified+' проверенных · '+bank.filter(q=>q.image).length+' со схемами или изображениями</p>'+
    '<div class="actions">'+button('Добавить вопрос','db-edit','','primary')+button('Импорт JSON','db-import')+button('Экспорт JSON','db-export')+button('Проверить базу','db-audit')+'</div>'+
    '<label for="db-search">Найти вопрос</label><input id="db-search" type="search" placeholder="Текст или категория" style="width:100%;margin:7px 0">'+
    '<div class="scroll"><table><thead><tr><th>Вопрос</th><th>Категория</th><th>Правка</th></tr></thead><tbody>'+bank.map(q=>'<tr data-qrow><td>'+esc(q.text)+(q.verified?'':q.id.startsWith('archive-r')?' <small class="muted">Архив</small>':' <small class="muted">Черновик</small>')+'</td><td>'+esc(q.category)+'</td><td>'+button('Изменить','db-edit',q.id)+'</td></tr>').join('')+'</tbody></table></div></section>'+
    '<div class="board"><section class="card"><h2>Материалы для разбора</h2><p>Добавьте скриншот, изображение или файл субтитров. Материалы можно открыть и перенести сведения в карточку вопроса.</p>'+
    '<div class="actions">'+button('Добавить материалы','db-material')+'</div>'+state.materials.map((material,i)=>'<div class="topic-row">'+esc(material.name)+button('Открыть','db-open',i)+button('Убрать','db-material-confirm',i)+'</div>').join('')+'</section>'+
    '<section class="card"><h2>Резервная копия</h2><p>Скачайте историю, список повторений, план и добавленные учебные материалы. Копию можно перенести в Safari.</p><div class="actions">'+button('Скачать копию','db-backup')+button('Загрузить копию','db-restore')+'</div></section></div>'
}
function chooseFile(accept) {
  return new Promise(resolve=>{
    const input=document.createElement('input')
    input.type='file'
    input.accept=accept
    input.onchange=()=>resolve(input.files[0])
    input.oncancel=()=>resolve(null)
    input.click()
  })
}
function asData(file) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
  })
}
const imageTypes=['image/png','image/jpeg','image/webp','image/gif']
const imageAccept=imageTypes.join(',')
const limitedImage = value => typeof value==='string' && value.length<=4_000_000 && /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(value)
function editor(q,context,{draftIndex}={}) {
  const {esc,showModal,button,state}=context
  const id=q?.id ?? 'local-'+crypto.randomUUID()
  const available=[...new Set([...categories,...(q?[q.category]:[])])]
  showModal('<h2>'+(q?'Редактировать вопрос':'Новый вопрос')+'</h2><form class="fields" id="question-form">'+
   '<label>Текст вопроса<textarea name="text" required maxlength="2000">'+esc(q?.text)+'</textarea></label>'+
   '<label>Категория<select name="category">'+available.map(c=>'<option '+(c===q?.category?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label>'+
   '<label>Сложность<select name="difficulty">'+[['easy','Лёгкая'],['medium','Средняя'],['hard','Сложная']].map(([key,label])=>'<option value="'+key+'" '+(key===q?.difficulty?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
   '<label>Варианты, каждый с новой строки<textarea rows="4" name="options" required>'+esc(q?.options.join('\n'))+'</textarea></label>'+
   '<label>Номер правильного варианта (с 1)<input name="correct" type="number" required min="1" max="8" value="'+(draftIndex!==undefined?'':q?q.correct+1:1)+'"></label>'+
   '<label>Объяснение<textarea name="explanation" required>'+esc(q?.explanation)+'</textarea></label>'+
   '<label>Источник (HTTPS)<input name="source" type="url" value="'+esc(q?.source)+'"></label>'+
   '<label>Пункт правил<input name="rule" value="'+esc(q?.rule)+'"></label>'+
   '<label>Ссылка на правило (HTTPS)<input name="ruleLink" type="url" value="'+esc(q?.ruleLink)+'"></label>'+
   '<label>Таймкод<input name="timecode" value="'+esc(q?.timecode)+'"></label>'+
   '<label>Дата проверки<input name="checked" type="date" value="'+esc(q?.checked)+'"></label>'+
   '<label><span>Подтверждаю проверку ответа по источнику</span><input type="checkbox" name="verified" '+(q?.verified?'checked':'')+'></label>'+
   '<label><span>Перемешивать варианты ответов</span><input type="checkbox" name="shuffle" '+(q?.shuffle!==false?'checked':'')+'></label>'+
   '<label>Загрузить изображение<input type="file" name="image" accept="'+imageAccept+'"></label>'+
   '<label>Взять изображение из материалов<select name="material"><option value="">Выбрать при необходимости</option>'+state.materials.map((m,i)=>m.image?'<option value="'+i+'">'+esc(m.name)+'</option>':'').join('')+'</select></label>'+
   (q?.image?'<label><span>Убрать текущее изображение</span><input type="checkbox" name="removeImage"></label>':'')+
   '<p class="bad" id="editor-error" role="alert"></p><div class="actions"><button class="primary">Сохранить вопрос</button>'+
   (q&&draftIndex===undefined?button('Удалить','db-remove-confirm',id).replace('<button ','<button type="button" '):'')+'</div></form>')
  document.querySelector('#question-form').onsubmit=async event=>{
    event.preventDefault()
    try{
      const entries=new FormData(event.target)
      const row=Object.fromEntries(entries)
      const file=row.image
      const picked=row.material!==''?state.materials[Number(row.material)]?.image:null
      let image=row.removeImage?undefined:q?.image
      if(picked)image=picked
      if(file.size){
        if(!imageTypes.includes(file.type)||file.size>2_800_000)throw new Error('Выберите PNG, JPEG, WebP или GIF до 2,8 МБ.')
        image=await asData(file)
      }
      if(entries.has('verified') && row.options.split(/\r?\n/).filter(line=>line.trim()).length!==4)throw new Error('Для теста нужны ровно четыре варианта ответа.')
      if(draftIndex!==undefined&&entries.has('verified')){
        const ruleURL=URL.canParse(row.ruleLink)?new URL(row.ruleLink):null
        if(!ruleURL||ruleURL.protocol!=='https:'||!['adilet.zan.kz','old.adilet.zan.kz','law.gov.kz','www.gov.kz','gov.kz'].includes(ruleURL.hostname)){
          throw new Error('Укажи ссылку на официальный текст ПДД или профильный документ.')
        }
        row.source ||= row.ruleLink
      }
      const {questions,errors}=validateImport([{...row,id,image,scene:q?.scene,options:row.options.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),correct:Number(row.correct)-1,verified:entries.has('verified'),shuffle:entries.has('shuffle')}])
      if(errors.length)throw new Error(errors[0])
      if(context.bank.some(item=>item.id!==id&&normalizedQuestion(item.text)===normalizedQuestion(row.text)))throw new Error('В базе уже есть вопрос с таким текстом.')
      state.custom=state.custom.filter(item=>item.id!==id).concat(questions)
      state.hidden=state.hidden.filter(hidden=>hidden!==id)
      if(draftIndex!==undefined)state.vision.splice(draftIndex,1)
      await context.save()
      context.modal.close()
      context.render()
      context.notify('Вопрос сохранён.')
    }catch(error){document.querySelector('#editor-error').textContent=error.message}
  }
}
function isObject(value){return value && typeof value==='object'&&!Array.isArray(value)}
function validProfile(profile) {
  if(!isObject(profile)||!Array.isArray(profile.custom)||!Array.isArray(profile.hidden)||!isObject(profile.plan)||!Array.isArray(profile.materials))return false
  const progress=profile.progress
  if(!isObject(progress)||!isObject(progress.items)||!Array.isArray(progress.history)||!Number.isInteger(progress.answers)||progress.answers<0)return false
  if(Object.keys(progress.items).some(id=>!/^[-a-z0-9_]{1,80}$/i.test(id)||Object.hasOwn(Object.prototype,id)||!isObject(progress.items[id])))return false
  if(progress.events!==undefined && (!Array.isArray(progress.events)||progress.events.some(e=>!isObject(e)||typeof e.id!=='string'||!Number.isFinite(e.at)||Math.abs(e.at)>8.64e15||typeof e.correct!=='boolean'||!Number.isFinite(e.elapsedMs)||e.elapsedMs<0)))return false
  if(profile.materials.some(m=>!isObject(m)||typeof m.name!=='string'||(m.image?!limitedImage(m.image):typeof m.text!=='string')))return false
  if(profile.hidden.some(id=>typeof id!=='string')||validateImport(profile.custom,{allowLegacy:true}).errors.length)return false
  return progress.history.every(entry=>isObject(entry)&&Number.isInteger(entry.score)&&entry.score>=0&&entry.score<=40&&entry.total===40&&Number.isFinite(entry.at)&&Array.isArray(entry.details)&&entry.details.every(d=>d?.q&&validateImport([d.q],{allowLegacy:true}).errors.length===0))
}
let pendingRestore
export async function settingsAction(action,value,ctx) {
  const {state,bank,esc,button,modal,notify,render,save,showModal}=ctx
  try{
    if(action.startsWith('db-vision-'))return await visionAction(action,value,ctx,editor,pull)
    if(action.startsWith('db-reminder-'))return await reminderAction(action,ctx)
    if(action==='db-edit')return editor(bank.find(q=>q.id===value),ctx)
    if(action==='db-remove-confirm')return showModal('<h2>Удалить вопрос?</h2><p>История ответов сохранится.</p>'+button('Подтвердить удаление','db-remove',value))
    if(action==='db-material-confirm')return showModal('<h2>Убрать материал?</h2>'+button('Убрать из списка','db-material-remove',value))
    if(action==='db-export')return pull('pdd-questions.json',bank)
    if(action==='db-backup')return pull('pdd-backup.json',{version:1,profile:{...state,active:null}})
    if(action==='db-remove'){
      state.custom=state.custom.filter(q=>q.id!==value)
      if(!state.hidden.includes(value))state.hidden.push(value)
    }
    if(action==='db-material-remove')state.materials.splice(Number(value),1)
    if(action==='db-audit'){
      const seen=new Set()
      const dup=bank.filter(q=>{const text=normalizedQuestion(q.text);if(seen.has(text))return true;seen.add(text);return false})
      const missing=(await Promise.all(bank.filter(q=>q.image).map(q=>new Promise(resolve=>{
        const img=new Image()
        img.onload=()=>resolve(null)
        img.onerror=()=>resolve(q)
        img.src=q.image
      })))).filter(Boolean)
      const incomplete=bank.filter(q=>!q.text||!q.explanation||!q.options?.[q.correct]||(q.verified&&(!q.source||!q.rule||!q.checked)))
      return showModal('<h2>Проверка базы</h2>'+[['Дубликаты',dup],['Недоступные изображения',missing],['Неполные карточки',incomplete]].map(([label,rows])=>'<p>'+label+' · '+rows.length+'</p>'+rows.slice(0,25).map(q=>'<p>'+esc(q.id)+' · '+esc(q.text)+'</p>').join('')).join(''))
    }
    if(action==='db-open'){
      const m=state.materials[Number(value)]
      return showModal('<h2>'+esc(m.name)+'</h2>'+(m.image?'<img class="zoom" src="'+esc(m.image)+'" alt="Импортированный материал">':'<textarea readonly rows="18" style="width:100%" aria-label="Содержимое субтитров">'+esc(m.text)+'</textarea>'))
    }
    if(action==='db-material'){
      const file=await chooseFile(imageAccept+',.srt,.vtt,.txt')
      if(!file)return
      if(file.size>2_800_000)throw new Error('Размер файла превышает 2,8 МБ.')
      if(imageTypes.includes(file.type))state.materials.push({name:file.name,image:await asData(file)})
      else if(/\.(srt|vtt|txt)$/i.test(file.name))state.materials.push({name:file.name,text:await file.text()})
      else throw new Error('Поддерживаются PNG, JPEG, WebP, GIF, SRT, VTT и TXT.')
    }
    if(action==='db-import'||action==='db-restore'){
      const file=await chooseFile('.json,application/json')
      if(!file)return
      if(file.size>40_000_000)throw new Error('Файл превышает 40 МБ.')
      const parsed=JSON.parse(await file.text())
      if(action==='db-restore'){
        if(parsed.version!==1||!validProfile(parsed.profile))throw new Error('Некорректная резервная копия PDD 40/40.')
        pendingRestore=parsed.profile
        return showModal('<h2>Восстановить резервную копию?</h2><p>Данные из файла заменят текущий профиль. Перед заменой можно скачать текущую копию.</p>'+button('Восстановить','db-restore-confirm')+' '+button('Скачать текущую копию','db-backup'))
      }
      const {questions,errors}=validateImport(parsed)
      if(errors.length)throw new Error(errors.slice(0,3).join(' '))
      const ids=new Set(bank.map(q=>q.id))
      const texts=new Set(bank.map(q=>normalizedQuestion(q.text)))
      const unique=questions.filter(q=>!ids.has(q.id)&&!texts.has(normalizedQuestion(q.text)))
      state.custom.push(...unique)
      notify('Импортировано: '+unique.length+'. Пропущено дубликатов: '+(questions.length-unique.length)+'.')
    }
    if(action==='db-restore-confirm'){
      if(!pendingRestore)return
      Object.assign(state,pendingRestore,{active:null})
      pendingRestore=null
    }
    await save()
    if(modal.open)modal.close()
    render()
  }catch(error){notify(error.message)}
}
document.addEventListener('input',event=>{
  if(event.target.id!=='db-search')return
  const term=event.target.value.trim().toLocaleLowerCase('ru')
  document.querySelectorAll('[data-qrow]').forEach(row=>row.hidden=!row.textContent.toLocaleLowerCase('ru').includes(term))
})


