import * as T from './vendor/three.module.min.js'
import { actor } from './models3d.js'
import { road } from './road3d.js'
import { pose } from './scene-data.js'

export function mountPlayer(host,q,reveal){
  const config=q.scene
  const stage=document.createElement('div')
  stage.className='road-stage'
  const controls=document.createElement('div')
  controls.className='road-controls'
  controls.innerHTML='<button type="button" data-play>Пауза</button><button type="button" data-reset>Повтор</button><select aria-label="Скорость"><option value=".5">×0,5</option><option selected value="1">×1</option><option value="1.5">×1,5</option><option value="2">×2</option></select><button type="button" data-full>На весь экран</button>'
  const caption=document.createElement('strong')
  caption.className='road-caption'
  caption.textContent=reveal?'Разбор движения':'Условие задачи'
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'})
  const scene=new T.Scene()
  scene.background=new T.Color(0xbad1d6)
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const camera=new T.OrthographicCamera(-20,20,15,-15,0.1,160)
  const sun=new T.DirectionalLight(0xfff0d4,2.25)
  sun.position.set(-17,34,12)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-28,right:28,top:28,bottom:-28,far:90})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.bias=-0.0003
  scene.add(sun,new T.HemisphereLight(0xeaf7ff,0xc1ae90,1.8))
  const updateRoad=road(T,scene,config)
  const phase=reveal?'solution':'intro'
  const cast=config.actors.map(a=>{
    const model=actor(T,a.type,a.color)
    scene.add(model)
    const box=new T.Box3().setFromObject(model)
    const tag=document.createElement('span')
    tag.className='road-label'
    tag.textContent=a.label||''
    if(a.label)stage.append(tag)
    return {a,model,tag,height:box.max.y,half:Math.max(1,box.max.z)}
  })
  const duration=Math.max(3,...cast.map(({a})=>a[phase].at(-1)[0]))
  stage.prepend(renderer.domElement)
  host.replaceChildren(caption,stage,controls)
  renderer.domElement.setAttribute('aria-label',q.text)
  const play=controls.querySelector('[data-play]')
  const full=controls.querySelector('[data-full]')
  const speed=controls.querySelector('select')
  let time=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches
  if(!playing&&!reveal)time=duration
  let frame=0,last=0,width=0,height=0
  const view=new T.Vector3(...(config.camera||[17,25,24])).normalize()
  const right=new T.Vector3(view.z,0,-view.x).normalize()
  const up=new T.Vector3().crossVectors(view,right)
  const projected=new T.Vector3()
  const focusPost=[...(config.lights||[]),...(config.signs||[])].find(p=>view.x*Math.sin(p.angle*Math.PI/180)+view.z*Math.cos(p.angle*Math.PI/180)>0)
  const officer=cast.find(o=>o.a.type==='officer')
  const focus=focusPost?new T.Vector3(focusPost.x,2.1,focusPost.z):officer?new T.Vector3(officer.a.intro[0][1],1.1,officer.a.intro[0][2]):null
  // Fit the approach and decision point, allowing departing vehicles to leave the shot.
  const bounds=new T.Box2()
  function include(x,y,z){
    projected.set(x,y,z)
    bounds.expandByPoint(new T.Vector2(projected.dot(right),projected.dot(up)))
  }
  include(0,0,0)
  for(const {a,height,half} of cast)for(const [,x,z,heading] of a.intro){
    const radians=heading*Math.PI/180
    for(const side of [-1,1])for(const y of [0,height+1])include(x+side*half*Math.sin(radians),y,z+side*half*Math.cos(radians))
  }
  for(const p of [...config.signs||[],...config.lights||[]])include(p.x,3,p.z)
  const center=bounds.getCenter(new T.Vector2()),size=bounds.getSize(new T.Vector2())
  const target=right.clone().multiplyScalar(center.x).addScaledVector(up,center.y)
  const aim=new T.Vector3()
  function draw(){
    if(!width||!height)return
    const aspect=width/height
    const span=Math.max(16,size.y+6,(size.x+6)/aspect)
    const f=reveal?1:Math.min(1,time/1.8)
    const smooth=f*f*(3-2*f)
    aim.copy(focus||target).lerp(target,smooth)
    const scale=(focus?5:span*.83)*(1-smooth)+span*smooth
    camera.position.copy(aim).addScaledVector(view,68)
    camera.lookAt(aim)
    camera.top=scale/2;camera.bottom=-camera.top
    camera.right=camera.top*aspect;camera.left=-camera.right
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    updateRoad(time,reveal)
    for(const {a,model,tag,height:top} of cast){
      const p=pose(a[phase],time)
      model.position.set(p.x,0,p.z)
      model.rotation.y=p.heading
      model.userData.animate(time,reveal&&time>=a.indicatorUntil?null:a.indicator,!p.moving,p.moving,a.gesture)
      projected.set(p.x,top+.25,p.z).project(camera)
      tag.style.left=((projected.x+1)*50)+'%'
      tag.style.top=((1-projected.y)*50)+'%'
    }
    renderer.render(scene,camera)
    play.textContent=playing?'Пауза':'Пуск'
    host.dataset.phase=phase
  }
  function resize(){
    width=stage.clientWidth;height=stage.clientHeight
    if(width&&height){renderer.setSize(width,height,false);draw()}
  }
  function animate(now){
    frame=0
    if(!playing||document.hidden)return
    if(!last||now-last>=31){
      time=Math.min(duration,time+(last?Math.min(.16,(now-last)/1000)*Number(speed.value):0))
      last=now
      playing=time<duration
      draw()
    }
    if(playing)frame=requestAnimationFrame(animate)
  }
  function refresh(){
    cancelAnimationFrame(frame);last=0
    draw()
    if(playing&&!document.hidden)frame=requestAnimationFrame(animate)
  }
  play.onclick=()=>{if(time>=duration)time=0;playing=!playing;refresh()}
  controls.querySelector('[data-reset]').onclick=()=>{time=0;playing=true;refresh()}
  function toggleFull(){
    const active=host.classList.toggle('road-full')
    full.textContent=active?'Свернуть':'На весь экран'
    document.body.classList.toggle('road-open',active)
    resize()
  }
  full.onclick=toggleFull
  function escape(e){if(e.key==='Escape'&&host.classList.contains('road-full')){e.preventDefault();toggleFull()}}
  document.addEventListener('keydown',escape)
  document.addEventListener('visibilitychange',refresh)
  const observer=new ResizeObserver(resize)
  observer.observe(stage)
  resize();refresh()
  return ()=>{
    cancelAnimationFrame(frame)
    observer.disconnect()
    document.removeEventListener('visibilitychange',refresh)
    document.removeEventListener('keydown',escape)
    document.body.classList.remove('road-open')
    const resources=new Set()
    scene.traverse(node=>{
      if(node.isInstancedMesh)node.dispose()
      if(node.geometry)resources.add(node.geometry)
      for(const m of [node.material].flat().filter(Boolean)){
        resources.add(m)
        for(const prop of Object.values(m))if(prop?.isTexture)resources.add(prop)
      }
    })
    resources.forEach(r=>r.dispose())
    sun.shadow.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
