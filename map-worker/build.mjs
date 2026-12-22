import {build} from 'esbuild'
import {cp,mkdir,rm,writeFile} from 'node:fs/promises'
import config from '../cloudflare.config.ts'
const root='.cloudflare/output/v1'
const dir=root+'/workers/default'
const {entrypoint,...worker}=config.worker
await rm(root,{recursive:true,force:true})
await mkdir(dir+'/bundle',{recursive:true})
await build({entryPoints:[entrypoint],bundle:true,format:'esm',platform:'browser',external:['cloudflare:workers','node:buffer'],banner:{js:'import {Buffer} from "node:buffer";'},outfile:dir+'/bundle/index.js'})
await cp('dist',dir+'/assets',{recursive:true})
await writeFile(root+'/config.json',JSON.stringify({producer:{name:'naeil-map',version:'1.0.0'},buildContext:{isPreview:false}}))
await writeFile(dir+'/worker.config.json',JSON.stringify({...worker,manifest:{type:'partial',mainModule:'index.js',modules:{}}}))
