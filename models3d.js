// Original models, in metres. Local +Z points forward and +X to the driver's left.
// Bake fixed parts together by pivot and material to limit mobile draw calls.
export function actor(T, type='car', color='#497bb8') {
  const root=new T.Group()
  const batches=new Map(), wheels=[], limbs=[]
  const dark=0x17212c, tyre=0x171b21, steel=0xc6d4dc, glass=0x254359, shine=0x769db6
  const white=0xf1f4ef, skin=0xbd7956, navy=0x203858
  const sides=[-1,1]
  const surface=new T.MeshPhongMaterial({vertexColors:true,shininess:38,specular:0x424958})
  const signals={}
  const pivot=(x,y,z,parent=root)=>{
    const node=new T.Group()
    node.position.set(x,y,z)
    parent.add(node)
    return node
  }
  function add(shape,tint,x=0,y=0,z=0,parent=root,signal) {
    const geometry=shape.index ? shape.toNonIndexed() : shape
    geometry.translate(x,y,z)
    const key=signal||parent
    if(!batches.has(key)) batches.set(key,{parent,signal,position:[],normal:[],color:[]})
    const batch=batches.get(key), rgb=new T.Color(tint)
    const vertices=geometry.getAttribute('position')
    batch.position.push(...vertices.array)
    batch.normal.push(...geometry.getAttribute('normal').array)
    for(let i=0;i<vertices.count;i++) batch.color.push(rgb.r,rgb.g,rgb.b)
  }
  function box(tint,x,y,z,w,h,d,parent,signal) {
    add(new T.BoxGeometry(w,h,d),tint,x,y,z,parent,signal)
  }
  function oval(tint,x,y,z,rx,ry,rz,parent) {
    add(new T.SphereGeometry(1,12,8).scale(rx,ry,rz),tint,x,y,z,parent)
  }
  function rod(tint,a,b,r,parent,rEnd=r) {
    const start=new T.Vector3(...a), end=new T.Vector3(...b)
    const midpoint=start.clone().lerp(end,0.5)
    const direction=end.sub(start)
    const geometry=new T.CylinderGeometry(rEnd,r,direction.length(),8)
    geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize()))
    add(geometry,tint,midpoint.x,midpoint.y,midpoint.z,parent)
  }
  // Each horizontal section specifies height, half-width, rear, nose and corner bevel.
  function hull(tint,sections) {
    const rings=sections.map(([y,w,r,f,c])=>[
      [w-c,y,f],[w,y,f-c],[w,y,r+c],[w-c,y,r],
      [c-w,y,r],[-w,y,r+c],[-w,y,f-c],[c-w,y,f]
    ])
    const coords=[]
    const tri=(a,b,c)=>coords.push(...a,...b,...c)
    for(let i=1;i<rings.length;i++){
      const lower=rings[i-1],upper=rings[i]
      for(let j=0;j<8;j++){
        const k=(j+1)%8
        tri(lower[j],lower[k],upper[k])
        tri(lower[j],upper[k],upper[j])
      }
    }
    const top=rings.at(-1),bottom=rings[0]
    for(let i=1;i<7;i++){
      tri(top[0],top[i],top[i+1])
      tri(bottom[0],bottom[i+1],bottom[i])
    }
    const shape=new T.BufferGeometry()
    shape.setAttribute('position',new T.Float32BufferAttribute(coords,3))
    shape.computeVertexNormals()
    add(shape,tint)
  }
  function wheel(x,z,r,width) {
    const hub=pivot(x,r,z)
    wheels.push({hub,r})
    function disk(tint,rad,length){
      add(new T.CylinderGeometry(rad,rad,length,16).rotateZ(Math.PI/2),tint,0,0,0,hub)
    }
    disk(tyre,r,width)
    disk(steel,r*.68,width+.012)
    disk(dark,r*.56,width+.02)
    for(let i=0;i<3;i++){
      add(new T.BoxGeometry(width+.024,r*1.05,r*.12).rotateX(i*Math.PI/3),steel,0,0,0,hub)
    }
    disk(steel,r*.18,width+.04)
  }
  function axle(x,z,r,width=.24){for(const s of sides)wheel(x*s,z,r,width)}
  function lamp(kind,x,y,z,w,h,d){
    box(white,x,y,z,w,h,d,root,kind)
  }
  function lights(w,len,y,h){
    for(const s of sides){
      lamp('front',s*w*.58,y,len,w*.42,h,.12)
      lamp('brake',s*w*.58,y,-len,w*.42,h,.12)
      for(const end of sides)
        lamp(s>0?'left':'right',s*w*.85,y,end*(len-.07),w*.17,h,.21)
    }
    for(const s of sides)box(white,0,y-.14,s*(len+.035),.42,.095,.05)
  }
  function car(){
    hull(color,[[.22,.79,-2.08,2.08,.21],[.42,.92,-2.2,2.2,.19],
      [.79,.91,-2.16,2.15,.23],[.91,.84,-2.02,1.96,.19],[1,.81,-1.58,1.01,.14]])
    hull(glass,[[.96,.82,-1.58,1.08,.14],[1.43,.65,-.93,.39,.11]])
    hull(color,[[1.43,.675,-.97,.42,.12],[1.49,.61,-.89,.36,.12]])
    for(const s of sides){
      rod(color,[s*.76,.98,1.01],[s*.61,1.44,.34],.046)
      rod(color,[s*.755,.98,-1.52],[s*.60,1.44,-.88],.07)
      rod(dark,[s*.83,.98,-.25],[s*.65,1.44,-.25],.043)
      oval(color,s*.948,1.01,.73,.14,.069,.11)
      lamp(s>0?'left':'right',s*1.048,1.035,.738,.081,.054,.13)
      box(steel,s*.915,.41,0,.022,.034,1.8)
      for(const z of [-1.03,-.04])box(steel,s*.906,.826,z,.04,.047,.18)
      rod(shine,[s*.61,1.39,.453],[s*.62,1.03,.988],.011)
    }
    box(dark,0,.54,2.19,1.25,.17,.05)
    box(dark,0,.38,-2.185,1.32,.11,.04)
    lights(.88,2.137,.765,.14)
    lamp('brake',0,1.04,-1.49,.37,.045,.052)
    axle(.843,1.35,.34)
    axle(.843,-1.36,.34)
  }
  function truck(){
    box(dark,0,.6,0,1.98,.39,6.95)
    hull(color,[[.56,1.14,1.1,3.48,.13],[1.56,1.2,1.1,3.5,.14],[2.59,1.13,1.14,3.25,.14],[2.82,1.02,1.16,3.12,.12]])
    hull(glass,[[1.63,1.21,1.76,3.496,.14],[2.45,1.156,1.76,3.3,.14]])
    box(dark,0,1.2,3.494,1.5,.4,.04)
    for(const y of [1.08,1.19,1.30])box(steel,0,y,3.518,1.3,.023,.02)
    box(steel,0,2.04,-1.21,2.43,2.34,4.47)
    box(white,0,2.06,-1.21,2.45,2.17,4.35)
    box(color,0,1.42,-1.21,2.46,.23,4.34)
    for(const s of sides){
      rod(color,[s*1.14,1.62,3.43],[s*1.09,2.49,3.21],.058)
      box(dark,s*1.32,1.94,3.15,.18,.40,.13)
      box(white,s*.598,2.05,-3.46,1.14,2.12,.04)
      box(steel,s*.26,2,-3.49,.055,1.8,.035)
    }
    lights(1.18,3.49,.78,.19)
    axle(1.12,2.34,.485,.31)
    axle(1.12,-2.18,.485,.31)
  }
  function transit(tram){
    const l=tram?6.5:5
    hull(color,[[.34,1.15,-l+.1,l-.1,.2],[.59,1.24,-l,l,.19],
      [2.85,1.23,-l+.06,l-.22,.21],[3.08,1.12,-l+.13,l-.33,.22]])
    hull(glass,[[1.38,1.25,-l,l-.061,.19],[2.72,1.25,-l+.033,l-.19,.2]])
    for(const s of sides){
      box(white,s*1.24,1.23,0,.037,.11,2*l-.49)
      for(let z=2-l;z<l-1;z+=1.55)box(dark,s*1.25,2.055,z,.04,1.36,.09)
      box(shine,s*1.258,2.36,0,.022,.026,l*2-.92)
      box(dark,s*1.31,2.10,l-.19,.15,.48,.09)
    }
    for(const z of [l-1.03,-.75]){
      box(dark,-1.25,1.59,z,.047,2.16,1.02)
      for(const s of sides)box(glass,-1.28,1.62,z+s*.25,.02,1.86,.412)
    }
    box(dark,0,2.49,l-.143,1.65,.31,.034)
    box(0xf1ba49,0,2.49,l-.12,.88,.039,.02)
    box(steel,0,3.11,-l*.53,1.67,.18,1.66)
    for(let j=-3;j<=3;j++)box(dark,0,3.21,-l*.53+j*.18,1.25,.013,.049)
    lights(1.21,l-.01,.85,.185)
    if(tram){
      for(const s of sides){
        axle(.76,s*3,.37,.15)
        axle(.76,s*4.43,.37,.15)
        rod(dark,[s*.5,3.09,.21],[s*.49,3.97,1.69],.052)
        rod(dark,[s*.49,3.97,1.69],[s*.44,4.87,.2],.043)
      }
      box(dark,0,4.88,.2,1.94,.057,.145)
    }else{
      axle(1.11,2.79,.49,.32)
      axle(1.11,-2.95,.49,.32)
    }
  }
  function motorcycle(){
    wheel(0,.72,.314,.12)
    wheel(0,-.72,.314,.155)
    oval(steel,0,.46,0,.2,.24,.29)
    oval(color,0,.82,.22,.216,.21,.32)
    box(dark,0,.8,-.32,.33,.13,.64)
    oval(color,0,.79,-.71,.177,.1,.22)
    oval(color,0,.63,.73,.09,.065,.25)
    for(const s of sides){
      rod(steel,[s*.1,.31,.72],[s*.1,1.07,.47],.035)
      rod(steel,[s*.11,.31,-.72],[s*.14,.4,0],.04)
      rod(dark,[s*.06,1.07,.49],[s*.37,1.13,.37],.028)
      for(const z of [-.8,.59])lamp(s>0?'left':'right',s*.205,.81,z,.08,.083,.112)
      rod(navy,[s*.11,.914,-.21],[s*.258,.74,.16],.084)
      rod(navy,[s*.258,.74,.16],[s*.245,.4,-.07],.067)
      oval(tyre,s*.245,.36,-.027,.067,.06,.126)
      rod(dark,[s*.166,1.36,-.09],[s*.276,1.09,.09],.074)
      rod(dark,[s*.276,1.09,.09],[s*.337,1.135,.367],.054)
    }
    oval(dark,0,1.152,-.15,.218,.32,.149)
    oval(color,0,1.584,-.035,.161,.184,.177)
    oval(glass,0,1.584,.064,.149,.079,.089)
    lamp('front',0,.961,.611,.21,.15,.142)
    lamp('brake',0,.778,-.926,.183,.103,.08)
  }
  function person(officer){
    const shirt=officer?navy:color
    const body=pivot(0,0,0)
    oval(shirt,0,1.168,0,.207,.349,.145,body)
    oval(navy,0,.91,0,.195,.158,.152,body)
    oval(skin,0,1.6,.01,.127,.163,.124,body)
    oval(skin,0,1.594,.127,.03,.033,.03,body)
    if(officer){
      oval(navy,0,1.743,0,.167,.085,.157,body)
      oval(dark,0,1.693,.087,.137,.025,.139,body)
      box(0xe3b342,0,1.737,.155,.061,.055,.017,body)
      oval(0xcfea47,0,1.197,0,.218,.298,.154,body)
      box(navy,0,1.227,.153,.035,.395,.018,body)
      box(steel,0,1.142,0,.41,.057,.306,body)
    }else{
      oval(0x49352c,0,1.685,-.016,.133,.101,.132,body)
    }
    for(const s of sides){
      const leg=pivot(s*.092,.917,0,body), knee=pivot(0,-.42,0,leg)
      rod(navy,[0,0,0],[0,-.422,0],.086,leg,.066)
      rod(navy,[0,0,0],[0,-.399,0],.068,knee,.05)
      oval(tyre,0,-.43,.041,.07,.067,.143,knee)
      const arm=pivot(s*.203,1.372,0,body)
      rod(shirt,[0,0,0],[0,-.583,0],.074,arm,.047)
      oval(officer?white:skin,0,-.618,0,.052,.082,.054,arm)
      if(officer){
        box(steel,0,-.499,0,.11,.055,.111,arm)
        if(s===-1){
          for(let i=0;i<6;i++)rod(i%2?white:dark,[0,-.64-i*.066,0],[0,-.706-i*.066,0],.025,arm)
        }
      }
      limbs.push({arm,leg,knee,s})
    }
    return body
  }

  let body
  switch(type){
    case 'pedestrian':case 'officer':body=person(type==='officer');break
    case 'truck':truck();break
    case 'bus':case 'tram':transit(type==='tram');break
    case 'motorcycle':motorcycle();break
    default:car()
  }
  for(const batch of batches.values()){
    const geometry=new T.BufferGeometry()
    for(const attr of ['normal','position','color'])
      geometry.setAttribute(attr,new T.Float32BufferAttribute(batch[attr],3))
    let material=surface
    if(batch.signal){
      material=new T.MeshBasicMaterial({color:0xfff8da,toneMapped:false})
      signals[batch.signal]=material
    }
    const mesh=new T.Mesh(geometry,material)
    mesh.castShadow=true
    batch.parent.add(mesh)
  }
  batches.clear()
  root.userData.animate=(time,indicator,brake,moving,gesture='horizontal')=>{
    for(const {hub,r} of wheels)if(moving||time===0)hub.rotation.x=time*3/r
    const blink=(time%0.8)<0.42
    for(const side of ['left','right'])
      signals[side]?.color.setHex(blink&&(side===indicator||indicator==='hazard')?0xffc329:0x703c1d)
    signals.brake?.color.setHex(brake?0xff2026:0x8b1422)
    if(!body)return
    const phase=time*6.2
    for(const {s,leg,knee,arm} of limbs){
      if(type==='officer'){
        const horizontal=gesture==='horizontal'
        const raised=gesture==='raised'&&s===-1
        const forward=gesture==='forward'&&s===-1
        const swing=raised?Math.PI:horizontal?Math.PI/2:forward?0:.12
        arm.rotation.set(forward?-Math.PI/2:0,0,s*swing)
        leg.rotation.z=s*.087
      }else{
        const stride=moving?s*Math.sin(phase)*.42:0
        leg.rotation.x=-stride
        knee.rotation.x=moving?Math.max(0,s*Math.cos(phase))*.42:0
        arm.rotation.x=stride*.91
        arm.rotation.z=s*.12
      }
    }
    if(type==='pedestrian')body.position.y=moving?-.045*Math.sin(phase)**2:0
  }
  root.userData.animate(0,null,false,false)
  return root
}
