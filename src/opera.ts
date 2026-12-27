import {createCeiling} from './ceiling'
import {createCurtains} from './curtains'
import * as T from 'three'
import { createChandelier } from './chandelier'
import { createSeats } from './seats'
const {sin,cos,PI}=Math
const mat=(color:string,metalness=0,roughness=.68)=>new T.MeshStandardMaterial({color,roughness,metalness})
const gold=mat('#e9a648',.72,.27),bronze=mat('#9b5b2c',.58,.43), ivory=mat('#edbc7f',.34,.4), ruby=mat('#861123'),wood=mat('#441f1c'),maroon=mat('#400813'),ink=mat('#180f1a'),carbon=mat('#090914')
const lamp=new T.MeshBasicMaterial({color:new T.Color(8,3.95,1.04)})
const opal=new T.MeshBasicMaterial({color:new T.Color(3.2,1.15,.18)})
export function createOpera(){
  const hall=new T.Group()
  hall.name='皇家歌剧院'
  const batches=new Map<string,{geo:T.BufferGeometry,material:T.Material,matrices:T.Matrix4[]}>()
  const base=new T.Object3D(),obj=new T.Object3D()
  const boxG=new T.BoxGeometry(), cylG=new T.CylinderGeometry(1,1,1,14), orbG=new T.SphereGeometry(1,8,6)
  function at(x=0,z=0,angle=0){base.position.set(x,0,z);base.rotation.y=angle;base.updateMatrix()}
  function put(geo:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,rz=0,rx=0,ry=0){
    obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(rx,ry,rz,'YXZ');obj.updateMatrix()
    const id=geo.uuid+m.uuid
    if(!batches.has(id))batches.set(id,{geo,material:m,matrices:[]})
    batches.get(id)!.matrices.push(new T.Matrix4().multiplyMatrices(base.matrix,obj.matrix))
  }
  const box=(m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,a=0)=>put(boxG,m,x,y,z,w,h,d,a)
  const rod=(m:T.Material,x:number,y:number,z:number,r:number,h:number)=>put(cylG,m,x,y,z,r,h,r)
  const oval=(m:T.Material,x:number,y:number,z:number,w:number,h=w,d=w,a=0)=>put(orbG,m,x,y,z,w,h,d,a)
  const arc=new T.TorusGeometry(1,.048,6,24,PI)
  const ring=new T.TorusGeometry(1,.04,6,40)
  const bayAngle=PI/13
  function bay(w:number){
    box(ink,0,7,-1.14,w+1.1,21,.4)
    box(wood,0,1.06,-.66,w+.6,3.88,.7)
    for(const a of [-1,1]){
      box(maroon,.31*a*w,1,-.28,.34*w,2.5,.1)
      for(const j of [-1,1])box(bronze,(.31*a+.16*j)*w,1,-.19,.042,2.62,.05)
      for(const j of [-1,1])box(bronze,.31*a*w,1+j*1.31,-.19,.34*w,.055,.05)
    }
    // Paired walnut doors under each loge, recessed arches and brass handles.
    for(const a of [-1,1]){
      box(ink,a*.33,.47,-.195,.653,2.65,.094)
      box(wood,a*.325,.44,-.135,.566,2.47,.041)
      for(const j of [-1,1]){
        box(bronze,a*.325+j*.224,.48,-.096,.025,2.21,.028)
        box(bronze,a*.325,.48+1.11*j,-.096,.466,.026,.027)
        box(gold,a*.994,.29+j*.84,-.075,.054,.35,.1)
      }
      box(bronze,a*.69,.46,-.057,.077,2.65,.079)
      oval(gold,a*.108,.19,-.034,.055,.079,.058)
      oval(lamp,a*.956,1.44,-.035,.064,.127,.066)
      rod(bronze,a*.956,1.24,-.032,.043,.21)
    }
    put(arc,bronze,0,1.79,-.077,.687,.41,.93)
    oval(gold,0,2.19,-.07,.103,.121,.079)
    for(const y of [2.63,6.57,10.51]){
      // Deep shadow behind the colonnade. Velvet fascia stands proud of the box.
      box(ink,0,y+1.84,-.87,w+.6,3.5,.13)
      // Pleats on each side of the box. Interleaved to avoid coplanar strips.
      for(const sign of [-1,1])for(let j=0;j<4;j++)
        rod(maroon,sign*(w*.46-j*.153),y+2.12,-.265-j*.05,.118,3.08)
      box(wood,0,y,.03,w+.37,.28,2)
      box(ruby,0,y+.51,.87,w+.16,.94,.32)
      for(const [dy,h,d,m] of [[-.14,.095,1.02,bronze],[0,.085,1.12,gold],[.18,.095,1.09,ivory],[.27,.035,1.1,gold],[.82,.058,1.08,gold],[.99,.16,1.09,wood],[1.065,.047,1.12,gold]] as const)
        box(m,0,y+dy,d,w+.18,h,.145)
      for(let i=-5;i<=5;i++){
        oval(i%2?opal:lamp,i*w/11,y-.04,1.21,.038)
        box(gold,i*w/11,y+.18,1.175,.035,.116,.045)
      }
      put(ring,gold,0,y+.555,1.078,.37,.25,.85)
      for(let i=-3;i<=3;i++) oval(gold,.2*sin(i*.4),y+.537+.079*cos(i*.4),1.106,.036,.136,.044,-i*.48)
      for(const sign of [-1,1]){
        const x=sign*(w*.5-.145)
        rod(ivory,x,y+2.36,.515,.117,2.74)
        for(let i=-2;i<=2;i++)rod(gold,x+.104*sin(i*.68),y+2.37,.518+.106*cos(i*.68),.016,2.31)
        for(const [dy,r,h] of [[1.19,.19,.28],[1.38,.15,.06],[3.49,.16,.08],[3.61,.2,.14],[3.73,.24,.07]])rod(gold,x,y+dy,.514,r,h)
        for(let j=0;j<5;j++)oval(bronze,x+.074*(j-2),y+3.64,.64,.041,.125,.067,.33*(2-j))
        box(bronze,sign*w*.465,y+.54,1.14,.14,.67,.12)
        oval(ivory,sign*w*.465,y+.57,1.21,.087,.208,.051)
        for(let j=0;j<5;j++)oval(gold,sign*(w*.14+j*.18),y+.63-.09*sin(j*PI*.25),1.08,.116,.045,.035,sign*(j-2)*.32)
        for(let j=0;j<4;j++)box(bronze,sign*(w*.153+j*.22),y+.427,1.08,.26,.029,.038,sign*(j-1.5)*.29)
      }
      put(arc,gold,0,y+2.65,.48,w*.413,1.02,.98)
      put(arc,bronze,0,y+2.65,.41,w*.439,1.15,1.24)
      oval(wood,0,y+3.67,.53,.23,.235,.124)
      oval(gold,0,y+3.65,.615,.15,.202,.078)
      rod(bronze,0,y+3,.0,.025,1.45)
      for(let j=-1;j<=1;j++){
        oval(gold,j*.21,y+2.31-Math.abs(j)*.13,.08,.073,.049,.074)
        oval(lamp,j*.21,y+2.42-Math.abs(j)*.13,.08,.063,.142,.063)
      }
    }
    box(wood,0,14.99,.17,w+.37,1.33,1.44)
    for(const [y,h,z,m] of [[14.35,.15,1.04,bronze],[14.51,.1,1.12,gold],[14.66,.07,1.17,opal],[15.06,.1,1.26,gold],[15.2,.15,1.39,ivory],[15.34,.07,1.41,gold]] as const)
      box(m,0,y,z,w+.2,h,.32)
    for(let i=-6;i<=6;i++) box(orient(i),i*w/13,14.84,1.08,.13,.28,.21)
  }
  function orient(i:number){return i%2?bronze:gold}
  for(let i=-6;i<=6;i++){
    const a=bayAngle*i
    at(-13.27*sin(a),-2-13.27*cos(a),a);bay(2*12.22*Math.tan(bayAngle/2))
  }
  for(const side of [-1,1])for(let i=0;i<2;i++){at(-side*13.27,-.125+i*3.75,side*PI/2);bay(3.75)}
  at()
  box(ink,0,18.25,0,35,.5,37)
  box(wood,0,-.95,-5,30,.2,22)
  box(maroon,0,-.84,-5,2.42,.025,21)
  for(const sign of [-1,1])box(bronze,sign*1.13,-.82,-4,.035,.012,20)
  for(let i=0;i<5;i++){
    box(wood,0,-.91+.085*i,3.9+i*.234,19,.46+.17*i,.236)
    box(gold,0,-.69+.17*i,3.77+i*.234,19,.02,.021)
  }
  box(wood,0,-.51,10.59,27,.99,11.32)
  box(ink,0,8.9,16.65,29,19,.55)
  for(const side of [-1,1]){
    box(maroon,side*11,7.3,5.53,4.7,17,.7)
    box(ink,side*11.3,8.9,10.9,.7,19,11)
    for(let i=0;i<11;i++){
      const x=side*(1.55+i*.535)
      rod(bronze,x,.025,5.14,.112,.056)
      oval(lamp,x,.078,5.14,.066,.059,.066)
    }
    // Double fluted pilasters supporting the proscenium on the audience side.
    for(let j=0;j<2;j++){
      let x=side*(9.1+2.3*j)
      rod(bronze,x,7.66,5.08,.35,15.5)
      for(let i=-6;i<=6;i++)rod(gold,x+.33*sin(i*.253),7.6,5.06-.33*cos(i*.253),.039,13.4)
      for(const y of [.36,.59,.9,4.05,10.75,14.35,14.51,14.88,15.12])rod(ivory,x,y,5.06,.456,.1)
      box(wood,x,-.21,5.11,1.14,1.25,.99)
    }
    for(const y of [2.39,7.43,12.64]){
      put(ring,gold,side*10.25,y,5.143,.69,1.72,1.5)
      for(let j=0;j<12;j++)oval(gold,side*10.25+sin(j*PI/6)*.31,y+cos(j*PI/6)*.65,5.077,.06,.457,.051,-j*PI/6)
      oval(opal,side*10.25,y,5.018,.18,.265,.09)
    }
    for(let j=0;j<3;j++){
      const z=7.3+3.52*j
      box(wood,side*10.84,7.4,z,.17,15.6,3.37)
      box(maroon,side*10.69,7.4,z,.2,14.97,3.11)
      for(const sign of [-1,1])rod(gold,side*10.56,7.4,z+1.55*sign,.057,15.28)
      for(let y=1;y<15;y+=3.65)box(bronze,side*10.54,y,z,.148,.13,3.13)
    }
  }
  for(const [y,h] of [[15.02,.1],[15.36,.17],[15.7,.2],[16.07,.055]])box(gold,0,y,5.04,24,h,.44)
  box(wood,0,16.85,5.4,26,2.74,.4)
  // Varnished boards, with alternating long seams and a subtle longitudinal grain.
  const maple=mat('#5e372e',.24,.34)
  maple.name='Parquet'
  maple.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 board;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`
      #include <worldpos_vertex>
      board=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
    `)
    shader.fragmentShader='varying vec3 board;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float g=board.z*310.+sin(board.x*2.7+board.z*7.)*3.;
      float grain=.81+.056*sin(g)+.042*sin(g*.41)+.044*sin(g*.69)+.035*cos(3.14*g+board.x);
      diffuseColor.rgb*=grain*(.84+.13*cos(floor((board.z-5.)*5.)*23.45));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor+=.04*sin(g);
    `)
  }
  for(let i=0;i<55;i++){
    const split=(i*7%11)-5
    box(maple,split*.5-5.5,-.008,5.1+i*.2,11+split-.003,.016,.197)
    box(maple,split*.5+5.5,-.008,5.1+i*.2,11-split-.003,.016,.197)
  }
  hall.add(createCeiling(),createCurtains())
  const chandelier=createChandelier();chandelier.position.set(0,16,-2)
  hall.add(chandelier,createSeats())
  for(const b of batches.values()){
    const mesh=new T.InstancedMesh(b.geo,b.material,b.matrices.length)
    b.matrices.forEach((m,i)=>mesh.setMatrixAt(i,m))
    hall.add(mesh)
  }
  return hall
}
