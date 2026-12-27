// Single-file offline distribution. All shaders, procedural meshes and styles
// are bundled so the finished file can run from a local file:// URL.
import {build} from 'vite'
import {readFile,writeFile} from 'node:fs/promises'
const {output}=await build({build:{write:false,rollupOptions:{
  output:{inlineDynamicImports:true}
},modulePreload:false,cssCodeSplit:false,chunkSizeWarningLimit:1400}})
const html=output.find(f=>f.fileName==='index.html').source
const css=output.find(f=>f.fileName.endsWith('.css')).source
const js=output.find(f=>f.type==='chunk').code
const inline=html.replace(/<script type="module"[^>]*><\/script>/,'')
 .replace(/<link rel="stylesheet"[^>]*>/,()=>'<style>'+css+'</style>')
 .replace('</body>',()=>'<script type="module">'+js.replace(/<\/script/ig,'<\\/script')+'</script></body>')

const notices=[]
for(const name of ['three','lucide','mp4-muxer','webm-muxer']){
 for(const file of ['LICENSE','LICENSE.md','LICENSE.txt']){
  try {notices.push(name+'\n'+await readFile('node_modules/'+name+'/'+file,'utf8'));break}catch{}
 }
}
await writeFile('NOTICE.txt',notices.join('\n\n'))

await writeFile('Encore.html', inline.replace('</head>',()=>'<!--\n'+notices.join('\n').replaceAll('--','- -')+'\n-->\n</head>'))
