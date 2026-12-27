import './style.css'
import {parsePreset,type Preset} from './preset'
import * as T from 'three'
import {createStudio} from './studio'
import {defaults,duration,looks,sample,storyboard,type Frame,type Settings} from './settings'
import {isSeat} from './seats'
import {renderFilm,startRecording} from './export'
import {$,active,buildUI,controls,field,glyph,modal,paint,panel,selectTab,timeline,toast} from './panel'

buildUI()
const canvas=$<HTMLCanvasElement>('world')
const studio=(()=>{
  try{return createStudio(canvas)}
  catch(error){modal('无法开启三维场景','<p>请在启用图形加速的 Chrome 浏览器打开，确认设备支持 WebGL 2。</p>');throw error}
})()
const {camera}=studio, rad=T.MathUtils.degToRad,clamp=T.MathUtils.clamp
const cfg={...defaults}
const home=()=>new T.Vector3(0,1.62,10.3)
const pos=home(),origin=home()
let yaw=0,pitch=21, film=false, playing=!matchMedia('(prefers-reduced-motion: reduce)').matches
let frames=structuredClone(storyboard),draft:Frame|null=null
let t=0,drop=0,turn=0,action=-100,stance=0,walk=0,bob=0
let live:ReturnType<typeof startRecording>|null=null,locked=false
const keys=new Set<string>()
const sel=(id:string)=>$<HTMLSelectElement>(id)
const value=(id:string)=>+field(id).value
const mmss=(sec:number)=>[Math.floor(sec/60),Math.floor(sec%60)].map(x=>String(x).padStart(2,'0')).join(':')
const labelTime=(sec:number)=>mmss(sec)+'.'+String(Math.floor((sec+.00001)*100)%100).padStart(2,'0')
const errorMessage=(e:unknown)=>toast(e instanceof Error?e.message:String(e))
function layout(){
  const [a,b]=sel('aspect').value.split(':').map(Number)
  const ratio=a/b||innerWidth/innerHeight
  const w=Math.min(innerWidth,innerHeight*ratio),h=w/ratio
  const scale=value('res')/Math.max(w,h)
  const even=(x:number)=>Math.max(2,Math.round(x/2)*2)
  return {w,h,x:even(w*scale),y:even(h*scale)}
}
function resize(output=false){
  const {x,y,w,h}=layout()
  const scale=Math.min(devicePixelRatio,Math.sqrt(2080000/(w*h)),1.6)
  canvas.style.width=w+'px';canvas.style.height=h+'px'
  studio.resize(output?x:Math.round(w*scale),output?y:Math.round(h*scale))
  $('dimensions').textContent=x+' × '+y
  $('length').textContent=duration+' 秒 · '+duration*value('fps')+' 帧'
}
for(const id of ['aspect','res','fps'])sel(id).onchange=()=>resize()
window.onresize=()=>{if(!live&&!locked)resize()}

function syncSettings(){
  for(const [id] of controls){
    if(!(id in cfg))continue
    field(id).value=String(cfg[id as keyof Settings]);paint(field(id))
  }
  field('tint').value=cfg.tint
  $('hex').textContent=cfg.tint.toUpperCase()
  looks.forEach((p,i)=>$('look'+i).classList.toggle('on',cfg.preset===i&&cfg.tint===p[1]))
}
for(const [id] of controls){
  field(id).oninput=()=>{
    Object.assign(cfg,{[id]:value(id)})
    paint(field(id))
  }
}
field('tint').oninput=()=>{cfg.tint=field('tint').value;syncSettings()}
looks.forEach((p,i)=>$('look'+i).onclick=()=>{
  cfg.preset=i;cfg.tint=p[1];syncSettings()
})
$('reset').onclick=()=>{
  if(active==='out'){
    if(live)return
    sel('aspect').value='fit';sel('fps').value='30';sel('res').value='1920';resize()
  }else if(active==='film'){
    frames=structuredClone(storyboard);origin.copy(home());draft=null;markers();scrub(0)
  }else{
    for(const [id] of controls)if($(active).contains(field(id)))Object.assign(cfg,{[id]:defaults[id as keyof Settings]})
    if(active==='light'){cfg.preset=0;cfg.tint=defaults.tint}
    if(active==='lens')field('auto').checked=true
    syncSettings()
  }
  toast('已恢复本组默认值')
}

function play(state:boolean){
  playing=state
  if(state){draft=null}
  $('play').innerHTML=state?glyph.pause:glyph.play
}
function markers(){
  $('markers').replaceChildren()
  if(film)frames.forEach(f=>{
    const b=document.createElement('button')
    b.title='关键帧 '+labelTime(f.time);b.innerHTML=glyph.diamond
    b.style.left=100*f.time/duration+'%';b.onclick=()=>{scrub(f.time);panel(true);selectTab('film')}
    $('markers').append(b)
  })
}
const currentFrame=()=>sample(frames,Math.min(t,duration))
const matches=(f:Frame)=>Math.abs(f.time-Math.min(t,duration))<.006
function syncFrame(){
  const current=draft??currentFrame()
  for(const [id] of timeline){
    field(id).value=String(current[id as keyof Frame]);paint(field(id))
  }
  $('keyTime').textContent=labelTime(current.time)
  $('saveKey').querySelector('span')!.textContent=frames.some(matches)?'更新关键帧':'写入关键帧'
  $<HTMLButtonElement>('delKey').disabled=frames.length<2||!frames.some(matches)
  Array.from($('markers').children).forEach((b,i)=>b.classList.toggle('on',matches(frames[i])))
}
function syncTime(){
  const end=film?duration:Math.max(60,Math.ceil(t/60)*60)
  field('seek').max=String(end);field('seek').value=String(Math.min(end,t));paint(field('seek'))
  $('time').textContent=mmss(Math.min(t,end));$('end').textContent=mmss(end)
  if(film)syncFrame()
}
function scrub(time:number){
  play(false);draft=null;t=time;drop=t*cfg.fall;turn=t*cfg.tumble
  action=-100;stance=0;syncTime()
}
function mode(cine:boolean){
  film=cine
  keys.clear();bob=0
  $('transport').classList.toggle('editing',film)
  $('cinema').classList.toggle('on',film);$('free').classList.toggle('on',!film)
  $('guide').hidden=film
  if(film){selectTab('film');panel(true)}
  else if(active==='film')selectTab('light')
  markers();scrub(0);play(true)
}
$('free').onclick=()=>mode(false)
$('cinema').onclick=()=>mode(true)
$('tabfilm').onclick=()=>{if(!film)mode(true);else selectTab('film')}
$('play').onclick=()=>{
  if(film&&t>=duration&&!playing)scrub(0)
  play(!playing)
}
$('replay').onclick=()=>{scrub(0);play(true)}
field('seek').oninput=()=>scrub(value('seek'))
function editFrame(changes:Partial<Frame>){
  play(false)
  draft={...(draft??currentFrame()),...changes};syncFrame()
}
for(const [id] of timeline)field(id).oninput=()=>editFrame({[id]:value(id)})
$('saveKey').onclick=()=>{
  play(false)
  const frame=draft??currentFrame()
  frames=frames.filter(f=>!matches(f))
  frames.push({...frame,time:Math.round(frame.time*100)/100})
  frames.sort((a,b)=>a.time-b.time)
  draft=null;markers();syncFrame();toast('已写入 '+labelTime(frame.time))
}
$('delKey').onclick=()=>{
  if(frames.length<=1)return
  play(false);frames=frames.filter(f=>!matches(f));draft=null;markers();syncFrame()
}
$('setOrigin').onclick=()=>{origin.copy(pos);toast('已锁定在自由探索的机位')}
$('stage').onclick=()=>{origin.copy(home());toast('已锁定在舞台中央')}
$('home').onclick=()=>{
  if(film)origin.copy(home())
  else{pos.copy(home());pitch=21;yaw=0}
}
function gesture(){
  if(film&&active==='film'&&!playing){editFrame({reach:(draft??currentFrame()).reach>.5?0:1});return}
  if(!playing)play(true)
  action=t
}
$('hand').onclick=$('preview').onclick=gesture
function clean(){
  if(document.querySelector('dialog[open]'))return
  $('ui').classList.toggle('clean')
  canvas.classList.toggle('clean')
  document.body.style.cursor=$('ui').classList.contains('clean')?'none':'auto'
}
$('hide').onclick=clean
$('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{toast('浏览器未允许全屏')}
}
$('help').onclick=()=>modal('操作说明',`<p>用 WASD 沿舞台和过道移动，按住 Shift 加速。按住鼠标拖动环视，双击画面锁定鼠标，Esc 退出锁定。方向键也可以调节视角。</p>
<p>空格伸手，K 暂停或播放，H 隐藏或恢复界面，Tab 收起面板，F 全屏，P 截图，R 录制。触屏可拖动观察，双击可恢复隐藏的界面。</p>
<p>电影制作会将机位锁定在舞台。选中菱形或拖动时间轴后，可修改视角、动作和灯光。点击写入或更新关键帧，再播放预览。按逗号或句号可按输出帧率逐帧检查。12 秒后会保持最后的取景，彩带继续飘落。</p>
<p>“保存预设”会在本浏览器保存参数、探索位置、电影机位和所有已写入的关键帧。</p>`)

function look(x:number,y:number){
  if(locked)return
  const f=draft??currentFrame()
  const spin=(film?f.yaw:yaw)-x*.145,tilt=(film?f.pitch:pitch)-y*.145
  if(film)editFrame({yaw:clamp(spin,-180,180),pitch:clamp(tilt,-88,88)})
  else {yaw=spin;pitch=clamp(tilt,-89,89)}
}
let dragging=false,lastTap=0
canvas.onpointerdown=e=>{
  if(locked)return
  if(e.pointerType==='touch'&&performance.now()-lastTap<300&&$('ui').classList.contains('clean'))clean()
  lastTap=performance.now()
  dragging=true;canvas.setPointerCapture(e.pointerId)
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
}
canvas.onpointermove=e=>{if(dragging||document.pointerLockElement===canvas)look(e.movementX,e.movementY)}
canvas.onlostpointercapture=canvas.onpointerup=()=>{dragging=false}
canvas.ondblclick=async()=>{
  if($('ui').classList.contains('clean'))return clean()
  if(!document.pointerLockElement)try{await canvas.requestPointerLock()}catch{toast('按住鼠标拖动即可环视')}
}
document.onpointerlockchange=()=>{dragging=false}
const bindings:Record<string,string>={KeyH:'hide',KeyK:'play',Space:'hand',KeyP:'snap',KeyR:'rec',KeyF:'full'}
window.addEventListener('keydown',e=>{
  if(locked||document.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.altKey)return
  if(e.code==='Escape'&&$('ui').classList.contains('clean'))clean()
  if(e.code==='Tab'&&!e.shiftKey&&(document.activeElement===document.body||$('panel').hidden)){e.preventDefault();panel($('panel').hidden);return}
  if(e.code.startsWith('Arrow')&&e.target instanceof HTMLInputElement)return
  if(e.target instanceof HTMLSelectElement&&e.code.startsWith('Arrow'))return
  if(film&&['Comma','Period'].includes(e.code)){
    e.preventDefault()
    const fps=value('fps')
    scrub(clamp((Math.round(Math.min(t,duration)*fps)+(e.code==='Comma'?-1:1))/fps,0,duration))
    return
  }
  if(e.code in bindings){
    e.preventDefault();if(!e.repeat)$(bindings[e.code]).click()
    return
  }
  keys.add(e.code)
  $(e.code)?.classList.add('pressed')
})
window.onkeyup=e=>{keys.delete(e.code);$(e.code)?.classList.remove('pressed')}
window.onblur=()=>{keys.clear();document.querySelectorAll('.pressed').forEach(k=>k.classList.remove('pressed'));dragging=false}
const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b))
function valid(x:number,z:number){
  return z<=15.05&&Math.hypot(x,Math.min(z+2,0))<12.05&&(z<4.82||Math.abs(x)<6.86)&&!isSeat(x,z)
}
function travel(dt:number){
  if(document.querySelector('dialog[open]'))return
  const h=axis('ArrowRight','ArrowLeft'),v=axis('ArrowDown','ArrowUp')
  if(h||v)look(390*h*dt,390*v*dt)
  if(film)return
  const dx=axis('KeyD','KeyA'),dz=axis('KeyS','KeyW')
  const speed=(keys.has('ShiftLeft')||keys.has('ShiftRight')?4:2.15)/Math.max(1,Math.hypot(dx,dz))
  const a=rad(yaw),x=pos.x+(dx*Math.cos(a)+dz*Math.sin(a))*dt*speed,z=pos.z+(dz*Math.cos(a)-dx*Math.sin(a))*dt*speed
  const prevX=pos.x,prevZ=pos.z
  if(valid(x,pos.z))pos.x=x
  if(valid(pos.x,z))pos.z=z
  pos.y=1.62-.85*clamp((4.96-pos.z)/1.19,0,1)
  const move=Math.hypot(pos.x-prevX,pos.z-prevZ)
  walk+=move*4.25
  bob=T.MathUtils.damp(bob,move>.0001?.019:0,9,dt)
}
function draw(time=t,offline=false){
  const cine=offline||film
  const f=offline?sample(frames,time):draft??currentFrame()
  const s={...cfg}
  camera.position.copy(cine?origin:pos)
  if(!cine)camera.position.y+=Math.sin(walk)*bob
  camera.rotation.set(rad(cine?f.pitch:pitch),rad(cine?f.yaw:yaw),0,'YXZ')
  const smooth=T.MathUtils.smoothstep
  const g=(time-action)*s.gesture
  const manual=smooth(g,0,.92)*(1-smooth(g,2.2,3.28))
  stance=cine?Math.max(f.reach,offline?0:manual):manual
  if(cine){
    s.fov=clamp(s.fov+f.zoom,26,98);s.power*=f.gain;s.azimuth+=f.angle
    // Change only the timing of the hand track. Camera and lights stay on the global clock.
    if(s.gesture!==1&&(offline||!draft)){
      const first=frames.findIndex(x=>x.reach>.001)
      const start=frames[Math.max(0,first-1)].time
      if(first>=0&&time>start)stance=Math.max(offline?0:manual,sample(frames,start+(time-start)*s.gesture).reach)
    }
  }
  if(field('auto').checked)s.focus=T.MathUtils.lerp(s.focus,.44,smooth(stance,.2,.91))
  studio.render(s,time,stance,cine?time*s.fall:drop,cine?time*s.tumble:turn)
}
let then=performance.now()
function tick(now:number){
  const dt=Math.max(0,Math.min((now-then)*.001,.1))
  then=now
  if(!locked){
    travel(dt)
    if(playing){
      const delta=dt*value('rate')
      t+=delta;turn+=delta*cfg.tumble;drop+=delta*cfg.fall
      syncTime()
    }
    draw()
  }
  requestAnimationFrame(tick)
}

const store='encore.v1'
function library():Map<string,Preset>{
  return new Map(JSON.parse(localStorage.getItem(store)||'[]'))
}
function preset():Preset{
  return {settings:cfg,frames,pos:pos.toArray(),origin:origin.toArray(),yaw,pitch,auto:field('auto').checked,
    aspect:sel('aspect').value,res:sel('res').value,fps:sel('fps').value}
 }
function applyPreset(p:Preset){
  Object.assign(cfg,p.settings);frames=p.frames
  pos.fromArray(p.pos);origin.fromArray(p.origin);yaw=p.yaw;pitch=p.pitch
  field('auto').checked=p.auto
  for(const id of ['aspect','res','fps'] as const)sel(id).value=p[id]
  syncSettings();resize();markers();scrub(0);play(true)
  $<HTMLDialogElement>('modal').close()
}
function save(){
  const p=preset()
  const name=field('name').value.trim()
  if(!name)return field('name').focus()
  try{
    const all=library()
    if(all.has(name)&&!confirm('覆盖同名预设「'+name+'」？'))return
    all.set(name,p);localStorage.setItem(store,JSON.stringify([...all]))
    $<HTMLDialogElement>('modal').close();toast('已保存「'+name+'」')
  }catch{alert('浏览器未允许本地存储，预设未保存。')}
}
$('save').onclick=()=>{
  modal('保存预设','<input id="name" maxlength="36" placeholder="输入预设名称" aria-label="预设名称"><button class="wide accent" id="confirmSave">保存到浏览器</button><button id="exportJSON" class="wide" style="margin-top:10px">另存为 JSON 文件</button>')
  field('name').focus();field('name').onkeydown=e=>{if(e.key==='Enter')save()}
  $('confirmSave').onclick=save
  $('exportJSON').onclick=()=>{
    download(new Blob([JSON.stringify(preset(),null,2)],{type:'application/json'}),'Preset')
    $<HTMLDialogElement>('modal').close()
  }
}
$('library').onclick=()=>{
  if(live)return toast('请先停止录制')
  try{
    const all=library()
    modal('我的预设',all.size?'':'<p>还没有自定义预设。调整场景后，点面板下方的「保存预设」。</p>')
    const picker=document.createElement('input'),choose=document.createElement('button')
    picker.type='file';picker.accept='.json';choose.textContent='从 JSON 文件载入';choose.className='wide'
    choose.onclick=()=>picker.click()
    picker.onchange=async()=>{
      const file=picker.files?.[0]
      if(!file)return
      try{
        if(file.size>512000)throw Error('文件过大')
        applyPreset(parsePreset(await file.text()))
        toast('已载入预设文件')
      }catch{alert('请使用本摄影棚保存的 JSON 预设。')}
      picker.value=''
    }
    $('content').append(choose)
    for(const [name,p] of all){
      const row=document.createElement('div'),load=document.createElement('button'),remove=document.createElement('button')
      row.className='line';load.textContent=name;remove.textContent='删除'
      load.onclick=()=>{
        applyPreset(p);toast('已载入「'+name+'」')
      }
      remove.onclick=()=>{
        if(!confirm('删除「'+name+'」？'))return
        all.delete(name);localStorage.setItem(store,JSON.stringify([...all]));row.remove()
      }
      row.append(load,remove);$('content').append(row)
    }
  }catch{toast('无法访问当前浏览器的本地存储')}
}
function download(file:Blob,title:string){
  const a=document.createElement('a')
  const url=URL.createObjectURL(file)
  a.href=url;a.download='Encore-'+title+'-'+Date.now()+'.'+file.type.split('/')[1]
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
$('snap').onclick=$('photo').onclick=()=>{
  if(locked)return
  try{
    if(!live){resize(true);draw()}
    canvas.toBlob(blob=>{
      if(blob){download(blob,'Still');toast('已生成无界面 PNG')}
      else toast('截图失败，请降低分辨率后重试')
    },'image/png')
  }catch(e){errorMessage(e)}finally{if(!live)resize()}
}
function outputLock(disabled:boolean){
  for(const id of ['fps','res','aspect'])sel(id).disabled=disabled
  $<HTMLButtonElement>('export').disabled=disabled
}
$('rec').onclick=async()=>{
  if(locked)return
  if(!live){
    try{
      resize(true);draw();live=startRecording(canvas,value('fps'))
      $('rec').classList.add('recording');$('rec').querySelector('span')!.textContent='停止'
      outputLock(true);toast('开始录制 · 按 R 停止')
    }catch(e){resize();errorMessage(e)}
  }else{
    const button=$<HTMLButtonElement>('rec');button.disabled=true
    try{download(await live.stop(),'Live');toast('录制完成')}
    catch(e){errorMessage(e)}
    finally{
      live=null;button.disabled=false
      button.classList.remove('recording');button.querySelector('span')!.textContent='录制'
      outputLock(false);resize()
    }
  }
}
$('export').onclick=async()=>{
  if(live||locked)return
  if(draft&&!confirm('当前修改还没有写入关键帧。继续导出已保存的轨迹？'))return
  const dialog=$<HTMLDialogElement>('busy'),controller=new AbortController()
  const progress=(n:number)=>{
    $<HTMLProgressElement>('progress').value=n
    $('percent').textContent=Math.round(n*100)+'% · '+value('fps')+' fps'
  }
  $('cancel').onclick=()=>controller.abort()
  dialog.oncancel=e=>{e.preventDefault();controller.abort()}
  try{
    locked=true;keys.clear();dialog.showModal();progress(0);resize(true)
    const video=await renderFilm(canvas,value('fps'),duration,time=>draw(time,true),progress,controller.signal)
    download(video,'Film');toast('电影已导出')
  }catch(e){
    if(controller.signal.aborted)toast('已取消导出')
    else errorMessage(e)
  }finally{dialog.close();resize();locked=false;then=performance.now();draw()}
}
const startPlaying=playing
resize();syncSettings();mode(false);play(startPlaying)
tick(performance.now())
