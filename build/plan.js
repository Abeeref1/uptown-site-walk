/* ---------- walk planner: ASC's programme issue vs the walk and the previous issue ---------- */
const PLAN_UI=(()=>{
const PL={list:null,docs:{},cur:'',prev:'',stops:[],sum:null,busy:'',err:'',note:'',o:{mode:'quick',b:'All',cat:'all',sort:'pri',q:''},open:{},offN:30,cs:null};
const GEN=new Set(['works','work','level','levels','area','areas','floor','installation','install','final','first','second','third','fix','tower','zone','podium','basement','complete','completion','general','including','other','room','rooms','services','system','systems','testing','with','from','grid']),QUICK=12,QF=4,PODL=['B3','B2','B1','GF','P01','P02','P03','P04','P05'],ZP=['Z5A','Z5B','Z1','Z3','Z4','Z2'];
const XLSX_URL='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const CATS={claim:'Claim to verify',crit:'Critical',open:'Open from last walk',missed:'Missed or moved',odd:'Unusual progress',gone:'Disappeared'};
const VERIFY={claim:'Compare the percentages and their dates. Where ASC reports far more than the team recorded, or reports a finish, check what is installed and ask for the inspection or handover reference.',
  crit:'Check the workface, access, outstanding approvals and remaining duration. Ask: can the next trade start here?',
  open:'Revisit the same location and check whether the agreed action was carried out.',
  missed:'Check finishes due by the next walk, starts and finishes the last issue promised that did not happen, forecasts pushed back, and activities reopened after a reported finish.',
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
function parseSheet(wb){const ws=wb.Sheets[wb.SheetNames[0]],rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
  let hi=-1;for(let i=0;i<Math.min(rows.length,30);i++)if(rows[i].some(c=>/^activity id$|^task code$/i.test(String(c).trim()))){hi=i;break}
  if(hi<0)throw new Error('Could not find an "Activity ID" column. Export the layout with Activity ID, Activity Name, Start, Finish and % Complete.');
  const H=rows[hi].map(c=>String(c).trim()),col=re=>H.findIndex(h=>re.test(h));
  const C={i:col(/^activity id$|^task code$/i),n:col(/^activity name$|^task name$/i),w:col(/^wbs( name| path)?$/i),s:col(/^start$|^forecast start$|^early start$|^remaining early start$/i),f:col(/^finish$|^forecast finish$|^early finish$|^remaining early finish$/i),
    as:col(/^actual start$/i),af:col(/^actual finish$/i),pc:col(/^(activity |physical |duration |schedule )?% complete$|^physical %/i),tf:col(/^total float/i),st:col(/^activity status$|^status$/i),cr:col(/^critical$/i),pr:col(/^predecessors$/i),bs:col(/^(planned|target|bl project) start$/i),bf:col(/^(planned|target|bl project) finish$/i)};
  if(C.n<0||(C.s<0&&C.f<0))throw new Error('The file needs at least Activity ID, Activity Name, Start and Finish columns.');
  let ddv=null;for(let i=0;i<hi;i++)for(let j=0;j<rows[i].length;j++)if(/data date/i.test(String(rows[i][j]))){const v=pdate(rows[i][j+1])||pdate(String(rows[i][j]).replace(/.*data date[:\s]*/i,''));if(v)ddv=v.d}
  const acts=[];
  for(let r=hi+1;r<rows.length;r++){const R=rows[r],id=String(R[C.i]||'').trim();if(!id||!R[C.n])continue;
    const S=C.s>=0?pdate(R[C.s]):null,F=C.f>=0?pdate(R[C.f]):null,AS=C.as>=0?pdate(R[C.as]):null,AF=C.af>=0?pdate(R[C.af]):null;
    let pc=C.pc>=0?parseFloat(String(R[C.pc]).replace('%','')):NaN;if(!isNaN(pc)&&pc<=1&&String(R[C.pc]).indexOf('%')<0&&!/%/.test(H[C.pc]+''))pc=pc*100;if(isNaN(pc))pc=0;
    const stx=C.st>=0?String(R[C.st]):'';const as=(AS&&AS.d)||(S&&S.a?S.d:null),af=(AF&&AF.d)||(F&&F.a?F.d:null);
    const st=/complete/i.test(stx)||af?'C':/progress|active|started/i.test(stx)||as?'A':'N';if(st==='C')pc=100;
    const tf=C.tf>=0&&String(R[C.tf]).trim()!==''?parseFloat(String(R[C.tf]).replace(/[^\d.\-−]/g,'').replace('−','-')):null;
    const crx=C.cr>=0?String(R[C.cr]):'';
    acts.push({i:id,n:String(R[C.n]),w:C.w>=0?String(R[C.w]).split(/\s*>\s*|\s*\/\s*/).filter(Boolean):[],s:st,pc:Math.round(pc),as,af,fs:as||(S&&S.d)||null,ff:af||(F&&F.d)||null,
      ps:C.bs>=0?(pdate(R[C.bs])||{}).d||null:null,pf:C.bf>=0?(pdate(R[C.bf])||{}).d||null:null,tf:st==='C'||tf==null||isNaN(tf)?null:tf,
      cr:st!=='C'&&(/^(y|yes|true|1)$/i.test(crx.trim())||(tf!=null&&!isNaN(tf)&&tf<=0))?1:0,ty:'',pr:C.pr>=0?String(R[C.pr]).split(/[,;]\s*/).map(x=>x.trim().split(/\s+/)[0]).filter(Boolean):[]})}
  return{acts,proj:'',dd:ddv||isoD(today()),src:'xlsx'}}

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
/* a place is one stop on the walk: a building and a level, or a WBS branch when the model has no place for it */
const lvLab=l=>/^L\d\d$/.test(l)?'Level '+(+l.slice(1)):l==='Facade'?'Façade':l;
function placeOf(s){const k=s.keys[0];
  if(k){const p=k.split('/');if(p[0]==='SITE')return['Site','External'];if(p[0]==='BR')return['Podium','Bridges to Tower 2'];if(p[0]==='POD')return['Podium',p[1]==='ALL'?'Facade':'Roof and terraces'];
    return[/^B\d$/.test(p[1])?'Basement':p[0]==='T3'||p[0]==='Z1'?'Tower 3':p[0]==='T4'||p[0]==='Z2'?'Tower 4':'Podium',p[1]==='VT'?'Lifts':p[2]==='FAC'?'Facade':p[1]==='ROOF'?'Roof':p[1]]}
  const it=s.items[0];if(it)return[it.b==='Tower 2'||/^Zone/.test(it.b)?'Podium':it.b,it.l];
  return['Not matched',((s.act||s.pa||{}).w||[]).slice(0,3).join(' > ')||'Other site work']}

/* ---- the checks ---- */
function nextWed(dd){let t=today();const x=dd?new Date(dd+'T00:00:00'):null;if(x&&!isNaN(x)&&x>t)t=x;const d=(3-t.getDay()+7)%7;return new Date(t.getTime()+d*DAY)}
function itemsByKey(){const m={};for(const it of ALL())for(const k of D4.keysOf(it))(m[k]=m[k]||[]).push(it);return m}
function team(items,wk){let n=0,s=0,w=null,rec=null;for(const it of items){const L=latest(it,wk);if(!L)continue;if(L.rec){rec=rec==null?L.p:rec;continue}n++;s+=L.p;if(!w||L.w>w)w=L.w}return n?{p:s/n,w,n}:rec!=null?{p:rec,w:'2026-11-13',n:0,rec:true}:null}
function score(rs){const w=rs.map(r=>r.w).sort((a,b)=>b-a);return Math.round(w.reduce((s,x,i)=>s+x/Math.pow(2,i),0))}
const prOf=s=>s>=80?1:s>=55?2:3;
function compute(cur,prev){const c=ctx(),wk=c.wkKey,ddc=cur.meta.dd,ddp=prev?prev.meta.dd:null,nw=nextWed(ddc),nwI=isoD(nw),look=isoD(new Date(nw.getTime()+14*DAY)),IBK=itemsByKey(),stops=[],byItem={};
  const back=n=>{const x=ds(ddc);return x?isoD(new Date(x.getTime()-n*DAY)):''},wkAgo=back(7),recent=back(45),gapD=ddp?dd(ddc,ddp)||0:0;
  const itemsOf=(keys,name)=>{const s=new Set(),o=[];for(const k of keys)for(const it of IBK[k]||[])if(!s.has(it.r)){s.add(it.r);o.push(it)}
    if(!name||o.length<3)return o;const tk=String(name).toLowerCase().match(/[a-z]{4,}/g)||[],w=tk.filter(x=>!GEN.has(x));if(!w.length)return o;
    const hit=o.filter(it=>{const t=(it.w+' '+(it.e||'')+' '+(it.loc||'')).toLowerCase();return w.some(x=>t.includes(x.slice(0,6)))});return hit.length?hit:o};
  // how tight the programme is: the longest path if P6 marked it, otherwise the lowest float
  let minTF=null,hasDP=false,nDP=0,nNeg=0,nSite=0,nLoc=0,matched=0,added=0,fin=0,crit=0,reopen=0,pushed=0;
  for(const a of cur.acts){a.site=siteOf(a);if(a.site){nSite++;if(a.k.length)nLoc++}if(a.s==='C')continue;if(a.cr)crit++;if(a.dp){hasDP=true;nDP++}if(a.tf!=null){if(minTF==null||a.tf<minTF)minTF=a.tf;if(a.tf<=0)nNeg++}}
  const edge=minTF==null?null:minTF+(minTF<0?5:0);
  const tierOf=a=>!a||a.s==='C'?0:a.dp||(!hasDP&&edge!=null&&a.tf!=null&&a.tf<=edge&&a.tf<=0)?1:a.cr||(a.tf!=null&&a.tf<=0)?2:a.tf!=null&&a.tf<=10?3:0;
  if(!hasDP)for(const a of cur.acts)if(tierOf(a)===1)nDP++;
  for(const a of cur.acts){const items=a.site&&a.k.length?itemsOf(a.k,a.n):[],pa=prev?prev.by[a.i]||null:null,rs=[],T=tierOf(a),tb=T===1?14:T===2?8:0;if(items.length)matched++;if(prev&&!pa)added++;
    const newFin=a.s==='C'&&(pa?pa.s!=='C':!prev&&!!a.af&&a.af>wkAgo&&a.af<=ddc);if(pa&&pa.s!=='C'&&a.s==='C')fin++;
    // 1 claim to verify: against the walk, and anything reported finished since the last issue
    const tm=items.length?team(items,wk):null;let said=false;
    if(tm&&!tm.rec){const g=a.pc-tm.p;if(g>=20){said=true;rs.push({c:'claim',w:58+Math.min(30,g/3)+(a.pc>=100?10:0),t:`ASC reports ${a.pc}% (data date ${fD(ddc)}). Team recorded ${Math.round(tm.p)}% on ${fD(tm.w)}.${a.pc>=100?' Ask for the inspection or handover reference.':''}`})}
      else if(g<=-20)rs.push({c:'claim',w:24,t:`ASC reports only ${a.pc}% but the team recorded ${Math.round(tm.p)}% on ${fD(tm.w)}. ASC's programme may not be updated here.`})}
    else if(tm&&tm.rec&&a.pc-tm.p>=40){said=true;rs.push({c:'claim',w:30,t:`ASC reports ${a.pc}%. Mace record of ${fD(tm.w)} showed ${Math.round(tm.p)}% and the team has not walked it since. Walk it to confirm.`})}
    if(newFin&&a.site&&!said){const lp=pa?pa.dp:a.dp,wasCr=lp||(pa&&pa.cr);
      rs.push({c:'claim',w:30+(lp?24:wasCr?16:0)+(pa&&pa.pc<50?10:0),t:pa?`Reported finished ${fD(a.af)} since the last issue (it was ${pa.pc}% on ${fD(ddp)})${lp?', on the longest path':wasCr?', critical':''}. Confirm it is complete on site${wasCr?' and ask for the inspection reference':''}.`:`Reported finished ${fD(a.af)}, in the week before the data date${lp?', on the longest path':''}. Confirm it is complete on site.`})}
    // 2 critical: longest path first, then by how far the float has gone negative
    if(T&&T<3&&(a.s==='A'||!a.fs||a.fs<=look)){const nc=!!(prev&&pa&&pa.s!=='C'&&!pa.cr&&!pa.dp),depth=minTF!=null&&minTF<0&&a.tf!=null&&a.tf<0?Math.round(18*Math.min(1,a.tf/minTF)):0;
      rs.push({c:'crit',w:(T===1?70:36+depth)+(nc?16:0)+(a.s==='A'?6:0),nx:a.site?1:0,
        t:`${nc?'Newly critical since the last issue'+(pa.tf!=null?` (float was ${pa.tf} d)`:'')+'. ':''}${T===1?(a.dp?'On the longest path':'On the critical path, lowest float in the programme'):'Critical'}${a.tf!=null?`, float ${a.tf} d`:''}${T===2&&minTF!=null&&minTF<0?` (worst is ${minTF} d)`:''}. ${a.s==='A'?`In progress at ${a.pc}%`:'Starts '+fD(a.fs)}, finish ${fD(a.ff)}.`})}
    // 4 missed or moved
    if(a.s!=='C'){let told=false;const near=a.s==='A'||(!!a.fs&&a.fs<=look);
      // a finish that was reported and then taken back is the strongest sign that a claim was wrong
      if(pa&&pa.s==='C'){told=true;reopen++;rs.push({c:'missed',w:82+tb,t:`Reopened: the last issue reported it finished on ${fD(pa.af)}. Now it is back to ${a.pc}%${a.ff?', forecast finish '+fD(a.ff):''}. Ask what was actually done.`})}
      else if(pa&&pa.ff&&pa.ff<=ddc){told=true;rs.push({c:'missed',w:42+tb,t:`The last issue said it would finish ${fD(pa.ff)}. Still open at ${a.pc}%${a.ff?', now forecast '+fD(a.ff):''}.`})}
      else if(pa&&pa.s==='N'&&a.s==='N'&&pa.fs&&pa.fs<=ddc){told=true;rs.push({c:'missed',w:34+tb,t:`The last issue said it would start ${fD(pa.fs)}. Not started${a.fs?', now forecast '+fD(a.fs):''}.`})}
      if(a.ff&&a.ff<=nwI)rs.push({c:'missed',w:(a.ff<ddc?52:44)+tb,t:a.ff<ddc?`Forecast finish ${fD(a.ff)} is before the data date and it is still open (${a.pc}%).`:`Due to finish by ${fD(nwI)} (forecast ${fD(a.ff)}), now at ${a.pc}%.`});
      else if(!told&&pa&&pa.ff&&a.ff){const mv=dd(a.ff,pa.ff);if(mv>=7){pushed++;if(near)rs.push({c:'missed',w:30+Math.min(30,mv/7*5)+tb,t:`Finish pushed ${mv} days: ${fD(pa.ff)} in the last issue, now ${fD(a.ff)}.`})}}}
    // 5 unusual progress or sequencing
    if(pa){const gain=a.pc-pa.pc,lin=d=>{if(!pa.fs||!pa.ff)return null;const t0=ds(pa.fs),t1=ds(pa.ff),x=ds(d);return x<=t0?0:x>=t1?100:100*(x-t0)/(t1-t0)},e1=lin(ddp),e2=lin(ddc),exp=e1==null||e2==null?0:Math.max(0,e2-e1);
      if(a.site&&!newFin&&gain>=25&&gain-exp>=20)rs.push({c:'odd',w:40+Math.min(25,(gain-exp)/4),t:`Jumped ${gain} points in one issue (${pa.pc}% to ${a.pc}%) when the last issue planned about ${Math.round(exp)} points. Recount on site.`});
      else if(a.site&&gain<=-1&&pa.s!=='C')rs.push({c:'odd',w:36,t:`Progress went down: ${pa.pc}% to ${a.pc}%. Ask why.`});
      else if(gain===0&&a.s==='A'&&pa.s==='A'&&T&&T<3&&gapD>=5)rs.push({c:'odd',w:T===1?46:36,t:`No progress since the last issue: still ${a.pc}% after ${gapD} days, on critical work. Check if it has stopped.`})}
    if((a.as&&a.as>ddc)||(a.af&&a.af>ddc))rs.push({c:'odd',w:46,t:`Actual ${a.af&&a.af>ddc?'finish '+fD(a.af):'start '+fD(a.as)} is after the data date ${fD(ddc)}.`});
    // work reported while the activity before it is still open: one of the two is wrong
    if(a.site&&a.s!=='N'&&a.pr.length&&(a.s==='A'||newFin||(a.af&&a.af>=recent))){const bad=a.pr.map(x=>cur.by[x]).filter(p=>p&&p.s!=='C'&&(p.s==='N'||a.pc-p.pc>=40)).sort((x,y)=>x.pc-y.pc);
      if(bad.length){const p0=bad[0],was=`its predecessor ${p0.i} (${String(p0.n).slice(0,60)}) is ${p0.s==='N'?'not started':'only at '+p0.pc+'%'}${bad.length>1?`, and ${bad.length-1} more`:''}`;
        rs.push(a.s==='A'?{c:'odd',w:p0.s==='N'?38:28,t:`In progress at ${a.pc}% while ${was}. Check which one is right.`}:{c:'odd',w:p0.s==='N'?46:38,t:`Reported finished ${fD(a.af)} while ${was}. Check which one is right.`})}}
    if(a.su)rs.push({c:'odd',w:40+tb,t:`Suspended since ${fD(a.su)} and not resumed.`});
    if(!rs.length)continue;
    const st={key:'A:'+a.i,id:a.i,act:a,pa,items,keys:a.k,rs,tm,site:a.site,tier:T};stops.push(st);for(const it of items)(byItem[it.r]=byItem[it.r]||[]).push(st)}
  // 6 disappeared
  let gone=0;if(prev)for(const pa of prev.acts){if(cur.by[pa.i])continue;gone++;if(pa.s==='C')continue;
    const gs=siteOf(pa);stops.push({key:'G:'+pa.i,id:pa.i,act:null,pa,items:gs&&pa.k.length?itemsOf(pa.k,pa.n):[],keys:pa.k,site:gs,tier:0,rs:[{c:'gone',w:pa.dp?66:pa.cr?58:pa.s==='A'?40:26,t:`In the last issue${pa.dp?' on the longest path':pa.cr?' as critical':''} (${pa.pc}%, finish ${fD(pa.ff)}) but not in this one.`}]})}
  // 3 open from the last walk: notes on late items and next-trade promises not checked since
  for(const it of ALL()){const h=hist(it);let fw=null;for(const w of Object.keys(h).sort()){const e=h[w];if(!e)continue;const k=CALC.get(it.r)||{};if(e.nx||(e.c&&(k.esc==='ESCALATE'||k.st==='Behind')))fw=w}
    if(!fw)continue;const later=Object.keys(h).some(w=>w>fw&&h[w]&&(h[w].p!=null||h[w].c));if(later)continue;const e=h[fw],rs=[];
    if(e.nx){const due=e.nx.d&&e.nx.d<=nwI;rs.push({c:'open',w:due?66:50,t:`Promised on ${fD(fw)}: ${e.nx.t||'next trade'} can start ${e.nx.d?'by '+fD(e.nx.d):'soon'}${e.nx.o?' (owner '+e.nx.o+')':''}${e.nx.c?'. Constraint: '+e.nx.c:''}. Check it happened.`})}
    if(e.c)rs.push({c:'open',w:48,t:`Finding on ${fD(fw)}: "${String(e.c).slice(0,140)}"${e.aid?` (activity ${e.aid})`:''}. Check the agreed action.`});
    const host=(byItem[it.r]||[]).sort((x,y)=>score(y.rs)-score(x.rs))[0];
    if(host)host.rs.push(...rs);else{const lost=e.aid&&!cur.by[e.aid];stops.push({key:'I:'+it.r,id:e.aid||'',act:e.aid?cur.by[e.aid]||null:null,pa:prev&&e.aid?prev.by[e.aid]||null:null,items:[it],keys:D4.keysOf(it),site:true,tier:0,
      rs:rs.map(r=>lost?{...r,t:r.t+` Activity ${e.aid} is not in this programme.`}:r)})}}
  for(const s of stops){s.rs.sort((a,b)=>b.w-a.w);s.score=score(s.rs);s.pr=prOf(s.score);s.top=CATS[s.rs[0].c];s.crit=s.rs.some(r=>r.nx);
    if(s.site){const P=placeOf(s);s.b=P[0];s.lv=P[1];s.pl=P[0]+'|'+P[1];s.plab=P[0]==='Not matched'?P[1]:P[0]+' · '+lvLab(P[1])}else{s.b='Off site';s.lv='';s.pl='';s.plab='Off site'}}
  stops.sort((a,b)=>b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0));
  const m=cur.meta||{};
  PL.sum={n:cur.acts.length,site:nSite,loc:nLoc,matched,crit,hasDP,nDP,neg:nNeg,minTF,added,gone,fin,reopen,pushed,dd:ddc,pdd:ddp,nw:nwI,prevN:prev?prev.acts.length:0,proj:m.proj,prevProj:prev?prev.meta.proj:'',
    projects:m.projects||1,end:m.fin||'',late:m.fin&&m.pfin?dd(m.fin,m.pfin):null};
  return stops}

/* ---- view: findings are grouped into places. One place is one stop on the walk. ---- */
const bOrd=b=>{const i=BUILD.indexOf(b);return i<0?90:i},lOrd=l=>{const i=LORD.indexOf(l);return i<0?90:i};
function hit(s){const o=PL.o;if(o.cat!=='all'&&!s.rs.some(r=>r.c===o.cat))return false;
  if(o.q){const q=o.q.toLowerCase(),a=s.act||s.pa||{};if(!(s.id+' '+(a.n||'')+' '+s.plab+' '+(a.w||[]).join(' ')+' '+s.items.map(i=>i.w).join(' ')).toLowerCase().includes(q))return false}return true}
const byRank=(a,b)=>(a.tier===1?0:1)-(b.tier===1?0:1)||b.score-a.score;
function group(list){const m=new Map();for(const s of list){let g=m.get(s.pl);if(!g)m.set(s.pl,g={id:s.pl,b:s.b,l:s.lv,label:s.plab,finds:[]});g.finds.push(s)}
  const out=[...m.values()];for(const g of out){g.pr=g.finds[0].pr;g.tier=g.finds.some(s=>s.tier===1)?1:g.finds.some(s=>s.tier===2)?2:0;g.crit=g.finds.some(s=>s.crit);
    g.score=Math.round(g.finds.slice(0,6).reduce((t,s,i)=>t+s.score/Math.pow(2,i),0))}
  return out.sort(byRank)}
// the quick walk: the longest path first (one stop per building, its levels together), then the worst place in every building, then the next worst, never more than a third from one building
function pickQuick(places){const out=[],per={},used=new Set(),cap=Math.max(2,Math.ceil(QUICK/3)),lp={};
  for(const g of places)if(g.tier===1){const m=lp[g.b]||(lp[g.b]={id:'LP|'+g.b,b:g.b,l:g.l,ls:[],finds:[],lp:1});m.ls.push(g.l);m.finds.push(...g.finds);used.add(g)}
  for(const m of Object.values(lp)){m.finds.sort((a,b)=>(a.tier===1?0:1)-(b.tier===1?0:1)||b.score-a.score);m.ls.sort((a,b)=>lOrd(a)-lOrd(b));
    m.label=`${m.b} · longest path: ${m.ls.map(lvLab).join(', ')}`;m.pr=1;m.tier=1;m.crit=true;m.score=1e4+m.finds[0].score;m.show=Math.max(QF,Math.min(8,m.finds.filter(s=>s.tier===1).length));out.push(m);per[m.b]=1}
  const rest=places.filter(g=>!used.has(g));
  for(const g of rest)if(!per[g.b]&&g.b!=='Not matched'){per[g.b]=1;out.push(g)}
  for(const g of rest){if(out.length>=QUICK)break;if(out.includes(g)||(per[g.b]||0)>=cap)continue;per[g.b]=(per[g.b]||0)+1;out.push(g)}
  for(const g of rest){if(out.length>=QUICK)break;if(!out.includes(g))out.push(g)}
  return out.slice(0,QUICK).sort(byRank)}
function view(){const o=PL.o,fs=PL.stops.filter(hit),site=fs.filter(s=>s.site&&(o.b==='All'||s.b===o.b)),off=o.b==='All'||o.b==='Off site'?fs.filter(s=>!s.site):[];
  const all=group(site),quick=o.mode==='quick';let places=quick?pickQuick(all):all;
  if(o.sort==='route')places=places.slice().sort((a,b)=>bOrd(a.b)-bOrd(b.b)||lOrd(a.l)-lOrd(b.l)||b.score-a.score);
  return{places,off,quick,nAll:all.length,nFind:site.length}}
const shownIn=(g,quick)=>PL.open[g.id]?g.finds:g.finds.slice(0,g.show||(quick?QF:8));
function publish(v){v=v||(PL.sum?view():{places:[]});const by={};for(const g of v.places)for(const s of g.finds)for(const k of s.keys){const w=by[k]||(by[k]={pr:3,stops:[]});w.pr=Math.min(w.pr,s.pr);w.stops.push(s)}
  const cm=(PL.list||[]).find(x=>x.id===PL.cur);window.PLAN={byKey:by,n:v.places.length,issue:cm?`${cm.name}, data date ${fD(cm.dd)}`:''};try{D4.draw()}catch(e){}}
const locTxt=s=>s.items.length?s.items.slice(0,2).map(i=>`${i.b} · ${i.l} · ${i.w}`).join('; ')+(s.items.length>2?` (+${s.items.length-2} more)`:''):s.keys.length?s.keys.slice(0,2).map(keyLabel).join('; ')+(s.keys.length>2?` (+${s.keys.length-2})`:''):s.site?'Site work, not placed on the model':'Off site: raise at the meeting';
const PIN='<svg class="ic" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
function fcard(s){const a=s.act||s.pa||{};
  return`<li class="plf"><div class="plfh"><span class="pp p${s.pr}">P${s.pr}</span>${s.id?`<b class="aid">${esc(s.id)}</b>`:'<b class="aid">Walk item</b>'}<span class="an">${esc(a.n||(s.items[0]||{}).w||'')}</span>${s.tier===1?'<span class="crt">Longest path</span>':s.tier===2?'<span class="crt c2">Critical</span>':''}${s.act&&s.act.how==='name'&&s.keys.length?'<span class="src">(placed by name)</span>':''}</div>
  ${s.site?'':`<p class="src plw">${esc((a.w||[]).slice(0,3).join(' > '))}</p>`}
  <ul class="plr">${s.rs.map(r=>`<li><span class="tg t-${r.c}">${CATS[r.c]}</span>${esc(r.t)}</li>`).join('')}</ul>
  <div class="tools"><button class="btn${s.site?' pur':''}" type="button" data-plc="${esc(s.key)}">${s.site?'Compare and fill':'Compare'}</button>${s.items[0]?`<button class="btn" type="button" data-plw="${esc(s.items[0].r)}">Walk it</button>`:''}${s.keys[0]?`<button class="btn" type="button" data-pl4="${esc(s.key)}">See in 4D</button>`:''}</div></li>`}
function pcard(g,i,quick){const list=shownIn(g,quick),n=g.finds.length,cc={};for(const s of g.finds)for(const c of new Set(s.rs.map(r=>r.c)))cc[c]=(cc[c]||0)+1;
  return`<article class="plc p${g.pr}"><div class="plt"><span class="pp p${g.pr}">P${g.pr}</span><b class="aid">Stop ${i+1}</b><span class="an">${esc(g.label)}</span>${g.tier===1?'<span class="crt">Longest path</span>':''}</div>
  <div class="ploc">${PIN}<span>${n} to check here: ${Object.keys(CATS).filter(c=>cc[c]).map(c=>`${cc[c]} ${CATS[c].toLowerCase()}`).join(' · ')}</span></div>
  <ul class="plfs">${list.map(fcard).join('')}</ul>
  ${n>list.length?`<button class="btn" type="button" data-plo="${esc(g.id)}">Show all ${n} here</button>`:PL.open[g.id]&&n>(g.show||(quick?QF:8))?`<button class="btn" type="button" data-plo="${esc(g.id)}">Show fewer</button>`:''}</article>`}
function offBox(v){if(!v.off.length)return'';const lim=v.quick?10:PL.offN,l=v.off.slice(0,lim);
  return`<div class="box ploff"><div class="hd"><h2>Off site: raise at the meeting (${v.off.length})</h2><span class="src">Engineering, procurement, approvals and milestones. They cannot be walked, but they hold up the site. Worst first.</span></div>
  <ul class="plfs">${l.map(fcard).join('')}</ul>${v.off.length>l.length?(v.quick?`<p class="src">Showing the top ${l.length}. Switch to Deep walk for all ${v.off.length}.</p>`:`<button class="btn" type="button" id="ploffm">Show ${Math.min(50,v.off.length-l.length)} more</button>`):''}</div>`}
let busyT=0;
function busy(m){PL.busy=m;render()}
function busyP(m){PL.busy=m;const now=Date.now();if(now-busyT<200)return;busyT=now;const e=$('#v-plan .plbusy');if(e)e.textContent=m;else render()}
function render(){const v=$('#v-plan');if(!v)return;if(!PL.list&&!PL.busy){PL.busy='Loading…';loadList().then(refresh).catch(e=>{PL.busy='';PL.err=e.message;render()})}
  const L=PL.list||[],opt=sel=>L.map(x=>`<option value="${esc(x.id)}" ${x.id===sel?'selected':''}>${esc(fD(x.dd))} · ${esc(x.name)}</option>`).join('');
  const S=PL.sum,o=PL.o,all=PL.stops,cnt=c=>all.filter(s=>s.rs.some(r=>r.c===c)).length,V=S?view():null,num=x=>Number(x||0).toLocaleString('en-GB');
  const bl=['All',...BUILD.filter(b=>b!=='Tower 2'),'Not matched','Off site'],bn=b=>b==='All'?all.length:all.filter(s=>s.b===b).length;
  const warn=[];if(S){if(!S.site)warn.push('No site activities were found in this file. Check it is the full programme, not only the engineering or procurement part.');
    else if(S.loc/S.site<.5)warn.push(`Only ${num(S.loc)} of ${num(S.site)} site activities could be placed on the building model. The rest are still on the walk, grouped by their WBS.`);
    if(S.prevN&&Math.abs(S.n-S.prevN)/S.prevN>.2)warn.push(`Activity count changed from ${num(S.prevN)} to ${num(S.n)}. Make sure both files are complete exports of the same project.`);
    if(S.prevProj&&S.proj&&S.prevProj!==S.proj)warn.push(`Different project codes: ${S.prevProj} and ${S.proj}.`);
    if(S.projects>1)warn.push(`This XER holds ${S.projects} projects. The one with the most activities was used${S.proj?' ('+S.proj+')':''}.`)}
  v.innerHTML=`<div class="box plhead"><div class="hd"><h2>Walk planner</h2><span class="src">After each Wednesday walk, upload ASC's updated programme. The planner ranks what the team should verify next Wednesday.</span></div>
   <div class="tools"><label class="btn pur" for="plfile"><svg class="ic" viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/></svg> Upload programme (P6 XER, Excel or zip)</label><input type="file" id="plfile" accept=".xer,.xlsx,.xls,.csv,.zip" multiple hidden>
   ${L.length?`<label class="plsel">This issue <select id="plcur">${opt(PL.cur)}</select></label><label class="plsel">Compared with <select id="plprev"><option value="">The walk only</option>${opt(PL.prev)}</select></label>${S?'<button class="btn" type="button" id="plre">Recheck</button>':''}`:''}</div>
   ${PL.busy?`<p class="src plbusy">${esc(PL.busy)}</p>`:''}${PL.err?`<p class="src" style="color:var(--red);font-weight:600">${esc(PL.err)}</p>`:''}${PL.note?`<p class="src">${esc(PL.note)}</p>`:''}
   ${S?`<div class="plsum"><span><b>${fD(S.dd)}</b>data date</span><span><b>${num(S.n)}</b>activities</span><span><b>${num(S.site)}</b>site activities, ${S.site?Math.round(S.loc/S.site*100):0}% placed on the model</span>
    ${S.nDP?`<span><b>${num(S.nDP)}</b>${S.hasDP?'open on the longest path':'open on the critical path'}</span>`:''}${S.minTF!=null?`<span><b>${num(S.neg)}</b>open with no float left${S.minTF<0?', worst '+S.minTF+' d':''}</span>`:''}
    ${S.prevN?`<span><b>${num(S.fin)}</b>reported finished since ${fD(S.pdd)}</span>${S.reopen?`<span><b style="color:var(--red)">${num(S.reopen)}</b>reopened after a reported finish</span>`:''}<span><b>${num(S.pushed)}</b>pushed 7 days or more</span><span><b>${num(S.added)}</b>new</span><span><b>${num(S.gone)}</b>disappeared</span>`:''}
    ${S.end?`<span><b>${fD(S.end)}</b>forecast completion${S.late>0?', '+S.late+' d after plan':''}</span>`:''}<span><b>${fD(S.nw)}</b>next walk</span></div>`:''}
   ${warn.map(w=>`<p class="plwarn">${esc(w)}</p>`).join('')}
   ${!L.length&&!PL.busy?`<p class="src">No programme uploaded yet. Ask ASC for the native P6 file (XER) of each update. A zip of XER files works too, and so does an Excel export with Activity ID, Activity Name, Start, Finish, % Complete and Total Float.</p>`:''}</div>
  ${S?`<div class="box plctl"><div class="seg4" role="group"><button type="button" data-plm="quick" aria-pressed="${o.mode==='quick'}">Quick walk (${V.quick?V.places.length:Math.min(QUICK,V.nAll)} stops)</button><button type="button" data-plm="deep" aria-pressed="${o.mode==='deep'}">Deep walk (${num(V.nAll)} stops)</button></div>
   <p class="src" style="margin:0">${V.quick?`The ${V.places.length} stops that matter most: the longest path first, then the worst place in every building, with the top checks in each.`:`Every place with something to check: ${num(V.nFind)} checks in ${num(V.nAll)} places.`} On critical work, open <b>Compare and fill</b> and record if the next trade can start: the trade, the constraint, who owns it and the promised date.</p>
   <div class="sc4">${bl.map(b=>`<button type="button" class="chip" data-plb="${esc(b)}" aria-pressed="${o.b===b}">${esc(b==='Basement'?'Basements':b)} (${num(bn(b))})</button>`).join('')}</div>
   <div class="sc4 zn4"><button type="button" class="chip" data-plk="all" aria-pressed="${o.cat==='all'}">All checks</button>${Object.keys(CATS).map(c=>`<button type="button" class="chip" data-plk="${c}" aria-pressed="${o.cat===c}"><span class="tg t-${c}" style="margin:0"></span>${CATS[c]} (${num(cnt(c))})</button>`).join('')}</div>
   <div class="tools"><div class="seg4" role="group"><button type="button" data-pls="pri" aria-pressed="${o.sort==='pri'}">By priority</button><button type="button" data-pls="route" aria-pressed="${o.sort==='route'}">By route</button></div>
   <input id="plq" type="search" placeholder="Search ID, activity or location" value="${esc(o.q)}" style="flex:1 1 200px"><button class="btn" type="button" id="pl4all">Walk plan in 4D</button><button class="btn" type="button" id="plxl">Excel walk list</button></div></div>
  <div class="plist">${V.places.length?V.places.map((g,i)=>pcard(g,i,V.quick)).join(''):o.b==='Off site'?'':'<div class="empty">Nothing to check on site for this filter.</div>'}</div>${offBox(V)}`:''}`;
  publish(V)}
async function refresh(){PL.busy='';PL.err='';if(!PL.cur){PL.stops=[];PL.sum=null;render();return}
  try{busy('Comparing the programme with the walk…');await new Promise(r=>setTimeout(r,30));const cur=await getDoc(PL.cur),prev=await getDoc(PL.prev);PL.stops=compute(cur,prev);PL.open={};PL.offN=30;PL.busy=''}
  catch(e){PL.busy='';PL.stops=[];PL.sum=null;PL.err=e.offline?'No signal. The programme opens when you are back online.':e.message||'Could not load the programme.'}render()}
// 4D asks for the plan without the Plan tab having been opened first
function bg(){if(PL.list||PL.busy)return;PL.busy='Loading…';loadList().then(refresh).catch(e=>{PL.busy='';PL.err=e.message})}

/* ---- upload: any number of XER, Excel or zip files; each programme inside is read, packed small and saved ---- */
function pack(r){if(!r.wbs){const ix=new Map();r.wbs=[];for(const a of r.acts){const k=(a.w||[]).join('\u0001');let i=ix.get(k);if(i==null){i=r.wbs.length;ix.set(k,i);r.wbs.push(a.w||[])}a.wi=i}}
  return r.acts.map(a=>{const o={i:a.i,n:a.n,wi:a.wi,s:a.s,pc:a.pc};for(const k of['as','af','fs','ff','ps','pf','su'])if(a[k])o[k]=a[k];if(a.tf!=null)o.tf=a.tf;if(a.cr)o.cr=1;if(a.dp)o.dp=1;if(a.ty)o.ty=a.ty;if(a.pr&&a.pr.length)o.pr=a.pr;return o})}
async function gzip(text){if(typeof CompressionStream==='undefined')return null;try{return await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob()}catch(e){return null}}
async function one(j){let r;
  if(/\.xer$/i.test(j.name)){busy(`Reading ${j.name}…`);r=await readXER(await j.open(),j.size,f=>busyP(`Reading ${j.name}… ${Math.round(f*100)}%`))}
  else if(/\.(xlsx|xls|csv)$/i.test(j.name)){busy(`Reading ${j.name}…`);await lib(XLSX_URL);r=parseSheet(XLSX.read(await new Response(await j.open()).arrayBuffer(),{type:'array',cellDates:true}))}
  else if(/\.xml$/i.test(j.name))throw new Error('This is a P6 XML file. Export it from P6 as XER instead: File, Export, Primavera PM (XER).');
  else throw new Error('Use the P6 XER file or an Excel export. PDF programmes cannot be compared.');
  if(r.cut)PL.note=`${j.name} looks cut off: it has no end marker${r.links?'':' and no links between activities'}. It was read as far as it goes. If the result looks wrong, ask ASC to send it again.`;
  const dup=(PL.list||[]).find(x=>x.v===2&&x.name===j.name&&x.dd===r.dd&&x.n===r.acts.length);if(dup)return{meta:dup,dup:true};
  busy(`Saving ${j.name}: ${r.acts.length.toLocaleString('en-GB')} activities…`);
  const meta={name:j.name,proj:r.proj,dd:r.dd,src:r.src,n:r.acts.length,...(r.info||{})},text=JSON.stringify({v:2,meta,wbs:r.wbs||(pack(r),r.wbs),acts:pack(r)}),gz=await gzip(text);
  const res=await SW.api('prog',{method:'POST',body:gz||new Blob([text]),headers:{'content-type':'application/octet-stream','x-prog-meta':encodeURIComponent(JSON.stringify(meta)),'x-prog-enc':gz?'gzip':'json'}});
  return{meta:res.meta}}
async function upload(files){files=[...(files||[])];if(!files.length)return;if(!SW.canSend()){toast('View only.');return}PL.err='';PL.note='';const done=[];
  try{const jobs=[];
    for(const f of files){
      if(/\.zip$/i.test(f.name)){busy(`Opening ${f.name}…`);const en=(await zipList(f)).filter(x=>/\.(xer|xlsx|xls|csv)$/i.test(x.name)&&!/(^|\/)(__MACOSX|\.)/.test(x.name));
        if(!en.length)throw new Error('There is no XER or Excel programme inside this zip.');
        for(const x of en)jobs.push({name:x.name.split('/').pop(),size:x.usize,open:()=>zipOpen(f,x)})}
      else jobs.push({name:f.name,size:f.size,open:async()=>f.stream?f.stream():new Response(f).body})}
    for(const j of jobs)done.push(await one(j));
    await loadList();const L=PL.list||[],top=L[L.length-1],up=done.map(d=>d.meta).sort((a,b)=>a.dd<b.dd?1:-1)[0],fresh=done.filter(d=>!d.dup);
    PL.cur=top?top.id:up.id;PL.prev=prevOf(PL.cur);const pv=L.find(x=>x.id===PL.prev),showing=top&&top.id!==up.id?` Showing the latest issue, ${fD(top.dd)}${pv?', compared with '+fD(pv.dd):''}.`:pv?` Compared with ${fD(pv.dd)}.`:'';
    toast((fresh.length>1?`${fresh.length} programmes saved.`:fresh.length?`Programme saved: ${up.n.toLocaleString('en-GB')} activities, data date ${fD(up.dd)}.`:`Already uploaded (data date ${fD(up.dd)}).`)+showing);await refresh()}
  catch(e){PL.busy='';PL.err=e.offline?'No signal. Upload the programme when you are back online.':e.message||'The file could not be read.';if(done.length){try{await loadList()}catch(x){}}render()}}

/* ---- compare sheet ---- */
function rowsFor(a){if(!a)return null;return{pc:a.pc+'%',fs:(a.as?'A ':'')+fD(a.fs),ff:(a.af?'A ':'')+fD(a.ff),tf:a.tf==null?'':a.tf+' d',st:{C:'Complete',A:'In progress',N:'Not started'}[a.s],cr:a.dp?'Longest path':a.cr?'Yes':'No'}}
function chg(x,y,k){if(!x||!y)return'';if(k==='pc'){const g=parseInt(y.pc)-parseInt(x.pc);return g?`<b class="${g>0?'up':'dn'}">${g>0?'+':''}${g} pts</b>`:''}
  if(k==='ff'||k==='fs'){const a=PL.cs.pa&&PL.cs.pa[k],b=PL.cs.act&&PL.cs.act[k],d=dd(b,a);return d?`<b class="${d>0?'dn':'up'}">${d>0?'+':''}${d} d</b>`:''}
  if(k==='tf'){const a=PL.cs.pa&&PL.cs.pa.tf,b=PL.cs.act&&PL.cs.act.tf;if(a==null||b==null)return'';const d=Math.round((b-a)*10)/10;return d?`<b class="${d<0?'dn':'up'}">${d>0?'+':''}${d} d</b>`:''}
  return x[k]!==y[k]?'<b class="dn">changed</b>':''}
function openCmp(key){const s=PL.stops.find(x=>x.key===key);if(!s)return;PL.cs=s;const c=ctx(),cm=(PL.list||[]).find(x=>x.id===PL.cur),pm=(PL.list||[]).find(x=>x.id===PL.prev);
  const A=rowsFor(s.act),B=rowsFor(s.pa),tm=s.tm||(s.items.length?team(s.items,c.wkKey):null);
  const R=[['% complete','pc'],['Start','fs'],['Finish','ff'],['Total float','tf'],['Status','st'],['Critical','cr']];
  const it0=s.items[0],e0=it0?(hist(it0)[c.wkKey]||{}):{},nx=(()=>{for(const it of s.items){const h=hist(it);for(const w of Object.keys(h).sort().reverse())if(h[w]&&h[w].nx)return{...h[w].nx,w,r:it.r}}return null})();
  $('#plsh').innerHTML=`<button class="x" type="button" data-plx aria-label="Close">×</button>
   <div class="plt"><span class="pp p${s.pr}">P${s.pr}</span><b class="aid">${esc(s.id||'Walk item')}</b><span class="an">${esc((s.act||s.pa||{}).n||(it0||{}).w||'')}</span></div>
   <p class="ploc">${esc(locTxt(s))}</p>
   <div style="overflow-x:auto"><table class="plt3"><thead><tr><th></th><th style="color:var(--pur)">Last walk${tm?' · '+fD(tm.w):''}</th><th>${pm?'Previous issue · '+fD(pm.dd):'Previous issue'}</th><th style="color:#c00000">${cm?'This issue · '+fD(cm.dd):'This issue'}</th><th>Change</th></tr></thead>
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

/* ---- Excel walk list: what is on screen, stop by stop, with columns to fill on site ---- */
async function excel(){try{await lib(XLSX_URL)}catch(e){toast('Could not load the Excel tool.');return}
  const v=view(),cm=(PL.list||[]).find(x=>x.id===PL.cur)||{},title=`Uptown Phase 2 ${v.quick?'quick':'deep'} walk plan for ${fD(PL.sum.nw)}, programme ${cm.name||''} (data date ${fD(cm.dd)})`;
  const head=['Stop','Place','Priority','Score','Activity ID','Activity','WBS','Checks','Why it is on the walk','ASC %','Team %','Forecast finish','Total float (d)','Longest path','Critical','Next trade','Constraint','Owner','Promised date','Verified (Y/N)','Verified %','Notes'];
  const row=(s,stop,place)=>{const a=s.act||s.pa||{},tm=s.tm;return[stop,place,'P'+s.pr,s.score,s.id,a.n||(s.items[0]||{}).w||'',(a.w||[]).join(' > '),[...new Set(s.rs.map(r=>CATS[r.c]))].join(', '),s.rs.map(r=>r.t).join(' | '),a.pc==null?'':a.pc,tm?Math.round(tm.p):'',fD(a.ff),a.tf==null?'':a.tf,a.dp?'Yes':'',a.cr?'Yes':'','','','','','','','']};
  const rows=[[title],[],head];v.places.forEach((g,i)=>{for(const s of(v.quick?shownIn(g,true):g.finds))rows.push(row(s,i+1,g.label))});
  const cols=[5,26,8,6,16,44,44,22,70,6,6,11,8,8,7,16,22,14,12,10,9,30].map(w=>({wch:w})),wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=cols;XLSX.utils.book_append_sheet(wb,ws,'Walk plan');
  const off=v.off.slice(0,v.quick?10:5000);if(off.length){const r2=[['Off site: raise at the meeting. Engineering, procurement, approvals and milestones that hold up the site.'],[],head];for(const s of off)r2.push(row(s,'','Off site'));const w2=XLSX.utils.aoa_to_sheet(r2);w2['!cols']=cols;XLSX.utils.book_append_sheet(wb,w2,'Off site')}
  XLSX.writeFile(wb,`Uptown_${v.quick?'Quick':'Deep'}_Walk_Plan_${PL.sum.nw}.xlsx`)}

/* ---- events ---- */
document.addEventListener('change',e=>{const t=e.target;if(t.id==='plfile'){const f=[...t.files];t.value='';upload(f);return}
  if(t.id==='plcur'){PL.cur=t.value;PL.prev=prevOf(PL.cur);refresh();return}
  if(t.id==='plprev'){PL.prev=t.value;refresh();return}});
document.addEventListener('input',e=>{if(e.target.id==='plq'){PL.o.q=e.target.value;clearTimeout(PL.qt);PL.qt=setTimeout(()=>{const p=e.target.selectionStart;render();const q=$('#plq');if(q){q.focus();try{q.setSelectionRange(p,p)}catch(x){}}},250)}});
document.addEventListener('submit',e=>{if(e.target.id!=='plnx')return;e.preventDefault();const s=PL.cs,it=s&&s.items[0];if(!it)return;const f=e.target.elements;
  const nx={t:f.t.value.trim(),c:f.c.value.trim(),o:f.o.value.trim(),d:f.d.value||'',aid:s.id||''};if(!nx.t&&!nx.c&&!nx.d){toast('Fill at least the trade, the constraint or the date.');return}
  setEntry(it.r,{nx,aid:s.id||undefined});toast('Hand-over saved. It comes back on next Wednesday’s plan.');$('#plov').classList.remove('show')});
document.addEventListener('click',e=>{const t=e.target.closest('button,[data-plx]');if(!t)return;
  if(t.dataset.plx!==undefined||t.id==='plov'){$('#plov').classList.remove('show');return}
  if(t.dataset.plm){PL.o.mode=t.dataset.plm;PL.open={};render();return}if(t.dataset.plb){PL.o.b=t.dataset.plb;render();return}if(t.dataset.plk){PL.o.cat=t.dataset.plk;render();return}if(t.dataset.pls){PL.o.sort=t.dataset.pls;render();return}
  if(t.dataset.plo!==undefined){PL.open[t.dataset.plo]=!PL.open[t.dataset.plo];render();return}
  if(t.id==='ploffm'){PL.offN+=50;render();return}
  if(t.id==='plre'){refresh();return}
  if(t.dataset.plc||t.dataset.pl){openCmp(t.dataset.plc||t.dataset.pl);return}
  if(t.dataset.plw){$('#plov').classList.remove('show');ui.due=false;openItem(t.dataset.plw);return}
  if(t.dataset.pl4){const s=PL.stops.find(x=>x.key===t.dataset.pl4);$('#plov').classList.remove('show');publish();show('4d');if(s&&s.keys[0])D4.focusKey(s.keys[0],'W');return}
  if(t.id==='pl4all'){publish();show('4d');D4.focusKey&&setTimeout(()=>{const b=$('#seg4 button[data-m4="W"]');if(b)b.click()},300);return}
  if(t.id==='plxl'){excel();return}});
return{render,bg,tagAct,readXER,compute,view,PL}})();
