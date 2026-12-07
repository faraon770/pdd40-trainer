// Dimensions in metres. The centre of an intersection/crossing is the origin.
const radians = degrees => degrees * Math.PI / 180

function signArt(T, code) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const pen = canvas.getContext('2d')
  pen.scale(2.56, 2.56)
  const red = '#cd291e', white = '#fff', black = '#171b20'
  function polygon(points, fill, edge, weight = 1) {
    pen.beginPath()
    for (const [x,y] of points) pen.lineTo(x,y)
    pen.closePath()
    pen.fillStyle=fill
    pen.fill()
    if(edge) {pen.strokeStyle=edge; pen.lineWidth=weight; pen.lineJoin='round'; pen.stroke()}
  }
  function circle(x,y,r,fill) {
    pen.beginPath()
    pen.arc(x,y,r,0,Math.PI*2)
    pen.fillStyle=fill
    pen.fill()
  }
  if (code==='2.1') {
    polygon([[50,2],[98,50],[50,98],[2,50]],white,black)
    polygon([[50,14],[86,50],[50,86],[14,50]],'#ffca1a',black)
  } else if (code==='2.4') {
    polygon([[2,8],[98,8],[50,92]],red,white,2)
    polygon([[16,17],[84,17],[50,76]],white)
  } else if (code==='2.5') {
    polygon([[3,30],[30,3],[70,3],[97,30],[97,70],[70,97],[30,97],[3,70]],red,white,3)
    pen.fillStyle=white
    pen.font='bold 30px Arial'
    pen.textAlign='center'
    pen.fillText('STOP',50,61,82)
  } else if (code==='1.3.1') {
    polygon([[5,25],[14,22],[50,43],[86,22],[95,25],[92,33],[62,50],[92,67],[95,75],[86,78],[50,57],[14,78],[5,75],[8,67],[38,50],[8,33]],white,red,4.6)
  } else if (code==='3.20') {
    circle(50,50,49,white)
    circle(50,50,48,red)
    circle(50,50,39,white)
    for (const [x,tint] of [[31,red],[69,black]]) {
      polygon([[x-15,50],[x-10,38],[x+10,38],[x+15,50],[x+15,59],[x-15,59]],tint)
      polygon([[x-8,40],[x+8,40],[x+11,48],[x-11,48]],white)
      pen.fillStyle=tint
      for(const dx of [-13,8]) pen.fillRect(x+dx,60,5,5)
    }
  } else if (code==='5.16.1' || code==='5.16.2') {
    if(code==='5.16.2'){pen.translate(100,0);pen.scale(-1,1)}
    polygon([[4,4],[96,4],[96,96],[4,96]],'#1776bb',white,3)
    polygon([[50,9],[91,80],[9,80]],white)
    circle(51,26,4.7,black)
    polygon([[44,34],[50,31],[54,34],[54,48],[61,55],[65,73],[60,74],[55,60],[44,50],[44,37],[39,42],[39,50],[35,50],[35,39]],black)
    polygon([[44,51],[49,56],[37,74],[32,73]],black)
    polygon([[55,40],[63,48],[61,51],[55,46]],black)
    for(const points of [[[26,69],[32,69],[29,78],[20,78]],[[47,69],[52,69],[54,78],[46,78]],[[67,69],[74,69],[79,78],[70,78]]])polygon(points,black)
  } else {
    throw new Error('Нет рисунка для знака '+code)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

export function road(T,scene,config) {
  const layout=config.layout || 'cross'
  const junction=['cross','t','tram'].includes(layout)
  const half=layout==='multi'?8:4
  const length=44
  const paint='#fff9e8', curb='#c9c5b8', paving='#b7ada0'
  const updates=[]
  const fixtures=[...(config.signs||[]),...(config.lights||[])]

  // All tiles, trees and road markings share a few draw calls.
  const batch=new Map(), transform=new T.Object3D()
  const cube=new T.BoxGeometry()
  const cylinder=new T.CylinderGeometry(.5,.5,1,12)
  const leaf=new T.IcosahedronGeometry(.5,1)
  const standard=new T.MeshLambertMaterial()
  function put(geometry,color,x,y,z,w,h,d,yaw=0,shadow=false) {
    const key=geometry.id+':'+shadow
    if(!batch.has(key))batch.set(key,{geometry,shadow,rows:[]})
    transform.position.set(x,y,z)
    transform.rotation.set(0,yaw,0)
    transform.scale.set(w,h,d)
    transform.updateMatrix()
    batch.get(key).rows.push([transform.matrix.clone(),new T.Color(color)])
  }
  function box(color,x,y,z,w,h,d,yaw=0,shadow=false){
    put(cube,color,x,y,z,w,h,d,yaw,shadow)
  }
  let seed=37
  function random(){
    seed=seed*16807%2147483647
    return seed/2147483647
  }
  function surface(width,depth,color,detail) {
    const size=128, data=new Uint8Array(size*size*4)
    for(let i=0;i<data.length;i+=4){
      const grain=218+(random()-.5)*detail
      data[i]=data[i+1]=data[i+2]=grain
      data[i+3]=255
    }
    const map=new T.DataTexture(data,size,size)
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.repeat.set(width/5,depth/5)
    map.generateMipmaps=true
    map.minFilter=T.LinearMipmapLinearFilter
    map.needsUpdate=true
    const mesh=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshLambertMaterial({map,color}))
    mesh.rotation.x=-Math.PI/2
    mesh.receiveShadow=true
    scene.add(mesh)
    return mesh
  }
  surface(length*2,length*2,'#596168',68)

  function strip(axis,offset,a,b,color,width=.115,y=.013) {
    if(b<=a)return
    const middle=(a+b)/2
    if(axis==='z') box(color,offset,y,middle,width,.009,b-a)
    else box(color,middle,y,offset,b-a,.009,width)
  }
  function mark(axis,offset,a,b,style='broken') {
    if(style==='solid')return strip(axis,offset,a,b,paint)
    if(style==='double'){
      for(const side of [-1,1])strip(axis,offset+side*.105,a,b,paint)
    } else {
      for(let pos=a;pos<b;pos+=8)strip(axis,offset,pos,Math.min(pos+2,b),paint)
    }
  }
  const zebra=Number.isFinite(config.crosswalk)
  const gap=junction?6.5:layout==='rail'?3:0
  function markThrough(axis,offset,style) {
    const segments=gap?[[-length,-gap],[gap,length]]:[[-length,length]]
    for(const [a,b] of segments){
      if(layout==='t'&&axis==='z'&&a>0)continue
      if(zebra&&axis==='z'){
        mark(axis,offset,a,Math.min(b,config.crosswalk-2.2),style)
        mark(axis,offset,Math.max(a,config.crosswalk+2.2),b,style)
      }else mark(axis,offset,a,b,style)
    }
  }
  markThrough('z',0,config.center||(layout==='multi'?'double':'broken'))
  if(junction)markThrough('x',0,config.center)
  if(layout==='multi')for(const side of [-1,1])markThrough('z',side*4)
  if(zebra)for(let x=-half+.5;x<half;x++)box(paint,x,.019,config.crosswalk,.49,.01,4)
  for(const {x,z,angle=0,width=3.85} of config.stopLines||[]){
    box(paint,x,.023,z,width,.01,.38,radians(angle))
  }

  function tree(x,z,scale) {
    if(fixtures.some(p=>Math.hypot(p.x-x,p.z-z)<3))return
    put(cylinder,'#765741',x,1.52*scale,z,.32,2.8*scale,.32,0,true)
    const colors=['#688742','#7f9847','#427551','#5b8848']
    const tint=colors[Math.floor(random()*colors.length)]
    for(const [dx,h,dz,w] of [[0,3.55,0,2.65],[.58,2.98,.24,1.85],[-.59,3.07,-.26,1.98]]) {
      put(leaf,tint,x+dx*scale,h*scale,z+dz*scale,w*scale,w*scale*1.15,w*scale,random()*6,true)
    }
  }
  function footway(axis,side,edge,start,end) {
    const run=end-start
    function band(color,off,mid,w,d,y,h){
      if(axis==='z')box(color,side*off,y,mid,w,h,d)
      else box(color,mid,y,side*off,d,h,w)
    }
    band(paving,edge+1.25,(start+end)/2,2.5,run,.072,.14)
    for(let pos=start;pos<end;pos+=1.24){
      const size=Math.min(1.24,end-pos)
      band(curb,edge+.095,pos+size/2,.19,Math.max(.01,size-.016),.085,.164)
      band('#a29c93',edge+1.34,pos,2.28,.014,.146,.006)
    }
    band('#aaa39a',edge+1.34,(start+end)/2,.018,run,.146,.006)
  }

  // Two overlapping quarter discs complete each rounded pavement corner.
  function corner(x,z) {
    const same=x*z>0
    const start=x>0?(same?Math.PI:Math.PI/2):(same?0:Math.PI*1.5)
    for(const [r,shade,h] of [[2.5,curb,.143],[2.31,paving,.148]]){
      const vertices=[]
      for(let i=0;i<12;i++){
        const a=start+i*Math.PI/24,b=a+Math.PI/24
        const ax=x+r*Math.cos(a),az=z+r*Math.sin(a)
        const bx=x+r*Math.cos(b),bz=z+r*Math.sin(b)
        vertices.push(x,h,z,bx,h,bz,ax,h,az)
        if(r===2.5)vertices.push(ax,0,az,ax,h,az,bx,h,bz,bx,h,bz,bx,0,bz,ax,0,az)
      }
      const geometry=new T.BufferGeometry()
      geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
      geometry.computeVertexNormals()
      const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({color:shade,side:T.DoubleSide}))
      mesh.receiveShadow=true
      scene.add(mesh)
    }
  }
  function lawn(x1,x2,z1,z2) {
    const turf=surface(x2-x1,z2-z1,'#8eaa66',64)
    turf.position.set((x2+x1)/2,.115,(z2+z1)/2)
    for(let x=x1+3;x<x2-2;x+=8.5){
      for(let z=z1+3;z<z2-2;z+=8.5){
        if(Math.min(x-x1,x2-x,z-z1,z2-z)>7||Math.abs(x)>32||Math.abs(z)>32)continue
        const near=Math.abs(x)<14&&Math.abs(z)<14
        if(near || zebra&&Math.abs(z-config.crosswalk)<5)continue
        tree(x+random(),z+random(),.74+random()*.44)
      }
    }
  }
  const ends=side=>side<0?[-length,-6.5]:[6.5,length]
  if(junction){
    for(const sz of [-1,1]){
      if(layout==='t'&&sz===1){
        footway('x',1,4,-length,length)
        lawn(-length,length,6.5,length)
        continue
      }
      for(const sx of [-1,1]){
        footway('z',sx,4,...ends(sz))
        footway('x',sz,4,...ends(sx))
        corner(sx*6.5,sz*6.5)
        lawn(...ends(sx),...ends(sz))
      }
    }
  } else {
    for(const side of [-1,1]){
      const range=side<0?[-length,-half-2.5]:[half+2.5,length]
      for(const segment of layout==='rail'?[[-length,-2.5],[2.5,length]]:[[-length,length]]){
        footway('z',side,half,...segment)
        lawn(...range,...segment)
      }
    }
  }

  if(layout==='rail'){
    for(const side of [-1,1]){
      const ballast=surface(length-4,5,'#897e6f',74)
      ballast.position.set(side*(length+4)/2,.009,0)
      for(let x=4.3;x<length;x+=.72)box('#594b41',side*x,.021,0,.27,.025,2.8)
    }
  }
  const tracks=layout==='tram'?[-2,2]:layout==='rail'?[0]:[]
  for(const z of tracks){
    for(const side of [-1,1]){
      strip('x',z+side*.76,-length,length,'#34333a',.19,.036)
      strip('x',z+side*.79,-length,length,'#a5abae',.088,.047)
    }
  }

  function fixture({x,z,angle=0},height) {
    put(cylinder,'#78858a',x,height/2,z,.13,height,.13,0,true)
    const group=new T.Group()
    group.position.set(x,height,z)
    group.rotation.y=radians(angle)
    scene.add(group)
    return group
  }
  for(const sign of config.signs||[]) {
    const group=fixture(sign,sign.height??2.5)
    const map=signArt(T,sign.code)
    const size=sign.code==='1.3.1'?2:1.65
    const plate=new T.PlaneGeometry(size,size)
    const front=new T.Mesh(plate,new T.MeshBasicMaterial({map,alphaTest:.35,toneMapped:false}))
    front.position.z=.095
    front.castShadow=true
    // The reverse follows the same cut-out silhouette but carries no pictogram.
    const backCanvas=document.createElement('canvas')
    backCanvas.width=backCanvas.height=128
    const pen=backCanvas.getContext('2d')
    pen.drawImage(map.image,0,0,128,128)
    pen.globalCompositeOperation='source-in'
    pen.fillStyle='#9da8ad'
    pen.fillRect(0,0,128,128)
    const backMap=new T.CanvasTexture(backCanvas)
    backMap.colorSpace=T.SRGBColorSpace
    const back=new T.Mesh(plate,new T.MeshLambertMaterial({map:backMap,alphaTest:.35,side:T.BackSide}))
    back.position.z=.085
    group.add(front,back)
  }

  const palette={red:'#ff322a',yellow:'#ffbf05',green:'#21f198'}
  for(const light of config.lights||[]){
    const rail=light.rail===true
    const group=fixture(light,light.height??(rail?2.1:2.65))
    const housing=new T.Mesh(new T.BoxGeometry(rail?1.6:.79,rail?.74:2.02,.37),
      new T.MeshLambertMaterial({color:'#17242a'}))
    housing.castShadow=true
    group.add(housing)
    const sphere=new T.SphereGeometry(.29,16,10)
    const colors=rail?['red','red']:['red','yellow','green']
    const lenses=colors.map((name,index)=>{
      const lens=new T.Mesh(sphere,new T.MeshBasicMaterial({toneMapped:false}))
      lens.position.set(rail?index*.76-.38:0,rail?0:(1-index)*.65,.217)
      lens.scale.z=.55
      group.add(lens)
      return lens
    })
    updates.push((time,solution)=>{
      let color=light.color
      if(solution)for(const [at,value] of light.changes||[])if(time>=at)color=value
      lenses.forEach((lens,i)=>{
        const active=color===colors[i]&&(!rail||Math.floor(time*2)%2===i)
        lens.material.color.set(active?palette[color]:'#34434a')
      })
    })
  }

  for(const {geometry,rows,shadow} of batch.values()){
    const mesh=new T.InstancedMesh(geometry,standard,rows.length)
    rows.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    mesh.castShadow=shadow
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  function update(seconds,solution) {
    for(const apply of updates)apply(seconds,solution)
  }
  update(0,false)
  return update
}
