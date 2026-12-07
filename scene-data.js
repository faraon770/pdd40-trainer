export function validScene(s){
  const finite=n=>Number.isFinite(n)&&Math.abs(n)<=360
  const path=p=>Array.isArray(p)&&p.length>0&&p.length<=200&&p[0]?.[0]===0&&p.every((k,i)=>Array.isArray(k)&&k.length===4&&k.every(finite)&&(!i||k[0]>p[i-1][0]))
  const posts=list=>Array.isArray(list)&&list.length<=24&&list.every(p=>p&&[p.x,p.z,p.angle].every(finite)&&(!p.changes||Array.isArray(p.changes)&&p.changes.length<=40&&p.changes.every(k=>Array.isArray(k)&&finite(k[0])&&typeof k[1]==='string')))
  return !!s&&['straight','multi','t','cross','rail','tram'].includes(s.layout)&&
    (!s.camera||Array.isArray(s.camera)&&s.camera.length===3&&s.camera.every(finite)&&s.camera[1]>0)&&
    posts(s.signs||[])&&posts(s.lights||[])&&posts(s.stopLines||[])&&
    Array.isArray(s.actors)&&s.actors.length>0&&s.actors.length<=16&&s.actors.every(a=>a&&
    ['car','truck','tram','bus','motorcycle','officer','pedestrian'].includes(a.type)&&
    (!a.color||/^#[0-9a-f]{6}$/i.test(a.color))&&(!a.label||typeof a.label==='string'&&a.label.length<=8)&&path(a.intro)&&path(a.solution))
}

export function pose(keys,t){
  let i=1
  while(i<keys.length&&keys[i][0]<=t)i++
  const a=keys[i-1],b=keys[i]||a
  const f=b===a?0:Math.max(0,(t-a[0])/(b[0]-a[0]))
  const angle=((b[3]-a[3]+900)%360)-180
  return {x:a[1]+(b[1]-a[1])*f,z:a[2]+(b[2]-a[2])*f,heading:(a[3]+angle*f)*Math.PI/180,
    moving:a[1]!==b[1]||a[2]!==b[2]}
}
