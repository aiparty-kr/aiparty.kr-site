import jpeg from 'jpeg-js'
const minute=60000
const allowed=(v,a)=>{check(a.includes(v),400);return v}
const check=(ok,status=409)=>{if(!ok)throw new Error(String(status))}
const id=()=>crypto.randomUUID()
const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}
const json=(x,c=200,h={})=>Response.json(x,{status:c,headers:{...headers,...h}})
function clean(s){
  check(typeof s==='string' && s.length<700000 && /^data:image\/jpeg;base64,/.test(s),400)
  try {
    const bytes=Uint8Array.from(atob(s.split(',')[1]),c=>c.charCodeAt(0))
    check(bytes.length<=500000 && bytes[0]===255 && bytes[1]===216,400)
    const {data,width,height}=jpeg.decode(bytes,{useTArray:true,tolerantDecoding:false,maxResolutionInMP:0.25,maxMemoryUsageInMB:40})
    check(width<=480 && height<=480 && Math.min(width,height)>=60,400)
    const jpg=jpeg.encode({data,width,height},78).data
    check(jpg.length<=500000,400)
    return Uint8Array.from(jpg).buffer
  }catch{throw new Error('400')}
}
import {SUPABASE_URL,SUPABASE_ANON_KEY} from '../src/lib/supabase.ts'
import {DurableObject} from 'cloudflare:workers'
const END='2026-12-25T06:00:00+09:00'
const START='2026-12-23T00:00:00+09:00'
const CUTOFF='2026-12-23T19:00:00+09:00'
// Published allocation, not a physical stock check. Reject writes if the sheet changes.
const product={id:'M1',name:'핫초코',total:50}
async function available(){
  const res=await fetch(sheet,{signal:AbortSignal.timeout(6500)})
  if(!res.ok)return false
  const rows=parseCsv(await res.text()).filter(x=>x['매장ID']===product.id)
  const r=rows[0]
  return rows.length===1&&r['품목']===product.name&&parseInt(r['총수량'],10)===product.total&&
    r['상태']==='가능'&&!r['수령시작']&&r['수령종료']==='19:00'&&!(+r['소진제보수']>0)
}
const privileged=['review','adjust','photo','moderate']
const operations=new Set(['list','cup','undo',...privileged])
export default {async fetch(req,env,ctx){
  const url=new URL(req.url)
  if(!url.pathname.startsWith('/map/api/'))return env.ASSETS.fetch(req)
  if(req.method!=='POST'||url.origin!=='https://naeil.me'||req.headers.get('origin')!==url.origin||req.headers.get('content-type')!=='application/json')return json({},403)
  const op=url.pathname.slice('/map/api/'.length)
  if(!operations.has(op))return json({},404)
  if(+req.headers.get('content-length')>720000)return json({},413)
  const authorization=req.headers.get('authorization')
  let who='guest'
  const admin=privileged.includes(op)
  try {
    if(authorization){
      if(!/^Bearer [A-Za-z0-9_.-]+$/.test(authorization))return json({},401)
      const headers={authorization,apikey:SUPABASE_ANON_KEY,'content-type':'application/json'}
      const opts={headers,redirect:'manual',signal:AbortSignal.timeout(6000)}
      const res=await fetch(SUPABASE_URL+'/auth/v1/user',opts)
      if(!res.ok)return json({},401)
      const user=await res.json()
      if(!user.id||user.is_anonymous||!(user.email_confirmed_at||user.phone_confirmed_at))return json({},401)
      who=user.id
      if(admin){
        const role=await fetch(SUPABASE_URL+'/rest/v1/rpc/is_site_admin',{...opts,method:'POST',body:'{}'})
        if(!role.ok||await role.json()!==true)return json({},403)
      }
    }else if(op!=='list')return json({},401)
    if(op==='cup'&&!(await available()))return json({},409)
    const reader=req.body?.getReader()
    if(!reader)return json({},400)
    const parts=[]
    let size=0
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      if((size+=value.byteLength)>720000){await reader.cancel();return json({},413)}
      parts.push(value)
    }
    const ns=ctx.exports.Field
    return await ns.get(ns.idFromName('1223')).fetch('https://internal/map/api/'+op,{
      method:'POST',headers:{'x-user':who,'x-review':admin?'1':'0'},body:new Blob(parts)
    })
  }catch{return json({},503)}
}}

const sheet='https://docs.google.com/spreadsheets/d/e/2PACX-1vRi6gobjEcWVaNRX0jm_TMy5pM-diZCRzNowQ4qwsbD7xYqFf2jc359c2YD7U1Vi-XRoYh1LlHSMzlb/pub?gid=0&single=true&output=csv'
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  if (!rows.length) return [];
  const hi = rows.findIndex((r, i) => i < 6 && r.some(v => /^(위도|ms|매장ID|구역)$/.test(v.trim())));
  if (hi > 0) rows.splice(0, hi);
  const head = rows.shift().map(s => s.trim());
  return rows.filter(r => r.some(v => v.trim())).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}
export class Field extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);this.db=ctx.storage.sql
    this.db.exec('CREATE TABLE IF NOT EXISTS record (id TEXT PRIMARY KEY,type TEXT,val TEXT,exp INTEGER); CREATE TABLE IF NOT EXISTS photo (id TEXT PRIMARY KEY,data BLOB,exp INTEGER)')
  }
  all(type){return this.db.exec('SELECT val FROM record WHERE type=?',type).toArray().map(x=>JSON.parse(x.val))}
  get(k){const x=this.db.exec('SELECT val FROM record WHERE id=?',k).toArray()[0];return x&&JSON.parse(x.val)}
  put(type,x,exp){this.db.exec('INSERT OR REPLACE INTO record VALUES (?,?,?,?)',x.id,type,JSON.stringify(x),exp??this.end);return x}
  del(k){this.db.exec('DELETE FROM record WHERE id=?',k)}
  prune(t){
    for (const {id} of this.db.exec('SELECT id FROM photo WHERE exp<=?',t).toArray()) {
      const row=this.get(id)
      // Older non-receipt records remain inaccessible until normal expiry.
      if(row?.item&&row.state==='pending'){row.state='expired';this.put('cup',row)}
    }
    this.db.exec('DELETE FROM photo WHERE exp<=?',t)
    this.db.exec('DELETE FROM record WHERE exp<=?',t)
  }
  async alarm(){this.end=Date.parse(END);const now=Date.now();this.prune(now);if(now<this.end)await this.ctx.storage.setAlarm(Math.min(this.end,now+60000))}
  async fetch(req){
    try{
      const op=new URL(req.url).pathname.slice('/map/api/'.length)
      check(operations.has(op),404)
      const raw=await req.text();check(raw.length<=720000,413)
      let a;try{a=JSON.parse(raw)}catch{throw Error('400')}
      check(a&&typeof a==='object',400)
      const admin=req.headers.get('x-review')==='1'
      const who=req.headers.get('x-user')
      const end=Date.parse(END),t=Date.now()
      check(t<end,410)
      this.end=end
      if(op!=='list'&&!await this.ctx.storage.getAlarm())await this.ctx.storage.setAlarm(Math.min(end,t+60000))
      this.prune(t)
      check(who&&(op==='list'||who!=='guest'),401)
      return this.ctx.storage.transactionSync(()=>this.handle(op,a,who,admin,t))
    }catch(e){const code=+e.message;return json({},[400,401,403,404,409,410,413,429].includes(code)?code:500)}
  }
  baseline(){
    return this.get('stock:'+product.id)||{id:'stock:'+product.id,item:product.id,name:product.name,total:product.total,count:product.total,at:0}
  }
  inventory(item,user){
    check(item===product.id,404);const row=this.baseline()
    const entries=this.all('cup').filter(c=>c.item===item&&!['cancelled','rejected'].includes(c.state))
    const used=entries.filter(c=>c.time>row.at).length
    const mine=entries.find(c=>c.user===user)
    return {item,total:row.total,name:row.name,count:row.count,at:row.at,used,left:Math.max(0,row.count-used),mine:mine?.id,state:mine?.state}
  }
  handle(op,a,u,admin,t){
    if(privileged.includes(op)){
      check(admin,403)
      if(op==='review'){
        const cups=this.all('cup').map(({id,item,state,time})=>({id,item,state,time}))
        const photos=this.db.exec("SELECT photo.id AS id FROM photo JOIN record USING(id) WHERE record.type='cup'").toArray().map(x=>x.id)
        return json({stock:[this.inventory(product.id)],cups,photos})
      }
      if(op==='photo'){
        check(this.get(a.id)?.item===product.id&&this.get(a.id)?.state==='pending',404)
        const data=this.db.exec('SELECT data FROM photo WHERE id=?',a.id).toArray()[0]?.data
        check(data,404);return new Response(data,{headers:{...headers,'content-type':'image/jpeg'}})
      }
      if(op==='adjust'){
        const item=[product].find(x=>x.id===a.item);check(item,400)
        const prior=this.get('stock:'+item.id)
        const at=a.at==='now'?t:a.at
        check(Number.isInteger(a.count)&&a.count>=0&&a.count<=item.total&&Number.isSafeInteger(at)&&at<=t&&at>(prior?.at??0),400)
        check(a.priorAt===(prior?.at??0),409)
        this.put('stock',{id:'stock:'+item.id,item:item.id,name:item.name,count:a.count,at,total:item.total})
        return json(this.inventory(item.id))
      }
      const entry=this.get(a.id);check(entry?.item===product.id&&entry.state,404)
      const status=allowed(a.action,['approved','rejected'])
      check(entry.state==='pending'||(entry.state==='expired'&&status==='rejected'))
      entry.state=status;this.put('cup',entry)
      this.db.exec('DELETE FROM photo WHERE id=?',a.id)
      return json(true)
    }
    check(u,401)
    if(op==='list')return json({time:t,stock:[this.inventory(product.id,u)]})
    const quota=this.get('quota:'+u)||{id:'quota:'+u,since:t,n:0}
    check(++quota.n<=60,429);this.put('quota',quota,quota.since+minute)
    if(op==='cup'){
      const stock=this.inventory(a.item,u)
      check(typeof a.token==='string'&&/^[a-z0-9-]{8,64}$/i.test(a.token),400)
      if(this.get('receipt:'+u+':'+a.token))return json(stock)
      check(stock.left>0&&!stock.mine&&t>stock.at&&t>=Date.parse(START)&&t<Date.parse(CUTOFF))
      const data=clean(a.photo)
      const c=this.put('cup',{id:id(),item:a.item,user:u,state:'pending',time:t})
      this.db.exec('INSERT INTO photo VALUES (?,?,?)',c.id,data,Math.min(t+6*60*minute,this.end))
      this.put('receipt',{id:'receipt:'+u+':'+a.token})
      return json(this.inventory(a.item,u))
    }
    if(op==='undo'){
      const c=this.get(a.id);check(c&&c.user===u&&c.item,403);check(['pending','approved','expired'].includes(c.state))
      c.state='cancelled';this.put('cup',c);this.db.exec('DELETE FROM photo WHERE id=?',c.id)
      return json(this.inventory(c.item,u))
    }
    throw Error('404')
  }
}
