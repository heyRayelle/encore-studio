export const defaults={
  count: 34000,size:1, red:24, gold:25, cool:48, foil:68, glint:.62, fall:1, tumble:1, wind:0.28, heading:22, turbulence:.75,
  preset:0, tint:'#ffce8d', power:1, azimuth:24, beams:.37, haze:.016, exposure:.88, glow:.29,
  fov:62, dof:.043, focus:5, pose:.12, gesture:1
}
export type Settings=typeof defaults
export const looks=[
  ['暖金','#ffce8d','#ff8647','#ffe5ad'],
  ['红金','#ff815c','#ff1748','#ffbe51'],
  ['冷紫','#c4a5ff','#843dff','#ff62ad'],
  ['冷蓝','#91caff','#375dff','#42ebff'],
  ['演唱会','#ffd4c4','#f32692','#36beff']
]
export const duration=12
export type Frame={time:number,yaw:number,pitch:number,reach:number,gain:number,angle:number,zoom:number}
export const storyboard:Frame[]=[
  {time:0, yaw:-4, pitch:5,reach:0,gain:.92,angle:-13,zoom:2},
  {time:3.6,yaw:0,pitch:27,reach:0,gain:1,angle:-5,zoom:0},
  {time:6.2,yaw:2,pitch:49,reach:.06,gain:1.18,angle:8,zoom:-3},
  {time:8.8,yaw:1,pitch:57,reach:.95,gain:1.08,angle:16,zoom:-6},
  {time:10.4,yaw:-1,pitch:58,reach:1,gain:1.1,angle:18,zoom:-7},
  {time:12,yaw:-2,pitch:59,reach:.92,gain:1,angle:19,zoom:-7}
]
export function sample(frames:Frame[], t:number):Frame{
  const k=frames.findIndex(f=>f.time>=t)
  if(k<=0) return {...frames[k<0?frames.length-1:0],time:t}
  const a=frames[k-1],b=frames[k],p=frames[k-2]??a,q=frames[k+1]??b
  const dt=b.time-a.time, s=(t-a.time)/dt, out={...a,time:t}
  // Monotone cubic Hermite interpolation prevents overshoot at a hold or a turn.
  for(const key of ['yaw','pitch','reach','gain','angle','zoom'] as const){
    const slope=(u:Frame,v:Frame)=>(v[key]-u[key])/(v.time-u.time||1)
    const d=slope(a,b), tangent=(e:number)=>d*e>0?2*d*e/(d+e):0
    out[key]=a[key]+(b[key]-a[key])*s*s*(3-2*s)+dt*s*(1-s)*((1-s)*tangent(slope(p,a))-s*tangent(slope(b,q)))
  }
  return out
}
