import {volumeGLSL} from './volume'
import * as T from 'three'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { createOpera } from './opera'
import { createRain } from './rain'
import { createHand } from './hand'
import { looks,type Settings } from './settings'
const rad=T.MathUtils.degToRad
function reflections(renderer:T.WebGLRenderer){
  const room=new T.Scene()
  room.background=new T.Color(.19,.117,.105)
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12
    const l=new T.Mesh(new T.PlaneGeometry(i%3?1:4,i%3?6:1.3),new T.MeshBasicMaterial({color:new T.Color(4.8,3.7,2.5)}))
    l.position.set(12*Math.sin(a),i%2?3:-2,12*Math.cos(a)); l.lookAt(0,0,0);room.add(l)
  }
  const overhead=new T.Mesh(new T.CircleGeometry(4,24),new T.MeshBasicMaterial({color:new T.Color(2,1.9,1.75)}))
  overhead.position.y=9;overhead.rotation.x=Math.PI*.5;room.add(overhead)
  const pm=new T.PMREMGenerator(renderer),tex=pm.fromScene(room,.02).texture
  pm.dispose()
  return tex
}
export function createStudio(canvas:HTMLCanvasElement){
  const renderer=new T.WebGLRenderer({canvas,preserveDrawingBuffer:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(62,1,.025,65)
  scene.background=new T.Color('#181122')
  scene.environment=reflections(renderer)
  scene.environmentIntensity=.34
  const fog=new T.FogExp2('#48243a',.016)
  scene.fog=fog
  const hall=createOpera(),rain=createRain()
  const hemi=new T.HemisphereLight('#ffeceb','#d3a09a',1)
  const key=new T.DirectionalLight(),fill=new T.DirectionalLight()
  fill.position.set(-.85,.5,.9)
  const ceiling=new T.PointLight('#ffd581',145,25);ceiling.position.set(0,11,-2)
  const left=new T.PointLight('#ffa86c',105,22),right=left.clone()
  left.position.set(-7.2,6,3);right.position.set(7.2,6,3)
  scene.add(camera,hall,rain.mesh,hemi,key,fill,ceiling,left,right)
  const hand=createHand(camera)
  const bounce=new T.PointLight('#fff1ef',.36,1.3)
  bounce.position.set(-.48,.22,.08);camera.add(bounce)
  const target=new T.WebGLRenderTarget(2,2,{samples:4,type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,depthTexture:new T.DepthTexture(2,2)})
  const bloom=new UnrealBloomPass(new T.Vector2(10,10),.36,.45,1.15)
  const u={viewToWorld:{value:new T.Matrix4()},eye:{value:camera.position},beamA:{value:new T.Color()},beamB:{value:new T.Color()},beams:{value:1},clock:{value:0},pan:{value:0},src:{value:target.texture},depth:{value:target.depthTexture},expVal:{value:1},dof:{value:.1},focus:{value:3},px:{value:new T.Vector2()}}
  const resolve=new FullScreenQuad(new T.ShaderMaterial({
    uniforms:u,
    vertexShader:`varying vec2 vUv;varying vec3 ray;uniform mat4 viewToWorld;uniform vec3 eye;
      void main(){vUv=uv;ray=(viewToWorld*vec4(position.xy,0.,1.)).xyz;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 vUv;
      ${volumeGLSL}
      uniform sampler2D src,depth;
      uniform vec2 px;
      uniform float expVal,dof,focus;
      float z(vec2 p){return .025*65./(65.-texture2D(depth,p).r*64.975);}
      void main(){
        vec3 c=texture2D(src,vUv).rgb;
        float d=z(vUv),blur=min(.021,abs(1./d-1./focus)*dof*.012);
        if(blur>px.y*.45){
          vec2 a=vec2(0.,1.);float w=1.;
          for(int i=0;i<14;i++){
            a=mat2(-.73737,.67549,-.67549,-.73737)*a;
            vec2 p=vUv+a*vec2(px.x/px.y,1.)*sqrt((float(i)+.5)/14.)*blur;
            float k=smoothstep(.65,.99,z(p)/d);
            c+=k*texture2D(src,p).rgb;w+=k;
          }
          c/=w;
        }
        if(beams>.0)c+=shafts(d);
        vec2 e=vUv-.5;
        c*=expVal*(1.-1.06*dot(e,e));
        c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
        c=pow(c,vec3(1.12,1.09,1.03));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  function resize(w:number,h:number){
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
    target.setSize(w,h);bloom.setSize(w,h);u.px.value.set(1/w,1/h)
  }
  const colors=[new T.Color(),new T.Color(),new T.Color()]
  const finger=new T.Vector3()
  function render(s:Settings,t:number,reach:number,drop=t*s.fall,turn=t*s.tumble){
    camera.fov=s.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const look=looks[s.preset]
    colors[0].set(s.tint);colors[1].set(look[2]);colors[2].set(look[3])
    const a=rad(s.azimuth)
    key.position.set(Math.sin(a),1.15,-Math.cos(a)).normalize()
    key.color.copy(colors[0]);key.intensity=1.11*s.power
    fill.color.copy(colors[2]);fill.intensity=.36*s.power
    hemi.intensity=.34*s.power+.06
    scene.environmentIntensity=.155*s.power+.03
    ceiling.intensity=63*s.power;ceiling.color.copy(colors[0])
    left.color.copy(colors[1]);right.color.copy(colors[2])
    left.intensity=right.intensity=83*s.power
    fog.density=s.haze;fog.color.copy(colors[0]).multiplyScalar(.035).add(new T.Color(.006,.009,.019))
    bounce.intensity=.58*s.power*reach
    bounce.color.copy(colors[0]).lerp(new T.Color(1,.93,1),.72)
    hand.update(reach,s.pose,t)
    finger.copy(hand.fingertip)
    rain.update(s,t,drop,turn,key.position,colors,finger,reach)
    renderer.setRenderTarget(target);renderer.render(scene,camera)
    bloom.strength=s.glow
    if(s.glow>.001)bloom.render(renderer,target,target,0,false)
    u.expVal.value=s.exposure;u.focus.value=s.focus;u.dof.value=s.dof
    const view=camera.matrixWorld.clone().setPosition(0,0,0)
    u.viewToWorld.value.multiplyMatrices(view,camera.projectionMatrixInverse)
    u.beams.value=s.beams*s.power;u.clock.value=t;u.pan.value=a
    u.beamA.value.copy(colors[1]).lerp(colors[0],.33)
    u.beamB.value.copy(colors[2]).lerp(colors[0],.2).multiplyScalar(.72)
    renderer.setRenderTarget(null);resolve.render(renderer)
  }
  return {resize,render,camera,hall,renderer}
}
