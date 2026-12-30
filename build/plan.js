/* ---------- walk planner: ASC's weekly programme is a claim. It is checked against the approved baseline in this app (the walk register) and against the walk. ---------- */
const PLAN_UI=(()=>{
const PL={list:null,docs:{},cur:'',prev:'',stops:[],rows:[],sum:null,busy:'',err:'',note:'',o:{mode:'quick',b:'All',cat:'all',sort:'pri',q:''},open:{},acts:{},loose:{},offN:30,cs:null,paths:null,pst:{},pstFor:'',xs:{},rowAll:new Map()};
const GEN=new Set(['works','work','level','levels','area','areas','floor','installation','install','final','first','second','third','fix','tower','zone','podium','basement','complete','completion','general','including','other','room','rooms','services','system','systems','testing','with','from','grid']),QUICK=12,QF=4,PODL=['B3','B2','B1','GF','P01','P02','P03','P04','P05'],ZP=['Z5A','Z5B','Z1','Z3','Z4','Z2'];
const XLSX_URL='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const CATS={claim:'Claim to confirm',base:'Against the baseline',open:'Open from last walk',missed:'Missed or moved',odd:'Unusual progress',crit:'ASC says critical',gone:'Disappeared'};
const VERIFY={claim:'ASC’s % is a claim until the walk confirms it. Compare it with what is installed and type what you see. Where ASC reports a finish, ask for the inspection or handover reference.',
  base:'The approved baseline is the yardstick. Check why the work is behind it, what is blocking it, and whether ASC’s new forecast can be met.',
  crit:'ASC’s own update flags this as critical. Check the workface, access, outstanding approvals and remaining duration. Ask: can the next trade start here?',
  open:'Revisit the same location and check whether the agreed action was carried out.',
  missed:'Check finishes ASC says are due by the next walk, starts and finishes the last issue promised that did not happen, forecasts pushed back, and activities reopened after a reported finish.',
  odd:'Recount big gains, verify progress reductions and future-dated actuals, and check work reported in progress or finished while its predecessor is still open.',
  gone:'Check whether ASC renumbered the activity, moved its scope to another activity, or dropped it.'};

/* ---- dates ---- */
const MONS={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
const isoD=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function pdate(v){if(v==null||v==='')return null;if(v instanceof Date&&!isNaN(v))return{d:isoD(v),a:false};
  let s=String(v).trim();const a=/\s[A]\s*$|\sA\*?$/.test(s);s=s.replace(/\s*[A*]+\s*$/,'').trim();
  let m=s.match(/^(\d{4})-(\d\d)-(\d\d)/);if(m)return{d:`${m[1]}-${m[2]}-${m[3]}`,a};
  m=s.match(/^(\d{1,2})[-\s\/]([A-Za-z]{3})[A-Za-z]*[-\s\/](\d{2,4})/);if(m){const y=m[3].length===2?2000+ +m[3]:+m[3];const mo=MONS[m[2].toLowerCase()];if(mo!=null)return{d:isoD(new Date(y,mo,+m[1])),a}}
  m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);if(m){const y=m[3].length===2?2000+ +m[3]:+m[3];return{d:isoD(new Date(y,+m[2]-1,+m[1])),a}}
  if(!isNaN(+s)&&+s>20000&&+s<80000){const d=new Date(Date.UTC(1899,11,30)+(+s)*DAY);return{d:isoD(new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())),a}}
  return null}
const xd=s=>s?String(s).slice(0,10):null;
const dd=(a,b)=>a&&b?Math.round((ds(a)-ds(b))/DAY):null;
const fD=s=>s?fmt(ds(s)):'';

/* ---- P6 XER: read in pieces, so a large file never has to sit in memory whole ---- */
const XCOL={PROJECT:['proj_id','proj_short_name','last_recalc_date','next_data_date','plan_end_date','scd_end_date','critical_drtn_hr_cnt'],
  PROJWBS:['wbs_id','proj_id','parent_wbs_id','wbs_name','proj_node_flag'],CALENDAR:['clndr_id','day_hr_cnt'],TASKPRED:['task_id','pred_task_id','pred_type'],
  TASK:['task_id','proj_id','wbs_id','clndr_id','phys_complete_pct','complete_pct_type','task_type','status_code','task_code','task_name','total_float_hr_cnt','remain_drtn_hr_cnt','target_drtn_hr_cnt','act_work_qty','remain_work_qty','act_equip_qty','remain_equip_qty',
    'act_start_date','act_end_date','early_start_date','early_end_date','restart_date','reend_date','target_start_date','target_end_date','driving_path_flag','suspend_date','resume_date']};
function xerSink(){const T={PROJECT:[],PROJWBS:[],CALENDAR:[],TASKPRED:[],TASK:[]};let cur='',cols=null,idx=null,hdr=false,tables=0,end=false;
  // text is whole lines; only the tables and columns the planner uses are kept
  function feed(text){let p=0;const n=text.length;
    while(p<n){let e=text.indexOf('\n',p);if(e<0)e=n;
      if(text.charCodeAt(p)===37){const k=text.charCodeAt(p+1);let z=e;if(z>p&&text.charCodeAt(z-1)===13)z--;
        if(k===84){cur=text.slice(p+2,z).trim();cols=XCOL[cur]||null;idx=null;tables++}
        else if(k===69)end=true;
        else if(cols&&k===70){const f=text.slice(p+3,z).split('\t');idx=cols.map(c=>f.indexOf(c))}
        else if(cols&&idx&&k===82){const v=text.slice(p+3,z).split('\t'),o={};for(let i=0;i<cols.length;i++){const j=idx[i];o[cols[i]]=j<0||v[j]==null?'':v[j]}T[cur].push(o)}}
      else if(!hdr&&text.startsWith('ERMHDR',p))hdr=true;
      p=e+1}}
  function done(){const tasks=T.TASK;
    if(!tasks.length)throw new Error(hdr||tables?'This XER has no activities in it. In P6 use File, Export, Primavera PM (XER) and export the whole project.':'This is not a P6 XER file. Ask ASC for the native P6 export (XER), or use the Excel export.');
    const byProj={};for(const t of tasks)byProj[t.proj_id]=(byProj[t.proj_id]||0)+1;
    const pids=Object.keys(byProj).sort((a,b)=>byProj[b]-byProj[a]),pid=pids[0],pr=T.PROJECT.find(p=>p.proj_id===pid)||{};
    const wbs={};for(const w of T.PROJWBS)if(w.proj_id===pid)wbs[w.wbs_id]=w;
    const wix={},wl=[];const pathIx=id=>{if(wix[id]!=null)return wix[id];const out=[];let w=wbs[id],g=0;while(w&&g++<60){if(w.proj_node_flag!=='Y')out.unshift(w.wbs_name);w=wbs[w.parent_wbs_id]}wl.push(out);return wix[id]=wl.length-1};
    const hrs={};for(const c of T.CALENDAR)hrs[c.clndr_id]=+c.day_hr_cnt||8;
    const code={};for(const t of tasks)if(t.proj_id===pid)code[t.task_id]=t.task_code;
    const preds={};for(const r of T.TASKPRED)if(r.pred_type==='PR_FS'&&code[r.task_id]&&code[r.pred_task_id])(preds[r.task_id]=preds[r.task_id]||[]).push(code[r.pred_task_id]);
    const thr=+pr.critical_drtn_hr_cnt||0,acts=[];let maxAct='';
    for(const t of tasks){if(t.proj_id!==pid||t.task_type==='TT_LOE'||t.task_type==='TT_WBS')continue;
      const st=t.status_code==='TK_Complete'?'C':t.status_code==='TK_Active'?'A':'N';
      // % complete the way the activity is set up in P6: physical, duration or units
      const td=+t.target_drtn_hr_cnt,rd=+t.remain_drtn_hr_cnt,dur=td>0&&!isNaN(rd)?Math.max(0,Math.min(100,(1-rd/td)*100)):null,phys=+t.phys_complete_pct||0;let pc;
      if(t.complete_pct_type==='CP_Phys')pc=phys;
      else if(t.complete_pct_type==='CP_Units'){const a=(+t.act_work_qty||0)+(+t.act_equip_qty||0),r=(+t.remain_work_qty||0)+(+t.remain_equip_qty||0);pc=a+r>0?100*a/(a+r):dur!=null?dur:phys}
      else pc=dur!=null?dur:phys;
      if(st==='C')pc=100;if(st==='N')pc=0;
      const h=hrs[t.clndr_id]||8,tfh=t.total_float_hr_cnt===''?NaN:+t.total_float_hr_cnt,tf=isNaN(tfh)?null:Math.round(tfh/h*10)/10,dp=t.driving_path_flag==='Y';
      const as=xd(t.act_start_date),af=xd(t.act_end_date);if(as&&as>maxAct)maxAct=as;if(af&&af>maxAct)maxAct=af;
      const o={i:t.task_code,n:t.task_name,wi:pathIx(t.wbs_id),s:st,pc:Math.round(pc)};if(as)o.as=as;if(af)o.af=af;
      const fs=xd(t.act_start_date||t.restart_date||t.early_start_date||t.target_start_date),ff=xd(t.act_end_date||t.reend_date||t.early_end_date||t.target_end_date),ps=xd(t.target_start_date),pf=xd(t.target_end_date);
      if(fs)o.fs=fs;if(ff)o.ff=ff;if(ps)o.ps=ps;if(pf)o.pf=pf;
      if(st!=='C'&&tf!=null)o.tf=tf;if(st!=='C'&&(dp||(!isNaN(tfh)&&tfh<=thr)))o.cr=1;if(dp)o.dp=1;
      if(/Mile/.test(t.task_type))o.ty='M';if(preds[t.task_id])o.pr=preds[t.task_id];
      if(st==='A'&&t.suspend_date&&!t.resume_date)o.su=xd(t.suspend_date);
      acts.push(o)}
    if(!acts.length)throw new Error('This XER has no activities in it. In P6 use File, Export, Primavera PM (XER) and export the whole project.');
    return{acts,wbs:wl,proj:pr.proj_short_name||'',dd:xd(pr.last_recalc_date||pr.next_data_date)||maxAct||isoD(today()),src:'xer',info:{projects:pids.length,fin:xd(pr.scd_end_date)||undefined,pfin:xd(pr.plan_end_date)||undefined},cut:!end,links:T.TASKPRED.length}}
  return{feed,done}}
// which text encoding the file is in: P6 writes Windows text, some set-ups write UTF-8 or UTF-16
function sniff(u){if(u[0]===0xFF&&u[1]===0xFE)return'utf-16le';if(u[0]===0xFE&&u[1]===0xFF)return'utf-16be';if(u[0]===0xEF&&u[1]===0xBB&&u[2]===0xBF)return'utf-8';
  if(u.length>3&&u[1]===0&&u[3]===0)return'utf-16le';if(u.length>3&&u[0]===0&&u[2]===0)return'utf-16be';
  const n=Math.min(u.length,262144);let hi=false;for(let i=0;i<n;i++)if(u[i]>127){hi=true;break}
  if(hi){try{new TextDecoder('utf-8',{fatal:true}).decode(u.subarray(0,n),{stream:true});return'utf-8'}catch(e){}}
  return'windows-1252'}
async function readXER(stream,size,tick){const rd=stream.getReader(),sink=xerSink();let dec=null,carry='',got=0;
  for(;;){const{done,value}=await rd.read();if(done)break;if(!value||!value.length)continue;if(!dec)dec=new TextDecoder(sniff(value));got+=value.length;
    const txt=carry+dec.decode(value,{stream:true}),cut=txt.lastIndexOf('\n');
    if(cut<0)carry=txt;else{sink.feed(txt.slice(0,cut+1));carry=txt.slice(cut+1)}
    if(tick)tick(size?Math.min(1,got/size):0)}
  if(dec){carry+=dec.decode();if(carry)sink.feed(carry)}
  return sink.done()}

/* ---- a zip from ASC: open the programmes inside it without unpacking the whole file ---- */
async function zipList(file){const n=file.size,tail=new Uint8Array(await file.slice(Math.max(0,n-66000)).arrayBuffer()),dv=new DataView(tail.buffer);let e=-1;
  for(let i=tail.length-22;i>=0;i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error('This zip file could not be opened. Unzip it and upload the XER file.');
  const cdSize=dv.getUint32(e+12,true),cdOff=dv.getUint32(e+16,true);if(cdOff===0xFFFFFFFF||cdSize===0xFFFFFFFF)throw new Error('This zip is too large to open here. Unzip it and upload the XER file.');
  const cd=new Uint8Array(await file.slice(cdOff,cdOff+cdSize).arrayBuffer()),cv=new DataView(cd.buffer),out=[];let p=0;
  while(p+46<=cd.length&&cv.getUint32(p,true)===0x02014b50){const nl=cv.getUint16(p+28,true),xl=cv.getUint16(p+30,true),cl=cv.getUint16(p+32,true);
    out.push({name:new TextDecoder().decode(cd.subarray(p+46,p+46+nl)),method:cv.getUint16(p+10,true),csize:cv.getUint32(p+20,true),usize:cv.getUint32(p+24,true),at:cv.getUint32(p+42,true)});p+=46+nl+xl+cl}
  return out}
async function zipOpen(file,en){const h=new DataView(await file.slice(en.at,en.at+30).arrayBuffer());if(h.byteLength<30||h.getUint32(0,true)!==0x04034b50)throw new Error('This zip file could not be opened. Unzip it and upload the XER file.');
  const start=en.at+30+h.getUint16(26,true)+h.getUint16(28,true),raw=file.slice(start,start+en.csize).stream();
  if(en.method===0)return raw;if(en.method!==8||typeof DecompressionStream==='undefined')throw new Error('This zip cannot be opened in this browser. Unzip it and upload the XER file.');
  return raw.pipeThrough(new DecompressionStream('deflate-raw'))}

/* ---- Excel or CSV export from P6 ---- */
/* ---- Excel programmes: a flat export with Activity IDs, or ASC's tree export (Activity Name indented under its floor, sheets by zone and trade) ---- */
function shRows(wb,sn){return XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:true,defval:''})}
function hdrAt(rows,re){for(let i=0;i<Math.min(rows.length,30);i++)if(rows[i].some(c=>re.test(String(c).trim())))return i;return-1}
function fracCol(rows,from,c){if(c<0)return false;let mx=null;for(let r=from;r<rows.length;r++){const x=rows[r][c];if(x===''||x==null)continue;const v=parseFloat(String(x).replace('%',''));if(isNaN(v))continue;if(/%/.test(String(x)))return false;if(mx==null||v>mx)mx=v}return mx!=null&&mx<=1.0001}
function ddFromName(n){n=String(n||'');let m=n.match(/(\d{1,2})[\s_.\-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s_.\-]*(\d{4}|\d{2})(?!\d)/i);
  if(m){const y=m[3].length===2?2000+ +m[3]:+m[3];return isoD(new Date(y,MONS[m[2].toLowerCase()],+m[1]))}m=n.match(/(20\d\d)[\-_.](\d\d)[\-_.](\d\d)/);return m?`${m[1]}-${m[2]}-${m[3]}`:null}
function hid(s){let h1=0x811c9dc5,h2=0x9747b28c;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h1=Math.imul(h1^c,16777619);h2=Math.imul(h2^c,1597334677)}return(h1>>>0).toString(36).toUpperCase().padStart(7,'0')+(h2>>>0).toString(36).toUpperCase().slice(0,3)}
function parseSheet(wb,fname){
  for(const sn of wb.SheetNames){const rows=shRows(wb,sn);if(hdrAt(rows,/^activity id$|^task code$/i)>=0)return parseFlat(rows,fname)}
  for(const sn of wb.SheetNames){if(hdrAt(shRows(wb,sn),/^activity name$|^task name$/i)>=0)return parseTree(wb,fname)}
  throw new Error('Could not find an "Activity Name" column. Export the P6 layout with Activity Name, Start, Finish and % Complete.')}
function parseTree(wb,fname){const acts=[],seen=new Map();let sheets=0,maxA=null,dupes=0;
  const nm=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
  for(const sn of wb.SheetNames){const rows=shRows(wb,sn),hi=hdrAt(rows,/^activity name$|^task name$/i);if(hi<0)continue;
    const H=rows[hi].map(c=>String(c).trim()),col=re=>H.findIndex(h=>re.test(h));
    const C={n:col(/^activity name$|^task name$/i),d:col(/^original duration$|^(planned |at completion )?duration$/i),bs:col(/^(planned|target|baseline|bl project) start$/i),bf:col(/^(planned|target|baseline|bl project) finish$/i),
      s:col(/^start$|^forecast start$/i),f:col(/^finish$|^forecast finish$/i),pc:col(/^actual % complete$|^(activity |physical |duration )?% complete$/i),pp:col(/^(planned|baseline|schedule) % complete$/i),
      tf:col(/^total float/i),vr:col(/^variance\s*-?\s*(bl project )?(completion|finish)/i)};
    if(C.n<0||(C.s<0&&C.f<0))continue;sheets++;
    const fpc=fracCol(rows,hi+1,C.pc),fpp=fracCol(rows,hi+1,C.pp),L=[];
    for(let r=hi+1;r<rows.length;r++){const R=rows[r],raw=R[C.n];if(raw==null||raw==='')continue;const s=String(raw);if(/^\s*(activity|task) name\s*$/i.test(s))continue;
      const t=s.replace(/^[\s\u00a0]+/,'');if(!t.trim())continue;L.push({ind:s.length-t.length,n:t.trim(),R})}
    if(!L.length)continue;
    const fin=L.some(x=>/^(Internal|External) Finishes/i.test(x.n)),top=L.reduce((m,x)=>Math.min(m,x.ind),99),base=[];
    if(!fin&&!L.some(x=>/^Structure Works/i.test(x.n))){base.push('Structure Works');const z=L.find(x=>x.ind===top);if(z&&!/^(Zone\s*\d|Steel Structure Bridges)/i.test(z.n)){const m=sn.match(/zone\s*(\d)/i);if(m)base.push('Zone '+m[1])}}
    const st=[];
    for(let k=0;k<L.length;k++){const x=L[k];while(st.length&&st[st.length-1].ind>=x.ind)st.pop();const nx=L[k+1];if(nx&&nx.ind>x.ind){st.push(x);continue}
      const R=x.R,w=base.concat(st.map(y=>y.n)),S=C.s>=0?pdate(R[C.s]):null,F=C.f>=0?pdate(R[C.f]):null,du=C.d>=0?parseFloat(R[C.d]):NaN;
      let as=S&&S.a?S.d:null,af=F&&F.a?F.d:null;const ms=du===0;if(ms&&(as||af)){af=af||as;as=as||af}
      let pc=C.pc>=0?parseFloat(String(R[C.pc]).replace('%','')):NaN;if(isNaN(pc))pc=0;else if(fpc)pc*=100;
      let pp=C.pp>=0&&String(R[C.pp]).trim()!==''?parseFloat(String(R[C.pp]).replace('%','')):NaN;if(!isNaN(pp)&&fpp)pp*=100;
      const s=af?'C':as?'A':'N';if(s==='C')pc=100;
      const num=c=>c>=0&&String(R[c]).trim()!==''?parseFloat(String(R[c]).replace(/[^\d.\-−]/g,'').replace('−','-')):NaN,tf=num(C.tf),vr=num(C.vr);
      for(const d of[as,af])if(d&&(!maxA||d>maxA))maxA=d;
      const a={n:x.n,w,s,pc:Math.round(pc),as,af,fs:as||(S&&S.d)||null,ff:af||(F&&F.d)||null,ps:C.bs>=0?(pdate(R[C.bs])||{}).d||null:null,pf:C.bf>=0?(pdate(R[C.bf])||{}).d||null:null,
        tf:s==='C'||isNaN(tf)?null:tf,cr:s!=='C'&&!isNaN(tf)&&tf<=0?1:0,ty:ms?'M':'',pr:[]};if(!isNaN(pp))a.pp=Math.round(pp);if(!isNaN(vr))a.vr=vr;
      // the same activity can sit in two sheets (milestones repeated by trade): keep it once
      const key=nm(w.join(' > ')+' > '+x.n),sig=[a.fs,a.ff,a.pc].join('|');let id='XL-'+hid(key);
      if(seen.has(key)){const o=seen.get(key);if(o.sig===sig){dupes++;continue}o.k++;id+='-'+o.k}else seen.set(key,{sig,k:1});
      a.i=id;acts.push(a)}}
  if(!acts.length)throw new Error('No activities found under the Activity Name column.');
  return{acts,proj:'',dd:ddFromName(fname)||maxA||isoD(today()),src:'xlsx',info:{sheets,tree:1,dupes:dupes||undefined}}}
function parseFlat(rows,fname){
  let hi=hdrAt(rows,/^activity id$|^task code$/i);
  if(hi<0)throw new Error('Could not find an "Activity ID" column. Export the layout with Activity ID, Activity Name, Start, Finish and % Complete.');
  const H=rows[hi].map(c=>String(c).trim()),col=re=>H.findIndex(h=>re.test(h));
  const C={i:col(/^activity id$|^task code$/i),n:col(/^activity name$|^task name$/i),w:col(/^wbs( name| path)?$/i),s:col(/^start$|^forecast start$|^early start$|^remaining early start$/i),f:col(/^finish$|^forecast finish$|^early finish$|^remaining early finish$/i),
    as:col(/^actual start$/i),af:col(/^actual finish$/i),pc:col(/^(activity |physical |duration |schedule )?% complete$|^physical %/i),tf:col(/^total float/i),pp:col(/^(planned|baseline|schedule) % complete$/i),st:col(/^activity status$|^status$/i),cr:col(/^critical$/i),pr:col(/^predecessors$/i),bs:col(/^(planned|target|bl project) start$/i),bf:col(/^(planned|target|bl project) finish$/i)};
  if(C.n<0||(C.s<0&&C.f<0))throw new Error('The file needs at least Activity ID, Activity Name, Start and Finish columns.');
  let ddv=null;for(let i=0;i<hi;i++)for(let j=0;j<rows[i].length;j++)if(/data date/i.test(String(rows[i][j]))){const v=pdate(rows[i][j+1])||pdate(String(rows[i][j]).replace(/.*data date[:\s]*/i,''));if(v)ddv=v.d}
  const acts=[],fpc=fracCol(rows,hi+1,C.pc),fpp=fracCol(rows,hi+1,C.pp);
  for(let r=hi+1;r<rows.length;r++){const R=rows[r],id=String(R[C.i]||'').trim();if(!id||!R[C.n])continue;
    const S=C.s>=0?pdate(R[C.s]):null,F=C.f>=0?pdate(R[C.f]):null,AS=C.as>=0?pdate(R[C.as]):null,AF=C.af>=0?pdate(R[C.af]):null;
    let pc=C.pc>=0?parseFloat(String(R[C.pc]).replace('%','')):NaN;if(isNaN(pc))pc=0;else if(fpc)pc*=100;
    const stx=C.st>=0?String(R[C.st]):'';const as=(AS&&AS.d)||(S&&S.a?S.d:null),af=(AF&&AF.d)||(F&&F.a?F.d:null);
    const st=/complete/i.test(stx)||af?'C':/progress|active|started/i.test(stx)||as?'A':'N';if(st==='C')pc=100;
    const tf=C.tf>=0&&String(R[C.tf]).trim()!==''?parseFloat(String(R[C.tf]).replace(/[^\d.\-−]/g,'').replace('−','-')):null;
    const crx=C.cr>=0?String(R[C.cr]):'';
    acts.push({i:id,n:String(R[C.n]),w:C.w>=0?String(R[C.w]).split(/\s*>\s*|\s*\/\s*/).filter(Boolean):[],s:st,pc:Math.round(pc),as,af,fs:as||(S&&S.d)||null,ff:af||(F&&F.d)||null,
      ps:C.bs>=0?(pdate(R[C.bs])||{}).d||null:null,pf:C.bf>=0?(pdate(R[C.bf])||{}).d||null:null,tf:st==='C'||tf==null||isNaN(tf)?null:tf,
      cr:st!=='C'&&(/^(y|yes|true|1)$/i.test(crx.trim())||(tf!=null&&!isNaN(tf)&&tf<=0))?1:0,ty:'',pr:C.pr>=0?String(R[C.pr]).split(/[,;]\s*/).map(x=>x.trim().split(/\s+/)[0]).filter(Boolean):[]});
    if(C.pp>=0&&String(R[C.pp]).trim()!==''){let pp=parseFloat(String(R[C.pp]).replace('%',''));if(!isNaN(pp)){if(fpp)pp*=100;acts[acts.length-1].pp=Math.round(pp)}}}
  return{acts,proj:'',dd:ddv||ddFromName(fname)||isoD(today()),src:'xlsx'}}

/* ---- where an activity is on site: same WBS rules as the target programme, then name rules ---- */
function lvTok(t){t=String(t||'').trim();let m=t.match(/^B0?(\d)$/);if(m)return'B'+m[1];if(t==='GF')return'GF';m=t.match(/^P0?(\d)$/);if(m)return'P0'+m[1];m=t.match(/^L(\d+)$/);if(m)return'L'+String(+m[1]).padStart(2,'0');if(/^roof/i.test(t))return'ROOF';return null}
const toLevel=s=>{const m=String(s).match(/\bto\s+(B0?\d|GF|P0?\d|L\d+|Roof)\b/);return m?lvTok(m[1]):null};
function podFit(lv){return ZP.map(z=>`${z}/${lv}/FIT`)}
function tagWBS(p,n){const full=p.concat([n]),has=(...k)=>p.some(s=>k.some(x=>s.includes(x))),hasF=(...k)=>full.some(s=>k.some(x=>s.includes(x)));
  const at=re=>p.findIndex(s=>re.test(s));let i;
  if((i=at(/^Structure Works/i))>=0){const zone=p[i+1]||n,lay=/Staircase/.test(n)?'STA':'STR';const lvR=()=>{for(const s of full.slice().reverse()){if(/Roof of/.test(s))return'P05';const l=toLevel(s);if(l)return l}return null};
    if(/^Zone 1/.test(zone)){if(has('Steel Structure')||has('Roof to Top of Roof'))return['T3/ROOF/STR'];if(has('Substructure'))return['Z1/B1/STR'];if(has('Swimming Pool'))return['Z1/P05/STR'];if(has('P05 to L01'))return['T3/L01/'+lay];
      let lv=null;for(const s of full.slice().reverse()){lv=toLevel(s);if(lv)break}return lv?[`T3/${lv}/${lay}`]:[]}
    if(/^Zone 2/.test(zone)){if(has('Steel Structure'))return['T4/ROOF/STR'];if(/^Inner Slabs/.test(n))return['Z2/P03/STR'];let lv=null;for(const s of full.slice().reverse()){lv=toLevel(s);if(lv)break}
      const off=has('Office Levels');if(off&&lv&&lv[0]==='P')lv='L01';const b=off&&lv&&(lv[0]==='L'||lv==='ROOF')?'T4':'Z2';return lv?[`${b}/${lv}/${lay}`]:[]}
    if(/^Zone [345]/.test(zone)){const z={'3':'Z3','4':'Z4','5':'Z5'}[zone.split(' ')[1][0]];const lv=lvR();if(!lv)return[];const zz=z==='Z5'?(hasF('(B)','5B')?'Z5B':'Z5A'):z;
      if(lay==='STA'&&zz!=='Z5A'&&zz!=='Z5B'){const m=n.match(/Staircase \((\w+) to (\w+)\)/);if(m){const a=PODL.indexOf(lvTok(m[1])),b=PODL.indexOf(lvTok(m[2]));if(a>=0&&b>a)return PODL.slice(a+1,b+1).map(l=>`${zz}/${l}/STA`)}}
      return[`${zz}/${lv}/${lay}`]}
    if(/^Steel Structure Bridges/.test(zone))return['BR/GF/STR'];return[]}
  if((i=at(/^Internal Finishes/i))>=0){const grp=p[i+1]||n,sub=p[i+2]||n;
    if(grp==='Basements'){const m=sub.match(/(B\d) \((T3|T4|Other Zones)\)/);if(m)return({T3:['Z1'],T4:['Z2'],'Other Zones':['Z3','Z4','Z5A','Z5B']})[m[2]].map(z=>`${z}/${m[1]}/FIT`);return[]}
    if(grp==='GF & Podiums'){const lv=sub==='GF'?'GF':lvTok(sub);return lv?podFit(lv):[]}
    if(grp==='Tower 03'||grp==='Tower 04'){const b=grp==='Tower 03'?'T3':'T4',m=sub.match(/Level (\d+)/);if(m)return[`${b}/L${String(+m[1]).padStart(2,'0')}/FIT`];
      if(/^Vertical/.test(sub)){const g=(p[i+3]||n).slice(0,60),k=`${b}/VT/${g}`;const P=(window.P4D||{}).K||[];return P.includes(k)?[k]:P.filter(x=>x.startsWith(b+'/VT/'))}return[]}return[]}
  if((i=at(/^External Finishes/i))>=0){const grp=p[i+1]||n,sub=p[i+2]||n;
    if(grp==='Facade Works'){if(/^GF & Podiums/.test(sub))return['POD/ALL/FAC'];if(sub==='Tower 03'||sub==='Tower 04'){const b=sub==='Tower 03'?'T3':'T4',el=p[i+3]||'',band=p[i+4]||n;
      if(/^(Inclined|Standing)/.test(el))return[`${b}/ROOF/FAC/S`];return D4.facKeys(b,el+' · '+band)}return[]}
    if(/^Roof/.test(grp)){if(/^Tower 03/.test(sub))return['T3/ROOF/FIT'];if(/^Tower 04/.test(sub))return['T4/ROOF/FIT'];if(/Podium|Level 1/.test(sub))return['POD/LAND'];if(/^GF/.test(sub))return['POD/LAND'];return[]}
    if(/^External Works/.test(grp))return['SITE/GF/LAND'];return[]}
  return null}
function tagName(p,n){const t=p.slice(-3).join(' ')+' '+n;let b=null;
  if(/Tower\s*0?3\b|\bT-?0?3\b/i.test(t))b='T3';else if(/Tower\s*0?4\b|\bT-?0?4\b/i.test(t))b='T4';else if(/Zone\s*0?1\b/i.test(t))b='Z1';else if(/Zone\s*0?2\b/i.test(t))b='Z2';
  else if(/Zone\s*5\s*-?A|\bZ5A\b/i.test(t))b='Z5A';else if(/Zone\s*5\s*-?B|\bZ5B\b/i.test(t))b='Z5B';else if(/Zone\s*0?3/i.test(t))b='Z3';else if(/Zone\s*0?4/i.test(t))b='Z4';else if(/Podium/i.test(t))b='POD';
  let lv=null,m;if((m=t.match(/\b(?:Level|L)\s*-?0?(\d{1,2})\b/i))&&+m[1]>=1&&+m[1]<=22)lv='L'+String(+m[1]).padStart(2,'0');else if((m=t.match(/\bP(?:odium)?\s*-?0?([1-5])\b/i)))lv='P0'+m[1];
  else if((m=t.match(/\bB(?:asement)?\s*-?0?([1-3])\b/i)))lv='B'+m[1];else if(/\b(GF|Ground)\b/i.test(t))lv='GF';else if(/\broof\b/i.test(t))lv='ROOF';
  const tr=/fa[cç]ade|curtain|glaz|cladding|unitis|spandrel|louv/i.test(t)?'FAC':/\blift|elevator|escalat/i.test(t)?'VT':/stair/i.test(t)?'STA':/slab|column|core wall|concrete|rebar|formwork|structur|pour|shear wall|post.?tension/i.test(t)?'STR':/landscap|hardscape|external works|paving/i.test(t)?'LAND':'FIT';
  if(tr==='LAND')return['SITE/GF/LAND'];
  if(b==='T3'||b==='T4'){if(tr==='VT'){const P=(window.P4D||{}).K||[];return P.filter(x=>x.startsWith(b+'/VT/'))}
    if(lv&&(lv[0]==='L'||lv==='ROOF'))return tr==='FAC'?['S','N','E','W'].map(s=>`${b}/${lv}/FAC/${s}`):[`${b}/${lv}/${tr==='STR'||tr==='STA'?tr:'FIT'}`];
    if(lv&&PODL.includes(lv))return[`${b==='T3'?'Z1':'Z2'}/${lv}/${tr==='STR'||tr==='STA'?tr:'FIT'}`];return[]}
  if(b&&b[0]==='Z'){if(tr==='FAC')return['POD/ALL/FAC'];const l=lv==='L01'?'P05':lv;return l&&PODL.includes(l)?[`${b}/${l}/${tr==='STR'||tr==='STA'?tr:'FIT'}`]:[]}
  if(b==='POD'){if(tr==='FAC')return['POD/ALL/FAC'];return lv&&PODL.includes(lv)?(tr==='STR'||tr==='STA'?['Z3','Z4','Z5A','Z5B'].map(z=>`${z}/${lv}/${tr}`):podFit(lv)):[]}
  return[]}
function tagAct(a){const w=tagWBS(a.w||[],a.n);return w&&w.length?{k:[...new Set(w)],how:'WBS'}:{k:[...new Set(tagName(a.w||[],a.n))],how:'name'}}

/* ---- labels ---- */
const BNM={T3:'Tower 3',T4:'Tower 4',Z1:'Tower 3 (Zone 1)',Z2:'Tower 4 (Zone 2)',Z3:'Podium Zone 3',Z4:'Podium Zone 4',Z5A:'Podium Zone 5A',Z5B:'Podium Zone 5B'};
const SIDEN={T3:{S:'long side, T2 side',N:'long side, Zone 4 side',E:'short side, Zone 4 side',W:'short side, Zone 3 side'},T4:{S:'long side, Zone 5 side',N:'long side, Zone 4 side',E:'short side, grid T1 to T4',W:'short side, grid T4 to T1'}};
function keyLabel(k){const p=k.split('/');if(p[0]==='POD')return p[1]==='ALL'?'Podium · Façade':'Podium roof and terraces';if(p[0]==='SITE')return'Site · External works';if(p[0]==='BR')return'Bridges to Tower 2';
  const b=BNM[p[0]]||p[0];if(p[1]==='VT')return b+' · Lifts: '+p.slice(2).join('/');const lv=p[1]==='ROOF'?'Roof':/^L\d/.test(p[1])?'Level '+(+p[1].slice(1)):p[1];
  if(p[2]==='FAC')return`${b} · ${lv} · Façade, ${(SIDEN[p[0]]||{})[p[3]]||p[3]}`;return`${b} · ${lv} · ${({STR:'Structure',STA:'Stairs',FIT:'Fit-out & MEP'})[p[2]]||p[2]}`}
function bldOf(stop){const it=stop.items[0];if(it)return it.b==='Tower 2'?'Podium':it.b;const k=stop.keys[0]||'',p=k.split('/');
  if(/^B\d$/.test(p[1]))return'Basement';if(p[0]==='T3'||p[0]==='Z1')return'Tower 3';if(p[0]==='T4'||p[0]==='Z2')return'Tower 4';if(p[0]==='SITE')return'Site';return k?'Podium':'Not matched'}
const LORD=LEVELS.slice().reverse();
function lvOrd(stop){const it=stop.items[0];const l=it?it.l:(stop.keys[0]||'').split('/')[1]==='ROOF'?'Roof':(stop.keys[0]||'').split('/')[1];const i=LORD.indexOf(l);return i<0?99:i}

/* ---- issues ---- */
function prevOf(id){const L=PL.list||[],c=L.find(x=>x.id===id);if(!c)return'';let b=null;for(const x of L)if(x.id!==id&&x.dd<c.dd&&(!b||x.dd+x.at>b.dd+b.at))b=x;return b?b.id:''}
async function loadList(){const r=await SW.api('prog');PL.list=r.list||[];const ids=PL.list.map(x=>x.id);
  if(!ids.includes(PL.cur))PL.cur=ids[ids.length-1]||'';if(PL.prev&&!ids.includes(PL.prev))PL.prev='';if(!PL.prev)PL.prev=prevOf(PL.cur)}
// stored issues are compact: empty fields are left out and the WBS paths are kept once. This puts them back.
function hydrate(d){const W=d.wbs;for(const a of d.acts){if(!a.w)a.w=(W&&a.wi!=null&&W[a.wi])||[];if(!a.pr)a.pr=[];if(a.tf===undefined)a.tf=null;a.cr=a.cr?1:0;a.dp=a.dp?1:0;if(!a.ty)a.ty='';
    if(a.as===undefined)a.as=null;if(a.af===undefined)a.af=null;if(a.fs===undefined)a.fs=null;if(a.ff===undefined)a.ff=null;if(a.ps===undefined)a.ps=null;if(a.pf===undefined)a.pf=null}return d}
async function getDoc(id){if(!id)return null;if(PL.docs[id])return PL.docs[id];const d=await SW.api('prog/'+id);
  if(!d||!Array.isArray(d.acts)||!d.meta)throw new Error('This programme issue could not be opened. Upload the file again.');
  hydrate(d);for(const a of d.acts){const t=tagAct(a);a.k=t.k;a.how=t.how}d.by=Object.create(null);for(const a of d.acts)d.by[a.i]=a;
  for(const k of Object.keys(PL.docs))if(k!==PL.cur&&k!==PL.prev)delete PL.docs[k];PL.docs[id]=d;return d}

/* ---- site work or paperwork: only site work can be walked ---- */
const OFF_ROOT=/^\s*(engineering|procure|sub-?assign|appoint|mobili[sz]|milestone|design|tender|pre-?construction|preliminar|contract|authorit|permit|nocs?\b|key dates?|submittal|approval|general requirement|logistic)/i;
const SITE_W=/construct|execution|site work|structur|finish|\bmep\b|fa[cç]ade|testing|commission|infrastructure|external|landscap|fit.?out|enabling|snag|tie.?in/i;
const DOC_W=/as.?built|o\s*&\s*m\b|manual|warrant|drawing|submittal|submission|approval|document|training|spare part/i;
const OFF_N=/\b(submit|submission|approv|review|procure|purchas|order|deliver|fabricat|manufactur|appoint|award|shop drawing|method statement|mock.?up|sample|shipment|lpo\b|noc\b)/i;
function siteOf(a){const w=a.w||[],root=w[0]||'';if(OFF_ROOT.test(root))return false;if(a.k&&a.k.length)return true;if(a.ty==='M')return false;
  if(SITE_W.test(root))return!DOC_W.test(w.slice(1).join(' | '));
  const path=w.join(' | ');if(SITE_W.test(path))return!DOC_W.test(path);return!OFF_N.test(path+' '+a.n)}
/* a place is one stop on the walk: a building and a level, the way the Walk tab is laid out */
const lvLab=l=>/^L\d\d$/.test(l)?'Level '+(+l.slice(1)):l==='Facade'?'Façade':l;
const itemB=it=>it.b==='Tower 2'||/^Zone/.test(it.b)?'Podium':it.b;
function placeOf(s){const k=s.keys[0];
  if(k){const p=k.split('/');if(p[0]==='SITE')return['Site','External'];if(p[0]==='BR')return['Podium','Bridges to Tower 2'];if(p[0]==='POD')return['Podium',p[1]==='ALL'?'Facade':'Roof and terraces'];
    return[/^B\d$/.test(p[1])?'Basement':p[0]==='T3'||p[0]==='Z1'?'Tower 3':p[0]==='T4'||p[0]==='Z2'?'Tower 4':'Podium',p[1]==='VT'?'Lifts':p[2]==='FAC'?'Facade':p[1]==='ROOF'?'Roof':p[1]]}
  return['Not matched',((s.act||s.pa||{}).w||[]).slice(0,3).join(' > ')||'Other site work']}

/* ---- step 1: read ASC's file for what it claims and what it changed since its last issue ---- */
function nextWed(dd){let t=today();const x=dd?new Date(dd+'T00:00:00'):null;if(x&&!isNaN(x)&&x>t)t=x;const d=(3-t.getDay()+7)%7;return new Date(t.getTime()+d*DAY)}
function itemsByKey(){const m={};for(const it of ALL())for(const k of D4.keysOf(it))(m[k]=m[k]||[]).push(it);return m}
function team(items,wk){let n=0,s=0,w=null,rec=null;for(const it of items){const L=latest(it,wk);if(!L)continue;if(L.rec){rec=rec==null?L.p:rec;continue}n++;s+=L.p;if(!w||L.w>w)w=L.w}return n?{p:s/n,w,n}:rec!=null?{p:rec,w:'2026-11-13',n:0,rec:true}:null}
function score(rs){const w=rs.map(r=>r.w).sort((a,b)=>b-a);return Math.round(w.reduce((s,x,i)=>s+x/Math.pow(2,i),0))}
const prOf=s=>s>=80?1:s>=55?2:3,R=x=>Math.round(x);
// a walk item's rank: its strongest reason decides, the next two only nudge it
function rank(rs){return Math.round((rs[0]?rs[0].w:0)+(rs[1]?rs[1].w/3:0)+(rs[2]?rs[2].w/6:0))}
// what ASC's own file shows is supporting evidence, so each kind is capped below the baseline and walk checks
const CAPK={reopen:82,jump:60,future:46,misfin:42,fin:44,gone:60,stall:38,misstart:34,due:36,pushed:30,seq:26,crit:26,down:36,susp:40};
function link(cur,prev){if(!cur||!prev)return;const pid=prev.meta.id||prev.meta.name+prev.meta.dd;if(cur.lk&&cur.lk.id===pid)return;
  let hit=0;for(const a of cur.acts){const p=prev.by[a.i];if(p&&p.n===a.n)hit++}
  const cross=cur.meta.src!==prev.meta.src||hit<Math.min(cur.acts.length,prev.acts.length)*0.5;cur.lk={id:pid,cross,n:hit};if(!cross)return;
  const nm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),key=(a,l)=>[(a.k||[]).slice().sort().join(','),...(l?(a.w||[]).slice(-l):[]).map(nm),nm(a.n)].join('|');
  const cf=new Set(cur.acts.filter(a=>a.k&&a.k.length)),pf=new Set(prev.acts.filter(a=>a.k&&a.k.length));let n=0;
  for(const l of[3,2,1,0]){const pm=new Map(),cm=new Map();for(const a of pf){const k=key(a,l);pm.set(k,pm.has(k)?null:a)}for(const a of cf){const k=key(a,l);cm.set(k,cm.has(k)?null:a)}
    for(const[k,a]of cm){if(!a)continue;const p=pm.get(k);if(!p)continue;if(!prev.by[a.i])prev.by[a.i]=p;if(!cur.by[p.i])cur.by[p.i]=a;cf.delete(a);pf.delete(p);n++}}
  cur.lk.n=n}
function compute(cur,prev){link(cur,prev);const X=!!(prev&&cur.lk&&cur.lk.cross);const c=ctx(),wk=c.wkKey,ddc=cur.meta.dd,ddp=prev?prev.meta.dd:null,nw=nextWed(ddc),nwI=isoD(nw),look=isoD(new Date(nw.getTime()+14*DAY)),IBK=itemsByKey(),stops=[];
  const back=n=>{const x=ds(ddc);return x?isoD(new Date(x.getTime()-n*DAY)):''},wkAgo=back(7),recent=back(45),gapD=ddp?dd(ddc,ddp)||0:0;
  const itemsOf=(keys,name)=>{const s=new Set(),o=[];for(const k of keys)for(const it of IBK[k]||[])if(!s.has(it.r)){s.add(it.r);o.push(it)}
    if(!name||o.length<3)return o;const tk=String(name).toLowerCase().match(/[a-z]{4,}/g)||[],w=tk.filter(x=>!GEN.has(x));if(!w.length)return o;
    const hit=o.filter(it=>{const t=(it.w+' '+(it.e||'')+' '+(it.loc||'')).toLowerCase();return w.some(x=>t.includes(x.slice(0,6)))});return hit.length?hit:o};
  // ASC's own view of what is critical: its longest path if P6 marked one, otherwise its lowest float. It is ASC's statement, not the yardstick.
  let minTF=null,hasDP=false,nDP=0,nNeg=0,nSite=0,nLoc=0,added=0,fin=0,reopen=0,pushed=0;
  for(const a of cur.acts){a.site=siteOf(a);if(a.site){nSite++;if(a.k.length)nLoc++}if(a.s==='C')continue;if(a.dp){hasDP=true;nDP++}if(a.tf!=null){if(minTF==null||a.tf<minTF)minTF=a.tf;if(a.tf<=0)nNeg++}}
  const edge=minTF==null?null:minTF+(minTF<0?5:0);
  const tierOf=a=>!a||a.s==='C'?0:a.dp||(!hasDP&&edge!=null&&a.tf!=null&&a.tf<=edge&&a.tf<=0)?1:a.cr||(a.tf!=null&&a.tf<=0)?2:a.tf!=null&&a.tf<=10?3:0;
  if(!hasDP)for(const a of cur.acts)if(tierOf(a)===1)nDP++;
  for(const a of cur.acts){const pa=prev?prev.by[a.i]||null:null,rs=[],T=tierOf(a),tb=T===1?8:T===2?4:0;a.it=a.site&&a.k.length?itemsOf(a.k,a.n):null;if(prev&&!pa&&!X)added++;
    const newFin=a.s==='C'&&(pa?pa.s!=='C':!prev&&!!a.af&&a.af>wkAgo&&a.af<=ddc);if(pa&&pa.s!=='C'&&a.s==='C')fin++;
    // a finish reported since the last issue is a claim to confirm
    if(newFin&&a.site){const lp=pa?pa.dp:a.dp,wasCr=lp||(pa&&pa.cr);
      rs.push({c:'claim',k:'fin',w:30+(lp?14:wasCr?8:0)+(pa&&pa.pc<50?10:0),t:pa?`ASC reports it finished on ${fD(a.af)} (it was ${pa.pc}% on ${fD(ddp)}). Confirm it is complete on site and ask for the inspection reference.`:`ASC reports it finished on ${fD(a.af)}, in the week before the data date. Confirm it is complete on site.`})}
    // what ASC itself calls critical
    if(T&&T<3&&(a.s==='A'||!a.fs||a.fs<=look)){const nc=!!(prev&&pa&&pa.s!=='C'&&!pa.cr&&!pa.dp),depth=minTF!=null&&minTF<0&&a.tf!=null&&a.tf<0?Math.round(14*Math.min(1,a.tf/minTF)):0;
      rs.push({c:'crit',k:'crit',w:(T===1?44:24+depth)+(nc?14:0)+(a.s==='A'?4:0),nx:a.site?1:0,
        t:`${nc?'Newly critical in ASC’s update'+(pa.tf!=null?` (its float was ${pa.tf} d)`:'')+'. ':''}ASC’s update ${T===1?(a.dp?'puts this on its longest path':'gives this its lowest float'):'shows this as critical'}${a.tf!=null?`, float ${a.tf} d`:''}. ${a.s==='A'?`ASC has it in progress at ${a.pc}%`:'ASC starts it '+fD(a.fs)}, finish ${fD(a.ff)}.`})}
    // missed or moved since ASC's last issue
    if(a.s!=='C'){let told=false;const near=a.s==='A'||(!!a.fs&&a.fs<=look);
      if(pa&&pa.s==='C'){told=true;reopen++;rs.push({c:'missed',k:'reopen',w:82+tb,t:`Reopened: ASC’s last issue reported it finished on ${fD(pa.af)}. Now it is back to ${a.pc}%${a.ff?', forecast finish '+fD(a.ff):''}. Ask what was actually done.`})}
      else if(pa&&pa.ff&&pa.ff<=ddc){told=true;rs.push({c:'missed',k:'misfin',w:42+tb,t:`ASC’s last issue said it would finish ${fD(pa.ff)}. Still open at ${a.pc}%${a.ff?', now forecast '+fD(a.ff):''}.`})}
      else if(pa&&pa.s==='N'&&a.s==='N'&&pa.fs&&pa.fs<=ddc){told=true;rs.push({c:'missed',k:'misstart',w:34+tb,t:`ASC’s last issue said it would start ${fD(pa.fs)}. Not started${a.fs?', now forecast '+fD(a.fs):''}.`})}
      if(a.ff&&a.ff<=nwI)rs.push({c:'missed',k:'due',w:(a.ff<ddc?52:44)+tb,t:a.ff<ddc?`ASC’s forecast finish ${fD(a.ff)} is before its own data date and it is still open (${a.pc}%).`:`ASC says it finishes by ${fD(nwI)} (forecast ${fD(a.ff)}). It reports ${a.pc}% now.`});
      else if(!told&&pa&&pa.ff&&a.ff){const mv=dd(a.ff,pa.ff);if(mv>=7){pushed++;if(near)rs.push({c:'missed',k:'pushed',w:30+Math.min(30,mv/7*5)+tb,t:`ASC pushed the finish ${mv} days: ${fD(pa.ff)} in its last issue, now ${fD(a.ff)}.`})}}}
    // unusual progress or sequencing in ASC's file
    if(pa){const gain=a.pc-pa.pc,lin=d=>{if(!pa.fs||!pa.ff)return null;const t0=ds(pa.fs),t1=ds(pa.ff),x=ds(d);return x<=t0?0:x>=t1?100:100*(x-t0)/(t1-t0)},e1=lin(ddp),e2=lin(ddc),exp=e1==null||e2==null?0:Math.max(0,e2-e1);
      if(a.site&&!newFin&&gain>=25&&gain-exp>=20)rs.push({c:'odd',k:'jump',w:40+Math.min(25,(gain-exp)/4),t:`ASC’s % jumped ${gain} points in one issue (${pa.pc}% to ${a.pc}%) when its last issue planned about ${Math.round(exp)} points. Recount on site.`});
      else if(a.site&&gain<=-1&&pa.s!=='C')rs.push({c:'odd',k:'down',w:36,t:`ASC’s % went down: ${pa.pc}% to ${a.pc}%. Ask why.`});
      else if(gain===0&&a.s==='A'&&pa.s==='A'&&T&&T<3&&gapD>=5)rs.push({c:'odd',k:'stall',w:T===1?46:36,t:`No progress in ASC’s file since its last issue: still ${a.pc}% after ${gapD} days, on work ASC calls critical. Check if it has stopped.`})}
    if((a.as&&a.as>ddc)||(a.af&&a.af>ddc))rs.push({c:'odd',k:'future',w:46,t:`ASC’s actual ${a.af&&a.af>ddc?'finish '+fD(a.af):'start '+fD(a.as)} is after its own data date ${fD(ddc)}.`});
    if(a.site&&a.s!=='N'&&a.pr.length&&(a.s==='A'||newFin||(a.af&&a.af>=recent))){const bad=a.pr.map(x=>cur.by[x]).filter(p=>p&&p.s!=='C'&&(p.s==='N'||a.pc-p.pc>=40)).sort((x,y)=>x.pc-y.pc);
      if(bad.length){const p0=bad[0],was=`its predecessor ${p0.i} (${String(p0.n).slice(0,60)}) is ${p0.s==='N'?'not started':'only at '+p0.pc+'%'}${bad.length>1?`, and ${bad.length-1} more`:''}`;
        rs.push(a.s==='A'?{c:'odd',k:'seq',w:p0.s==='N'?38:28,t:`ASC has it in progress at ${a.pc}% while ${was}. One of the two is wrong.`}:{c:'odd',k:'seq',w:p0.s==='N'?46:38,t:`ASC reports it finished on ${fD(a.af)} while ${was}. One of the two is wrong.`})}}
    if(a.su)rs.push({c:'odd',k:'susp',w:40+tb,t:`Suspended in ASC’s file since ${fD(a.su)} and not resumed.`});
    if(!rs.length)continue;
    stops.push({key:'A:'+a.i,id:a.i,act:a,pa,items:a.it||[],keys:a.k,rs,site:a.site,tier:T})}
  let gone=0;if(prev&&!X)for(const pa of prev.acts){if(cur.by[pa.i])continue;gone++;if(pa.s==='C')continue;const gs=siteOf(pa);
    stops.push({key:'G:'+pa.i,id:pa.i,act:null,pa,items:gs&&pa.k.length?itemsOf(pa.k,pa.n):[],keys:pa.k,site:gs,tier:0,rs:[{c:'gone',k:'gone',w:pa.dp?66:pa.cr?58:pa.s==='A'?40:26,t:`In ASC’s last issue (${pa.pc}%, finish ${fD(pa.ff)}) but not in this one.`}]})}
  for(const s of stops){s.rs.sort((a,b)=>b.w-a.w);s.score=score(s.rs);s.pr=prOf(s.score);s.top=CATS[s.rs[0].c];s.crit=s.rs.some(r=>r.nx);
    if(s.site){const P=placeOf(s);s.b=P[0];s.lv=P[1];s.pl=P[0]+'|'+P[1];s.plab=P[0]==='Not matched'?P[1]:P[0]+' · '+lvLab(P[1])}else{s.b='Off site';s.lv='';s.pl='';s.plab='Off site'}}
  stops.sort((a,b)=>b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0));
  const PT=pathFile(cur,prev,{ddc,ddp,gapD,nwI,tierOf,hasDP});
  PL.rows=rollup(cur,prev,stops,{wk,ddc,ddp,nwI});
  PL.paths=pathView(cur,prev,PT,stops,{ddc,ddp,nwI,hasDP});
  const m=cur.meta||{},rw=PL.rows,cf=k=>rw.filter(r=>r.conf===k).length;
  PL.sum={cross:X,linkN:X?cur.lk.n:0,tree:!!(cur.meta&&cur.meta.tree),n:cur.acts.length,site:nSite,loc:nLoc,hasDP,nDP,neg:nNeg,minTF,added,gone,fin,reopen,pushed,dd:ddc,pdd:ddp,nw:nwI,prevN:prev?prev.acts.length:0,proj:m.proj,prevProj:prev?prev.meta.proj:'',
    projects:m.projects||1,end:m.fin||'',late:m.fin&&m.pfin?dd(m.fin,m.pfin):null,items:ALL().length,linked:PL.linked||0,todo:cf('todo'),ok:cf('ok'),no:cf('no'),behind:rw.filter(r=>r.rs.some(x=>x.c==='base')).length,bcrit:rw.filter(r=>r.bcrit).length};
  return stops}

/* ---- step 2: put ASC's claims against the walk items. The walk items come from the approved baseline, so they are the yardstick. ---- */
function rollup(cur,prev,stops,x){const{wk,ddc,ddp,nwI}=x,ag=new Map(),get=it=>{let g=ag.get(it.r);if(!g)ag.set(it.r,g={n:0,w:0,sw:0,pw:0,psw:0,nA:0,nC:0,fin:null,pfin:null,lp:0,pal:0,pls:[],acts:[],finds:[]});return g};
  // each ASC activity is weighed by its planned length, so a one-day task does not count like a two-month one
  for(const a of cur.acts){const its=a.it;if(!its||!its.length)continue;const wt=Math.max(1,a.ps&&a.pf?(dd(a.pf,a.ps)||0)+1:1),pa=prev?prev.by[a.i]:null;
    for(const it of its){const g=get(it);g.n++;g.w+=wt;g.sw+=wt*a.pc;if(pa){g.pw+=wt;g.psw+=wt*pa.pc;if(pa.s!=='C'&&pa.ff&&(!g.pfin||pa.ff>g.pfin))g.pfin=pa.ff}
      if(a.s==='A')g.nA++;else if(a.s==='C')g.nC++;if(a.s!=='C'&&a.ff&&(!g.fin||a.ff>g.fin))g.fin=a.ff;if(a.dp&&a.s!=='C')g.lp++;if(a.pal&&a.pal.red){g.pal++;g.pls.push(a)}g.acts.push(a)}}
  for(const s of stops)if(s.site&&s.items.length)for(const it of s.items)get(it).finds.push(s);
  PL.linked=ag.size;PL.rowAll=new Map();const rows=[],N=n=>`${n} ASC activit${n>1?'ies':'y'}`,ref=ddp?fD(ddp):'the week before the data date';
  const TXT={fin:n=>`${N(n)} here reported finished since ${ref}. Confirm on site and ask for the inspection reference.`,
    reopen:(n,e)=>`${N(n)} here ${n>1?'were':'was'} reported finished in ASC’s last issue and ${n>1?'are':'is'} open again (${e.id}${n>1?` and ${n-1} more`:''}). Ask what was actually done.`,
    misfin:n=>`${N(n)} here did not finish when ASC’s last issue said ${n>1?'they':'it'} would.`,misstart:n=>`${N(n)} here did not start when ASC’s last issue said ${n>1?'they':'it'} would.`,
    due:n=>`ASC says ${n} activit${n>1?'ies':'y'} here finish${n>1?'':'es'} by ${fD(nwI)}. Check ${n>1?'they are':'it is'} really that close.`,pushed:n=>`ASC pushed ${n} activit${n>1?'ies':'y'} here back 7 days or more since its last issue.`,
    jump:n=>`${N(n)} here jumped 25 points or more in one issue. Recount on site.`,down:n=>`${N(n)} here went backwards in % since the last issue. Ask why.`,
    stall:n=>`${N(n)} here that ASC calls critical show${n>1?'':'s'} no progress since its last issue. Check if work has stopped.`,future:n=>`${N(n)} here ${n>1?'have':'has'} an actual date after ASC’s own data date.`,
    seq:n=>`${N(n)} here reported in progress or finished while the activity before ${n>1?'them':'it'} is still open. One of the two is wrong.`,susp:n=>`${N(n)} here suspended and not resumed.`,
    crit:(n,e,g)=>`ASC’s own update shows ${n} activit${n>1?'ies':'y'} here as critical${g.lp?`, ${g.lp} on its longest path`:''}.`,gone:n=>`${N(n)} of ASC’s last issue ${n>1?'are':'is'} no longer in its programme.`};
  for(const it of ALL()){const g=ag.get(it.r)||null,k=CALC.get(it.r)||{},L=latest(it,wk),h=hist(it),rs=[];
    const Lw=L?((WALKS[L.w]&&WALKS[L.w].date)||L.w):null,since=!!(L&&!L.rec&&Lw>=ddc),cl=g&&g.w?g.sw/g.w:null,pcl=g&&g.pw?g.psw/g.pw:null,started=g?g.nA+g.nC:0,open=!!k.st&&k.st!=='Done',late=k.late||0,bf=it.bf?fD(it.bf):'';
    // open from the last walk: notes on late items and next-trade promises not checked since
    let fw=null;for(const w of Object.keys(h).sort()){const e=h[w];if(!e)continue;if(e.nx||(e.c&&(k.esc==='ESCALATE'||k.st==='Behind')))fw=w}
    if(fw&&!Object.keys(h).some(w=>w>fw&&h[w]&&(h[w].p!=null||h[w].c))){const e=h[fw];
      if(e.nx){const due=e.nx.d&&e.nx.d<=nwI;rs.push({c:'open',w:due?66:50,t:`Promised on ${fD(fw)}: ${e.nx.t||'next trade'} can start ${e.nx.d?'by '+fD(e.nx.d):'soon'}${e.nx.o?' (owner '+e.nx.o+')':''}${e.nx.c?'. Constraint: '+e.nx.c:''}. Check it happened.`})}
      if(e.c)rs.push({c:'open',w:48,t:`Finding on ${fD(fw)}: "${String(e.c).slice(0,140)}"${e.aid?` (activity ${e.aid}${cur.by[e.aid]?'':', no longer in ASC’s programme'})`:''}. Check the agreed action.`})}
    // ASC's claim against what the team saw
    if(g&&cl!=null&&started){
      if(L&&!L.rec){const d=cl-L.p;
        if(d>=20)rs.push({c:'claim',w:70+Math.min(20,d/3)+(cl>=99.5?6:0),t:`ASC claims ${R(cl)}% here (data date ${fD(ddc)}). The team recorded ${R(L.p)}% on ${fD(Lw)}${since?', after ASC’s update. The claim is not confirmed.':'. Walk it to confirm.'}`});
        else if(d<=-20)rs.push({c:'claim',w:22,t:`ASC reports only ${R(cl)}% but the team recorded ${R(L.p)}% on ${fD(Lw)}. ASC’s programme may not be updated here.`});
        else{const hi=g.acts.filter(a=>a.s!=='N'&&a.pc-L.p>=40).sort((a,b)=>b.pc-a.pc);if(hi.length)rs.push({c:'claim',w:44+Math.min(10,hi.length),t:`${N(hi.length)} here ${hi.length>1?'are':'is'} reported far above what the team saw (${R(L.p)}% on ${fD(Lw)}): ${hi[0].i} at ${hi[0].pc}%${hi.length>1?` and ${hi.length-1} more`:''}.`})}}
      else if(L&&L.rec&&cl-L.p>=40)rs.push({c:'claim',w:38,t:`ASC claims ${R(cl)}% here. The record of ${fD(Lw)} showed ${R(L.p)}% and the team has not walked it since. Walk it to confirm.`});
      else if(!L&&cl>=40)rs.push({c:'claim',w:36,t:`ASC claims ${R(cl)}% here and the team has never walked it. Walk it to confirm.`})}
    // against the approved baseline: it does not move, whatever ASC's file says
    if(g||k.esc==='ESCALATE'){
      if(open&&it.cp&&late>0)rs.push({c:'base',w:80+Math.min(12,late/14),t:`On the critical path of the approved baseline and ${late} days past its baseline finish${bf?' ('+bf+')':''}.`});
      else if(open&&late>7)rs.push({c:'base',w:40+Math.min(14,late/14),t:`${late} days past its baseline finish${bf?' ('+bf+')':''}.`})}
    if(g&&cl!=null&&k.p!=null&&k.p-cl>=15)rs.push({c:'base',w:32+Math.min(16,(k.p-cl)/4)+(it.cp?10:0),t:`The baseline says ${R(k.p)}% by this walk. ASC itself reports ${R(cl)}%: ${R(k.p-cl)} points behind the baseline.`});
    if(g&&g.fin&&it.bf){const d=dd(g.fin,it.bf);if(d>=7)rs.push({c:'base',w:30+Math.min(16,d/14)+(it.cp?10:0),t:`ASC now forecasts the work here to finish ${fD(g.fin)}: ${d} days after the baseline finish ${bf}.`})}
    // what ASC's own file shows for its activities here
    if(g){const by={};for(const s of g.finds)for(const r of s.rs){const o=by[r.k]||(by[r.k]={n:0,w:0,e:s,c:r.c});o.n++;if(r.w>o.w){o.w=r.w;o.e=s}}
      for(const kd in by){const o=by[kd];if(TXT[kd])rs.push({c:o.c,roll:1,w:Math.min(o.w,CAPK[kd]||40)+(kd==='crit'&&g.lp?10:0)+Math.min(4,o.n-1),t:TXT[kd](o.n,o.e,g)})}}
    // ASC's longest path runs through here and a step on it has an alert
    if(g&&g.pal){const a0=g.pls[0],lb=a0.pal.al.filter(z=>z.lv===2).slice(0,2).map(z=>z.s).join(', ');rs.push({c:'crit',roll:1,k:'path',w:62+Math.min(6,g.pal-1),t:`ASC’s longest path runs through here and ${g.pal} step${g.pal>1?'s have':' has'} an alert (${a0.i}: ${lb}). Check what is really done.`})}
    const conf=cl==null||!started?'':since?(cl-L.p>=20?'no':'ok'):'todo';if(conf==='ok')for(const x of rs)if(x.roll&&x.c!=='gone')x.w=Math.round(x.w*.4);
    rs.sort((a,b)=>b.w-a.w);const sc=rank(rs),b=itemB(it);
    // every walk item keeps its three numbers, so the paths can show items that have nothing flagged
    const row={key:'R:'+it.r,it,g,k,L,Lw,since,cl,pcl,rs,score:sc,pr:prOf(sc),top:rs[0]?CATS[rs[0].c]:'',bcrit:!!(it.cp&&open&&late>0),conf,
      b,lv:it.l,pl:b+'|'+it.l,plab:b+' · '+lvLab(it.l),keys:D4.keysOf(it),nx:!!(g&&g.finds.some(s=>s.crit))||!!it.cp,lp:g?g.lp:0,pal:g?g.pal:0};
    PL.rowAll.set(it.r,row);if(rs.length)rows.push(row)}
  return rows.sort((a,b)=>b.score-a.score)}

/* ---- view: one stop is one place. In it, the walk items of the baseline register, each with the baseline, ASC's claim and the walk side by side. ---- */
const bOrd=b=>{const i=BUILD.indexOf(b);return i<0?90:i},lOrd=l=>{const i=LORD.indexOf(l);return i<0?90:i};
function hitRow(r){const o=PL.o;if(o.cat!=='all'&&!r.rs.some(x=>x.c===o.cat))return false;
  if(o.q){const q=o.q.toLowerCase(),it=r.it;if(!((it.w||'')+' '+(it.e||'')+' '+(it.loc||'')+' '+r.plab+' '+(r.g?r.g.finds.map(s=>s.id).join(' '):'')).toLowerCase().includes(q))return false}return true}
function hit(s){const o=PL.o;if(o.cat!=='all'&&!s.rs.some(r=>r.c===o.cat))return false;
  if(o.q){const q=o.q.toLowerCase(),a=s.act||s.pa||{};if(!(s.id+' '+(a.n||'')+' '+s.plab+' '+(a.w||[]).join(' ')).toLowerCase().includes(q))return false}return true}
const byRank=(a,b)=>a.pr-b.pr||(b.bcrit?1:0)-(a.bcrit?1:0)||b.score-a.score;
function group(rows,loose){const m=new Map(),get=(id,b,l,label)=>{let g=m.get(id);if(!g)m.set(id,g={id,b,l,label,rows:[],loose:[]});return g};
  for(const r of rows)get(r.pl,r.b,r.lv,r.plab).rows.push(r);for(const s of loose)get(s.pl,s.b,s.lv,s.plab).loose.push(s);
  const out=[...m.values()];for(const g of out){const t=g.rows[0],tl=g.loose[0];g.pr=Math.min(t?t.pr:3,tl?tl.pr:3);g.bcrit=g.rows.some(r=>r.bcrit);g.lp=g.rows.some(r=>r.lp);g.pal=g.rows.reduce((n,r)=>n+(r.pal||0),0);
    g.score=Math.round(g.rows.slice(0,6).reduce((x,r,i)=>x+r.score/Math.pow(2,i),0)+(tl?tl.score*(g.rows.length?.25:.6):0))}
  return out.sort(byRank)}
// the quick walk: the worst place in every building first, then the next worst, never more than a third from one building
function pickQuick(places){const out=[],per={},cap=Math.max(2,Math.ceil(QUICK/3));
  for(const g of places)if(!per[g.b]&&g.b!=='Not matched'){per[g.b]=1;out.push(g)}
  // the two worst places where a step of ASC's longest path has an alert are always on the quick walk
  let lpN=0;for(const g of places){if(lpN>=2)break;if(g.pal){lpN++;if(!out.includes(g)){per[g.b]=(per[g.b]||0)+1;out.push(g)}}}
  for(const g of places){if(out.length>=QUICK)break;if(out.includes(g)||(per[g.b]||0)>=cap)continue;per[g.b]=(per[g.b]||0)+1;out.push(g)}
  for(const g of places){if(out.length>=QUICK)break;if(!out.includes(g))out.push(g)}
  return out.slice(0,QUICK).sort(byRank)}
function view(){const o=PL.o,inB=x=>o.b==='All'||x.b===o.b,rows=PL.rows.filter(r=>inB(r)&&hitRow(r)),fs=PL.stops.filter(hit),loose=fs.filter(s=>s.site&&!s.items.length&&inB(s)),off=o.b==='All'||o.b==='Off site'?fs.filter(s=>!s.site):[];
  const all=o.b==='Off site'?[]:group(rows,loose),quick=o.mode!=='deep';let places=quick?pickQuick(all):all;
  if(o.sort==='route')places=places.slice().sort((a,b)=>bOrd(a.b)-bOrd(b.b)||lOrd(a.l)-lOrd(b.l)||b.score-a.score);
  return{places,off,quick,nAll:all.length,nRows:rows.length,nLoose:loose.length}}
const shownIn=(g,quick)=>PL.open[g.id]?g.rows:g.rows.slice(0,quick?QF:8);
// what the 4D model draws: the walk plan and the two paths, each as stages in order with the areas of the model they touch
function publish(v){v=v||(PL.sum?view():{places:[]});const cm=(PL.list||[]).find(x=>x.id===PL.cur),iss=cm?`ASC’s update, data date ${fD(cm.dd)}`:'',P=PL.sum?PL.paths:null,pl=(n,w)=>`${n} ${w}${n===1?'':'s'}`,cut=s=>{s=String(s||'');return s.length>230?s.slice(0,227)+'…':s};
  const mk=(name,sub,hint)=>({name,sub,hint,stages:[],segs:[],byKey:{},n:0,red:0,end:null,sig:''}),
    add=(R,keys,pr,o)=>{for(const k of keys){const x=R.byKey[k]||(R.byKey[k]={pr:3,stops:[],st:[]});x.pr=Math.min(x.pr,pr);if(x.stops.length<8)x.stops.push(o);if(!x.st.includes(o.s))x.st.push(o.s)}},
    seal=(R,p)=>{R.sig=p+'|'+PL.cur+'|'+PL.prev+'|'+R.stages.map(s=>s.id+':'+s.nodes.length+':'+s.red+':'+s.amb).join(',');return R},
    worst=ss=>{const b=ss.find(s=>s.red);return b?{s:b,z:b.al.find(z=>z.lv===2&&z.t)||b.al.find(z=>z.lv===2)}:null};
  // on the model the walk runs in walking order: building by building, bottom to top
  const W=mk('Walk plan',`${pl(v.places.length,'stop')}${iss?' · '+iss:''}`,'The stops in walking order: building by building, bottom to top. Press a number to fly to it.');
  v.places.slice().sort((a,b)=>bOrd(a.b)-bOrd(b.b)||lOrd(a.l)-lOrd(b.l)||b.score-a.score).forEach((g,i)=>{const ks=new Set(),t=g.rows[0],l=g.loose[0];let red=0,amb=0;
    for(const r of g.rows){for(const k of r.keys)ks.add(k);if(r.pr===1)red++;else if(r.pr===2)amb++;add(W,r.keys,r.pr,{key:r.key,id:String(r.it.w||'').slice(0,44),pr:r.pr,top:r.top,s:i})}
    for(const s of g.loose){for(const k of s.keys)ks.add(k);add(W,s.keys,s.pr,{key:s.key,id:s.id,pr:s.pr,top:s.top,s:i})}
    W.stages.push({id:g.id,label:g.label,sub:'Priority '+g.pr,tag:'Priority '+g.pr,badge:red?`${red} priority 1 walk item${red>1?'s':''}`:amb?`${amb} priority 2 walk item${amb>1?'s':''}`:'',line:g.rows.length?pl(g.rows.length,'walk item')+' to check':`${g.loose.length} ASC activit${g.loose.length===1?'y':'ies'} with no walk item`,dates:'',red,amb,
      alert:cut(t&&t.rs[0]?`${t.it.w}: ${t.rs[0].t}`:l?l.rs[0].t:''),nodes:[{keys:[...ks],lv:g.pr===1?2:g.pr===2?1:0}],ref:t?t.it.r:''})});
  W.segs=[W.stages.map((_,i)=>i)];W.n=W.stages.length;W.red=W.stages.filter(s=>s.nodes[0].lv===2).length;const R={W:seal(W,'W')};
  if(P){const L=mk(P.lp.name,`${pl(P.lp.n,'open step')} · data date ${fD(PL.sum.dd)}`,'ASC’s own chain to its finish date, in ASC’s order. Press a number to fly to that stage.');
    P.lp.stages.forEach((g,i)=>{const nodes=[];let ref='';for(const s of g.steps){if(!ref&&s.its[0])ref=s.its[0].r;if(s.a.k&&s.a.k.length){const pr=s.red?1:s.amb?2:3;nodes.push({keys:s.a.k,lv:s.red?2:s.amb?1:0});add(L,s.a.k,pr,{key:s.key,id:s.a.i,pr,top:P.lp.name,s:i})}}
      const b=worst(g.steps);L.stages.push({id:g.id,label:g.label,sub:g.sub,line:pl(g.n,'step')+(g.nA?` · ${g.nA} in progress`:''),dates:(g.from?fD(g.from):'')+(g.to?' to '+fD(g.to):''),red:g.red,amb:g.amb,alert:cut(b?`${b.s.a.i}: ${b.z.t||b.z.s}`:''),nodes,ref})});
    L.segs=[L.stages.map((_,i)=>i)];L.n=P.lp.n;L.red=P.lp.red;if(P.lp.end)L.end={t:`ASC’s finish ${fD(P.lp.end)}`,s:P.lp.late>0?`${P.lp.late} days late`:'',lv:P.lp.late>0?2:0};R.L=seal(L,'L');
    const C=mk('Baseline critical path',`${pl(P.bc.open,'open walk item')} · approved baseline`,'The yardstick. Each building runs in baseline date order. Press a number to fly to that stage.');let ci=0;
    for(const ln of P.bc.lanes){const seg=[];for(const g of ln.stages){if(!g.steps.length)continue;const nodes=[];
        for(const s of g.steps){const pr=s.red?1:s.amb?2:3;if(s.r.keys.length){nodes.push({keys:s.r.keys,lv:s.red?2:s.amb?1:0});add(C,s.r.keys,pr,{key:s.key,id:String(s.it.w||'').slice(0,44),pr,top:'Baseline critical path',s:ci})}}
        const b=worst(g.steps);C.stages.push({id:g.id,lane:ln.b,label:`${ln.b} · ${g.label}`,sub:g.sub,line:`${pl(g.n,'walk item')} · ${g.done} done`,dates:(g.from?fD(g.from):'')+(g.to?' to '+fD(g.to):''),red:g.red,amb:g.amb,
          alert:cut(b?`${b.s.it.w} (${b.s.r.plab}): ${b.z.t||b.z.s}`:''),nodes,ref:g.steps[0].it.r});seg.push(ci++)}
      if(seg.length)C.segs.push(seg)}
    C.n=P.bc.open;C.red=P.bc.red;R.C=seal(C,'C')}
  window.PLAN={byKey:W.byKey,n:v.places.length,issue:iss,R};try{D4.draw()}catch(e){}}
// the 4D view asks the Plan tab to open one stop or one stage of a path
function openStage(p,id){if(p==='W'){if(PL.o.mode==='paths')PL.o.mode='quick';show('plan');setTimeout(()=>{const el=[...document.querySelectorAll('#v-plan .plc')].find(x=>x.dataset.plp===id);if(el){el.scrollIntoView({block:'start'});el.classList.add('flash');setTimeout(()=>el.classList.remove('flash'),1700)}},60);return}
  PL.o.mode='paths';PL.pst[id]=true;show('plan');setTimeout(()=>{const el=[...document.querySelectorAll('#v-plan .stg')].find(x=>x.dataset.pts===id);if(el)el.scrollIntoView({block:'start'})},60)}
const locTxt=s=>s.items.length?s.items.slice(0,2).map(i=>`${i.b} · ${i.l} · ${i.w}`).join('; ')+(s.items.length>2?` (+${s.items.length-2} more)`:''):s.keys.length?s.keys.slice(0,2).map(keyLabel).join('; ')+(s.keys.length>2?` (+${s.keys.length-2})`:''):s.site?'Site work with no walk item':'Off site: raise at the meeting';
const PIN='<svg class="ic" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const CONF={todo:['To confirm','todo'],ok:['Confirmed on the walk','ok'],no:['Not confirmed','no']};
// the three numbers that decide everything: what the approved baseline says, what ASC claims, what the team saw
function three(r){const k=r.k,it=r.it,g=r.g,L=r.L;
  return`<div class="pl3"><span class="b3"><i>Approved baseline</i><b>${k.p==null?'Not due':R(k.p)+'%'}</b><em>${it.bf?'finish '+fD(it.bf):'by this walk'}${k.late?` · ${k.late} d late`:''}</em></span>
  <span class="a3"><i>ASC claims</i><b>${r.cl==null?'Nothing':R(r.cl)+'%'}</b><em>${g?`${g.n} activit${g.n>1?'ies':'y'}${g.fin?' · finish '+fD(g.fin):' · all reported finished'}`:'no activity in ASC’s file'}</em></span>
  <span class="w3"><i>Walk</i><b>${L?R(L.p)+'%':'Not walked'}</b><em>${L?fD(r.Lw)+(L.rec?' record':''):'no entry yet'}</em></span></div>`}
// one ASC activity: used under a walk item, for site activities with no walk item, and for the off-site list
function fcard(s){const a=s.act||s.pa||{};
  return`<li class="plf"><div class="plfh"><span class="pp p${s.pr}">P${s.pr}</span>${s.id?`<b class="aid">${esc(s.id)}</b>`:''}<span class="an">${esc(a.n||'')}</span>${s.tier===1?'<span class="crt c2">ASC longest path</span>':''}</div>
  ${s.site?'':`<p class="src plw">${esc((a.w||[]).slice(0,3).join(' > '))}</p>`}
  <ul class="plr">${s.rs.map(r=>`<li><span class="tg t-${r.c}">${CATS[r.c]}</span>${esc(r.t)}</li>`).join('')}</ul>
  <div class="tools"><button class="btn" type="button" data-plc="${esc(s.key)}">ASC earlier and now</button>${s.keys[0]?`<button class="btn" type="button" data-pl4="${esc(s.key)}">See in 4D</button>`:''}</div></li>`}
function icard(r){const it=r.it,cf=CONF[r.conf],n=r.g?r.g.finds.length:0,open=PL.acts[r.key];
  return`<li class="plf it"><div class="plfh"><span class="pp p${r.pr}">P${r.pr}</span><span class="an">${esc(it.w)}</span>${it.e||it.loc?`<span class="src">${esc([it.e,it.loc].filter(Boolean).join(' · '))}</span>`:''}${r.bcrit?'<span class="crt">Baseline critical path</span>':''}${r.lp?'<span class="crt c2">ASC longest path</span>':''}${cf?`<span class="cf ${cf[1]}">${cf[0]}</span>`:''}</div>
  ${three(r)}
  <ul class="plr">${r.rs.slice(0,4).map(x=>`<li><span class="tg t-${x.c}">${CATS[x.c]}</span>${esc(x.t)}</li>`).join('')}${r.rs.length>4?`<li class="src">And ${r.rs.length-4} more in Compare.</li>`:''}</ul>
  <div class="tools"><button class="btn pur" type="button" data-plw="${esc(it.r)}">Walk it</button><button class="btn" type="button" data-plc="${esc(r.key)}">Compare</button>${r.keys[0]?`<button class="btn" type="button" data-pl4="${esc(r.key)}">See in 4D</button>`:''}${n?`<button class="btn" type="button" data-pla="${esc(r.key)}">${open?'Hide':'Show'} ASC’s ${n} flagged activit${n>1?'ies':'y'}</button>`:''}</div>
  ${open&&n?`<ul class="plfs sub">${r.g.finds.slice(0,25).map(fcard).join('')}</ul>${n>25?`<p class="src">The 25 that matter most of ${n}. Compare shows the full list.</p>`:''}`:''}</li>`}
function pcard(g,i,quick){const list=shownIn(g,quick),n=g.rows.length,m=g.loose.length,lo=PL.loose[g.id],lim=quick?QF:8;
  return`<article class="plc p${g.pr}" data-plp="${esc(g.id)}"><div class="plt"><span class="pp p${g.pr}">P${g.pr}</span><b class="aid">Stop ${i+1}</b><span class="an">${esc(g.label)}</span>${g.bcrit?'<span class="crt">Baseline critical path</span>':''}${g.lp?'<span class="crt c2">ASC longest path</span>':''}</div>
  <div class="ploc">${PIN}<span>${n?`${n} walk item${n>1?'s':''} to check`:'No walk item here'}${m?` · ${m} ASC activit${m>1?'ies':'y'} with no walk item`:''}</span></div>
  ${n?`<ul class="plfs">${list.map(icard).join('')}</ul>`:''}
  ${n>list.length?`<button class="btn" type="button" data-plo="${esc(g.id)}">Show all ${n} walk items here</button>`:PL.open[g.id]&&n>lim?`<button class="btn" type="button" data-plo="${esc(g.id)}">Show fewer</button>`:''}
  ${m?`<button class="btn" type="button" data-pll="${esc(g.id)}">${lo?'Hide':'Show'} ${m} ASC activit${m>1?'ies':'y'} with no walk item</button>${lo?`<ul class="plfs sub">${g.loose.slice(0,30).map(fcard).join('')}</ul>${m>30?`<p class="src">The 30 that matter most of ${m}. The Excel list has them all.</p>`:''}`:''}`:''}</article>`}
function offBox(v){if(!v.off.length)return'';const lim=v.quick?10:PL.offN,l=v.off.slice(0,lim);
  return`<div class="box ploff"><div class="hd"><h2>Off site: raise at the meeting (${v.off.length})</h2><span class="src">Engineering, procurement, approvals and milestones in ASC’s file. They cannot be walked, but they hold up the site. Worst first.</span></div>
  <ul class="plfs">${l.map(fcard).join('')}</ul>${v.off.length>l.length?(v.quick?`<p class="src">Showing the top ${l.length}. Switch to Deep walk for all ${v.off.length}.</p>`:`<button class="btn" type="button" id="ploffm">Show ${Math.min(50,v.off.length-l.length)} more</button>`):''}</div>`}
let busyT=0;
function busy(m){PL.busy=m;render()}
function busyP(m){PL.busy=m;const now=Date.now();if(now-busyT<200)return;busyT=now;const e=$('#v-plan .plbusy');if(e)e.textContent=m;else render()}
function render(){const v=$('#v-plan');if(!v)return;if(!PL.list&&!PL.busy){PL.busy='Loading…';loadList().then(refresh).catch(e=>{PL.busy='';PL.err=e.message;render()})}
  const L=PL.list||[],opt=sel=>L.map(x=>`<option value="${esc(x.id)}" ${x.id===sel?'selected':''}>${esc(fD(x.dd))} · ${esc(x.name)}</option>`).join('');
  const S=PL.sum,o=PL.o,V=S?view():null,num=x=>Number(x||0).toLocaleString('en-GB'),lone=PL.stops.filter(s=>!s.site||!s.items.length);
  const cnt=c=>PL.rows.filter(r=>r.rs.some(x=>x.c===c)).length+lone.filter(s=>s.rs.some(x=>x.c===c)).length;
  const bl=['All',...BUILD.filter(b=>b!=='Tower 2'),'Not matched','Off site'],bn=b=>b==='All'?PL.rows.length+lone.length:PL.rows.filter(r=>r.b===b).length+lone.filter(s=>s.b===b).length;
  const warn=[];if(S&&S.cross)warn.push(`ASC’s earlier update is in a different format, so ${num(S.linkN)} activities were paired by floor and name. Changes are shown for those only, and the disappeared check is off for this pair.`);if(S){if(!S.site)warn.push('No site activities were found in ASC’s file. Check it is the full programme, not only the engineering or procurement part.');
    else if(S.items&&S.linked/S.items<.4)warn.push(`Only ${num(S.linked)} of ${num(S.items)} walk items could be linked to activities in ASC’s file. ASC’s other site activities are listed under each place as "no walk item".`);
    if(S.prevN&&!S.cross&&Math.abs(S.n-S.prevN)/S.prevN>.2)warn.push(`ASC’s activity count changed from ${num(S.prevN)} to ${num(S.n)}. Make sure both files are complete exports of the same project.`);
    if(S.prevProj&&S.proj&&S.prevProj!==S.proj)warn.push(`Different project codes: ${S.prevProj} and ${S.proj}.`);
    if(S.projects>1)warn.push(`This XER holds ${S.projects} projects. The one with the most activities was used${S.proj?' ('+S.proj+')':''}.`)}
  v.innerHTML=`<div class="box plhead"><div class="hd"><h2>Walk planner</h2><span class="src">ASC’s weekly programme is a claim, not the record. Here it is checked against the approved baseline already in this app and against what the team sees on the walk. Nothing in ASC’s file is taken as right until the walk confirms it.</span></div>
   <div class="tools"><label class="btn pur" for="plfile"><svg class="ic" viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/></svg> Upload ASC’s update (P6 XER, Excel or zip)</label><input type="file" id="plfile" multiple hidden>
   ${L.length?`<label class="plsel">ASC update to check <select id="plcur">${opt(PL.cur)}</select></label><label class="plsel">ASC’s earlier update <select id="plprev"><option value="">None</option>${opt(PL.prev)}</select></label>${S?'<button class="btn" type="button" id="plre">Recheck</button>':''}`:''}</div>
   ${PL.busy?`<p class="src plbusy">${esc(PL.busy)}</p>`:''}${PL.err?`<p class="src" style="color:var(--red);font-weight:600">${esc(PL.err)}</p>`:''}${PL.note?`<p class="src">${esc(PL.note)}</p>`:''}
   ${S?`<p class="plyard"><b>Yardstick:</b> the approved baseline in this app (planned %, baseline finish, critical path) and the site walk. <b>Under test:</b> ASC’s update, data date ${fD(S.dd)}.</p>
   <div class="plsum"><span><b>${num(S.todo)}</b>ASC claims to confirm on the walk</span><span><b style="color:var(--grn)">${num(S.ok)}</b>confirmed on the walk</span><span><b style="color:var(--red)">${num(S.no)}</b>not confirmed</span>
    <span><b>${num(S.behind)}</b>walk items behind the baseline</span><span><b>${num(S.bcrit)}</b>late on the baseline critical path</span><span><b>${num(S.linked)} of ${num(S.items)}</b>walk items linked to ASC’s activities</span>
    ${S.prevN?`<span><b>${num(S.fin)}</b>finishes ASC reported since ${fD(S.pdd)}</span>${S.reopen?`<span><b style="color:var(--red)">${num(S.reopen)}</b>finishes ASC took back</span>`:''}<span><b>${num(S.pushed)}</b>activities ASC pushed 7 days or more</span>${S.gone?`<span><b>${num(S.gone)}</b>disappeared from ASC’s file</span>`:''}`:''}
    ${S.end?`<span><b>${fD(S.end)}</b>ASC’s own finish date${S.late>0?', '+S.late+' d after the baseline':''}</span>`:''}<span><b>${fD(S.nw)}</b>next walk</span></div>`:''}
   ${warn.map(w=>`<p class="plwarn">${esc(w)}</p>`).join('')}
   ${!L.length&&!PL.busy?`<p class="src">No update from ASC uploaded yet. Ask ASC for the native P6 file (XER) of each weekly update. A zip of XER files works too, and so does an Excel export with Activity ID, Activity Name, Start, Finish, % Complete and Total Float.</p>`:''}</div>
  ${S?`<div class="box plctl"><div class="seg4" role="group"><button type="button" data-plm="quick" aria-pressed="${o.mode==='quick'}">Quick walk (${V.quick?V.places.length:Math.min(QUICK,V.nAll)} stops)</button><button type="button" data-plm="deep" aria-pressed="${o.mode==='deep'}">Deep walk (${num(V.nAll)} stops)</button><button type="button" data-plm="floors" aria-pressed="${o.mode==='floors'}">Floors</button><button type="button" data-plm="paths" aria-pressed="${o.mode==='paths'}">Paths${PL.paths&&PL.paths.red?` (${PL.paths.red} red alert${PL.paths.red>1?'s':''})`:''}</button></div>
   ${o.mode==='floors'?floorsCtl():o.mode==='paths'?`<p class="src" style="margin:0">Two paths, kept apart. The <b>critical path of the approved baseline</b> is the yardstick. <b>${PL.paths?PL.paths.lp.name:'ASC’s longest path'}</b> is what ASC’s own update says drives its finish date. Each is drawn as a flow. Press a box to see its steps and the alerts on them.</p>
   <div class="tools"><button class="btn" type="button" id="pl4bc">Baseline critical path in 4D</button><button class="btn" type="button" id="pl4lp">ASC’s path in 4D</button><button class="btn" type="button" id="plxl">Excel list</button></div>`:`
   <p class="src" style="margin:0">${V.quick?`The ${V.places.length} stops that matter most: late against the approved baseline, ASC’s biggest unconfirmed claims and the alerts on ASC’s longest path, at least one in every building.`:`Every place with something to check: ${num(V.nRows)} walk items in ${num(V.nAll)} places.`} Each walk item shows the baseline, ASC’s claim and the walk side by side. Press <b>Walk it</b> and type what you see.</p>
   <div class="sc4">${bl.map(b=>`<button type="button" class="chip" data-plb="${esc(b)}" aria-pressed="${o.b===b}">${esc(b==='Basement'?'Basements':b)} (${num(bn(b))})</button>`).join('')}</div>
   <div class="sc4 zn4"><button type="button" class="chip" data-plk="all" aria-pressed="${o.cat==='all'}">All checks</button>${Object.keys(CATS).map(c=>`<button type="button" class="chip" data-plk="${c}" aria-pressed="${o.cat===c}"><span class="tg t-${c}" style="margin:0"></span>${CATS[c]} (${num(cnt(c))})</button>`).join('')}</div>
   <div class="tools"><div class="seg4" role="group"><button type="button" data-pls="pri" aria-pressed="${o.sort==='pri'}">By priority</button><button type="button" data-pls="route" aria-pressed="${o.sort==='route'}">By route</button></div>
   <input id="plq" type="search" placeholder="Search walk item, activity ID or location" value="${esc(o.q)}" style="flex:1 1 200px"><button class="btn" type="button" id="pl4all">Walk plan in 4D</button><button class="btn" type="button" id="plxl">Excel walk list</button></div>`}</div>
  ${o.mode==='floors'?floorsHTML():o.mode==='paths'?pathsHTML():`${alertStrip()}<div class="plist">${V.places.length?V.places.map((g,i)=>pcard(g,i,V.quick)).join(''):o.b==='Off site'?'':'<div class="empty">Nothing to check on site for this filter.</div>'}</div>${offBox(V)}`}`:''}`;
  publish(V)}
/* ---- Floors view: every activity in ASC's update, floor by floor, against the baseline planned % ---- */
const fnum=x=>Number(x||0).toLocaleString('en-GB');
const FLV=['ROOF',...Array.from({length:22},(_,i)=>'L'+String(22-i).padStart(2,'0')),'P05','P04','P03','P02','P01','GF','B1','B2','B3','VT','FAC','EXT'];
const FBL=['Tower 3','Tower 4','Podium','Basements','Site'];
const FSEC={STR:'Structure',STA:'Stairs',FIT:'Fit-out & MEP',FAC:'Façade',VT:'Lifts',LAND:'External works'};
function flKey(k){const p=k.split('/');let b,l,sec;
  if(p[0]==='SITE'){b='Site';l='EXT';sec='LAND'}else if(p[0]==='BR'){b='Podium';l='EXT';sec='STR'}
  else if(p[0]==='POD'){b='Podium';l=p[1]==='ALL'?'FAC':'EXT';sec=p[1]==='ALL'?'FAC':'LAND'}
  else{b=/^B\d$/.test(p[1])?'Basements':p[0]==='T3'||p[0]==='Z1'?'Tower 3':p[0]==='T4'||p[0]==='Z2'?'Tower 4':'Podium';l=p[1]==='VT'?'VT':p[1];sec=p[1]==='VT'?'VT':p[2]==='FAC'?'FAC':p[2]||'FIT'}
  const zn=/^B\d$/.test(p[1])||b==='Podium'?(BNM[p[0]]||''):'';return{b,l,sec,zn}}
function flName(l){return l==='ROOF'?'Roof':l==='VT'?'Lifts':l==='FAC'?'Façade':l==='EXT'?'External and landscape':/^L\d/.test(l)?'Level '+(+l.slice(1)):/^B\d$/.test(l)?'Basement '+l.slice(1):l}
function wgt(a){return a.ty==='M'?0:Math.max(1,(a.ps&&a.pf?dd(a.pf,a.ps):a.fs&&a.ff?dd(a.ff,a.fs):0)||1)}
function behind(a,dc){return a.s!=='C'&&(a.pp!=null?a.pp-a.pc>=10:!!(a.pf&&a.pf<=dc))}
function floorsOf(){const cur=PL.docs[PL.cur];if(!cur)return null;if(PL.flc&&PL.flc.cur===cur&&PL.flc.n===cur.acts.length)return PL.flc;const dc=cur.meta.dd,F=new Map(),none=[];
  for(const a of cur.acts){if(!a.k||!a.k.length){if(a.site!==false&&siteOf(a))none.push(a);continue}const done=new Set();
    for(const k of a.k){const f=flKey(k),id=f.b+'|'+f.l;if(done.has(id))continue;done.add(id);
      let g=F.get(id);if(!g){g={id,b:f.b,l:f.l,acts:[]};F.set(id,g)}g.acts.push({a,sec:f.sec,zn:f.zn})}}
  for(const g of F.values()){let w=0,wc=0,wp=0,np=0;g.n=g.acts.length;g.done=g.act=g.ns=g.beh=g.neg=0;let mf=null,mp=null;
    for(const{a}of g.acts){const x=wgt(a);w+=x;wc+=x*a.pc;if(a.pp!=null){wp+=x*a.pp;np+=x}if(a.s==='C')g.done++;else if(a.s==='A')g.act++;else g.ns++;if(behind(a,dc))g.beh++;if(a.s!=='C'&&a.tf!=null&&a.tf<0)g.neg++;
      if(a.ff&&(!mf||a.ff>mf))mf=a.ff;if(a.pf&&(!mp||a.pf>mp))mp=a.pf}
    g.pc=w?Math.round(wc/w):0;g.pp=np?Math.round(wp/np):null;g.ff=mf;g.pf=mp;g.late=mf&&mp?dd(mf,mp)||0:null}
  const fl=[...F.values()].sort((x,y)=>FBL.indexOf(x.b)-FBL.indexOf(y.b)||FLV.indexOf(x.l)-FLV.indexOf(y.l));
  return PL.flc={cur,n:cur.acts.length,fl,none,dc}}
function floorsCtl(){const R=floorsOf();if(!R)return'';const o=PL.o,fb=o.fb||'Tower 3',ff=o.ff||'all',cnt=b=>R.fl.filter(g=>g.b===b).reduce((s,g)=>s+g.n,0);
  return`<p class="src" style="margin:0">Every activity in ASC’s update, floor by floor. ASC’s % is its claim; the planned % is the approved baseline at the data date (${fD(R.dc)}). Press a floor to see all its activities.</p>
   <div class="sc4">${FBL.filter(b=>cnt(b)).map(b=>`<button type="button" class="chip" data-flb="${esc(b)}" aria-pressed="${fb===b}">${esc(b)} (${fnum(cnt(b))})</button>`).join('')}</div>
   <div class="tools"><div class="seg4" role="group"><button type="button" data-flf="all" aria-pressed="${ff==='all'}">All activities</button><button type="button" data-flf="beh" aria-pressed="${ff==='beh'}">Behind the baseline</button><button type="button" data-flf="neg" aria-pressed="${ff==='neg'}">Negative float</button><button type="button" data-flf="open" aria-pressed="${ff==='open'}">Not finished</button></div>
   <input id="flq" type="search" placeholder="Search activity, room or ID" value="${esc(o.fq||'')}" style="flex:1 1 200px"><button class="btn" type="button" id="flxl">Excel: all floors</button></div>`}
function flHit(a,dc){const o=PL.o,ff=o.ff||'all',q=(o.fq||'').trim().toLowerCase();
  if(ff==='beh'&&!behind(a,dc))return false;if(ff==='neg'&&!(a.s!=='C'&&a.tf!=null&&a.tf<0))return false;if(ff==='open'&&a.s==='C')return false;
  return!q||(a.n+' '+a.i+' '+(a.w||[]).slice(-3).join(' ')).toLowerCase().includes(q)}
function flRow(x,dc){const a=x.a,bh=behind(a,dc),neg=a.s!=='C'&&a.tf!=null&&a.tf<0,dt=(d,on)=>d?fD(d)+(on?' A':''):'';
  return`<tr class="${bh?'flbh':''}"><td class="fln"><b>${esc(a.n)}</b><span>${esc((a.w||[]).slice(-2).map(s=>s.replace(/\s*\(Grid[^)]*\)/i,'')).join(' › '))}${x.zn?' · '+esc(x.zn):''}${/^XL-/.test(a.i)?'':' · '+esc(a.i)}</span></td>
   <td class="${bh?'flr':''}">${a.pc}%</td><td>${a.pp!=null?a.pp+'%':'–'}</td><td>${dt(a.fs,!!a.as)}</td><td>${dt(a.ff,!!a.af)}</td><td>${a.pf?fD(a.pf):''}</td><td class="${neg?'flr':''}">${a.s==='C'||a.tf==null?'':a.tf}</td></tr>`}
function floorsHTML(){const R=floorsOf();if(!R)return'';const fb=PL.o.fb||'Tower 3',dc=R.dc,fo=PL.fo||{};const G=R.fl.filter(g=>g.b===fb);
  if(!G.length)return'<div class="empty">No activities on this building in ASC’s update.</div>';
  const filt=PL.o.ff&&PL.o.ff!=='all'||(PL.o.fq||'').trim();
  return`<div class="fllist">${G.map(g=>{const rows=g.acts.filter(x=>flHit(x.a,dc));if(filt&&!rows.length)return'';const open=!!fo[g.id]||!!(PL.o.fq||'').trim();
    const bar=g.pp!=null?`<div class="flbar" aria-hidden="true"><i style="width:${Math.min(100,g.pp)}%"></i><b style="width:${Math.min(100,g.pc)}%"></b></div>`:'';
    let body='';if(open){const by=new Map();for(const x of rows){const s=FSEC[x.sec]||x.sec;if(!by.has(s))by.set(s,[]);by.get(s).push(x)}
      body=`<div class="flbody">${[...by.entries()].map(([s,xs])=>`<h4>${esc(s)} (${fnum(xs.length)})</h4><div style="overflow-x:auto"><table class="flt"><thead><tr><th>Activity</th><th>ASC</th><th>Planned</th><th>Start</th><th>Finish</th><th>Baseline finish</th><th>Float</th></tr></thead><tbody>${xs.map(x=>flRow(x,dc)).join('')}</tbody></table></div>`).join('')||'<p class="src">Nothing matches this filter.</p>'}</div>`}
    return`<div class="flcard${g.beh?' flwarn':''}"><button type="button" class="flhd" data-flo="${esc(g.id)}" aria-expanded="${open}"><span class="flnm">${esc(flName(g.l))}</span>
      <span class="flst"><b>${fnum(g.n)}</b> activities${filt?` · <b>${fnum(rows.length)}</b> shown`:''} · ${fnum(g.done)} done · ${fnum(g.act)} in progress · ${fnum(g.ns)} not started</span>
      <span class="flpc"><b class="${g.pp!=null&&g.pp-g.pc>=10?'flr':''}">ASC ${g.pc}%</b>${g.pp!=null?` · planned ${g.pp}%`:''}${g.beh?` · <b class="flr">${fnum(g.beh)} behind</b>`:''}${g.neg?` · ${fnum(g.neg)} negative float`:''}${g.ff?` · finish ${fD(g.ff)}${g.late>0?` <b class="flr">(+${g.late} d on baseline)</b>`:''}`:''}</span>${bar}</button>${body}</div>`}).join('')}</div>
   ${R.none.length?`<p class="src">${fnum(R.none.length)} site activities in ASC’s file could not be placed on a floor (for example “General to all levels”). They are listed at the end of the Excel.</p>`:''}`}
async function floorsXL(){const R=floorsOf();if(!R)return;try{await lib(XLSX_URL)}catch(e){toast('Could not load the Excel tool.');return}const dc=R.dc,out=[];
  for(const g of R.fl)for(const x of g.acts){const a=x.a;out.push({Building:g.b,Floor:flName(g.l),Zone:x.zn||'',Section:FSEC[x.sec]||x.sec,Group:(a.w||[]).slice(-2).join(' > '),'Activity ID':a.i,Activity:a.n,Status:a.s==='C'?'Done':a.s==='A'?'In progress':'Not started',
    'ASC %':a.pc,'Planned %':a.pp!=null?a.pp:'',Start:a.fs?fD(a.fs)+(a.as?' A':''):'',Finish:a.ff?fD(a.ff)+(a.af?' A':''):'','Baseline start':a.ps?fD(a.ps):'','Baseline finish':a.pf?fD(a.pf):'','Total float':a.s==='C'||a.tf==null?'':a.tf,'Behind baseline':behind(a,dc)?'Yes':''})}
  for(const a of R.none)out.push({Building:'Not placed',Floor:'',Zone:'',Section:'',Group:(a.w||[]).slice(-2).join(' > '),'Activity ID':a.i,Activity:a.n,Status:a.s==='C'?'Done':a.s==='A'?'In progress':'Not started','ASC %':a.pc,'Planned %':a.pp!=null?a.pp:'',Start:a.fs?fD(a.fs):'',Finish:a.ff?fD(a.ff):'','Baseline start':a.ps?fD(a.ps):'','Baseline finish':a.pf?fD(a.pf):'','Total float':a.tf==null?'':a.tf,'Behind baseline':behind(a,dc)?'Yes':''});
  const ws=XLSX.utils.json_to_sheet(out);ws['!cols']=[12,22,16,14,40,14,50,12,7,9,13,13,13,13,9,10].map(w=>({wch:w}));ws['!autofilter']={ref:ws['!ref']};
  const sm=R.fl.map(g=>({Building:g.b,Floor:flName(g.l),Activities:g.n,Done:g.done,'In progress':g.act,'Not started':g.ns,'ASC %':g.pc,'Planned %':g.pp!=null?g.pp:'','Behind baseline':g.beh,'Negative float':g.neg,'ASC finish':g.ff?fD(g.ff):'','Baseline finish':g.pf?fD(g.pf):'','Days late':g.late!=null?g.late:''}));
  const w2=XLSX.utils.json_to_sheet(sm);w2['!cols']=[12,22,10,8,11,11,7,9,14,13,12,14,9].map(w=>({wch:w}));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,w2,'Floors summary');XLSX.utils.book_append_sheet(wb,ws,'All activities');
  XLSX.writeFile(wb,`Uptown_Floors_${dc}.xlsx`)}
(function(){try{const s=document.createElement('style');s.textContent=`.fllist{display:grid;gap:8px;margin-top:10px}.flcard{background:var(--card,#fff);border:1px solid var(--line);border-radius:12px;overflow:hidden}.flcard.flwarn{border-left:5px solid var(--red)}
.flhd{display:grid;gap:4px;width:100%;text-align:left;background:none;border:0;padding:12px 14px;cursor:pointer;color:var(--ink)}.flnm{font:700 19px/1.15 'Barlow Semi Condensed',Barlow,sans-serif}.flst,.flpc{font-size:13px;color:var(--muted,#5b6472)}.flpc b{color:var(--ink)}
.flr{color:var(--red)!important;font-weight:700}.flbar{position:relative;height:8px;background:var(--soft);border-radius:4px;margin-top:4px;overflow:hidden}.flbar i{position:absolute;inset:0 auto 0 0;background:#c9d3e0}.flbar b{position:absolute;inset:2px auto 2px 0;background:var(--pur,#6d2c91);border-radius:3px}
.flbody{padding:0 14px 12px}.flbody h4{margin:12px 0 4px;font-size:14px}.flt{width:100%;border-collapse:collapse;font-size:13px}.flt th,.flt td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap;vertical-align:top}
.flt th{background:var(--soft);font-weight:600}.flt td.fln{white-space:normal;min-width:220px}.fln span{display:block;font-size:12px;color:var(--muted,#5b6472)}.flt tr.flbh td{background:#fff4f2}`;document.head.appendChild(s)}catch(e){}})();
function recalc(){const cur=PL.docs[PL.cur],prev=PL.prev?PL.docs[PL.prev]:null;if(!cur||(PL.prev&&!prev))return false;PL.stops=compute(cur,prev);return true}
async function refresh(){PL.busy='';PL.err='';if(!PL.cur){PL.stops=[];PL.rows=[];PL.sum=null;render();return}
  try{busy('Checking ASC’s update against the baseline and the walk…');await new Promise(r=>setTimeout(r,30));const cur=await getDoc(PL.cur),prev=await getDoc(PL.prev);PL.stops=compute(cur,prev);PL.open={};PL.acts={};PL.loose={};PL.offN=30;PL.busy=''}
  catch(e){PL.busy='';PL.stops=[];PL.rows=[];PL.sum=null;PL.err=e.offline?'No signal. The programme opens when you are back online.':e.message||'Could not load the programme.'}render()}
// the Plan tab is opened: walk entries may have changed since, so the claims are checked again
function tab(){if(PL.sum&&!PL.busy){try{recalc()}catch(e){}}render()}
// 4D asks for the plan without the Plan tab having been opened first
function bg(){if(PL.list||PL.busy)return;PL.busy='Loading…';loadList().then(refresh).catch(e=>{PL.busy='';PL.err=e.message})}

/* ---- compare sheet for a walk item: approved baseline, last walk, ASC's earlier issue, ASC's issue under test ---- */
function openRow(key){const r=PL.rowAll.get(String(key).slice(2))||PL.rows.find(x=>x.key===key);if(!r)return;const it=r.it,k=r.k,g=r.g,L=r.L,c=ctx(),cm=(PL.list||[]).find(x=>x.id===PL.cur),pm=(PL.list||[]).find(x=>x.id===PL.prev),prev=PL.prev?PL.docs[PL.prev]:null;PL.cs={items:[it],id:''};
  const e0=hist(it)[c.wkKey]||{},nx=(()=>{const h=hist(it);for(const w of Object.keys(h).sort().reverse())if(h[w]&&h[w].nx)return{...h[w].nx,w};return null})(),pc=v=>v==null?'':R(v)+'%';
  const fl=new Map();if(g)for(const s of g.finds)if(s.act)fl.set(s.act.i,s);
  const acts=g?g.acts.slice().sort((a,b)=>((fl.get(b.i)||{}).score||0)-((fl.get(a.i)||{}).score||0)||(b.s==='A')-(a.s==='A')||b.pc-a.pc).slice(0,40):[],mv=g&&g.pfin&&g.fin?dd(g.fin,g.pfin):0,dp=r.pcl!=null&&r.cl!=null?R(r.cl-r.pcl):0;
  $('#plsh').innerHTML=`<button class="x" type="button" data-plx aria-label="Close">×</button>
   <div class="plt">${r.rs.length?`<span class="pp p${r.pr}">P${r.pr}</span>`:''}<span class="an">${esc(it.w)}</span>${it.cp?'<span class="crt">Baseline critical path</span>':''}${r.lp?'<span class="crt c2">ASC longest path</span>':''}${CONF[r.conf]?`<span class="cf ${CONF[r.conf][1]}">${CONF[r.conf][0]}</span>`:''}</div>
   <p class="ploc">${esc(r.plab)}${it.e?' · '+esc(it.e):''}${it.loc?' · '+esc(it.loc):''}</p>
   <div style="overflow-x:auto"><table class="plt3"><thead><tr><th></th><th style="color:#0b5d63">Approved baseline</th><th style="color:var(--pur)">Last walk${L?' · '+fD(r.Lw):''}</th><th>${pm?'ASC update · '+fD(pm.dd):'ASC earlier update'}</th><th style="color:#c00000">${cm?'ASC update · '+fD(cm.dd):'ASC update'}</th><th>ASC’s change</th></tr></thead>
   <tbody><tr><td>% complete</td><td><b>${k.p==null?'not due':pc(k.p)}</b></td><td><b>${L?pc(L.p):'not walked'}</b>${L&&L.rec?' <span class="src">record</span>':''}</td><td>${pm?pc(r.pcl):'<span class="src">none chosen</span>'}</td><td><b>${r.cl==null?'<span class="src">no activity</span>':pc(r.cl)}</b></td><td>${dp?`<b class="${dp>0?'up':'dn'}">${dp>0?'+':''}${dp} pts</b>`:''}</td></tr>
   <tr><td>Finish</td><td><b>${it.bf?fD(it.bf):''}</b></td><td></td><td>${g&&g.pfin?fD(g.pfin):''}</td><td><b>${g?(g.fin?fD(g.fin):'all reported finished'):''}</b></td><td>${mv?`<b class="${mv>0?'dn':'up'}">${mv>0?'+':''}${mv} d</b>`:''}</td></tr>
   <tr><td>Status</td><td>${[it.cp?'critical path':'',k.late?k.late+' d past baseline finish':''].filter(Boolean).join(', ')}</td><td>${esc(k.st||'')}</td><td></td><td>${g?`${g.nC} finished, ${g.nA} in progress, ${g.n-g.nA-g.nC} not started`:''}</td><td></td></tr></tbody></table></div>
   ${r.rs.length?`<h3>Why it is on the walk</h3><ul class="plr">${r.rs.map(x=>`<li><span class="tg t-${x.c}">${CATS[x.c]}</span>${esc(x.t)}</li>`).join('')}</ul>
   <h3>What the team should verify</h3><ul class="plv">${[...new Set(r.rs.map(x=>x.c))].map(cc=>`<li>${esc(VERIFY[cc])}</li>`).join('')}</ul>`:'<p class="src">Nothing is flagged on this walk item.</p>'}
   ${g?`<h3>ASC’s activities behind this claim (${g.n})</h3><div style="overflow-x:auto"><table class="plt3"><thead><tr><th>Activity</th><th>${pm?fD(pm.dd):'Earlier'}</th><th>${cm?fD(cm.dd):'Now'}</th><th>ASC finish</th><th>What ASC’s file shows</th></tr></thead><tbody>${acts.map(a=>{const pa=prev?prev.by[a.i]:null,s=fl.get(a.i);
     return`<tr><td style="white-space:normal;min-width:220px"><b class="aid">${esc(a.i)}</b> ${esc(a.n)}</td><td>${pa?pa.pc+'%':''}</td><td><b>${a.pc}%</b></td><td>${a.s==='C'?'done '+fD(a.af):fD(a.ff)}</td><td style="white-space:normal;min-width:260px">${s?esc(s.rs.slice(0,2).map(x=>x.t).join(' ')):''}</td></tr>`}).join('')}</tbody></table></div>${g.n>acts.length?`<p class="src">The ${acts.length} that matter most of ${g.n}.</p>`:''}`:'<p class="src">No activity in ASC’s file is linked to this walk item.</p>'}
   <h3>Can the next trade start here?</h3>
   ${nx?`<p class="src" style="margin:0 0 6px">Last recorded ${fD(nx.w)}: ${esc(nx.t||'')}${nx.c?', constraint '+esc(nx.c):''}${nx.o?', owner '+esc(nx.o):''}${nx.d?', promised '+fD(nx.d):''}.</p>`:''}
   <form id="plnx" class="plnx"><label>Receiving trade<input name="t" maxlength="80" placeholder="e.g. Blockwork, MEP first fix" value="${esc(e0.nx?e0.nx.t:'')}"></label><label>Outstanding constraint<input name="c" maxlength="160" placeholder="e.g. props still in, no access" value="${esc(e0.nx?e0.nx.c:'')}"></label>
   <label>Who owns it<input name="o" maxlength="80" placeholder="e.g. ASC structure" value="${esc(e0.nx?e0.nx.o:'')}"></label><label>Promised release date<input name="d" type="date" value="${esc(e0.nx?e0.nx.d:'')}"></label>
   <div class="tools"><button class="btn pur" type="submit">Save for walk of ${esc(fmt(c.wk))}</button></div></form>
   <div class="tools" style="margin-top:10px"><button class="btn pur" type="button" data-plw="${esc(it.r)}">Walk it</button>${r.keys[0]?`<button class="btn" type="button" data-pl4="${esc(r.key)}">See in 4D</button>`:''}<button class="btn" type="button" data-plx>Close</button></div>`;
  $('#plov').classList.add('show');$('#plsh').scrollTop=0}

/* ---- the two paths. The critical path of the approved baseline is the yardstick. ASC's longest path is what its own update says drives its finish date. Both are drawn as a flow, with an alert on every step that needs one. ---- */
const AL=(k,lv,s,t,v)=>({k,lv,s,t:t||'',v:v||0}),ord=(a,b)=>a<b?-1:a>b?1:0;
// alert kinds, as shown on a stage box
const KL={reopen:'Finish taken back',over:'Open far longer than planned',stall:'No progress since ASC’s last update',susp:'Suspended',misfin:'Finish missed',misstart:'Start missed',past:'Forecast before data date',due:'Due by the next walk',
  push:'Finish pushed',pull:'Finish pulled in',seq:'Started before its predecessor finished',new:'New activity',join:'New on the path',future:'Actual date after data date',blate:'Past baseline finish',cno:'Claim not confirmed',ctodo:'Claim to confirm',
  late:'Late on the baseline',behind:'Behind the baseline',afin:'ASC finish after baseline',afloat:'ASC gives it float',never:'Never walked'};
/* ASC's longest path, read from its file alone: the open steps in ASC's own order, and what its file shows on each */
function pathFile(cur,prev,x){const{ddc,ddp,gapD,nwI,tierOf,hasDP}=x,steps=[];let pHas=false;if(prev)for(const p of prev.acts)if(p.dp){pHas=true;break}
  for(const a of cur.acts){a.pal=null;if(a.s==='C'||tierOf(a)!==1)continue;const pa=prev?prev.by[a.i]||null:null,al=[],plan=a.ps&&a.pf?(dd(a.pf,a.ps)||0)+1:0,el=a.s==='A'&&a.as?(dd(ddc,a.as)||0)+1:0;
    if(pa&&pa.s==='C')al.push(AL('reopen',2,'Finish taken back',`ASC’s last update reported this finished on ${fD(pa.af)}. Now it is open again at ${a.pc}%.`));
    if(el&&plan&&el>=Math.max(14,3*plan))al.push(AL('over',2,`Planned ${plan} d, open ${el} d`,`ASC planned ${plan} day${plan>1?'s':''} for this step. It has been open ${el} days, since ${fD(a.as)}, and ASC still reports ${a.pc}%.`,el));
    if(pa&&pa.s==='A'&&a.s==='A'&&a.pc===pa.pc&&gapD>=5)al.push(AL('stall',2,`No progress since ${fD(ddp)}`,`Still ${a.pc}% after the ${gapD} days between ASC’s two updates.`));
    if(a.su)al.push(AL('susp',2,'Suspended',`Suspended in ASC’s file since ${fD(a.su)} and not resumed.`));
    if(pa&&pa.s!=='C'&&pa.ff&&pa.ff<=ddc)al.push(AL('misfin',2,'Finish missed',`ASC’s last update said it would finish ${fD(pa.ff)}. It is still open${a.ff?', now forecast '+fD(a.ff):''}.`));
    else if(pa&&pa.s==='N'&&a.s==='N'&&pa.fs&&pa.fs<=ddc)al.push(AL('misstart',2,'Start missed',`ASC’s last update said it would start ${fD(pa.fs)}. Not started${a.fs?', now forecast '+fD(a.fs):''}.`));
    if(a.as&&a.as>ddc)al.push(AL('future',2,'Actual date after data date',`ASC’s actual start ${fD(a.as)} is after its own data date ${fD(ddc)}.`));
    if(a.ff&&a.ff<ddc)al.push(AL('past',2,'Forecast before data date',`ASC’s forecast finish ${fD(a.ff)} is before its own data date ${fD(ddc)} and the step is still open.`));
    else if(a.ff&&a.ff<=nwI)al.push(AL('due',1,`ASC says done by ${fD(a.ff)}`,''));
    if(pa&&pa.s!=='C'&&a.ff&&pa.ff){const mv=dd(a.ff,pa.ff);if(mv>=1)al.push(AL('push',mv>=7?2:1,`Finish pushed ${mv} d`,`ASC moved the finish from ${fD(pa.ff)} to ${fD(a.ff)} since its last update.`,mv));else if(mv<=-3)al.push(AL('pull',1,`Finish pulled in ${-mv} d`,''))}
    if(a.s==='A'&&a.pr.length){const p0=a.pr.map(i=>cur.by[i]).filter(p=>p&&p.s!=='C')[0];if(p0)al.push(AL('seq',1,`Started before ${p0.i} finished`,''))}
    if(prev&&!pa)al.push(AL('new',1,'New activity',''));else if(pa&&pHas&&hasDP&&!pa.dp)al.push(AL('join',1,'New on the path',''));
    a.pal={al,red:al.filter(z=>z.lv===2).length};steps.push(a)}
  const mo=a=>(a.ty==='M'?1:0)+(/^\s*(milestone|key date)/i.test((a.w||[])[0]||'')?2:0);
  steps.sort((a,b)=>ord(a.fs||'9',b.fs||'9')||ord(a.ff||'9',b.ff||'9')||mo(a)-mo(b)||ord(a.i,b.i));
  // what moved on the path since ASC's last update
  const st={done:0,last:'',fin:0,prog:0,moved:0,maxPush:0,join:0,left:0,cmp:!!prev&&pHas&&hasDP};
  for(const a of cur.acts)if(a.s==='C'&&a.dp){st.done++;if(a.af&&a.af>st.last)st.last=a.af}
  if(prev){for(const a of steps){const p=prev.by[a.i];if(!p)continue;if(a.pc>p.pc)st.prog++;if(a.ff&&p.ff&&p.s!=='C'){const mv=dd(a.ff,p.ff);if(mv){st.moved++;if(mv>st.maxPush)st.maxPush=mv}}if(st.cmp&&!p.dp)st.join++}
    if(st.cmp)for(const p of prev.acts){if(!p.dp||p.s==='C')continue;const c=cur.by[p.i];if(!c)continue;if(c.s==='C')st.fin++;else if(!c.dp)st.left++}}
  return{steps,st}}
// steps that follow each other in the same place and trade make one stage of the flow
function stagesOf(steps,keyOf){const out=[];for(const s of steps){const k=keyOf(s),t=out[out.length-1];if(t&&t.k===k)t.steps.push(s);else out.push({k,steps:[s]})}
  for(let i=1;i<out.length-1;i++)if(out[i-1].k===out[i+1].k&&out[i].steps.length<=3){out[i-1].steps.push(...out[i].steps,...out[i+1].steps);out.splice(i,2);i=Math.max(0,i-2)}
  return out}
function kinds(steps){const m={};for(const s of steps)for(const z of s.al)if(z.lv){const o=m[z.k]||(m[z.k]={k:z.k,n:0,lv:z.lv});o.n++;if(z.lv>o.lv)o.lv=z.lv}return Object.values(m).sort((a,b)=>b.lv-a.lv||b.n-a.n)}
const tally2=ss=>({red:ss.filter(s=>s.red).length,amb:ss.filter(s=>!s.red&&s.amb).length,kinds:kinds(ss)});
// a path step or a milestone that has no finding of its own still opens in the "ASC earlier and now" sheet
function xstop(s,dflt){const rs=s.al.filter(z=>z.t).map(z=>({c:'crit',k:'path',w:z.lv*30,t:z.t}));if(!rs.length)rs.push({c:'crit',k:'path',w:0,t:dflt});
  return{key:s.key,id:s.a.i,act:s.a,pa:s.pa,items:s.its||[],keys:s.a.k||[],site:!!s.a.site,tier:1,score:0,pr:s.red?1:s.amb?2:3,top:CATS.crit,rs,b:s.b||'',plab:s.plab||''}}
/* both paths put against the baseline register and the walk, the milestones, and the alerts that sit on top */
function pathView(cur,prev,PT,stops,x){const{ddc,ddp,nwI,hasDP}=x,RA=PL.rowAll,m=cur.meta||{},xs={},alerts=[],push=(lv,t,go)=>alerts.push({lv,t,go}),pl=(n,w)=>`${n} ${w}${n===1?'':'s'}`,cnt=(L,f)=>L.filter(f).length;
  const lpName=hasDP?'ASC’s longest path':'ASC’s lowest-float path',st=PT.st;let no=0;
  const steps=PT.steps.slice(0,400).map(a=>{const pa=prev?prev.by[a.i]||null:null,al=a.pal.al.slice(),its=a.site&&a.it?a.it:[];let late=0,cp=false,cf='';
    for(const it of its){const r=RA.get(it.r),k=CALC.get(it.r)||{};if(it.cp)cp=true;if(k.st!=='Done'&&k.late>late)late=k.late;if(r&&r.conf){if(r.conf==='no')cf='no';else if(r.conf==='todo'&&cf!=='no')cf='todo';else if(!cf)cf='ok'}}
    if(late>0)al.push(AL('blate',cp?2:1,`${late} d past baseline finish`,`The walk item here is ${late} days past its baseline finish.`,late));
    if(cf==='no')al.push(AL('cno',2,'Claim not confirmed','The walk after ASC’s update did not confirm what ASC claims here.'));else if(cf==='todo')al.push(AL('ctodo',1,'Claim to confirm',''));
    al.push(its.length?(cp?AL('bcp',0,'Baseline critical too',''):AL('nbcp',0,'Not critical in the baseline','')):AL('noit',0,a.site?'No walk item here':'Off site',''));
    const P=a.site&&a.k&&a.k.length?placeOf({keys:a.k,act:a}):null,w=a.w||[],b=P?P[0]:'',lv=P?P[1]:'';
    const s={no:++no,a,pa,al,its,cp,b,lv,red:cnt(al,z=>z.lv===2),amb:cnt(al,z=>z.lv===1),key:'A:'+a.i,plab:P?b+' · '+lvLab(lv):w.slice(1,3).join(' > ')||w[0]||''};
    xs[s.key]=xstop(s,`On ${lpName}. No alert on this step.`);return s});
  const keyOf=s=>s.b&&s.b!=='Not matched'?s.b+'|'+((s.a.w||[])[1]||(s.a.w||[])[0]||''):'|'+((s.a.w||[])[0]||'Other');
  const stages=stagesOf(steps,keyOf).map((g,i)=>{const ss=g.steps,site=g.k[0]!=='|',w0=ss[0].a.w||[],lv=[...new Set(ss.map(s=>s.lv).filter(Boolean))],w1=[...new Set(ss.map(s=>(s.a.w||[])[1]||''))];let to='';for(const s of ss)if(s.a.ff&&s.a.ff>to)to=s.a.ff;
    return{id:'lp:'+i,steps:ss,n:ss.length,nA:cnt(ss,s=>s.a.s==='A'),from:ss[0].a.fs||'',to,...tally2(ss),
      label:site?g.k.split('|')[0]+(lv.length?' · '+(lv.length>1?`${lvLab(lv[0])} to ${lvLab(lv[lv.length-1])}`:lvLab(lv[0])):''):ss.length===1?String(ss[0].a.n).slice(0,80):(w1.length===1&&w1[0])||w0[0]||'Other',
      sub:site?g.k.split('|')[1]:ss.length===1?(w0[1]||w0[0]||''):w1.length===1&&w1[0]?w0[0]||'':''}});
  const late=m.fin&&m.pfin?dd(m.fin,m.pfin):null,lp={name:lpName,steps,stages,st,n:PT.steps.length,nA:cnt(steps,s=>s.a.s==='A'),end:m.fin||'',req:m.pfin||'',late,red:cnt(steps,s=>s.red),hasDP};
  /* the critical path of the approved baseline */
  const bcAll=ALL().filter(it=>it.cp&&RA.get(it.r)).map(it=>{const r=RA.get(it.r),k=r.k||{},g=r.g,done=k.st==='Done',al=[];
    if(!done){
      if(k.late>0)al.push(AL('late',2,`${k.late} d late`,`${k.late} days past its baseline finish${it.bf?', '+fD(it.bf):''}.`,k.late));
      else if(k.st==='Behind'||k.st==='Not started, due')al.push(AL('behind',1,'Behind the baseline',''));
      if(r.conf==='no')al.push(AL('cno',2,'Claim not confirmed',`ASC claims ${R(r.cl)}%. The walk after its update recorded ${R(r.L.p)}%.`));else if(r.conf==='todo')al.push(AL('ctodo',1,'Claim to confirm',''));
      if(g&&g.fin&&it.bf){const d=dd(g.fin,it.bf);if(d>=7)al.push(AL('afin',d>=30?2:1,`ASC finish ${d} d after baseline`,`ASC now forecasts the work here to finish ${fD(g.fin)}. The baseline finish is ${fD(it.bf)}.`,d))}
      if(g){let mn=null;for(const a of g.acts)if(a.s!=='C'&&a.tf!=null&&(mn==null||a.tf<mn))mn=a.tf;
        if(g.lp)al.push(AL('onlp',0,hasDP?'On ASC’s longest path':'On ASC’s lowest-float path',''));else if(mn!=null&&mn>0)al.push(AL('afloat',1,`ASC gives it ${mn} d float`,''))}
      else al.push(AL('nolink',0,'No ASC activity linked',''));
      if(!r.L&&k.due)al.push(AL('never',1,'Never walked',''))}
    return{it,r,k,g,done,al,b:itemB(it),red:cnt(al,z=>z.lv===2),amb:cnt(al,z=>z.lv===1),key:r.key}});
  const lanes=[];for(const b of[...new Set(bcAll.map(s=>s.b))].sort((p,q)=>bOrd(p)-bOrd(q)||ord(p,q))){const sm=new Map();for(const s of bcAll)if(s.b===b){const e=s.it.e||'Other';if(!sm.has(e))sm.set(e,[]);sm.get(e).push(s)}
    const sg=[...sm.entries()].map(([e,ss])=>{ss.sort((p,q)=>ord(p.it.bs||'9',q.it.bs||'9')||lOrd(p.it.l)-lOrd(q.it.l)||ord(p.it.bf||'9',q.it.bf||'9'));const open=ss.filter(s=>!s.done),lv=[...new Set(ss.map(s=>s.it.l))].sort((p,q)=>lOrd(p)-lOrd(q));let from='',to='';for(const s of ss){if(s.it.bs&&(!from||s.it.bs<from))from=s.it.bs;if(s.it.bf&&s.it.bf>to)to=s.it.bf}
      return{label:e==='Facade'?'Façade':e,sub:lv.length>1?`${lvLab(lv[0])} to ${lvLab(lv[lv.length-1])}`:lv[0]&&lvLab(lv[0])!==(e==='Facade'?'Façade':e)?lvLab(lv[0]):'',all:ss,steps:open,n:ss.length,done:ss.length-open.length,from,to,...tally2(open)}}).sort((p,q)=>ord(p.from||'9',q.from||'9')||ord(p.to||'9',q.to||'9'));
    let n2=0;sg.forEach((g,i)=>{g.id=`bc:${b}:${i}`;for(const s of g.steps)s.no=++n2});lanes.push({b,stages:sg})}
  const bo=bcAll.filter(s=>!s.done),bl=bo.filter(s=>s.k.late>0).sort((p,q)=>q.k.late-p.k.late),has=k=>cnt(bo,s=>s.al.some(z=>z.k===k));
  const bc={n:bcAll.length,done:bcAll.length-bo.length,open:bo.length,late:bl.length,worst:bl[0]||null,cno:has('cno'),ctodo:has('ctodo'),afloat:has('afloat'),afin:has('afin'),onlp:has('onlp'),lanes,red:cnt(bo,s=>s.red)};
  /* contract and control milestones in ASC's file: negative float means its own file shows the milestone later than required */
  const MSW=/milestone|key date/i,msAll=cur.acts.filter(a=>a.ty==='M'&&MSW.test((a.w||[]).slice(0,3).join(' | ')));
  const msList=msAll.filter(a=>a.s!=='C').map(a=>{const pa=prev?prev.by[a.i]||null:null,mv=pa&&pa.s!=='C'&&a.ff&&pa.ff?dd(a.ff,pa.ff)||0:0,al=[];
    if(a.tf!=null&&a.tf<0)al.push(AL('mneg',2,`float ${a.tf} d`,`ASC’s own file gives this milestone ${a.tf} days of float: it shows it later than its required date.`));
    if(mv>0)al.push(AL('push',mv>=7||(a.tf!=null&&a.tf<0)?2:1,`moved ${mv} d later`,`ASC moved this milestone from ${fD(pa.ff)} to ${fD(a.ff)} since its last update.`,mv));
    const s={a,pa,mv,al,its:[],key:'A:'+a.i,red:cnt(al,z=>z.lv===2),amb:cnt(al,z=>z.lv===1),plab:(a.w||[]).slice(1,3).join(' > ')};if(!xs[s.key])xs[s.key]=xstop(s,'A milestone in ASC’s file. No alert on it.');return s}).sort((p,q)=>ord(p.a.ff||'9',q.a.ff||'9')||ord(p.a.i,q.a.i));
  const mneg=msList.filter(s=>s.a.tf!=null&&s.a.tf<0).sort((p,q)=>p.a.tf-q.a.tf),ms={list:msList,done:msAll.length-msList.length,neg:mneg.length,worst:mneg[0]||null,moved:cnt(msList,s=>s.mv>0)};
  /* where ASC's float-critical work sits: a list, not a path */
  const fm={};let fn=0;for(const a of cur.acts){if(a.s==='C'||a.tf==null||a.tf>0)continue;fn++;const b=a.site?(a.k&&a.k.length?placeOf({keys:a.k,act:a})[0]:'Site work, place not matched'):'Off site: engineering, procurement, approvals';const o=fm[b]||(fm[b]={b,n:0,act:0,min:0,lp:0});o.n++;if(a.s==='A')o.act++;if(a.tf<o.min)o.min=a.tf;if(a.dp)o.lp++}
  const fl={n:fn,rows:Object.values(fm).sort((p,q)=>bOrd(p.b)-bOrd(q.b)||q.n-p.n)};
  /* the alerts, red first */
  if(steps.length){
    if(late>0)push(2,`${lpName} ends on ${fD(m.fin)}. That is ${late} days after the required finish, ${fD(m.pfin)}.`,'lp');
    if(prev){if(st.cmp&&!st.fin&&!st.prog)push(2,`Nothing moved on ${lpName} between ${fD(ddp)} and ${fD(ddc)}: no step finished and no step gained progress.`,'lp');
      else if(st.cmp)push(0,`On ${lpName} since ${fD(ddp)}: ${pl(st.fin,'step')} finished and ${pl(st.prog,'open step')} gained progress.`,'lp');
      if(st.moved)push(st.maxPush>=7?2:1,`ASC moved the finish of ${pl(st.moved,'step')} on the path since ${fD(ddp)}${st.maxPush>0?`, by up to ${st.maxPush} days later`:''}.`,'lp');
      if(st.join||st.left)push(1,`The path itself changed since ${fD(ddp)}: ${pl(st.join,'step')} joined it and ${pl(st.left,'step')} left it.`,'lp')}
    const ov=steps.filter(s=>s.al.some(z=>z.k==='over')).sort((p,q)=>q.al.find(z=>z.k==='over').v-p.al.find(z=>z.k==='over').v);
    if(ov.length)push(2,`${pl(ov.length,'step')} on ${lpName} ${ov.length>1?'are':'is'} open far longer than planned. Worst: ${ov[0].a.i}, ${String(ov[0].a.n).slice(0,60)}: ${ov[0].al.find(z=>z.k==='over').s.toLowerCase()}, at ${ov[0].a.pc}%.`,'lp');
    const act=steps.filter(s=>s.a.s==='A');if(act.length>=3)push(1,`${act.length} steps on the path are in progress at the same time (${act[0].a.i} to ${act[act.length-1].a.i}). Check what is still missing to close each one.`,'lp');
    const due=steps.filter(s=>s.al.some(z=>z.k==='due'||z.k==='past'));if(due.length)push(1,`ASC says ${pl(due.length,'step')} on the path will be finished by the next walk, ${fD(nwI)}. Check ${due.length>1?'they are':'it is'} really that close.`,'lp');
    const linked=steps.filter(s=>s.its.length),notB=[...new Set(linked.filter(s=>!s.cp).map(s=>s.plab))];
    if(notB.length)push(1,`${lpName} runs through ${pl(notB.length,'place')} the approved baseline does not hold as critical (${notB.slice(0,3).join(', ')}${notB.length>3?' and more':''}). There, ASC’s path is not the baseline critical path.`,'lp');
    if(PT.steps.length>steps.length)push(0,`${lpName} has ${PT.steps.length} open steps. The first ${steps.length} by date are drawn.`,'lp')}
  else push(0,'ASC’s file marks no open activity as its longest path and gives no float to work from.','lp');
  if(bc.n){if(bc.late)push(2,`${bc.late} of ${bc.open} open walk items on the baseline critical path are late. Worst: ${bc.worst.it.w} (${bc.worst.r.plab}), ${bc.worst.k.late} days.`,'bc');else if(bc.open)push(0,`None of the ${bc.open} open walk items on the baseline critical path is late.`,'bc');
    if(bc.cno)push(2,`ASC’s claim is not confirmed on ${pl(bc.cno,'walk item')} of the baseline critical path.`,'bc');
    if(bc.ctodo)push(1,`${pl(bc.ctodo,'claim')} on the baseline critical path still to confirm on a walk.`,'bc');
    if(bc.afin)push(1,`ASC forecasts ${pl(bc.afin,'walk item')} of the baseline critical path to finish a week or more after the baseline finish.`,'bc');
    if(bc.afloat)push(1,`ASC’s update gives float to ${pl(bc.afloat,'walk item')} the approved baseline holds critical.`,'bc')}
  else push(0,'The baseline register in this app marks no walk item as critical path.','bc');
  if(ms.neg)push(2,`ASC’s own file shows ${pl(ms.neg,'milestone')} with negative float. Worst: ${String(ms.worst.a.n).slice(0,70)}, float ${ms.worst.a.tf} d.`,'ms');
  if(ms.moved)push(2,`ASC moved ${pl(ms.moved,'milestone')} later since ${fD(ddp)}.`,'ms');
  if(fl.n)push(0,`ASC’s update holds ${fl.n.toLocaleString('en-GB')} open activities with float of 0 or less. That is a list, not a path. The table at the bottom shows where they sit.`,'fl');
  alerts.sort((p,q)=>q.lv-p.lv);PL.xs=xs;
  // a new pair of updates: open the first stage with a red alert on each path
  const pair=PL.cur+'|'+PL.prev;if(PL.pstFor!==pair){PL.pstFor=pair;PL.pst={};const s1=stages.find(g=>g.red);if(s1)PL.pst[s1.id]=true;for(const ln of lanes){const g=ln.stages.find(g=>g.red);if(g){PL.pst[g.id]=true;break}}}
  return{alerts,red:cnt(alerts,z=>z.lv===2),lp,bc,ms,fl}}

/* ---- drawing the paths ---- */
const ARR='<span class="arr" aria-hidden="true">→</span>';
const chips=al=>al.length?`<div class="als">${al.map(z=>`<span class="al l${z.lv}">${esc(z.s)}</span>`).join('')}</div>`:'';
const redTxt=al=>{const t=al.filter(z=>z.lv===2&&z.t);return t.length?`<ul class="plr">${t.map(z=>`<li>${esc(z.t)}</li>`).join('')}</ul>`:''};
const palHTML=(list,btn)=>`<ul class="pal">${list.map(z=>`<li class="l${z.lv}"><span>${esc(z.t)}</span>${btn&&z.go?`<button class="btn" type="button" data-ptg="${z.go}">Show</button>`:''}</li>`).join('')}</ul>`;
function stgBox(g,line){const open=!!PL.pst[g.id],kd=g.kinds.slice(0,3).map(k=>`${KL[k.k]||k.k}${k.n>1?' ×'+k.n:''}`).join(' · ');
  return`<button type="button" class="stg ${g.red?'r':g.amb?'a':'g'}" data-pts="${esc(g.id)}" aria-expanded="${open}"><b>${esc(g.label)}</b>${g.sub?`<span class="sm">${esc(g.sub)}</span>`:''}<span class="sm">${esc(line)}</span>${g.from||g.to?`<span class="sm">${g.from?fD(g.from):''}${g.to?' to '+fD(g.to):''}</span>`:''}
  ${g.red?`<span class="bad">${g.red} step${g.red>1?'s':''} with a red alert</span>`:g.amb?`<span class="wrn">${g.amb} step${g.amb>1?'s':''} to check</span>`:g.steps.length?'<span class="okk">No alert</span>':'<span class="okk">All done</span>'}${kd?`<span class="sk">${esc(kd)}</span>`:''}${g.steps.length?`<span class="tog">${open?'Hide the steps':'Show the steps'}</span>`:''}</button>`}
function lpStep(s){const a=s.a,it0=s.its[0],show=s.red||s.amb||a.s==='A';
  return`<li class="stp ${s.red?'r':s.amb?'a':''}"><span class="no">${s.no}</span><div class="sb"><div class="plfh"><b class="aid">${esc(a.i)}</b><span class="an">${esc(a.n)}</span></div>
  <p class="src plw">${esc([s.plab,`${a.as?'started '+fD(a.as):'start '+fD(a.fs)}, finish ${fD(a.ff)}`,a.s==='A'?`ASC reports ${a.pc}%, in progress`:'not started',a.tf!=null?`float ${a.tf} d`:''].filter(Boolean).join(' · '))}</p>
  ${chips(s.al)}${redTxt(s.al)}
  ${show?`<div class="tools">${it0?`<button class="btn pur" type="button" data-plw="${esc(it0.r)}">Walk it</button>`:''}<button class="btn" type="button" data-plc="${esc(s.key)}">ASC earlier and now</button>${a.k&&a.k[0]?`<button class="btn" type="button" data-pl4k="${esc(a.k[0])}" data-pw="lp">See in 4D</button>`:''}</div>`:''}</div></li>`}
function bcStep(s){const it=s.it,r=s.r;
  return`<li class="stp ${s.red?'r':s.amb?'a':''}"><span class="no">${s.no}</span><div class="sb"><div class="plfh"><span class="an">${esc(it.w)}</span><span class="src">${esc([r.plab,it.e,it.loc].filter(Boolean).join(' · '))}</span></div>
  ${three(r)}${chips(s.al)}${redTxt(s.al)}
  <div class="tools"><button class="btn pur" type="button" data-plw="${esc(it.r)}">Walk it</button><button class="btn" type="button" data-plc="${esc(r.key)}">Compare</button>${r.keys[0]?`<button class="btn" type="button" data-pl4k="${esc(r.keys[0])}" data-pw="bc">See in 4D</button>`:''}</div></div></li>`}
const openStages=(sg,fn)=>sg.filter(g=>PL.pst[g.id]&&g.steps.length).map(g=>`<div class="stx"><h3>${esc(g.label)}${g.sub?' · '+esc(g.sub):''}</h3><ol class="stps">${g.steps.slice(0,120).map(fn).join('')}</ol>${g.steps.length>120?`<p class="src">The first 120 of ${g.steps.length} steps. The Excel list has them all.</p>`:''}</div>`).join('');
// the short version shown above the quick and the deep walk
function alertStrip(){const P=PL.paths;if(!P)return'';const top=P.alerts.filter(z=>z.lv===2).slice(0,3);
  return`<div class="box pthal"><div class="hd"><h2>Path alerts</h2><span class="src">The critical path of the approved baseline and ASC’s longest path. ${P.red?`${P.red} red alert${P.red>1?'s':''}.`:'No red alert.'}</span></div>
  ${top.length?palHTML(top,false):''}<div class="tools"><button class="btn pur" type="button" data-plm="paths">See both paths step by step</button></div></div>`}
function pathsHTML(){const P=PL.paths;if(!P)return'';const lp=P.lp,bc=P.bc,ms=P.ms,fl=P.fl,num=x=>Number(x||0).toLocaleString('en-GB'),S=PL.sum;
  return`<div class="box pthal" id="pth-al"><div class="hd"><h2>Path alerts</h2><span class="src">What needs attention on the two paths. Red first.</span></div>${palHTML(P.alerts,true)}</div>
  <div class="box pth" id="pth-bc"><div class="hd"><h2>Critical path of the approved baseline</h2><span class="src">The yardstick. The walk items the approved baseline holds critical, building by building, in baseline date order. Each step shows the baseline, ASC’s claim and the walk.</span></div>
   ${bc.n?`<div class="plsum"><span><b>${num(bc.n)}</b>walk items on the path</span><span><b style="color:var(--grn)">${num(bc.done)}</b>done on the walk</span><span><b>${num(bc.open)}</b>open</span><span><b style="color:var(--red)">${num(bc.late)}</b>late${bc.worst?', worst '+bc.worst.k.late+' d':''}</span><span><b style="color:var(--red)">${num(bc.cno)}</b>ASC claims not confirmed</span><span><b>${num(bc.ctodo)}</b>ASC claims to confirm</span><span><b>${num(bc.onlp)}</b>also on ${lp.hasDP?'ASC’s longest path':'ASC’s lowest-float path'}</span></div>
   ${bc.lanes.map(ln=>`<div class="lane"><b class="lnb">${esc(ln.b)}</b><div class="flow">${ln.stages.map(g=>stgBox(g,`${g.n} walk item${g.n>1?'s':''} · ${g.done} done`)).join(ARR)}</div>${openStages(ln.stages,bcStep)}</div>`).join('')}`:'<p class="src">The baseline register in this app marks no walk item as critical path.</p>'}</div>
  <div class="box pth" id="pth-lp"><div class="hd"><h2>${lp.name}</h2><span class="src">ASC’s statement, not the yardstick. The chain of activities that ASC’s update of ${fD(S.dd)} says drives its finish date, in ASC’s own order.${lp.hasDP?'':' ASC’s file carries no longest path flag, so its lowest float is used.'}</span></div>
   ${lp.steps.length?`<div class="plsum"><span><b>${num(lp.n)}</b>open steps</span><span><b>${num(lp.nA)}</b>in progress</span>${lp.hasDP?`<span><b>${num(lp.st.done)}</b>finished${lp.st.last?', last on '+fD(lp.st.last):''}</span>`:''}<span><b style="color:var(--red)">${num(lp.red)}</b>steps with a red alert</span>${lp.end?`<span><b>${fD(lp.end)}</b>ASC’s finish${lp.late>0?', '+lp.late+' d late':''}</span>`:''}</div>
   <div class="flow">${lp.hasDP&&lp.st.done?`<span class="stg d"><b>Finished</b><span class="sm">${num(lp.st.done)} steps</span>${lp.st.last?`<span class="sm">last finish ${fD(lp.st.last)}</span>`:''}</span>${ARR}`:''}${lp.stages.map(g=>stgBox(g,`${g.n} step${g.n>1?'s':''}${g.nA?' · '+g.nA+' in progress':''}`)).join(ARR)}${lp.end?`${ARR}<span class="stg ${lp.late>0?'r':'g'} e"><b>ASC’s finish</b><span class="sm">${fD(lp.end)}</span>${lp.req?`<span class="sm">required ${fD(lp.req)}</span>`:''}${lp.late>0?`<span class="bad">${lp.late} days late</span>`:''}</span>`:''}</div>
   ${openStages(lp.stages,lpStep)}`:'<p class="src">ASC’s file marks no open activity as its longest path.</p>'}</div>
  ${ms.list.length?`<div class="box pth" id="pth-ms"><div class="hd"><h2>Milestones in ASC’s update</h2><span class="src">Contract and control milestones still open, in date order, as ASC’s file shows them. Float below zero means ASC’s own file shows the milestone later than its required date.${ms.done?` ${ms.done} finished milestones are not shown.`:''}</span></div>
   <div class="flow ms">${ms.list.map(s=>`<button type="button" class="stg mst ${s.red?'r':s.amb?'a':'g'}" data-plc="${esc(s.key)}"><b>${esc(s.a.n)}</b><span class="sm">${fD(s.a.ff)}</span>${s.a.tf!=null?`<span class="${s.a.tf<0?'bad':'okk'}">float ${s.a.tf} d</span>`:''}${s.mv?`<span class="${s.mv>0?(s.red?'bad':'wrn'):'okk'}">moved ${Math.abs(s.mv)} d ${s.mv>0?'later':'earlier'}</span>`:''}${s.a.dp?'<span class="sk">on the longest path</span>':''}</button>`).join(ARR)}</div></div>`:''}
  ${fl.n?`<div class="box pth" id="pth-fl"><div class="hd"><h2>ASC’s critical work by float</h2><span class="src">Open activities in ASC’s update with float of 0 or less: ${num(fl.n)}. This is a list, not a path. The chain that drives ASC’s finish is the longest path above.</span></div>
   <div style="overflow-x:auto"><table class="plt3"><thead><tr><th>Where</th><th>Open, float 0 or less</th><th>In progress now</th><th>Lowest float</th><th>On the longest path</th></tr></thead><tbody>${fl.rows.map(o=>`<tr><td style="white-space:normal">${esc(o.b)}</td><td><b>${num(o.n)}</b></td><td>${num(o.act)}</td><td>${o.min} d</td><td>${num(o.lp)}</td></tr>`).join('')}</tbody></table></div>
   <div class="tools"><button class="btn" type="button" id="plfc">Show this work on the deep walk</button></div></div>`:''}`}

/* ---- upload: any number of XER, Excel or zip files; each programme inside is read, packed small and saved ---- */
function pack(r){if(!r.wbs){const ix=new Map();r.wbs=[];for(const a of r.acts){const k=(a.w||[]).join('\u0001');let i=ix.get(k);if(i==null){i=r.wbs.length;ix.set(k,i);r.wbs.push(a.w||[])}a.wi=i}}
  return r.acts.map(a=>{const o={i:a.i,n:a.n,wi:a.wi,s:a.s,pc:a.pc};for(const k of['as','af','fs','ff','ps','pf','su'])if(a[k])o[k]=a[k];if(a.tf!=null)o.tf=a.tf;if(a.cr)o.cr=1;if(a.dp)o.dp=1;if(a.ty)o.ty=a.ty;if(a.pr&&a.pr.length)o.pr=a.pr;if(a.pp!=null)o.pp=a.pp;if(a.vr!=null)o.vr=a.vr;return o})}
async function gzip(text){if(typeof CompressionStream==='undefined')return null;try{return await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob()}catch(e){return null}}
async function kindOf(f){const n=f.name||'';let b;try{b=new Uint8Array(await f.slice(0,4096).arrayBuffer())}catch(e){b=new Uint8Array(0)}
  if(b[0]===0x50&&b[1]===0x4B&&b[2]===3&&b[3]===4){if(/\.xlsx$/i.test(n))return'xlsx';try{const en=await zipList(f);if(en.some(x=>/^(\[Content_Types\]\.xml|xl\/workbook\.xml)$/.test(x.name)))return'xlsx'}catch(e){}return'zip'}
  if(b[0]===0xD0&&b[1]===0xCF&&b[2]===0x11&&b[3]===0xE0)return'xls';
  let t='';try{t=new TextDecoder(sniff(b)).decode(b).replace(/^\uFEFF/,'')}catch(e){}
  if(/^%PDF/.test(t))return'pdf';
  if(/^ERMHDR/.test(t)||/(^|\n)%T\t/.test(t))return'xer';
  if(/^\s*</.test(t))return'xml';
  const m=n.match(/\.(xer|xlsx|xls|csv|zip|xml|pdf)$/i);if(m)return m[1].toLowerCase();
  if(/[,;\t]/.test((t.split('\n')[0])||''))return'csv';return'other'}
async function one(j){let r;const k=j.kind||((j.name.match(/\.(xer|xlsx|xls|csv|xml|pdf)$/i)||[])[1]||'').toLowerCase();
  if(k==='xer'){busy(`Reading ${j.name}…`);r=await readXER(await j.open(),j.size,f=>busyP(`Reading ${j.name}… ${Math.round(f*100)}%`))}
  else if(k==='xlsx'||k==='xls'||k==='csv'){busy(`Reading ${j.name}…`);await lib(XLSX_URL);r=parseSheet(XLSX.read(await new Response(await j.open()).arrayBuffer(),{type:'array',cellDates:true}),j.name)}
  else if(k==='pdf')throw new Error(`${j.name} is a PDF. A PDF programme cannot be checked: ask ASC for the P6 XER file.`);
  else if(k==='xml')throw new Error('This is a P6 XML file. Export it from P6 as XER instead: File, Export, Primavera PM (XER).');
  else throw new Error(`${j.name} is not a P6 XER or an Excel programme. Ask ASC for the native P6 export (XER).`);
  if(r.cut)PL.note=`${j.name} looks cut off: it has no end marker${r.links?'':' and no links between activities'}. It was read as far as it goes. If the result looks wrong, ask ASC to send it again.`;
  const dup=(PL.list||[]).find(x=>x.v===2&&x.name===j.name&&x.dd===r.dd&&x.n===r.acts.length);if(dup)return{meta:dup,dup:true};
  busy(`Saving ${j.name}: ${r.acts.length.toLocaleString('en-GB')} activities…`);
  const meta={name:j.name,proj:r.proj,dd:r.dd,src:r.src,n:r.acts.length,...(r.info||{})},text=JSON.stringify({v:2,meta,wbs:r.wbs||(pack(r),r.wbs),acts:pack(r)}),gz=await gzip(text);
  const res=await SW.api('prog',{method:'POST',body:gz||new Blob([text]),headers:{'content-type':'application/octet-stream','x-prog-meta':encodeURIComponent(JSON.stringify(meta)),'x-prog-enc':gz?'gzip':'json'}});
  return{meta:res.meta}}
async function upload(files){files=[...(files||[])];if(!files.length)return;if(!SW.canSend()){toast('View only.');return}PL.err='';PL.note='';const done=[];
  try{const jobs=[];
    for(const f of files){const kd=await kindOf(f);
      if(kd==='zip'){busy(`Opening ${f.name}…`);const en=(await zipList(f)).filter(x=>/\.(xer|xlsx|xls|csv)$/i.test(x.name)&&!/(^|\/)(__MACOSX|\.)/.test(x.name));
        if(!en.length)throw new Error('There is no XER or Excel programme inside this zip.');
        for(const x of en)jobs.push({name:x.name.split('/').pop(),size:x.usize,open:()=>zipOpen(f,x)})}
      else jobs.push({name:f.name,kind:kd,size:f.size,open:async()=>f.stream?f.stream():new Response(f).body})}
    for(const j of jobs)done.push(await one(j));
    await loadList();const L=PL.list||[],top=L[L.length-1],up=done.map(d=>d.meta).sort((a,b)=>a.dd<b.dd?1:-1)[0],fresh=done.filter(d=>!d.dup);
    PL.cur=top?top.id:up.id;PL.prev=prevOf(PL.cur);const pv=L.find(x=>x.id===PL.prev),showing=top&&top.id!==up.id?` Showing the latest issue, ${fD(top.dd)}${pv?', compared with '+fD(pv.dd):''}.`:pv?` Compared with ${fD(pv.dd)}.`:'';
    toast((fresh.length>1?`${fresh.length} programmes saved.`:fresh.length?`Programme saved: ${up.n.toLocaleString('en-GB')} activities, data date ${fD(up.dd)}.`:`Already uploaded (data date ${fD(up.dd)}).`)+showing);await refresh()}
  catch(e){PL.busy='';PL.err=e.offline?'No signal. Upload the programme when you are back online.':e.message||'The file could not be read.';if(done.length){try{await loadList()}catch(x){}}render()}}

/* ---- compare sheet for one ASC activity: what its file said before and says now ---- */
function rowsFor(a){if(!a)return null;return{pc:a.pc+'%',fs:(a.as?'A ':'')+fD(a.fs),ff:(a.af?'A ':'')+fD(a.ff),tf:a.tf==null?'':a.tf+' d',st:{C:'Complete',A:'In progress',N:'Not started'}[a.s],cr:a.dp?'On its longest path':a.cr?'Yes':'No'}}
function chg(x,y,k){if(!x||!y)return'';if(k==='pc'){const g=parseInt(y.pc)-parseInt(x.pc);return g?`<b class="${g>0?'up':'dn'}">${g>0?'+':''}${g} pts</b>`:''}
  if(k==='ff'||k==='fs'){const a=PL.cs.pa&&PL.cs.pa[k],b=PL.cs.act&&PL.cs.act[k],d=dd(b,a);return d?`<b class="${d>0?'dn':'up'}">${d>0?'+':''}${d} d</b>`:''}
  if(k==='tf'){const a=PL.cs.pa&&PL.cs.pa.tf,b=PL.cs.act&&PL.cs.act.tf;if(a==null||b==null)return'';const d=Math.round((b-a)*10)/10;return d?`<b class="${d<0?'dn':'up'}">${d>0?'+':''}${d} d</b>`:''}
  return x[k]!==y[k]?'<b class="dn">changed</b>':''}
function openCmp(key){const s=PL.stops.find(x=>x.key===key)||PL.xs[key];if(!s)return;PL.cs=s;const c=ctx(),cm=(PL.list||[]).find(x=>x.id===PL.cur),pm=(PL.list||[]).find(x=>x.id===PL.prev);
  const A=rowsFor(s.act),B=rowsFor(s.pa),tm=s.tm||(s.items.length?team(s.items,c.wkKey):null);
  const R=[['% complete','pc'],['Start','fs'],['Finish','ff'],['Total float','tf'],['Status','st'],['ASC says critical','cr']];
  const it0=s.items[0],e0=it0?(hist(it0)[c.wkKey]||{}):{},nx=(()=>{for(const it of s.items){const h=hist(it);for(const w of Object.keys(h).sort().reverse())if(h[w]&&h[w].nx)return{...h[w].nx,w,r:it.r}}return null})();
  $('#plsh').innerHTML=`<button class="x" type="button" data-plx aria-label="Close">×</button>
   <div class="plt"><span class="pp p${s.pr}">P${s.pr}</span><b class="aid">${esc(s.id||'Walk item')}</b><span class="an">${esc((s.act||s.pa||{}).n||(it0||{}).w||'')}</span></div>
   <p class="ploc">${esc(locTxt(s))}</p>
   <div style="overflow-x:auto"><table class="plt3"><thead><tr><th></th><th style="color:var(--pur)">Last walk${tm?' · '+fD(tm.w):''}</th><th>${pm?'ASC update · '+fD(pm.dd):'ASC earlier update'}</th><th style="color:#c00000">${cm?'ASC update · '+fD(cm.dd):'ASC update'}</th><th>ASC’s change</th></tr></thead>
   <tbody>${R.map(([n,k])=>`<tr><td>${n}</td><td>${k==='pc'&&tm?`<b>${Math.round(tm.p)}%</b>${tm.rec?' <span class="src">record</span>':''}`:''}</td><td>${B?esc(B[k]):'<span class="src">not in issue</span>'}</td><td>${A?`<b>${esc(A[k])}</b>`:'<span class="src">not in issue</span>'}</td><td>${chg(B,A,k)}</td></tr>`).join('')}</tbody></table></div>
   <h3>Why it is on the walk</h3><ul class="plr">${s.rs.map(r=>`<li><span class="tg t-${r.c}">${CATS[r.c]}</span>${esc(r.t)}</li>`).join('')}</ul>
   <h3>What the team should verify</h3><ul class="plv">${[...new Set(s.rs.map(r=>r.c))].map(cc=>`<li>${esc(VERIFY[cc])}</li>`).join('')}</ul>
   ${s.items.length?`<h3>Walk items here (${s.items.length})</h3><div class="plits">${s.items.slice(0,12).map(it=>{const L=latest(it,c.wkKey),e=hist(it)[L&&!L.rec?L.w:'']||{};return`<div class="plit"><span><b>${esc(it.b)} · ${esc(it.l)}</b> ${esc(it.w)}<br><span class="src">${L?`${Math.round(L.p)}% on ${fD(L.w)}${L.rec?' (record)':''}`:'not walked yet'}${e.c?' · '+esc(String(e.c).slice(0,90)):''}${e.ph&&e.ph.length?' · '+e.ph.length+' photo'+(e.ph.length>1?'s':''):''}</span></span><button class="btn" type="button" data-plw="${esc(it.r)}">Fill</button></div>`}).join('')}</div>`:'<p class="src">No walk item matches this activity. Add one from the Walk tab if the team checks it.</p>'}
   <h3>Can the next trade start here?</h3>
   ${nx?`<p class="src" style="margin:0 0 6px">Last recorded ${fD(nx.w)}: ${esc(nx.t||'')}${nx.c?', constraint '+esc(nx.c):''}${nx.o?', owner '+esc(nx.o):''}${nx.d?', promised '+fD(nx.d):''}.</p>`:''}
   ${it0?`<form id="plnx" class="plnx"><label>Receiving trade<input name="t" maxlength="80" placeholder="e.g. Blockwork, MEP first fix" value="${esc(e0.nx?e0.nx.t:'')}"></label><label>Outstanding constraint<input name="c" maxlength="160" placeholder="e.g. props still in, no access" value="${esc(e0.nx?e0.nx.c:'')}"></label>
   <label>Who owns it<input name="o" maxlength="80" placeholder="e.g. ASC structure" value="${esc(e0.nx?e0.nx.o:'')}"></label><label>Promised release date<input name="d" type="date" value="${esc(e0.nx?e0.nx.d:'')}"></label>
   <div class="tools"><button class="btn pur" type="submit">Save for walk of ${esc(fmt(c.wk))}</button></div></form>`:'<p class="src">Add a walk item here first to record the hand-over.</p>'}
   <div class="tools" style="margin-top:10px">${it0?`<button class="btn pur" type="button" data-plw="${esc(it0.r)}">Walk it</button>`:''}${s.keys[0]?`<button class="btn" type="button" data-pl4="${esc(s.key)}">See in 4D</button>`:''}<button class="btn" type="button" data-plx>Close</button></div>`;
  $('#plov').classList.add('show');$('#plsh').scrollTop=0}

/* ---- Excel walk list: the walk items stop by stop with the baseline, ASC's claim and the walk, and columns to fill on site ---- */
async function excel(){try{await lib(XLSX_URL)}catch(e){toast('Could not load the Excel tool.');return}
  const v=view(),cm=(PL.list||[]).find(x=>x.id===PL.cur)||{},wb=XLSX.utils.book_new(),W=(rows,cols,name)=>{const ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=cols.map(w=>({wch:w}));XLSX.utils.book_append_sheet(wb,ws,name)};
  const rows=[[`Uptown Phase 2 ${v.quick?'quick':'deep'} walk plan for ${fD(PL.sum.nw)}. Yardstick: approved baseline and site walk. Under test: ASC update ${cm.name||''} (data date ${fD(cm.dd)}).`],[],
    ['Stop','Place','Priority','Walk item','Element','Location','Baseline % by this walk','Baseline finish','Days past baseline finish','Baseline critical path','ASC claims %','ASC activities','ASC forecast finish','Last walk %','Last walk date','Claim status','Checks','Why it is on the walk','Seen on site %','Confirmed (Y/N)','Next trade','Constraint','Owner','Promised date','Notes']];
  v.places.forEach((g,i)=>{for(const r of(v.quick?shownIn(g,true):g.rows)){const it=r.it,k=r.k;rows.push([i+1,g.label,'P'+r.pr,it.w,it.e||'',it.loc||'',k.p==null?'':R(k.p),it.bf?fD(it.bf):'',k.late||'',it.cp?'Yes':'',r.cl==null?'':R(r.cl),r.g?r.g.n:0,r.g&&r.g.fin?fD(r.g.fin):'',r.L?R(r.L.p):'',r.L?fD(r.Lw)+(r.L.rec?' record':''):'',(CONF[r.conf]||[''])[0],[...new Set(r.rs.map(x=>CATS[x.c]))].join(', '),r.rs.map(x=>x.t).join(' | '),'','','','','','',''])}});
  W(rows,[5,26,8,44,16,22,10,11,9,9,9,8,11,9,14,16,24,90,10,10,16,22,14,12,30],'Walk plan');
  const ah=['Place','Walk item','Priority','Activity ID','Activity','WBS','Checks','What ASC’s file shows','ASC %','ASC earlier %','ASC forecast finish','ASC float (d)','ASC longest path'],arow=(s,place,item)=>{const a=s.act||s.pa||{};return[place,item,'P'+s.pr,s.id,a.n||'',(a.w||[]).join(' > '),[...new Set(s.rs.map(r=>CATS[r.c]))].join(', '),s.rs.map(r=>r.t).join(' | '),s.act?a.pc:'',s.pa?s.pa.pc:'',fD(a.ff),a.tf==null?'':a.tf,a.dp?'Yes':'']};
  const r2=[['ASC’s activities behind the walk plan: what its file claims and what changed since its earlier update.'],[],ah];
  for(const g of v.places){for(const r of(v.quick?shownIn(g,true):g.rows))if(r.g)for(const s of r.g.finds)r2.push(arow(s,g.label,r.it.w));for(const s of g.loose)r2.push(arow(s,g.label,'(no walk item)'))}
  if(r2.length>3)W(r2,[26,34,8,18,44,50,22,90,7,9,12,9,9],'ASC activities');
  const off=v.off.slice(0,v.quick?10:5000);if(off.length){const r3=[['Off site: raise at the meeting. Engineering, procurement, approvals and milestones in ASC’s file that hold up the site.'],[],ah];for(const s of off)r3.push(arow(s,'Off site',''));W(r3,[10,6,8,18,44,50,22,90,7,9,12,9,9],'Off site')}
  const P=PL.paths,als=al=>al.filter(z=>z.lv).map(z=>z.s).join(', '),alt=al=>al.filter(z=>z.t).map(z=>z.t).join(' ');
  if(P&&P.alerts.length){const ra=[[`Path alerts for the walk of ${fD(PL.sum.nw)}. Yardstick: the critical path of the approved baseline. Under test: ${P.lp.name} in its update with data date ${fD(PL.sum.dd)}.`],[],['Level','Alert','About']];
    for(const z of P.alerts)ra.push([z.lv===2?'Red':z.lv===1?'Check':'Note',z.t,z.go==='bc'?'Baseline critical path':z.go==='lp'?P.lp.name:z.go==='ms'?'Milestones in ASC’s update':'ASC’s float']);W(ra,[8,150,28],'Path alerts')}
  if(P&&P.bc.n){const rb=[['Critical path of the approved baseline: the walk items the baseline holds critical, building by building, in baseline date order. Yardstick: the baseline. Under test: what ASC claims.'],[],
      ['Building','Stage','Step','Walk item','Level','Element','Location','Baseline start','Baseline finish','Baseline % by this walk','ASC claims %','ASC forecast finish','Walk %','Walk date','Status on the walk','Days past baseline finish','Alerts','What it means','Seen on site %','Notes']];
    for(const ln of P.bc.lanes)for(const g of ln.stages)for(const s of g.all){const it=s.it,r=s.r,k=s.k;rb.push([ln.b,g.label+(g.sub?' · '+g.sub:''),s.done?'':s.no,it.w,it.l,it.e||'',it.loc||'',fD(it.bs),fD(it.bf),k.p==null?'':R(k.p),r.cl==null?'':R(r.cl),r.g&&r.g.fin?fD(r.g.fin):'',r.L?R(r.L.p):'',r.L?fD(r.Lw)+(r.L.rec?' record':''):'',k.st||'',k.late||'',als(s.al),alt(s.al),'',''])}
    W(rb,[12,26,6,44,8,14,22,11,11,10,9,11,8,14,16,10,44,90,10,30],'Baseline critical path')}
  if(P&&P.lp.steps.length){const rl=[[`${P.lp.name} in its update with data date ${fD(PL.sum.dd)}: the open steps in ASC’s own order. This is ASC’s statement, not the yardstick.`],[],
      ['Step','Stage','Activity ID','Activity','Place or WBS','ASC status','ASC %','ASC earlier %','Start','Finish','ASC earlier finish','Finish moved (d)','Float (d)','Alerts','What it means','Walk item','Baseline critical','Seen on site %','Notes']];
    for(const g of P.lp.stages)for(const s of g.steps){const a=s.a,pa=s.pa;rl.push([s.no,g.label+(g.sub?' · '+g.sub:''),a.i,a.n,s.plab,a.s==='A'?'In progress':'Not started',a.pc,pa?pa.pc:'',fD(a.as||a.fs),fD(a.ff),pa?fD(pa.ff):'',pa&&a.ff&&pa.ff?dd(a.ff,pa.ff):'',a.tf==null?'':a.tf,als(s.al),alt(s.al),s.its[0]?s.its[0].w:'',s.its.length?(s.cp?'Yes':'No'):'','',''])}
    W(rl,[6,34,20,48,30,12,7,9,11,11,12,9,9,44,90,34,9,10,30],'ASC longest path')}
  if(P&&P.ms.list.length){const rm=[['Contract and control milestones still open in ASC’s update, in date order. Float below zero means ASC’s own file shows the milestone later than its required date.'],[],['Milestone ID','Milestone','ASC date','ASC earlier date','Moved (d)','Float (d)','On the longest path','WBS']];
    for(const s of P.ms.list){const a=s.a;rm.push([a.i,a.n,fD(a.ff),s.pa?fD(s.pa.ff):'',s.mv||'',a.tf==null?'':a.tf,a.dp?'Yes':'',(a.w||[]).join(' > ')])}
    W(rm,[20,70,11,13,9,9,10,50],'ASC milestones')}
  XLSX.writeFile(wb,`Uptown_${v.quick?'Quick':'Deep'}_Walk_Plan_${PL.sum.nw}.xlsx`)}

/* ---- events ---- */
document.addEventListener('change',e=>{const t=e.target;if(t.id==='plfile'){const f=[...t.files];t.value='';upload(f);return}
  if(t.id==='plcur'){PL.cur=t.value;PL.prev=prevOf(PL.cur);refresh();return}
  if(t.id==='plprev'){PL.prev=t.value;refresh();return}});
document.addEventListener('input',e=>{if(e.target.id==='flq'){PL.o.fq=e.target.value;clearTimeout(PL.qt);PL.qt=setTimeout(()=>{const p=e.target.selectionStart;render();const q=$('#flq');if(q){q.focus();try{q.setSelectionRange(p,p)}catch(x){}}},250);return}if(e.target.id==='plq'){PL.o.q=e.target.value;clearTimeout(PL.qt);PL.qt=setTimeout(()=>{const p=e.target.selectionStart;render();const q=$('#plq');if(q){q.focus();try{q.setSelectionRange(p,p)}catch(x){}}},250)}});
document.addEventListener('submit',e=>{if(e.target.id!=='plnx')return;e.preventDefault();const s=PL.cs,it=s&&s.items[0];if(!it)return;const f=e.target.elements;
  const nx={t:f.t.value.trim(),c:f.c.value.trim(),o:f.o.value.trim(),d:f.d.value||'',aid:s.id||''};if(!nx.t&&!nx.c&&!nx.d){toast('Fill at least the trade, the constraint or the date.');return}
  setEntry(it.r,{nx,aid:s.id||undefined});toast('Hand-over saved. It comes back on next Wednesday’s plan.');$('#plov').classList.remove('show')});
document.addEventListener('click',e=>{const t=e.target.closest('button,[data-plx]');if(!t)return;
  if(t.dataset.plx!==undefined||t.id==='plov'){$('#plov').classList.remove('show');return}
  if(t.dataset.plm){PL.o.mode=t.dataset.plm;PL.open={};render();return}if(t.dataset.plb){PL.o.b=t.dataset.plb;render();return}if(t.dataset.plk){PL.o.cat=t.dataset.plk;render();return}if(t.dataset.pls){PL.o.sort=t.dataset.pls;render();return}
  if(t.dataset.flb){PL.o.fb=t.dataset.flb;PL.fo={};render();return}if(t.dataset.flf){PL.o.ff=t.dataset.flf;render();return}
  if(t.dataset.flo!==undefined){PL.fo=PL.fo||{};PL.fo[t.dataset.flo]=!PL.fo[t.dataset.flo];render();return}if(t.id==='flxl'){floorsXL();return}
  if(t.dataset.plo!==undefined){PL.open[t.dataset.plo]=!PL.open[t.dataset.plo];render();return}
  if(t.dataset.pla!==undefined){PL.acts[t.dataset.pla]=!PL.acts[t.dataset.pla];render();return}
  if(t.dataset.pll!==undefined){PL.loose[t.dataset.pll]=!PL.loose[t.dataset.pll];render();return}
  if(t.id==='ploffm'){PL.offN+=50;render();return}
  if(t.dataset.pts!==undefined){PL.pst[t.dataset.pts]=!PL.pst[t.dataset.pts];render();return}
  if(t.dataset.ptg){const id=t.dataset.ptg;if(PL.o.mode!=='paths'){PL.o.mode='paths';render()}setTimeout(()=>{const el=document.getElementById('pth-'+id);if(el)el.scrollIntoView({block:'start'})},30);return}
  if(t.dataset.pl4k){const k=t.dataset.pl4k;$('#plov').classList.remove('show');show('4d');D4.focusKey(k,t.dataset.pw==='bc'?'C':'L');return}
  if(t.id==='pl4lp'||t.id==='pl4bc'){show('4d');D4.setMode(t.id==='pl4bc'?'C':'L');return}
  if(t.id==='plfc'){PL.o.mode='deep';PL.o.cat='crit';PL.o.b='All';render();window.scrollTo({top:0,behavior:'smooth'});return}
  if(t.id==='plre'){refresh();return}
  const ck=t.dataset.plc||t.dataset.pl;if(ck){if(ck.startsWith('R:'))openRow(ck);else openCmp(ck);return}
  if(t.dataset.plw){$('#plov').classList.remove('show');ui.due=false;openItem(t.dataset.plw);return}
  if(t.dataset.pl4){const k4=t.dataset.pl4,x=k4.startsWith('R:')?PL.rowAll.get(k4.slice(2)):PL.stops.find(s=>s.key===k4)||PL.xs[k4];$('#plov').classList.remove('show');publish();show('4d');if(x&&x.keys[0])D4.focusKey(x.keys[0],'W');return}
  if(t.id==='pl4all'){publish();show('4d');D4.setMode('W');return}
  if(t.id==='plxl'){excel();return}});
async function takeShared(){const q=new URLSearchParams(location.search).get('share');if(!q)return;
  try{history.replaceState(null,'',location.pathname+location.hash)}catch(e){}
  if(q==='none'){setTimeout(()=>toast('Open the app once from its icon, then share the file again.'),400);return}
  const files=[];try{const c=await caches.open('share-in');for(const r of await c.keys()){const res=await c.match(r);if(res){const b=await res.blob();files.push(new File([b],decodeURIComponent(res.headers.get('x-name')||'shared.xer'),{type:b.type}))}await c.delete(r)}}catch(e){}
  if(!files.length){setTimeout(()=>toast('The shared file did not arrive. Share it again.'),400);return}
  try{show('plan')}catch(e){}upload(files)}
try{window.SW&&SW.ready.then(()=>setTimeout(takeShared,0))}catch(e){}
return{render:tab,bg,tagAct,readXER,compute,view,PL,openStage,kindOf,upload}})();
