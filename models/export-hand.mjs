// Node 24+   node models/export-hand.mjs
// Bake the generated skin and two editable clips to a Blender-friendly GLB.
// Procedural pore detail is specific to the real-time shader in src/hand.ts.
import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { writeFile } from 'node:fs/promises'
import { createHand } from '../src/hand.ts'

// Three's exporter uses a browser reader for binary blob data.
if (!globalThis.FileReader) globalThis.FileReader=class {
  async readAsArrayBuffer(blob){
    this.result=await blob.arrayBuffer()
    this.onloadend?.()
  }
}

const {root,update}=createHand(new THREE.PerspectiveCamera(60,16/9,.025,100))
const mesh=root.children[0]
const bones=mesh.skeleton.bones
const scene=new THREE.Scene()
scene.name='RightHand'
const elbow=bones[0].position.clone().multiplyScalar(.001)
const ease=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b)

function clip(name,duration,getPose,moveArm) {
  const rotations=bones.map(()=>[]), position=[], times=[]
  for(let frame=0;frame<=duration*30;frame++){
    const t=frame/30
    update(...getPose(t),t)
    times.push(t)
    if(moveArm) {
      const pos=elbow.clone().applyQuaternion(root.quaternion).add(root.position)
      position.push(...pos.toArray())
      rotations[0].push(...root.quaternion.toArray())
    }
    for(let k=1;k<bones.length;k++) rotations[k].push(...bones[k].quaternion.toArray())
  }
  const tracks=[]
  for(let i=moveArm?0:1;i<bones.length;i++) {
    tracks.push(new THREE.QuaternionKeyframeTrack(bones[i].name+'.quaternion',times,rotations[i]))
  }
  if(moveArm) tracks.push(new THREE.VectorKeyframeTrack('Forearm.position',times,position))
  return new THREE.AnimationClip(name,duration,tracks)
}
const clips=[
  // At frame 60 the clip matches the default fully extended camera pose.
  clip('Reach',5,t=>[.002+.998*ease(0,2,t)*(1-ease(3.7,5,t)),.12+.31*ease(2,2.82,t)*(1-ease(2.82,3.75,t))],true),
  clip('Curl',3,t=>[1,ease(.24,1.54,t)*(1-ease(1.54,2.76,t))],false)
]
// Bake mm into the vertex and joint data. Keep the mesh itself untransformed.
scene.add(mesh,bones[0])
mesh.geometry.scale(.001,.001,.001)
for (const b of bones) {
  b.position.multiplyScalar(.001)
  b.quaternion.identity()
}
scene.updateMatrixWorld(true)
mesh.skeleton.calculateInverses()
mesh.bind(mesh.skeleton,new THREE.Matrix4())
const data=await new GLTFExporter().parseAsync(scene,{binary:true,animations:clips})
const check=await new GLTFLoader().parseAsync(data,'')
const mixer=new THREE.AnimationMixer(check.scene)
for(const c of check.animations) {
  const action=mixer.clipAction(c)
  action.play()
  mixer.setTime(c.duration/2)
  check.scene.updateMatrixWorld(true)
  const bounds=new THREE.Box3().setFromObject(check.scene,true)
  const size=bounds.getSize(new THREE.Vector3()).length()
  if(!(size>.28&&size<.7)) throw Error('Unexpected rig scale for '+c.name)
  action.stop()
}
if (check.animations.length!==2 || !check.scene.getObjectByName('Thumb_IP')) throw Error('Incomplete GLB')
await writeFile(new URL('./RightHand.glb',import.meta.url),new Uint8Array(data))
console.log(mesh.geometry.attributes.position.count+' vertices, '+bones.length+' joints, '+data.byteLength+' bytes')
