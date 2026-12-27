// Offline GLB review desk. The shipped GLB and the bytes saved via the UI
// are identical. Only the viewing light, background and framing are local.
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const $=selector=>document.querySelector(selector)
const buffer=Uint8Array.from(atob($('#glb').textContent.trim()),c=>c.charCodeAt(0))
$('#glb').remove()
$('#save').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'}))
  a.download='RightHand.glb'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

async function view(){
  const gltf=await new GLTFLoader().parseAsync(buffer.buffer,'')
  const hand=gltf.scene
  const renderer=new T.WebGLRenderer({canvas:$('canvas'),alpha:true,antialias:true})
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.VSMShadowMap
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(36,1,.005,5)
  const orbit=new OrbitControls(camera,renderer.domElement)
  orbit.target.set(0,0,-.398)
  orbit.enablePan=false
  orbit.minDistance=.138
  orbit.maxDistance=1.45
  orbit.rotateSpeed=.83
  orbit.zoomSpeed=.87
  orbit.update()
  orbit.saveState()

  const key=new T.DirectionalLight('#fff6ea',.81)
  key.castShadow=true
  key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow.camera,{left:-.48,right:.48,bottom:-.48,top:.48,near:.1,far:2})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias=-.00014
  key.shadow.normalBias=.00043
  key.shadow.radius=22
  key.shadow.blurSamples=18
  const softbox=new T.DirectionalLight('#fff7f2',1.35)
  const rim=new T.DirectionalLight('#ffe8d6',1.15)
  const wall=new T.Mesh(new T.PlaneGeometry(5,5),new T.ShadowMaterial({opacity:.18,color:'#4c3724'}))
  wall.receiveShadow=true
  const ambient=new T.HemisphereLight('#fffbfa','#e0d8d2',.64)
  scene.add(camera,hand,key,key.target,softbox,softbox.target,rim,rim.target,ambient,wall)
  hand.traverse(obj=>{
    if(!obj.isSkinnedMesh)return
    obj.frustumCulled=false
    obj.castShadow=true
    // The rig is animated well away from bind-pose bounds.
    obj.receiveShadow=false
    if(!obj.material.name.startsWith('Skin'))return
    obj.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 restPosition;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n restPosition = position;')
      shader.fragmentShader=`
        varying vec3 restPosition;
        float pores(vec3 p){
          p=fract(p*vec3(.10131,.09771,.10970));
          p+=dot(p,p.yzx+37.39);
          return fract((p.x+p.y)*p.z)-.5;
        }
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 rest=restPosition*2400.;
        float detail=pores(floor(rest));
        diffuseColor.rgb*=1.+.064*detail+.055*pores(floor(rest*.39));
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal+.042*vec3(detail,pores(floor(rest+23.)),pores(floor(rest+53.))));
      `)
    }
  })

  // The 2 s mark of Reach contains the calibrated first-person view.
  // Curl is a wrist-local action. Keep the extended forearm for that clip.
  const mixer=new T.AnimationMixer(hand)
  const reach=mixer.clipAction(T.AnimationClip.findByName(gltf.animations,'Reach'))
  const curl=mixer.clipAction(T.AnimationClip.findByName(gltf.animations,'Curl'))
  for(const a of [reach,curl]) {a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true}
  reach.play()
  mixer.setTime(2)
  hand.updateMatrixWorld(true)
  const forearm=hand.getObjectByName('Forearm')
  const wrist=hand.getObjectByName('Wrist')
  const homePos=forearm.position.clone(),homeRot=forearm.quaternion.clone()
  const homeWrist=wrist.getWorldPosition(new T.Vector3())
  const at=new T.Vector3()
  let action=reach,time=2,playing=false,frame=0,previous=0
  const range=$('input')
  const play=$('#play')
  function pose(){
    action.paused=false
    mixer.setTime(time)
    if(action===curl) {
      forearm.position.copy(homePos)
      forearm.quaternion.copy(homeRot)
    }
    // Track the wrist during the entry and exit so the hand stays visible.
    // At the reference frame this correction is zero.
    hand.position.set(0,0,0)
    const delta=wrist.getWorldPosition(at).sub(homeWrist)
    hand.position.set(-.84*delta.x,-.91*delta.y,-1.37*delta.z)
    range.value=time
    const end=action.getClip().duration
    range.style.setProperty('--t',100*time/end+'%')
    $('output').firstChild.textContent=time.toFixed(2)
    $('output span').textContent=' / '+end.toFixed(2)+' 秒'
  }
  function render(){
    const aim=orbit.target
    for(const light of [key,softbox,rim]) light.target.position.copy(aim)
    key.position.set(.093,.117,1).applyQuaternion(camera.quaternion).add(aim)
    softbox.position.set(.93,.55,.39).applyQuaternion(camera.quaternion).add(aim)
    rim.position.set(-.65,.8,-.72).applyQuaternion(camera.quaternion).add(aim)
    wall.position.set(0,0,-.34).applyQuaternion(camera.quaternion).add(aim)
    wall.quaternion.copy(camera.quaternion)
    renderer.render(scene,camera)
  }
  function resize(){
    const w=innerWidth,h=innerHeight
    renderer.setPixelRatio(Math.min(2,devicePixelRatio))
    renderer.setSize(w,h,false)
    camera.fov=Math.max(35.5,2*Math.atan(.224*h/w)*180/Math.PI)
    camera.aspect=w/h
    const f=.5*h/Math.tan(T.MathUtils.degToRad(camera.fov*.5))
    camera.setViewOffset(w,h,.079*f,.056*f,w,h)
    camera.updateProjectionMatrix()
    render()
  }
  function tick(now){
    if(!playing)return
    if(previous)time=(time+Math.min(.1,(now-previous)*.001))%action.getClip().duration
    previous=now
    pose()
    render()
    frame=requestAnimationFrame(tick)
  }
  function run(on){
    cancelAnimationFrame(frame)
    playing=on
    play.setAttribute('aria-pressed',String(on))
    play.setAttribute('aria-label',on?'暂停':'播放')
    if(on) {
      if(time>=action.getClip().duration)time=0
      previous=0
      frame=requestAnimationFrame(tick)
    }
  }
  function select(next,t,auto){
    mixer.stopAllAction()
    action=next
    action.reset().play()
    time=t
    range.max=action.getClip().duration
    $('#reach').setAttribute('aria-pressed',String(action===reach))
    $('#curl').setAttribute('aria-pressed',String(action===curl))
    run(auto)
    pose()
    render()
  }
  function reset(){
    orbit.reset()
    select(reach,2,false)
  }
  range.addEventListener("pointerdown",()=>run(false))
  range.addEventListener("keydown",()=>run(false))
  range.addEventListener('input',()=>{run(false);time=+range.value;pose();render()})
  $('#reach').onclick=()=>select(reach,0,true)
  $('#curl').onclick=()=>select(curl,0,true)
  $('#reset').onclick=reset
  play.onclick=()=>run(!playing)
  orbit.addEventListener('change',()=>{if(!playing)render()})
  addEventListener('resize',resize)
  addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.metaKey||e.ctrlKey)return
    if(e.code==='KeyR')reset()
    if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();run(!playing)}
  })
  document.addEventListener('visibilitychange',()=>{previous=0})
  pose()
  resize()
  $('p').hidden=true
  $('footer').hidden=false
}

view().catch(error=>{
  $('p').textContent='无法显示模型。请用支持 WebGL 2 的浏览器打开，或保存 GLB 文件后在 Blender 中导入。'
  console.error(error)
})
