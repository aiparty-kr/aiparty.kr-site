import jpeg from 'jpeg-js'
const minute=60000, day=1440*minute;
const hubs=['신촌역','연세로','광흥창역','국회의사당역','여의도역'];
const areas=['서울 서북권','서울 서남권','서울 도심권','서울 동북권','서울 동남권','경기 북부','경기 남부','인천'];
const issues=['개인정보 요구','허위 정보','금전 피해 우려','부적절한 연락'];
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
export default {async fetch(req,env,ctx){
  const url=new URL(req.url)
  if(!url.pathname.startsWith('/map/api/'))return env.ASSETS.fetch(req)
  if(req.method!=='POST'||url.origin!=='https://naeil.me'||req.headers.get('origin')!==url.origin||req.headers.get('content-type')!=='application/json')return json({},403)
  const op=url.pathname.slice('/map/api/'.length)
  if(!/^[a-z]+$/.test(op))return json({},404)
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
      if(row?.proof==='pending'){row.proof='expired';this.put('post',row)}
      if(row?.item&&row.state==='pending'){row.state='expired';this.put('cup',row)}
    }
    this.db.exec('DELETE FROM photo WHERE exp<=?',t)
    this.db.exec('DELETE FROM record WHERE exp<=?',t)
    for(const r of this.all('post')){
      if(r.state==='held'&&t>=r.until)this.release(r)
      if(r.type==='ride'&&r.depart<=t&&r.state==='open'){r.state='closed';this.put('post',r)}
    }
  }
  release(r){r.state='open';r.partner=null;r.until=null;r.chat=[];r.room=id();this.put('post',r)}
  async alarm(){this.end=Date.parse(END);const now=Date.now();this.prune(now);if(now<this.end)await this.ctx.storage.setAlarm(Math.min(this.end,now+60000))}
  async fetch(req){
    try{
      const op=new URL(req.url).pathname.slice('/map/api/'.length)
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
  visible(r,u){
    const own=u===r.owner, joined=r.people.includes(u), donor=r.partner===u
    const can=r.type==='ride'?(own||joined)&&r.people.length>0:(own||donor)&&!!r.partner
    const active=!['cancelled','received'].includes(r.state)
    return {id:r.id,type:r.type,area:r.area,hub:r.hub,depart:r.depart,count:r.count,amount:r.amount,state:r.state,
      seats:1+r.people.length,own,joined,donor,until:r.until,proof:r.proof,can:can&&active,
      room:can&&active?r.room:undefined,chat:can&&active?r.chat.map(c=>({mine:c.by===u,text:c.text,time:c.time})):undefined}
  }
  handle(op,a,u,admin,t){
    if(['review','adjust','photo','moderate'].includes(op)){
      check(admin,403)
      if(op==='review')return json({stock:[this.baseline()],cups:this.all('cup').map(({id,item,state,time})=>({id,item,state,time})),reports:this.all('flag').map(({post,reason})=>({post,reason})),proofs:this.all('post').filter(r=>r.proof).map(r=>({id:r.id,state:r.proof})),photos:this.db.exec('SELECT id FROM photo').toArray().map(x=>x.id)})
      if(op==='photo'){
        const data=this.db.exec('SELECT data FROM photo WHERE id=?',a.id).toArray()[0]?.data
        check(data,404);return new Response(data,{headers:{...headers,'content-type':'image/jpeg'}})
      }
      if(op==='adjust'){
        const item=[product].find(x=>x.id===a.item);check(item,400)
        const prior=this.get('stock:'+item.id)
        check(Number.isInteger(a.count)&&a.count>=0&&a.count<=item.total&&Number.isSafeInteger(a.at)&&a.at<=t&&a.at>(prior?.at??0),400)
        this.put('stock',{id:'stock:'+item.id,item:item.id,name:item.name,count:a.count,at:a.at,total:item.total})
        return json(this.inventory(item.id))
      }
      const entry=this.get(a.id);check(entry&&(entry.item||entry.type),404)
      if(a.action==='hide'){check(entry.type);entry.hidden=true;entry.chat=[];this.put('post',entry);return json(true)}
      const status=allowed(a.action,['approved','rejected'])
      if(entry.item){check(entry.id===a.id&&entry.state);check(['pending','expired'].includes(entry.state));entry.state=status;this.put('cup',entry)}
      else{check(entry.proof==='pending');entry.proof=status;this.put('post',entry)}
      this.db.exec('DELETE FROM photo WHERE id=?',a.id)
      return json(true)
    }
    check(u,401)
    if(op==='list')return json({hubs,areas,issues,time:t,posts:this.all('post').filter(r=>!r.hidden&&(!['received','cancelled','closed'].includes(r.state)||r.owner===u||r.partner===u||r.people.includes(u))).map(r=>this.visible(r,u)),stock:[this.baseline()].map(s=>this.inventory(s.item,u))})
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
    if(op==='create'){
      const type=allowed(a.type,['ride','fund'])
      check(!this.all('post').some(r=>r.owner===u&&r.type===type&&['open','held','sent'].includes(r.state)))
      const r={id:id(),owner:u,type,state:'open',count:allowed(a.count,[1,2,3,4]),area:allowed(a.area,areas),people:[],chat:[]}
      if(type==='ride'){
        r.hub=allowed(a.hub,hubs);check(a.count>=2&&Number.isSafeInteger(a.depart)&&a.depart>t&&a.depart<=Math.min(t+day,this.end),400);r.depart=a.depart
      }else{check(Number.isInteger(a.amount)&&a.amount>=1&&a.amount<=200000,400);r.amount=a.amount}
      this.put('post',r);return json(this.visible(r,u))
    }
    const r=this.get(a.id);check(r?.type&&!r.hidden,404)
    if(op==='flag'){this.put('flag',{id:'flag:'+r.id+':'+u,post:r.id,reason:allowed(a.reason,issues)});return json(true)}
    const {own,joined,donor,can}=this.visible(r,u)
    if(op==='chat'){
      check(can,403);check(a.room===r.room);check(typeof a.text==='string'&&a.text.trim()&&a.text.length<=240&&r.chat.length<80,400)
      r.chat.push({by:u,text:a.text.trim(),time:t})
    }else if(op==='proof'){
      check(own&&r.type==='fund'&&['open','held'].includes(r.state)&&(!r.proof||['expired','rejected'].includes(r.proof)),403)
      this.db.exec('INSERT INTO photo VALUES (?,?,?)',r.id,clean(a.photo),Math.min(t+6*60*minute,this.end));r.proof='pending'
    }else if(op==='cancel'&&own){
      check(['open','held','closed'].includes(r.state));r.state='cancelled';r.chat=[];r.room=id();r.proof=null;this.db.exec('DELETE FROM photo WHERE id=?',r.id)
    }else if(r.type==='ride'){
      if(op==='join'){check(!own&&!joined&&r.state==='open'&&1+r.people.length<r.count);r.people.push(u);r.chat=[];r.room=id()}
      else if(op==='leave'){check(joined,403);r.people=r.people.filter(x=>x!==u);r.chat=[];r.room=id()}
      else if(op==='close'){check(own&&r.state==='open',403);r.state='closed'}
      else throw Error('400')
    }else if(op==='hold'){
      check(!own&&r.state==='open'&&!this.all('post').some(p=>p.partner===u&&p.state==='held'));r.partner=u;r.room=id();r.state='held';r.until=t+15*minute
    }else if(op==='release'){check(donor&&r.state==='held',403);this.release(r)}
    else if(op==='sent'){check(donor&&r.state==='held',403);check(a.room===r.room);r.state='sent';r.until=null}
    else if(op==='receive'){check(own&&r.state==='sent',403);r.state='received';r.chat=[];r.room=id()}
    else throw Error('400')
    this.put('post',r);return json(this.visible(r,u))
  }
}
