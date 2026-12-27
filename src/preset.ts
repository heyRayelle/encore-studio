import {defaults, duration, looks, type Frame,type Settings} from './settings'
import {controls,timeline} from './panel'
export type Preset={
  settings:Settings, frames:Frame[], pos:number[], origin:number[], yaw:number,pitch:number,
  auto:boolean,aspect:string,res:string,fps:string
}
// Explicit limits keep imported looks inside the same range as the editor.
export function parsePreset(text:string):Preset{
  const invalid=()=>{throw new Error('无法读取此预设，请选择从「无尽彩带雨」导出的 JSON 文件。')}
  if(text.length>512000)invalid()
  let p:Preset
  try{p=JSON.parse(text)}catch{return invalid()}
  if(!p?.settings||!Array.isArray(p.frames)||!p.frames.length||p.frames.length>1201)invalid()
  const ok=(n:unknown,a:number,b:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b
  const vector=(v:number[])=>Array.isArray(v)&&v.length===3&&ok(v[0],-12.06,12.06)&&ok(v[1],.76,1.63)&&ok(v[2],-14.06,15.06)
  if(!vector(p.pos)||!vector(p.origin)||!ok(p.pitch,-89,89)||!ok(p.yaw,-1e9,1e9)||typeof p.auto!=='boolean')invalid()
  if(!['fit','16:9','9:16','2.39:1','4:3','1:1'].includes(p.aspect)||!['1280','1920','2560','3840'].includes(p.res)||!['24','30','60'].includes(p.fps))invalid()
  const {tint,preset}=p.settings
  if(!Number.isInteger(preset)||!ok(preset,0,looks.length-1)||typeof tint!=='string'||!/^#[0-9a-f]{6}$/i.test(tint))invalid()
  const settings={...defaults,tint,preset}
  for(const [id,,min,max] of controls){
    const n=p.settings[id as keyof Settings]
    if(!ok(n,min,max))invalid()
    Object.assign(settings,{[id]:n})
  }
  const frames=p.frames.map((f,i)=>{
    if(!f||!ok(f.time,0,duration)||(i>0&&f.time-p.frames[i-1].time<.009))invalid()
    const frame={time:f.time} as Frame
    for(const [id,,min,max] of timeline){
      const key=id as Exclude<keyof Frame,'time'>
      if(!ok(f[key],min,max))invalid()
      frame[key]=f[key]
    }
    return frame
  })
  return {settings,frames,pos:p.pos,origin:p.origin,auto:p.auto,yaw:p.yaw,pitch:p.pitch,aspect:p.aspect,res:p.res,fps:p.fps}
}
