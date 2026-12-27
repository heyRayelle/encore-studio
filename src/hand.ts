// Continuous, skinned right hand. All anthropometry and carving below use mm.
// The wrist is the origin, +Y points to the middle fingertip, +Z is dorsal.
import * as T from 'three'

const V = T.Vector3
const {sin,cos,pow,exp,PI} = Math
// Thumb pulp profile, from a rounded fingertip to a sloping nail edge.
const thumbTaper=.57
const lerp = T.MathUtils.lerp
const step = (a:number,b:number,x:number) => T.MathUtils.smoothstep(x,a,b)
const hill = (x:number, span:number) => exp(-(x*x)/(span*span))
type Point = InstanceType<typeof V>
type Row = number[]
type Weights = [number,number,number] // proximal bone, distal bone, weight

// Smooth non-uniform cubic profile from measured landmarks along a limb.
function profile(rows: Row[], y:number) {
  let n=0
  while (n<rows.length-2 && y>rows[n+1][0]) n++
  const a=rows[Math.max(n-1,0)], b=rows[n], c=rows[n+1], d=rows[Math.min(n+2,rows.length-1)]
  const h=c[0]-b[0], t=T.MathUtils.clamp((y-b[0])/h,0,1), s=1-t
  return b.slice(1).map((v,i)=>{
    i++
    return lerp(v,c[i],t*t*(3-2*t)) + h*s*t*(s*(c[i]-a[i])/(c[0]-a[0])-t*(d[i]-v)/(d[0]-b[0]))
  })
}

export function createHand(camera:T.PerspectiveCamera) {
  const root=new T.Group()
  root.name='Right hand • anatomical rig'
  const positions:number[]=[], colors:number[]=[], indices:number[]=[], nails:number[]=[]
  const skinIndices:number[]=[], skinWeights:number[]=[]
  const bones:T.Bone[]=[], joints:Point[]=[]
  function joint(name:string,parent:number,pos:Point){
    const b=new T.Bone()
    b.name=name
    b.position.copy(pos)
    if (parent>=0) {b.position.sub(joints[parent]); bones[parent].add(b)}
    joints.push(pos)
    return bones.push(b)-1
  }
  joint('Forearm',-1,new V(0,-285,0))
  joint('Wrist',0,new V())
  function vertex(p:Point,w:Weights,shade=1,flush=0,vein=0,nail?:T.Color) {
    const i=positions.length/3
    positions.push(p.x,p.y,p.z)
    skinIndices.push(w[0],w[1],0,0)
    skinWeights.push(1-w[2],w[2],0,0)
    const stain=.01*sin(p.x*.63+sin(p.y))+.008*sin(.41*p.y+sin(3*p.z))
    const c=nail || new T.Color(.663+flush*.04-.115*vein+stain, .335-flush*.098-.021*vein+stain,.206-flush*.047+.007*vein+stain)
    colors.push(c.r*shade,c.g*shade,c.b*shade)
    return i
  }
  function point(i:number){return new V().fromArray(positions,i*3)}
  function stitch(a:Row,b:Row,cut=false) {
    for(let i=0;i<a.length;i++) {
      if(cut&&(i>=61||i===0)) continue
      const j=(i+1)%a.length
      indices.push(a[i],a[j],b[i],b[i],a[j],b[j])
    }
  }

  // Finger roots meet at three shared web edges. Dorsal and palmar arches
  // are asymmetric; the fourth and fifth metacarpals slope toward the palm.
  const borders=[-39.2,-18.2,2.4,22,39]
  const roots=[93,95,92,83]
  const z0=[1.7,2.8,1.6,-1.3]
  const base=(i:number)=>new V((borders[i]+borders[i+1])*.5,roots[i],z0[i])
  const lengths=[76,85,80,62], widths=[9.2,9.5,8.9,7.65]
  const names=['Index','Middle','Ring','Little','Thumb']
  const mcp=[84,86,83,76]
  const thumbDir=new V(-.565,.8,-.215).normalize()
  const thumbNormal=new V(-.84,-.50,.45).normalize()
  const thumbRight=new V().crossVectors(thumbDir,thumbNormal).normalize()
  thumbNormal.crossVectors(thumbRight,thumbDir)
  const thumbOrigin=new V(-50,40,-14).addScaledVector(thumbDir,-10)
  const startBone:number[]=[]
  for(let i=0;i<5;i++) {
    if(i<4) {
      const center=base(i)
      const j=joint(names[i]+'_MCP',1,center.clone().setY(mcp[i]))
      joint(names[i]+'_PIP',j,center.clone().add(new V(0,.334*lengths[i],0)))
      joint(names[i]+'_DIP',j+1,center.clone().add(new V(0,.66*lengths[i],0)))
      startBone.push(j)
    } else {
      const j=joint('Thumb_CMC',1,new V(-21,12,-6))
      joint('Thumb_MCP',j,thumbOrigin.clone().addScaledVector(thumbDir,10))
      joint('Thumb_IP',j+1,thumbOrigin.clone().addScaledVector(thumbDir,37))
      startBone.push(j)
    }
  }

  // X centre, half-width, dorsal radius, palmar radius, Z centre.
  const palmShape=[
    [-315,-4,41,38,40,0],[-240,-3,42,37,39,0],[-170,0,38,33,34,0],
    [-110,1,32,25,27,1],[-60,1,28.4,19.2,22,0],[-20,0,27.8,16.6,18.8,0],
    [-7,.5,28.6,16.4,17.5,0],[3,0,28.5,15,17.3,0],[17,-.8,32,14.5,20.5,0],
    [35,-1,36.2,14,21,0],[50,-1,38.4,13.3,18,0],[70,0,40,13.2,13.8,0],
    [82,-.3,40.1,12.6,13.1,0],[96,0,39,12,11,0]
  ]
  const ys=[-315,-265,-225,-195,-175,-160,-145,-130,-115,-100,-85,-73,-61,-51,-43,-35,-28,-22,-17,-12,-8,-4,0,4,8,12,16,20,26,32,38,44,50,56,59,62,65,68,71,74,77,80,83,86,89,91,94]
  const thumbLo=ys.indexOf(8), thumbHi=thumbLo+12
  const rows:Row[]=[]
  for(const [row,y] of ys.entries()) {
    const layer:Row=[]
    const [xc,w,h,d,zc]=profile(palmShape,y)
    for(let k=0;k<72;k++){
      const dorsal=k<=32, palmar=k>=36&&k<=68
      const sign=dorsal?1:palmar?-1:0
      const q=dorsal?k:palmar?68-k:k<36?32:0
      const f=Math.min(3,Math.floor(q/8)), t=q/8-f
      const idx=lerp(borders[f],borders[f+1],t)
      const endY=lerp([92,94,93,87,82][f],[94,93,87,82,82][f],t)
      const theta=(k-16)*PI/36
      const a=step(-48,62,y)
      const arch=lerp(1,.65,a), ct=cos(theta)
      const X=xc+w*lerp(sin(theta),idx/41,a)
        - 2.2*hill(y-38,24)*hill(k-68,4) + Math.sign(sin(theta))*1.4*hill(k%36-34,2.4)*a
      const Y=y+(endY-94)*step(43,94,y)
      let Z=zc+Math.sign(ct)*(ct>=0?h:d)*pow(Math.abs(ct),arch)
      Z+=a*(1.8-.0026*X*X-.032*X)
      if (ct<0) Z-=8.3*hill(Y-33,23)*hill(X+21,15)
      // Extensor tendons fan out above the wrist and rise over the knuckles.
      let shade=1,flush=0,vein=0
      if(ct>0) {
        for(let j=0;j<4;j++){
          const xx=X-lerp(base(j).x*.34-2,base(j).x,step(-22,86,Y))
          const tendon=hill(xx,2.5)*hill(Y-48,41)
          const knuckle=hill(xx,7.3)*hill(Y-mcp[j],7.3)
          Z+=.89*tendon+2.44*knuckle
          shade+=.019*tendon+.012*knuckle
          flush+=.47*knuckle
        }
        Z+=2.5*hill(X-20,5.6)*hill(Y+8,9)
        Z+=1.36*hill(X+21,5.6)*hill(Y+2,10)
        Z+=1.5*hill(X-5-Y*.09,7.5)*hill(Y+95,50)
        const v=hill(X-4-.13*Y-3*sin(.083*Y)-.8*sin(.22*Y),1.4)*hill(Y+5,77)
             + hill(X+9+.14*Y-2.2*sin(.102*Y),1.35)*hill(Y-37,29)
        vein=v*.47
        Z+=.35*v
      }
      const close=step(79,94,y)
      let x=X
      if(sign) {
        const topZ=lerp([0,2,2.3,.5,-2][f],[2,2.3,.5,-2,-2][f],t)
        x=lerp(X,idx,close)
        Z=lerp(Z,topZ+sign*(4.2+(widths[f]-4)*sin(PI*t)),close)
      } else {
        x=lerp(X,idx+(k<36?1:-1)*sin(k*PI/4)**2,close)
        Z=lerp(Z,(k<36?-2:0)+4.2*cos((k<36?k-32:72-k)*PI/4),close)
      }
      const blend=step(mcp[f]-10,mcp[f]+13,Y)*(.68+.32*sin(PI*t))
      let weights:Weights=[0,1,step(-22,22,Y)]
      if(Y>60) weights=[1,startBone[f],blend]
      shade*=1-close*(sign?.15*(1-sin(t*PI)):.06)
      const hole=row>thumbLo && row<thumbHi && (k>61 || k===0)
      layer.push(hole ? -1 : vertex(new V(x,Y,Z),weights,shade,flush,vein))
    }
    if(row) stitch(rows[row-1],layer,row>thumbLo&&row<=thumbHi)
    rows.push(layer)
  }
  const last=rows[rows.length-1]
  const web:Row[]=[ [71,70,69].map(k=>last[k]) ]
  for(let f=1;f<=3;f++){
    const a=point(last[8*f]),b=point(last[68-8*f])
    web.push([.25,.5,.75].map(t=>vertex(a.clone().lerp(b,t).add(new V(0,1.8*sin(PI*t),0)),[1,startBone[f],.32],.72)))
  }
  web.push([33,34,35].map(k=>last[k]))
  const opening:Row=[]
  // An open radial flank, 8 to 65 mm distal to the wrist, carries the
  // saddle joint, the thenar muscle group and the complete first web.
  for(let i=0;i<12;i++) opening.push(rows[thumbLo][(61+i)%72])
  for(let i=0;i<12;i++) opening.push(rows[thumbLo+i][1])
  for(let i=0;i<12;i++) opening.push(rows[thumbHi][(73-i)%72])
  for(let i=0;i<12;i++) opening.push(rows[thumbHi-i][61])

  // Rather than attach a cylinder at the knuckle, the radial side of the
  // palm sweeps continuously around the first metacarpal. Sections run
  // through its base, the MCP head and the first phalanx. In each section
  // the last few landmarks wrap over the palmar thenar mound.
  const contour=(points:Row[])=>new T.CatmullRomCurve3(
    points.map(([x,y,z])=>new V(x,y,z)),true,'catmullrom',.49
  )
  const saddle=contour([
    [-32,16,-19],[-38,15,-12],[-39,18,-5],[-37,25,0],
    [-39,38,1],[-41,50,0],[-42,58,-4],[-41,60,-9],
    [-38,56,-14],[-31,48,-22],[-29,36,-27],[-29,24,-25]
  ])
  const eminence=contour([
    [-45,26,-23],[-49,25,-16],[-49,28,-9],[-47,33,-4],
    [-46,41,-3],[-46,49,-4],[-46,56,-7],[-45,59,-11],
    [-43,56,-15],[-40,49,-21],[-39,40,-26],[-41,32,-26]
  ])
  const thumbBase=contour([
    [-55,35,-21],[-60,34,-16],[-61,35,-11],[-59,40,-7],
    [-55,46,-6],[-53,51,-7],[-51,57,-10],[-50,59,-13],
    [-49,56,-17],[-48,51,-21],[-48,45,-24],[-51,40,-24]
  ])

  for(let f=0;f<5;f++){
    const thumb=f===4, origin=thumb?thumbOrigin:base(f)
    const up=thumb?thumbDir:new V(0,1,0)
    const right=thumb?thumbRight:new V(1,0,0)
    const normal=thumb?thumbNormal:new V(0,0,1)
    const length=thumb?65:lengths[f], w=thumb?11.15:widths[f]
    const bone=startBone[f], p=thumb?10:.334*length, d=thumb?37:.66*length
    const mid=bone, distal=bone+1
    function weight(y:number):Weights {
      if(!thumb&&y<p*.48) return [1,bone,step(-20,6,y)]
      if(y<.5*(p+d)) return [mid,distal,step(p-7,p+7,y)]
      return [distal,bone+2,step(d-6,d+6,y)]
    }
    // Width, dorsal thickness, palmar thickness and offset. Flared PIP,
    // tapered phalanx and a round fleshy pad below the nail.
    const shape=[
      [0,thumb?1.33:1.05,thumb?1.17:1.06,thumb?1.28:1.13,0],
      [p*.6,1.007,.92,1.015,0],[p-.12*p,.996,.972,.96,.012],
      [p,1.004,1.058,.92,.033],[p+.24*(d-p),.938,.928,.96,.08],
      [d-.33*(d-p),.86,.812,.938,.06],[d,.868,.88,.828,.04],
      [d+.18*(length-d),.824,.81,.861,.03],[length-w*.92,.77,.735,.955,0],
      [length-w*.55,.694,.683,.91,-.03],[length-w*.24,.545,.56,.73,-.057],
      [length-w*.082,.38,.36,.46,-.072],[length-w*.015,.166,.17,.227,-.08],[length,0,0,0,-.08]
    ]
    // The thumb's tapered distal pad is shorter and more asymmetric than
    // the other four. Its nail plate is turned outward on the radial edge.
    const roundPad=[
      [30,.893,.89,.958,.02],[34,.914,.922,.938,.02],
      [37,.924,.945,.908,.043],[40,.878,.904,.876,.05],
      [44,.804,.794,.872,.046],[50,.735,.703,.902,0],
      [56,.637,.606,.806,-.02],[60,.525,.56,.628,-.05],
      [63,.386,.422,.471,-.066],[64.5,.196,.238,.27,-.076],[65,0,0,0,-.08]
    ]
    const slopingPad=[
      [30,.893,.89,.958,.02],[34,.914,.922,.938,.02],
      [37,.924,.945,.908,.043],[40,.878,.904,.876,.05],
      [44,.8,.788,.806,.052],[50,.705,.58,.734,.132],
      [56,.576,.368,.512,.212],[60,.438,.213,.363,.288],
      [62,.347,.126,.295,.323],[63,.267,.082,.262,.33],
      [64.5,.142,.031,.094,.362],[65,0,0,0,.387]
    ]
    const radius=(y:number)=>{
      if(!thumb)return profile(shape,y).map(v=>v*w)
      const rounded=profile(roundPad,y)
      return profile(slopingPad,y).map((v,i)=>lerp(rounded[i],v,thumbTaper)*w)
    }
    function at(x:number,y:number,z:number){
      return origin.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(normal,z)
    }
    let ring=thumb?opening.map((_,i)=>opening[(i+2)%48]):[
      ...last.slice(8*f,8*f+9), ...web[f+1],
      ...last.slice(60-8*f,69-8*f), ...[...web[f]].reverse()
    ]
    const first=ring
    const count=ring.length
    if(thumb){
      // The bottom of the web has a concave ulnar edge at i=26.
      // Carry the same 48 loops right through the distal thumb.
      const paths=first.map((id,i)=>{
        const u=i/count, a=2*PI*u-PI/3
        const [rx,rd,rp,cz]=radius(30)
        return new T.CatmullRomCurve3([point(id),saddle.getPoint(u),
          eminence.getPoint(u),thumbBase.getPoint(u),
          at(rx*sin(a),30,cz+cos(a)*(cos(a)>0?rd:rp))],false,'catmullrom',.49)
      })
      for(let j=1;j<=18;j++) {
        const q=j/24
        const next=paths.map((path,i)=>{
          const v=path.getPoint(q)
          const edge=hill(i-26,5)
          const shade=1-.11*edge*hill(q-.46,.24)
          const flush=.38*hill(i-8,5)*hill(q-.73,.27)
          return vertex(v,[1,bone,q],shade,flush)
        })
        stitch(ring,next)
        ring=next
      }
      for(let j=1;j<6;j++){
        const q=.75+j/24
        const next=paths.map((path,i)=>{
          const v=path.getPoint(q)
          return vertex(v,[bone,bone+1,.5+j/12],1,.28*hill(i-8,5)*hill(j,3))
        })
        stitch(ring,next)
        ring=next
      }
    }
    const slices=[1.4,3,5,7,9,12,15,18,21,24,27,30,33,36,39,42,45,48,51,54,57,60,63,66,69,72,75,78]
      .filter(y=>y<length-1&&Math.abs(y-p)>5&&Math.abs(y-d)>5)
    for(const bend of [p,d]) for(let i=-5;i<=5;i+=.5) slices.push(bend+i)
    for(const end of [.8,.55,.4,.24,.14,.082,.035,.015]) slices.push(length-w*end)
    slices.sort((a,b)=>a-b)
    for(const [slice,y] of slices.entries()) {
      if((thumb&&y<30) || (slice&&Math.abs(y-slices[slice-1])<.015)) continue
      const [rx,rd,rp,cz]=radius(y)
      const next:Row=[]
      for(let i=0;i<count;i++) {
        const a=i*2*PI/count-PI/3, ct=cos(a), st=sin(a)
        const x=rx*st, dorsal=ct>0
        const yn=y-.17*sin(x*1.8+f)-.23*sin(x*.93+f)+.018*x*x+.13*st*sin(f*3)
        let crease=0
        for(const b of [p,d]){
          if(dorsal) crease+=(hill(yn-b,.39)+.74*hill(yn-b-1.91,.34)+.58*hill(yn-b+1.8,.38))*ct**2
          else crease+=hill(yn-b-1,.86)*ct**2
        }
        const z=cz+Math.sign(ct)*pow(Math.abs(ct),dorsal?.78:1)*(dorsal?rd:rp)-Math.sign(ct)*crease*.23
        const position=at(x,thumb?y-1.65*thumbTaper*step(56,65,y):y,z)
        const join=1-step(0,10,y)
        if(join>0) {
          const start=point(first[i])
          position.lerp(start.addScaledVector(up,y),join)
        }
        const blush=.38*hill(y-p,7)+.37*hill(y-d,5)+.61*hill(y-length+3,8)
        const ao=(1-.31*crease)*(1-.2*join*(1-ct*ct))*(1-.09*hill(y-p,4.7)*Math.max(ct,0))
        next.push(vertex(position,weight(y),ao,blush))
      }
      stitch(ring,next)
      ring=next
    }
    const tip=vertex(at(0,thumb?length-1.65*thumbTaper:length,radius(length)[3]),[bone+2,bone+2,1],1,.95)
    for(let i=0;i<count;i++) indices.push(ring[i],ring[(i+1)%count],tip)

    const nailW=w*(thumb?.489:.556), nailBase=d+(length-d)*(thumb?.321:.311), nailEnd=length-w*.19
    const n=18, m=18
    const firstNail=positions.length/3
    for(let r=0;r<=m;r++) {
      const t=r/m
      for(let c=0;c<=n;c++){
        const u=2*c/n-1
        const x=u*nailW*(.698+.274*pow(sin(PI*t),.52))*(thumb?1-.18*t:1)
        const y=lerp(nailBase+1.4*u*u,nailEnd-1.29*u*u,t)
        const [rx,rd,,cz]=radius(y)
        const z=cz+rd*pow(Math.max(0,1-(x/rx)**2),.39)+.14+.25*(1-u*u)+(thumb?lerp(.36,-.04,thumbTaper):.36)*t*t
        const color=new T.Color(.808,.427,.384).lerp(new T.Color(.93,.703,.54),step(.865,.935,t-.063*u*u))
        color.lerp(new T.Color(.92,.643,.542),.67*(1-step(.02,.128,t+.15*u*u)))
        const shade=1-.21*pow(Math.abs(u),8)-.18*hill(t,.051)
        const idx=vertex(at(x,thumb?y+.92*thumbTaper*t**4:y,z),[bone+2,bone+2,1],shade,0,0,color)
        if(c&&r) nails.push(idx-n-2,idx-n-1,idx-1,idx-1,idx-n-1,idx)
      }
    }
    if (thumb) {
      // Roll the free edge down into the asymmetrically tapered pad.
      // The nail's outer surface projects just beyond the skin.
      const top=Array.from({length:n+1},(_,i)=>firstNail+(n+1)*m+i)
      let last=top
      for(const [dy,dz,factor,shade] of [[.17,-.18,.98,.93],[.04,-.45,.91,.77],[-.83,-.86,.75,.69],[-2.22,-1.28,.68,.58]]){
        const row=top.map((id)=>{
          const p=point(id).addScaledVector(normal,dz).addScaledVector(up,dy)
          p.addScaledVector(right,(factor-1)*p.clone().sub(origin).dot(right))
          return vertex(p,[bone+2,bone+2,1],shade,0,0,new T.Color(.77,.51,.33))
        })
        for(let i=0;i<n;i++) nails.push(last[i],last[i+1],row[i],row[i],last[i+1],row[i+1])
        last=row
      }
      continue
    }
    for(let i=0;i<n;i++) {
      const a=firstNail+m*(n+1)+i
      const b=vertex(point(a).addScaledVector(normal,-.78),[bone+2,bone+2,1],.85,0,0,new T.Color(.77,.51,.33))
      const c=vertex(point(a+1).addScaledVector(normal,-.78),[bone+2,bone+2,1],.85,0,0,new T.Color(.77,.51,.33))
      nails.push(a,a+1,b,b,a+1,c)
    }
  }
  // Gentle local fairing at the irregular valences in the webs and thenar.
  const neighbors=new Map<number,Set<number>>()
  for(let i=0;i<indices.length;i+=3) for(let k=0;k<3;k++){
    const index=indices[i+k]
    if(!neighbors.has(index)) neighbors.set(index,new Set())
    neighbors.get(index)!.add(indices[i+(k+1)%3]).add(indices[i+(k+2)%3])
  }
  for(let n=0;n<5;n++) {
    const initial=positions.slice()
    neighbors.forEach((adj,i)=>{
      const [x,y]=[initial[i*3],initial[i*3+1]]
      const t=.49*hill(y-51,23)*hill(x+39,15) + .34*hill(y-92,10)*step(-51,-30,x)
      if(t<.005)return
      for(let k=0;k<3;k++){
        let avg=0
        adj.forEach(j=>avg+=initial[j*3+k])
        positions[i*3+k]=lerp(initial[i*3+k],avg/adj.size,t)
      }
    })
  }
  // First dorsal interosseous muscle and the transverse web. The wrinkles
  // radiate proximally from the narrowest part of the saddle.
  for(const i of neighbors.keys()){
    const p=point(i)
    if(p.y<16 || p.y>96 || p.x>-15 || p.x<-64) continue
    const v=hill(p.x+35,12)*hill(p.y-69,13)*hill(p.z-3,9)
    const fold=hill(p.x+45,6.8)*hill(p.y-54,6)*hill(p.z+6,6)
    const groove=pow(.5+.5*sin(17*Math.atan2(p.x+46,p.y-59)+.15*p.y),6)
    const tension=hill(p.x+23+.72*p.y,2.7)*hill(p.y-35,17)*hill(p.z+2,7)
    positions[3*i]-=2.1*v+3.2*fold
    positions[3*i+1]-=.89*fold
    positions[3*i+2]+=2.2*v-.42*fold*groove+1.09*tension
    for(let c=0;c<3;c++) colors[3*i+c]*=1-fold*(.15+.22*groove)+.032*tension
  }
  // Spatial CMC weighting moves a broad pad of flesh with opposition,
  // keeping the thin web flexible and the index metacarpal stable.
  const thumbJoint=startBone[4]
  const thumbKnee=joints[thumbJoint+1]
  for(const i of neighbors.keys()) {
    const v=point(i)
    if(v.x>-14||v.y<9||v.y>77)continue
    const d=v.clone().sub(thumbKnee).dot(thumbDir)
    if(d>18||v.x>-39&&v.y>64) continue
    const cmc=step(0,1,(-v.x-20-v.z*.22-.43*Math.max(0,v.y-36))/28)*step(8,22,v.y)
    const mcp=step(-10,10,d)*cmc
    skinIndices.splice(i*4,4,1,thumbJoint,thumbJoint+1,0)
    skinWeights.splice(i*4,4,1-cmc,cmc-mcp,mcp,0)
  }
  // Blend influences on either side of the CMC and MCP seams. Limit the
  // palette to the four strongest weights for glTF and WebGL skinning.
  for(let n=0;n<4;n++){
    const joints=skinIndices.slice(), weights=skinWeights.slice()
    neighbors.forEach((adj,i)=>{
      const x=positions[3*i], y=positions[3*i+1]
      if(y<14 || y>110 || (x>-26 && y<70))return
      const combined=new Map<number,number>()
      function add(j:number,w:number){
        for(let k=4*j;k<4*j+4;k++) if(weights[k]>0){
          const bone=joints[k]
          combined.set(bone,(combined.get(bone)??0)+w*weights[k])
        }
      }
      add(i,.44)
      adj.forEach(j=>add(j,.56/adj.size))
      const influences=[...combined].sort((a,b)=>b[1]-a[1]).slice(0,4)
      const total=influences.reduce((v,p)=>v+p[1],0)
      for(let k=0;k<4;k++){
        skinIndices[4*i+k]=influences[k]?.[0]??0
        skinWeights[4*i+k]=(influences[k]?.[1]??0)/total
      }
    })
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(skinIndices,4))
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(skinWeights,4))
  geometry.setIndex(indices.concat(nails))
  geometry.addGroup(0,indices.length,0)
  geometry.addGroup(indices.length,nails.length,1)
  geometry.computeVertexNormals()
  const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:0})
  skin.color.setRGB(.634,.648,.72)
  skin.name='Skin • dermal flush and veins'
  // Detail uses bind-space coordinates: pores stay in place while skin moves.
  skin.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vDermis;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vDermis = position;')
    shader.fragmentShader=`
      varying vec3 vDermis;
      float skinHash(vec3 p){
        p=fract(p*vec3(.1031,.11369,.13787));
        p+=dot(p,p.yzx+19.19);
        return fract((p.x+p.y)*p.z);
      }
      float skinGrain(vec3 p){
        vec3 q=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        vec3 e=vec3(1.,0.,0.);
        return mix(
          mix(mix(skinHash(q),skinHash(q+e.xyy),u.x),
              mix(skinHash(q+e.yxy),skinHash(q+e.xxy),u.x),u.y),
          mix(mix(skinHash(q+e.yyx),skinHash(q+e.xyx),u.x),
              mix(skinHash(q+e.yxx),skinHash(q+1.),u.x),u.y),u.z)-.5;
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float micro=skinGrain(vDermis*2.6);
      float patchy=skinGrain(vDermis*.28);
      diffuseColor.rgb *= 1.+micro*.24+patchy*vec3(.092,.12,.143);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=normalize(normal+vec3(micro,skinGrain(vDermis*2.8+17.),patchy)*.113);
    `).replace('#include <opaque_fragment>',`
      float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
      outgoingLight+=grazing*vec3(.15,.033,.012)*length(reflectedLight.indirectDiffuse);
      #include <opaque_fragment>
    `)
  }
  const nail=new T.MeshStandardMaterial({vertexColors:true,roughness:.22})
  nail.color.setRGB(.72,.69,.81)
  nail.name='Keratin'
  const mesh=new T.SkinnedMesh(geometry,[skin,nail])
  mesh.name='Right forearm and hand'
  mesh.add(bones[0])
  mesh.bind(new T.Skeleton(bones))
  mesh.frustumCulled=false
  root.scale.setScalar(.001)
  root.add(mesh)
  camera.add(root)

  const fingertip=new V()
  function update(reach:number,pose:number,time:number){
    root.visible=reach>.001
    if(!root.visible) {
      fingertip.set(0,-.42,-.32).applyMatrix4(camera.matrixWorld)
      return
    }
    const r=T.MathUtils.clamp(reach,0,1), low=1-r
    const pulse=sin(time*1.47), breath=sin(time*2.06)
    const aspect=Math.min(1,camera.aspect)
    const drop=.34+Math.max(0,Math.tan(camera.fov*PI/360)-.61)*.4
    root.position.set((.075+.135*low+.003*breath)*aspect,-.087-.34*low-(drop-.34)*low*low+.0027*pulse,-.38+.11*low)
    root.rotation.set(-.315-.54*low,.14-.35*low+.014*breath,.65-.36*low+.007*pulse,'ZXY')
    bones[1].rotation.set(.205+.155*low+.01*breath,.261+.126*low,-.265+.113*low)
    const flex=T.MathUtils.clamp((pose-.12)*1.07+.41*low,-.12,1)
    for(let i=0;i<4;i++){
      const b=startBone[i]
      const a=flex*[.57,.8,.97,1][i]+.012*sin(1.98*time+.87*i)
      bones[b].rotation.set(-.56*a-([.094,.067,.022,.057][i]),-.058*(i-1),
        [.157,.027,-.12,-.343][i]*(1-.64*flex))
      bones[b+1].rotation.set(-1.04*a-([.099,.035,.072,.084][i]),0,(i-1)*.025)
      bones[b+2].rotation.set(-.59*a-([.074,.033,.044,.051][i]),0,(i-1)*.012)
    }
    // Thumb opposition combines palmar abduction, inward rotation at the
    // saddle joint and progressive flexion of the two phalanges.
    const t=startBone[4]
    bones[t].rotation.set(.15-.39*flex,-.05-.47*flex,-.041-.29*flex,'YZX')
    bones[t+1].rotation.set(.092-.38*flex,-.06-.13*flex,-.077-.29*flex)
    bones[t+2].rotation.set(.018-.14*flex,-.08-.18*flex,-.214-.43*flex)
    root.updateMatrixWorld(true)
    fingertip.set(0,.34*lengths[1],-.08*widths[1]).applyMatrix4(bones[startBone[1]+2].matrixWorld)
  }
  update(0,0,0)
  return {root,update,fingertip}
}
