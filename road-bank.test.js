import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {selectQuestions,validateImport,prepareQuestion,newProgress} from './engine.js'
import {validScene,pose} from './scene-data.js'
const load=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'))
test('Архив сохраняет ключ и связывает каждую карточку со своим рисунком',async()=>{
 const rows=await load('archive.json')
 assert.equal(rows.length,219)
 assert.deepEqual(validateImport(rows).errors,[])
 for(const q of rows){
   assert.equal(q.options.length,4)
   assert.equal(q.image,'scenes/'+q.id+'.webp')
   assert.equal((await readFile(new URL(q.image,import.meta.url))).toString('ascii',8,12),'WEBP')
   const shuffled=prepareQuestion(q)
   assert.equal(shuffled.options[shuffled.correct],q.options[q.correct])
 }
 const session=selectQuestions(rows,'archive',newProgress(),{size:219})
 assert.equal(session.length,rows.filter(q=>!q.reviewOnly).length)
 assert.equal(selectQuestions(rows,'exam',newProgress()).length,0)
})
test('Дорожные сцены согласуют окончание условия с началом разбора',async()=>{
 const rows=await load('animated.json')
 assert.ok(rows.length>=10)
 for(const q of rows){
   assert.ok(validScene(q.scene),q.id)
   assert.equal(q.options.length,4)
   for(const a of q.scene.actors){
     const end=pose(a.intro,a.intro.at(-1)[0]),start=pose(a.solution,0)
     assert.ok(Math.hypot(end.x-start.x,end.z-start.z)<0.02,q.id)
   }
 }
})
