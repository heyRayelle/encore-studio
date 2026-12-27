import * as T from 'three'
import type { Settings } from './settings'

export const maxCount=72000
export function createRain() {
  // One three-dimensional paper strip per instance. Five cross-sections bend in the vertex shader.
  const plane = new T.PlaneGeometry(1,1,1,5)
  const geo=new T.InstancedBufferGeometry()
  geo.setIndex(plane.index)
  geo.setAttribute('position',plane.attributes.position)
  let state=3627151
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  for(const a of ['seed','spin','hue']){
    const values=new Float32Array(maxCount*4)
    for(let i=0;i<values.length;i++) values[i]=random()
    geo.setAttribute(a,new T.InstancedBufferAttribute(values,4))
  }
  const u={glint:{value:.68},t:{value:0},drop:{value:0},turn:{value:0}, size:{value:1}, gust:{value:1}, wind:{value:new T.Vector2()}, palette:{value:new T.Vector4()}, key:{value:new T.Color()}, sideA:{value:new T.Color()},sideB:{value:new T.Color()},dir:{value:new T.Vector3()},haze:{value:0},hand:{value:new T.Vector3()},reach:{value:0}}
  const mat=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,
  vertexShader:`
    attribute vec4 seed,spin,hue;
    uniform float t,drop,turn,size,gust,reach;
    uniform vec2 wind;
    uniform vec4 palette;
    uniform vec3 hand;
    varying vec3 N,P,pigment;
    varying float foil;
    mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    void main(){
      float id=spin.w*41.;
      float age=drop*(.69+seed.a*.83);
      float height=mod(seed.y*18.0-age,18.);
      bool stage=spin.y<.57;
      vec2 bounds=stage?vec2(17.,11.9):vec2(22.5,18.);
      vec2 center=stage?vec2(0.,9.85):vec2(0.,-5.1);
      vec2 offset=wind*drop*(.75+.48*spin.z);
      offset+=gust*(vec2(sin(id+t*1.23),cos(id*3.+t*1.48))*.48+.32*vec2(cos(1.5*t+seed.z*33.),sin(t+seed.x*39.)));
      vec2 xz=mod(seed.xz*bounds+offset,bounds)-bounds*.5+center;
      vec3 pos=vec3(xz.x,height-.97+.16*gust*sin(t*3.+id),xz.y);
      float floorY=xz.y>4.97?.0:-.84;
      float resting=1.-smoothstep(floorY+.015,floorY+.16,pos.y);
      pos.y=max(floorY+.006,pos.y);
      vec3 delta=pos-hand;
      pos+=reach*.14*(1.-smoothstep(.0,.28,length(delta)))*normalize(delta+vec3(.0001));
      float dist=length(cameraPosition-pos);
      float base=(.029+.066*spin.x*spin.x)*size*smoothstep(.11,.46,dist);
      float ratio=mix(.85,2.1,hue.w);
      if(hue.w>.967) ratio=5.9;
      float bend=(spin.y-.46)*2.13+.31*sin(id+turn*4.);
      float v=position.y;
      vec3 shape=vec3(position.x,v*ratio,bend*v*v*ratio+.28*v*position.x);
      vec3 n=normalize(vec3(-.28*v,-(2.*bend*v+.28*position.x/ratio),1.));
      mat2 ax=rot(6.28*seed.z+turn*(1.5+spin.z*4.)+.33*sin(3.*turn+id));
      mat2 ay=rot(id+turn*(spin.x*4.-1.6));
      mat2 az=rot(id*.8+sin(turn*1.57+id)+turn*(seed.x-.45)*2.);
      shape.yz=ax*shape.yz; shape.xz=ay*shape.xz; shape.xy=az*shape.xy;
      n.yz=ax*n.yz;n.xz=ay*n.xz;n.xy=az*n.xy;
      vec2 flatShape=rot(id*2.)*vec2(position.x,v*ratio);
      vec3 settled=vec3(flatShape.x,.17*v*v,flatShape.y);
      shape=mix(shape,settled,resting);
      n=mix(n,vec3(0.,n.y<0.?-1.:1.,0.),resting);
      P=pos+base*shape;N=n;
      foil=step(hue.z,palette.w);
      if(hue.x<palette.x) pigment=vec3(1.,.007,.033);
      else if(hue.x<palette.x+(1.-palette.x)*palette.y) pigment=hue.y<.54?vec3(1.,.58,.032):vec3(1.,.22,.012);
      else if(hue.y<palette.z){
        pigment=spin.z<.29?vec3(.016,.54,1.):spin.z<.58?vec3(.03,1.,.71):spin.z<.8?vec3(.52,.15,1.):vec3(.57,.95,.075);
      }else pigment=seed.x<.29?vec3(1.,.05,.43):seed.x<.62?vec3(1.,.34,.44):seed.x<.82?vec3(1.,.82,.44):vec3(.87,.95,1.);
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
  fragmentShader:`
    varying vec3 N,P,pigment;
    varying float foil;
    uniform vec3 key,sideA,sideB,dir;
    uniform float haze,glint;
    vec3 lamp(vec3 L,vec3 C,vec3 n,vec3 v){
      float spec=abs(dot(n,normalize(v+L)));
      return C*(pigment*(.052+.49*pow(abs(dot(n,L)),1.47))+mix(vec3(1.),pigment,foil*.64)*mix(.018*pow(spec,9.),glint*(2.14*pow(spec,139.)+.23*pow(spec,22.)),foil));
    }
    void main(){
      vec3 v=normalize(cameraPosition-P),n=normalize(N);
      vec3 c=lamp(dir,key,n,v)+lamp(normalize(vec3(-8.,13.,5.)-P),sideA,n,v)+lamp(normalize(vec3(8.,12.,6.)-P),sideB,n,v);
      float f=length(cameraPosition-P)*haze;
      c+=pigment*(.036+.085*abs(n.y));
      vec3 r=reflect(-v,n);
      // Strips of gilt balcony and cove lighting reflected in the folded foil.
      float rows=pow(.5+.5*cos(32.*r.y),10.)*(1.-smoothstep(.12,.85,abs(r.y)));
      float edge=pow(1.-abs(dot(n,v)),4.);
      c*=mix(1.,.71+.23*r.y+.16*rows,foil);
      c+=foil*glint*(.21*rows+.105*edge)*mix(pigment,vec3(1.),.43)*key;
      c*=mix(.69,1.,smoothstep(0.,.5,P.y));
      c/=1.+.68*max(0.,max(max(c.r,c.g),c.b)-.82);
      gl_FragColor=vec4(mix(c,vec3(.019,.013,.028),1.-exp(-f*f)),1.);
    }`
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.name='永续彩纸 · GPU 折片'
  mesh.frustumCulled=false
  function update(s:Settings,t:number,drop:number,turn:number,dir:T.Vector3,colors:T.Color[],hand:T.Vector3,reach:number){
    geo.instanceCount=Math.min(maxCount,Math.round(s.count))
    u.glint.value=s.glint;u.t.value=t;u.drop.value=drop;u.turn.value=turn;u.size.value=s.size;u.gust.value=s.turbulence
    const theta=T.MathUtils.degToRad(s.heading)
    u.wind.value.set(Math.cos(theta),Math.sin(theta)).multiplyScalar(s.wind)
    u.palette.value.set(s.red*.01,s.gold*.01,s.cool*.01,s.foil*.01)
    u.key.value.copy(colors[0]).lerp(new T.Color(1,1,1),.48).multiplyScalar(s.power*1.32)
    u.sideA.value.copy(colors[1]).multiplyScalar(s.power*.8)
    u.sideB.value.copy(colors[2]).multiplyScalar(s.power*.81)
    u.dir.value.copy(dir);u.haze.value=s.haze;u.hand.value.copy(hand);u.reach.value=reach
  }
  return {mesh,update}
}
