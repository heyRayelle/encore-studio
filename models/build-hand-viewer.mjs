// Run with Node 24+ from the project after exporting RightHand.glb.
// Uses Vite's installed JS bundler. No additional packages are needed.
import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
const path=name=>new URL(name,import.meta.url)
const require=createRequire(import.meta.url)
const {build}=createRequire(require.resolve('vite'))('esbuild')
const {outputFiles}=await build({
  entryPoints:[fileURLToPath(path('hand-viewer.js'))],bundle:true,format:'iife',
  target:'es2020',minify:true,legalComments:'inline',write:false
})
const data=await readFile(path('RightHand.glb'))
if(data.readUInt32LE(0)!==0x46546c67)throw Error('RightHand.glb is not a GLB file')
const template=await readFile(path('hand-viewer.template.txt'),'utf8')
const license=await readFile(new URL('../LICENSE',pathToFileURL(require.resolve('three'))),'utf8')
const html=template.replace('/*viewer*/',()=>outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  .replace('/*glb*/',()=>data.toString('base64'))
  .replace('/*license*/',()=>license)
await writeFile(path('HandViewer.html'),html)
console.log('HandViewer.html · '+Buffer.byteLength(html)+' bytes')
