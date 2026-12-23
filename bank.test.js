import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {validateImport,selectQuestions} from './engine.js'
test('Экзаменационный банк, обязательные иллюстрации и 100 вариантов экзамена',async()=>{
  const load=async name=>JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'))
  const map=await load('illustrations.json')
  const bank=[...await load('questions.json'),...await load('visual.json')].map(q=>({...q,image:map[q.id]||q.image}))
  assert.deepEqual(validateImport(bank).errors,[])
  assert.ok(bank.length>=500)
  for(const q of bank){
    assert.ok(q.verified && q.source && q.rule && q.checked && q.options.length===4,q.id)
    if(['Дорожные знаки','Дополнительные таблички','Дорожная разметка','Регулировщик','Маневрирование','Перекрёстки','Обгон','Перестроение','Остановка и стоянка'].includes(q.category))assert.ok(q.image,q.id)
    if(q.image){
      const data=await readFile(new URL(q.image,import.meta.url))
      if(q.image.endsWith('.webp'))assert.equal(data.toString('ascii',8,12),'WEBP')
      else assert.match(data.toString(),/<svg\b/)
    }
  }
  for(let i=0;i<100;i++){
    const qs=selectQuestions(bank,'exam'),ids=new Set(qs.map(q=>q.id))
    assert.equal(ids.size,40)
    assert.equal(new Set(qs.map(q=>q.category)).size,new Set(bank.map(q=>q.category)).size)
    for(const q of qs){const orig=bank.find(row=>row.id===q.id);assert.equal(q.options[q.correct],orig.options[orig.correct])}
  }
})
