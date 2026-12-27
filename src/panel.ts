import {createElement, Camera, Aperture, SlidersHorizontal, X, Bookmark, Save, Maximize, EyeOff, RotateCcw, Pause, Play, Clapperboard, Compass, Hand, Mouse, Sparkles, Sun, Focus, Download, DiamondPlus, Diamond, Trash2, MapPin, Film, House, Wind, CircleHelp} from 'lucide'
import {defaults,looks,type Frame} from './settings'
import {maxCount} from './rain'
export const icon=(data:typeof Camera)=>createElement(data).outerHTML
export const glyph={play:icon(Play),pause:icon(Pause),diamond:icon(Diamond)}
export const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
export const field=(id:string)=>$<HTMLInputElement>(id)
const button=(id:string,g:typeof Camera,label:string,show=false)=>`<button id="${id}" title="${label}" aria-label="${label}">${icon(g)}${show?`<span>${label}</span>`:''}</button>`
type Range=[Exclude<keyof typeof defaults,'tint'>|Exclude<keyof Frame,'time'>,string,number,number,number,string?]
const effects:Range[]=[
  ['count','彩带密度',0,maxCount,1000,'片'],['size','彩带大小',.25,2.5,.05,'×'],['foil','金属箔占比',0,100,1,'%'],['glint','箔面反光',0,1.5,.01],['red','红色占比',0,100,1,'%'],['gold','其余色中金橙占比',0,100,1,'%'],['cool','混色中冷色占比',0,100,1,'%'],
  ['fall','下落速度',0,3,.05,'×'],['tumble','翻滚速度',0,3,.05,'×'],['wind','风力',0,3,.01,' m/s'],['heading','风向',-180,180,1,'°'],['turbulence','湍流',0,2,.05]]
const light:Range[]=[
  ['power','灯光亮度',0,2.5,.01,'×'],['azimuth','照射方向',-180,180,1,'°'],['beams','体积光',0,1.5,.01],['haze','雾气浓度',0,.09,.001],['exposure','曝光',.1,2.4,.01],['glow','辉光',0,1,.01]]
const lens:Range[]=[
  ['fov','垂直视野',32,95,1,'°'],['dof','景深强度',0,.75,.001],['focus','焦点距离',.25,24,.05,' m'],['pose','手指弯曲',0,1,.01],['gesture','动作速度',.35,2.5,.05,'×']]
export const timeline:Range[]=[['yaw','水平旋转',-180,180,.1,'°'],['pitch','俯仰角',-88,88,.1,'°'],['reach','伸手幅度',0,1,.01],['zoom','视野偏移',-24,24,1,'°'],['gain','亮度倍率',0,2,.01,'×'],['angle','灯向偏移',-180,180,1,'°']]
export const controls=[...effects,...light,...lens]
export function paint(el:HTMLInputElement){
  const fraction=(+el.value-Number(el.min))/(Number(el.max)-Number(el.min))
  el.style.setProperty('--fill',100*fraction+'%')
  const out=$(el.id+'Val')
  if(out)out.textContent=(el.id==='count'?Number(el.value).toLocaleString('en-US'):Number(el.value).toFixed(el.step.split('.')[1]?.length??0))+(el.dataset.unit||'')
}
function ranges(rows:Range[]){
  return rows.map(([id,name,min,max,step,unit])=>`<label class="slider"><span>${name}</span><output id="${id}Val"></output>
    <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" data-unit="${unit||''}"></label>`).join('')
}
const group=(title:string,ic:typeof Camera)=>`<h3>${icon(ic)}${title}</h3>`
const mark=`<svg class="mark" viewBox="0 0 48 48" fill="none">
  <defs><linearGradient id="silk" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#fff6de"/><stop offset=".47" stop-color="#ffdc92"/><stop offset=".73" stop-color="#bc793e"/><stop offset="1" stop-color="#ffefcd"/></linearGradient></defs>
  <path fill="url(#silk)" d="M6 36C-3 28 12 6 21 5c5-1 9 2 11 9l5 16c2 7 5 6 9 1-3 9-13 13-17 2L21 12c-2-6-14 8-15 24Z"/>
  <path fill="url(#silk)" d="M2 26c3 15 13 8 22-4C38 3 48 6 45 24c-2-13-11-6-18 4C18 41 4 47 2 26Z"/>
  <path fill="#ffe7b4" d="M37 0l1.3 4L42 5l-3.7 1.3L37 10l-1.3-3.7L32 5l3.7-1z"/></svg>`
const tabs=[['rain','彩带',Sparkles],['light','灯光',Sun],['lens','镜头',Focus],['film','运镜',Film],['out','输出',Download]] as const
export function buildUI(){
  $('ui').innerHTML=`
  <header>
    <div class="title">${mark}<h1>无尽彩带雨</h1></div>
    <div id="mode" class="glass">${button('free',Compass,'自由探索',true)}${button('cinema',Clapperboard,'电影制作',true)}</div>
    <div class="tools glass">${button('hide',EyeOff,'隐藏界面 · H')}${button('full',Maximize,'全屏 · F')}<i></i>${button('snap',Camera,'截图 · P')}<button id="rec" title="开始或停止实时录制 · R"><b></b><span>录制</span></button></div>
  </header>
  <aside id="panel" class="glass">
    <div class="head">${icon(SlidersHorizontal)}<strong>场景控制</strong>${button('library',Bookmark,'我的预设')}${button('reset',RotateCcw,'重置当前分组')}${button('close',X,'收起面板 · Tab')}</div>
    <nav>${tabs.map(([id,label,g])=>`<button id="tab${id}">${icon(g)}${label}</button>`).join('')}</nav>
    <div class="scroll" id="scroll">
      <section id="rain">${ranges(effects.slice(0,7))}${group('运动与风场',Wind)}${ranges(effects.slice(7))}</section>
      <section id="light">
        <div class="line">灯光预设<label class="tint" title="自定义主灯颜色"><input id="tint" type="color" aria-label="主灯颜色"><span id="hex"></span></label></div>
        <div class="looks">${looks.map(([name,c,a,b],i)=>`<button id="look${i}" title="${name}"><b style="background:radial-gradient(circle at 32% 25%,#fff9ef,${c} 13%,${i===4?'#2bdffa':b} 33%,${a} 61%,#21122f 102%)"></b>${name}</button>`).join('')}</div>
        ${ranges(light.slice(0,4))}
        ${group('后期调色',Aperture)}${ranges(light.slice(4))}
      </section>
      <section id="lens">${ranges(lens.slice(0,3))}
        <label class="line"><span>伸手时跟焦</span><input type="checkbox" id="auto" checked></label>
        ${group('第一人称手部',Hand)}${ranges(lens.slice(3))}
        <button id="preview" class="wide">${icon(Hand)}试演伸手</button>
        <button id="home" class="wide">${icon(House)}回到舞台中央</button>
      </section>
      <section id="film">
        <div class="line"><strong>一镜到底</strong><span id="keyTime"></span></div>
        <p>拖动时间轴或点选菱形，调整参数后写入关键帧。可在画面上拖动取景。</p>
        <div class="line"><button id="setOrigin" class="wide">${icon(MapPin)}在探索位置架机</button>${button('stage',House,'使用舞台中央机位')}</div>
        ${ranges(timeline)}
        <div class="line"><button id="saveKey" class="wide">${icon(DiamondPlus)}<span>写入关键帧</span></button>${button('delKey',Trash2,'删除关键帧')}</div>
      </section>
      <section id="out">
        <label class="line">画幅<select id="aspect"><option value="fit">跟随窗口</option><option>16:9</option><option>9:16</option><option>2.39:1</option><option>4:3</option><option>1:1</option></select></label>
        <label class="line">分辨率<select id="res"><option value="1280">高清 · 720p</option><option value="1920" selected>全高清 · 1080p</option><option value="2560">超清 · 1440p</option><option value="3840">4K · 2160p</option></select></label>
        <label class="line">帧率<select id="fps"><option>24</option><option selected>30</option><option>60</option></select></label>
        <div class="line"><span id="dimensions"></span><span id="length"></span></div>
        <button class="wide" id="photo">${icon(Camera)}保存当前画面 · PNG</button>
        <button class="wide accent" id="export">${icon(Download)}逐帧导出电影</button>
        <p>逐帧导出会从头渲染电影运镜，不含界面。优先保存为 MP4，设备不支持时转为 WebM。</p>
        <p>要记录自由走动或现场调参，请点右上角的录制。实时录制帧率取决于设备性能。</p>
      </section>
    </div>
    <footer><button id="save" class="wide">${icon(Save)}保存预设</button></footer>
  </aside>
  <button id="show" class="glass">${icon(SlidersHorizontal)}场景控制</button>
  <div id="guide">
    <div class="wasd">${['W','A','S','D'].map(k=>`<kbd id="Key${k}">${k}</kbd>`).join('')}</div>
    <div class="hints"><span>${icon(Mouse)}拖动环视</span><span><kbd>空格</kbd>伸手</span></div>
  </div>
  <div id="transport" class="glass">
    ${button('replay',RotateCcw,'从头重播')}${button('play',Pause,'暂停或继续 · K')}
    <time id="time"></time>
    <div class="track"><div id="markers"></div><input id="seek" type="range" min="0" step=".01" max="60" aria-label="场景时间"></div>
    <span id="end"></span>
    <select id="rate" aria-label="预览倍速">${[.25,.5,1,1.5,2].map(n=>`<option value="${n}" ${n===1?'selected':''}>${n}×</option>`).join('')}</select>
  </div>
  <div id="more" class="glass">${button('hand',Hand,'伸手 · 空格')}${button('help',CircleHelp,'操作说明')}</div>
  <div id="toast" role="status"></div>
  <dialog id="modal" class="glass"><div class="head"><strong id="caption"></strong>${button('dismiss',X,'关闭')}</div><div id="content"></div></dialog>
  <dialog id="busy" class="glass"><strong>正在逐帧渲染</strong><progress id="progress" max="1"></progress><div class="line"><span id="percent"></span><button id="cancel">取消导出</button></div></dialog>
  `
  for(const [id] of tabs) $('tab'+id).onclick=()=>selectTab(id)
  $('close').onclick=()=>panel(false)
  $('show').onclick=()=>panel(true)
  $('dismiss').onclick=()=>$<HTMLDialogElement>('modal').close()
  selectTab('light');panel(innerWidth>=1100&&innerHeight>=715)
}
export let active='light'
export function selectTab(id:string){
  active=id
  for(const [name] of tabs){
    $(name).hidden=name!==id
    $('tab'+name).classList.toggle('on',name===id)
  }
  $('scroll').scrollTop=0
}
export function panel(visible:boolean){
  $('panel').hidden=!visible;$('show').hidden=visible
  $('ui').classList.toggle('opened',visible)
}
let timer=0
export function toast(message:string){
  $('toast').textContent=message
  $('toast').classList.add('visible')
  clearTimeout(timer);timer=window.setTimeout(()=>$('toast').classList.remove('visible'),2700)
}
export function modal(title:string,html:string){
  $('caption').textContent=title;$('content').innerHTML=html
  $<HTMLDialogElement>('modal').showModal()
}
