// Block Blast 3D - servidor de jogadores online + painel admin (sem dependências)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,PASS=process.env.ADMIN_PASS||'198412';
const PUB=path.join(__dirname,'public'),DBF=path.join(__dirname,'data.json'),ONLINE_MS=25000;
let D={known:[],days:{}};try{D=JSON.parse(fs.readFileSync(DBF,'utf8'))}catch(e){}
const known=new Set(D.known||[]),days={};for(const k in D.days||{})days[k]={ids:new Set(D.days[k].ids),peak:D.days[k].peak||0};
const live=new Map(),tokens=new Map(),hits=new Map(),hist=[];
const today=()=>new Date().toISOString().slice(0,10);
const h=s=>crypto.createHash('sha256').update(String(s)).digest();
function save(){const o={known:[...known],days:{}};Object.keys(days).sort().slice(-30).forEach(k=>o.days[k]={ids:[...days[k].ids],peak:days[k].peak});try{fs.writeFileSync(DBF,JSON.stringify(o))}catch(e){}}
function online(){const n=Date.now(),modes={};let c=0;for(const[id,s]of live){if(n-s.t>ONLINE_MS){live.delete(id);continue}c++;modes[s.mode]=(modes[s.mode]||0)+1}return{c,modes}}
function day(){const k=today();return days[k]||(days[k]={ids:new Set(),peak:0})}
setInterval(()=>{const o=online();hist.push(o.c);if(hist.length>120)hist.shift();const d=day();if(o.c>d.peak)d.peak=o.c},60000);
setInterval(save,60000);setInterval(()=>hits.clear(),600000);
function rl(k,max,w){const n=Date.now(),a=(hits.get(k)||[]).filter(t=>n-t<w);a.push(n);hits.set(k,a);return a.length>max}
const ip=r=>String(r.headers['x-forwarded-for']||r.socket.remoteAddress||'').split(',')[0].trim();
function body(r){return new Promise(res=>{let b='';r.on('data',c=>{b+=c;if(b.length>2048)r.destroy()});r.on('end',()=>{try{res(JSON.parse(b||'{}'))}catch(e){res({})}})})}
const J=(s,o,c=200)=>{s.writeHead(c,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type,authorization','Cache-Control':'no-store'});s.end(JSON.stringify(o))};
const MT={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon','.mp3':'audio/mpeg'};
http.createServer(async(q,s)=>{
 const u=new URL(q.url,'http://x'),p=u.pathname;
 if(q.method=='OPTIONS')return J(s,{});
 if(p=='/api/ping'&&q.method=='POST'){
  if(rl('p'+ip(q),12,60000))return J(s,{ok:0},429);
  const b=await body(q);if(!/^[a-z0-9]{8,40}$/.test(String(b.id||'')))return J(s,{ok:0},400);
  const mode=['menu','endless','challenge','relaxing','color','ice'].includes(b.mode)?b.mode:'menu';
  live.set(b.id,{t:Date.now(),mode});known.add(b.id);day().ids.add(b.id);return J(s,{ok:1})}
 if(p=='/api/login'&&q.method=='POST'){
  if(rl('l'+ip(q),5,60000))return J(s,{error:'Muitas tentativas. Espera 1 minuto.'},429);
  const b=await body(q);if(!crypto.timingSafeEqual(h(b.pass||''),h(PASS)))return J(s,{error:'Senha errada'},401);
  const t=crypto.randomBytes(24).toString('hex');tokens.set(t,Date.now()+12*3600e3);return J(s,{token:t})}
 if(p=='/api/stats'){
  const t=String(q.headers.authorization||'').replace('Bearer ','');
  if(!tokens.has(t)||tokens.get(t)<Date.now())return J(s,{error:'auth'},401);
  const o=online(),d=day();if(o.c>d.peak)d.peak=o.c;
  return J(s,{online:o.c,modes:o.modes,today:d.ids.size,peak:d.peak,total:known.size,hist:hist.slice(-60)})}
 let f=p=='/'?'/index.html':p=='/admin'?'/admin.html':p;f=path.normalize(path.join(PUB,f));
 if(!f.startsWith(PUB))return s.writeHead(403).end();
 fs.readFile(f,(e,d)=>{if(e)return s.writeHead(404).end('Nao encontrado');s.writeHead(200,{'Content-Type':MT[path.extname(f)]||'application/octet-stream'});s.end(d)});
}).listen(PORT,()=>console.log('Servidor em http://localhost:'+PORT+'  | Admin: /admin'));
process.on('SIGTERM',()=>{save();process.exit()});
