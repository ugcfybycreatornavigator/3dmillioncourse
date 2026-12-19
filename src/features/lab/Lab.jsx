
import React,{useState,useEffect,useMemo,useRef} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {Rocket,Box,Calculator,FileSearch,ShieldAlert,BookOpen,Users,Package,ClipboardCheck,IndianRupee,ArrowRight,ChevronRight,Check,Download,Edit3,Trash2,Plus,Save,RotateCcw,RefreshCw,ExternalLink,CheckCircle2,Upload,SlidersHorizontal,TrendingUp,Lightbulb,Briefcase,Printer,Search,X} from 'lucide-react';
import {money,calculatePrintCost,businessMetrics,COST_FIELDS,COST_DEFAULTS} from './calculators';
import {parseMesh} from './mesh';
import {getEntries,putEntry,deleteEntry,downloadCSV} from './workspace';
import './lab.css';

const TOOLS=[
 {id:'studio',name:'3D Studio',icon:Box,description:'Inspect STL and OBJ meshes with an interactive preview.'},
 {id:'print-cost',name:'Print Cost',icon:IndianRupee,description:'Material, power, labour, fees, profit and break-even.'},
 {id:'stl-fixer',name:'STL Diagnostics',icon:FileSearch,description:'Inspect geometry for degenerate faces and dimensions.'},
 {id:'stl-finder',name:'STL Finder',icon:Search,description:'Explore model libraries and check licensing.'},
 {id:'print-doctor',name:'Print Doctor',icon:ShieldAlert,description:'Troubleshoot common 3D-printing defects.'},
 {id:'calculators',name:'Business Calculators',icon:Calculator,description:'Break-even, monthly profit, ROI and payback.'},
 {id:'utilities',name:'Utilities',icon:SlidersHorizontal,description:'Unit conversion, SVG QR reference and export tools.'}
];
const LAUNCH=[
 {id:'setup',name:'Business Setup',icon:Briefcase,description:'Save your studio name, niche and operating plan.'},
 {id:'checklist',name:'Launch Checklist',icon:ClipboardCheck,description:'Track ten foundational business milestones.'},
 {id:'plan',name:'Business Planning',icon:TrendingUp,description:'Forecast revenue, capacity and break-even.'},
 {id:'products',name:'Product Selection',icon:Package,description:'Manage ideas, shortlist items and estimated costs.'},
 {id:'pricing',name:'Pricing & Profitability',icon:IndianRupee,description:'Track costs and planned selling prices.'},
 {id:'customers',name:'First Customer',icon:Users,description:'Track prospects, first orders and follow-ups.'}
];
const MILESTONES=[
 'Define your business niche and target customer','Choose a first product category','Validate demand and competitors',
 'Select the printer, materials and suppliers','Document workplace safety and quality checks',
 'Calculate unit economics and pricing','Create your product samples and photographs',
 'Prepare fulfilment, packing and shipping','Publish a simple product catalogue','Contact your first prospective customer'
];
const SYMPTOMS=[
 {name:'Warping',cause:'Poor first-layer adhesion, drafts or bed temperature.',fix:'Clean build plate, calibrate first layer, use an appropriate brim and reduce drafts.'},
 {name:'Stringing',cause:'Excessive nozzle temperature, wet filament or poor retraction.',fix:'Dry filament, calibrate temperature and test retraction in small steps.'},
 {name:'Layer shifting',cause:'Belt tension, excessive acceleration or mechanical obstruction.',fix:'Check pulleys and belts, inspect axes and reduce acceleration.'},
 {name:'Under-extrusion',cause:'Nozzle blockage, feeder slipping or incorrect flow rate.',fix:'Inspect nozzle and extruder, verify material diameter and calibrate flow.'},
 {name:'Elephant foot',cause:'First-layer squish or overly hot bed.',fix:'Reduce excessive first-layer compression and use elephant-foot compensation.'},
 {name:'Weak layer adhesion',cause:'Low nozzle temperature, high cooling or unsuitable material settings.',fix:'Check manufacturer temperatures, adjust fan speed and print a small test piece.'},
 {name:'Poor bridging',cause:'Insufficient cooling or unsupported long spans.',fix:'Tune bridge speed and cooling; add supports where necessary.'},
 {name:'Z-banding',cause:'Z-axis binding or inconsistent extrusion.',fix:'Check lead screws, couplers, frame rigidity and extrusion consistency.'},
 {name:'Clogged nozzle',cause:'Heat creep, debris or improperly stored filament.',fix:'Follow manufacturer cold-pull guidance and inspect the hot end safely.'},
 {name:'Poor overhangs',cause:'Excessive printing temperature or inadequate cooling.',fix:'Use support structures, adjust orientation and fine-tune overhang settings.'}
];
const LIBRARIES=[
 ['Printables','https://www.printables.com/'],['Thingiverse','https://www.thingiverse.com/'],['MakerWorld','https://makerworld.com/'],['Thangs','https://thangs.com/'],['NASA 3D Resources','https://nasa3d.arc.nasa.gov/']
];

function Panel({children,className=''}){return <section className={'lab-panel '+className}>{children}</section>}
function Heading({eyebrow,title,children}){return <header className="lab-heading"><div><div className="lab-eyebrow">{eyebrow}</div><h1>{title}</h1></div>{children&&<div className="lab-head-actions">{children}</div>}</header>}
function ItemGrid({items,onSelect}){return <div className="lab-grid">{items.map(({id,name,icon:Icon,description})=><button type="button" className="lab-feature" key={id} onClick={()=>onSelect(id)}><span className="lab-feature-icon"><Icon size={23}/></span><strong>{name}</strong><span>{description}</span><ArrowRight size={18} className="lab-feature-arrow"/></button>)}</div>}
function NumberInput({title,value,onChange}){return <label className="lab-input"><span>{title}</span><input type="number" inputMode="decimal" step="any" min="0" value={value} onChange={e=>onChange(e.target.value)}/></label>}
function Empty({title,description}){return <div className="lab-empty"><Box/><h3>{title}</h3><p>{description}</p></div>}
function Metric({title,value,sub}){return <div className="lab-metric"><span>{title}</span><strong>{value}</strong>{sub&&<small>{sub}</small>}</div>}
function InlineNotice({children}){return <div className="lab-notice">{children}</div>}
function useWorkspace(kind,userId){
 const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 async function reload(){try{setLoading(true);setItems(await getEntries(kind,userId));setError('')}catch(e){setError(e.message)}finally{setLoading(false)}}
 useEffect(()=>{let alive=true;getEntries(kind,userId).then(r=>{if(alive)setItems(r)}).catch(e=>{if(alive)setError(e.message)}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[kind,userId]);
 async function add(row){const created=await putEntry(kind,userId,row);await reload();return created}
 async function del(id){await deleteEntry(kind,userId,id);await reload()}
 return {items,loading,error,add,del,reload};
}
const COST_GROUPS=[
 {title:'Material & print',keys:['filamentCostPerKg','filamentGrams','printHours','wastage']},
 {title:'Machine & energy',keys:['printerWatts','electricityRate','machinePerHour']},
 {title:'Labour & unit costs',keys:['labourHours','labourRate','components','packaging','overheads']},
 {title:'Pricing & batch',keys:['quantity','sellingPrice','marketplaceFee','shipping']}
];
const COST_LABEL_MAP=Object.fromEntries(COST_FIELDS);
function CostTool({userId}){
 const [fields,setFields]=useState(COST_DEFAULTS),[notice,setNotice]=useState('');
 const store=useWorkspace('calculations',userId);
 const calc=useMemo(()=>{try{return {value:calculatePrintCost(fields)}}catch(e){return {error:e.message}}},[fields]);
 const change=(k,v)=>setFields(f=>({...f,[k]:v}));
 const v=calc.value;
 const isProfitable=v?v.profit>=0:true;
 const unitExtras=v?Number(fields.components)+Number(fields.packaging)+Number(fields.overheads):0;
 const segments=v&&v.perUnit>0?[
  {label:'Material & waste',value:v.material+v.waste,color:'#2458e8'},
  {label:'Power & machine',value:v.power+v.machine,color:'#60a5fa'},
  {label:'Labour',value:v.labour,color:'#0f766e'},
  {label:'Parts & overhead',value:unitExtras,color:'#94a3b8'}
 ].filter(s=>s.value>0):[];
 return <><Heading eyebrow="PRINT ECONOMICS" title="Print cost calculator"><button type="button" className="btn secondary" onClick={()=>{setFields(COST_DEFAULTS);setNotice('')}}><RotateCcw size={15}/> Reset</button></Heading>
 <div className="lab-cost-layout">
  <Panel className="lab-cost-inputs">
   {COST_GROUPS.map(group=><div className="lab-field-group" key={group.title}>
    <h3>{group.title}</h3>
    <div className="lab-fields">{group.keys.map(k=><NumberInput key={k} title={COST_LABEL_MAP[k]} value={fields[k]} onChange={val=>change(k,val)}/>)}</div>
   </div>)}
  </Panel>
  <div className="lab-results lab-cost-aside">
   <Panel className="lab-results-panel">
    <div className="lab-panel-head"><h2>Summary</h2>{v&&<span className={`lab-pill${isProfitable?'':' loss'}`}>{isProfitable?'Profitable':'Loss-making'}</span>}</div>
    {calc.error?<InlineNotice>{calc.error}</InlineNotice>:<>
     <div className="lab-stats lab-cost-kpis">
      <div className={`lab-metric lab-metric-highlight${isProfitable?' gain':' loss'}`}><span>Batch profit</span><strong>{money(v.profit)}</strong><small>Net after fees &amp; shipping</small></div>
      <Metric title="Profit margin" value={`${v.margin.toFixed(1)}%`} sub="Of gross sales"/>
      <Metric title="Unit cost" value={money(v.perUnit)} sub={`${Number(fields.quantity)} units batch`}/>
      <Metric title="Gross sales" value={money(v.revenue)} sub="Before fees &amp; shipping"/>
     </div>
     {segments.length>0&&<div className="lab-cost-mix" aria-label="Unit cost composition">
      <div className="lab-cost-bar">{segments.map(s=><i key={s.label} style={{width:`${(s.value/v.perUnit)*100}%`,background:s.color}} title={`${s.label}: ${money(s.value)}`}/>)}</div>
      <div className="lab-cost-legend">{segments.map(s=><span key={s.label}><i style={{background:s.color}}/>{s.label} <b>{Math.round((s.value/v.perUnit)*100)}%</b></span>)}</div>
     </div>}
     <div className="lab-breakdown">
      <div className="lab-breakdown-title">Per-unit cost</div>
      {[['Material',v.material],['Wastage',v.waste],['Power',v.power],['Machine',v.machine],['Labour',v.labour],['Components',Number(fields.components)],['Packaging',Number(fields.packaging)],['Overheads',Number(fields.overheads)]].map(([a,b])=><div key={a}><span>{a}</span><strong>{money(b)}</strong></div>)}
      <div className="lab-breakdown-total"><span>Total unit cost</span><strong>{money(v.perUnit)}</strong></div>
      <div className="lab-breakdown-title">Batch deductions</div>
      <div><span>Batch production ({Number(fields.quantity)}×)</span><strong>{money(v.total)}</strong></div>
      <div><span>Marketplace fee ({Number(fields.marketplaceFee)}%)</span><strong>{money(v.fees)}</strong></div>
      <div><span>Shipping</span><strong>{money(v.shipping)}</strong></div>
     </div>
     <div className="lab-breakeven"><span>Break-even price</span><strong>{money(v.breakEvenPrice)} / unit</strong></div>
     <div className="lab-actions lab-cost-actions">
      <button type="button" className="btn" onClick={async()=>{try{await store.add({title:'Print cost · '+new Date().toLocaleDateString(),content:{fields,result:v}});setNotice('Calculation saved.')}catch(e){setNotice(e.message)}}}><Save size={15}/> Save calculation</button>
      <button type="button" className="btn secondary" onClick={()=>downloadCSV('print-cost.csv',['Metric','Value'],Object.entries(v).filter(([,val])=>typeof val==='number'))}><Download size={15}/> Export CSV</button>
     </div>
     {notice&&<InlineNotice>{notice}</InlineNotice>}
    </>}
   </Panel>
   <Panel className="lab-saved-panel">
    <div className="lab-panel-head"><h3>Saved calculations</h3><span className="lab-count">{store.items.length}</span></div>
    {store.error&&<InlineNotice>{store.error}</InlineNotice>}
    {store.loading?<p className="lab-muted">Loading…</p>:store.items.length?<div className="lab-saved-list">{store.items.map(x=><div className="lab-saved" key={x.id}><button type="button" onClick={()=>{setFields({...COST_DEFAULTS,...x.content?.fields});setNotice('Saved inputs restored.')}}><strong>{x.title}</strong>{typeof x.content?.result?.perUnit==='number'&&<span>Unit {money(x.content.result.perUnit)} · Margin {Number(x.content.result.margin||0).toFixed(1)}%</span>}</button><button type="button" className="lab-icon-del" aria-label="Delete calculation" onClick={()=>store.del(x.id)}><Trash2 size={15}/></button></div>)}</div>:<p className="lab-muted lab-saved-empty">Save a calculation to compare quotes later.</p>}
   </Panel>
  </div>
 </div></>
}
function MeshCanvas({mesh}){
 const ref=useRef(null),[angle,setAngle]=useState(.5),[tilt,setTilt]=useState(.3);
 useEffect(()=>{const c=ref.current;if(!c||!mesh)return;const ctx=c.getContext('2d'),w=c.width,h=c.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#f4f7fd';ctx.fillRect(0,0,w,h);
  const maxDim=Math.max(1,...mesh.dimensions), scale=Math.min(w,h)*.57/maxDim,ca=Math.cos(angle),sa=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt);
  const transform=v=>{const [x,y,z]=v.map((val,i)=>val-mesh.center[i]);const a=ca*x-sa*y,b=sa*x+ca*y;return [w/2+(a*scale),h/2-((b*st+z*ct)*scale),b*ct-z*st]};
  // Bound DOM painting for large models: draw a representative subset.
  const step=Math.max(1,Math.ceil(mesh.triangles.length/17000));const polygons=[];
  for(let i=0;i<mesh.triangles.length;i+=step){const tri=mesh.triangles[i].map(transform),depth=tri.reduce((n,v)=>n+v[2],0)/3;polygons.push({tri,depth})}
  polygons.sort((a,b)=>a.depth-b.depth);
  for(const {tri} of polygons){ctx.beginPath();ctx.moveTo(tri[0][0],tri[0][1]);ctx.lineTo(tri[1][0],tri[1][1]);ctx.lineTo(tri[2][0],tri[2][1]);ctx.closePath();ctx.fillStyle='rgba(37,88,232,.18)';ctx.fill();ctx.strokeStyle='rgba(30,74,149,.34)';ctx.lineWidth=.7;ctx.stroke();}
 },[mesh,angle,tilt]);
 const origin=useRef(null);
 return <div className="lab-viewport"><canvas ref={ref} width="860" height="520" role="img" aria-label="Interactive orthographic preview of uploaded 3D model" onPointerDown={e=>{origin.current={x:e.clientX,y:e.clientY,a:angle,t:tilt};e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(!origin.current)return;setAngle(origin.current.a+(e.clientX-origin.current.x)*.008);setTilt(Math.max(-1.4,Math.min(1.4,origin.current.t+(e.clientY-origin.current.y)*.008)))}} onPointerUp={()=>{origin.current=null}} onPointerCancel={()=>{origin.current=null}}/><div className="lab-viewhint">Drag to rotate · Approximate preview</div></div>;
}
function MeshTool({diagnostics=false}){
 const [mesh,setMesh]=useState(null),[name,setName]=useState(''),[error,setError]=useState(''),[working,setWorking]=useState(false),[dragging,setDragging]=useState(false);
 async function inspectFile(f){if(!f)return;setWorking(true);setError('');try{const out=parseMesh(await f.arrayBuffer(),f.name);setMesh(out);setName(f.name)}catch(err){setError(err.message);setMesh(null)}finally{setWorking(false)}}
 function onInput(e){const f=e.target.files?.[0];e.target.value='';inspectFile(f)}
 function onDrop(e){e.preventDefault();setDragging(false);inspectFile(e.dataTransfer?.files?.[0])}
 return <><Heading eyebrow="3D PRINTING TOOLS" title={diagnostics?'STL diagnostics':'3D Studio'}/>
 <Panel className="lab-studio-panel">
  <label className={`lab-upload${dragging?' is-dragging':''}${mesh?' is-compact':''}`} onDragOver={e=>{e.preventDefault();if(!dragging)setDragging(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))setDragging(false)}} onDrop={onDrop}>
   <input className="lab-file-input" type="file" accept=".stl,.obj" onChange={onInput}/>
   <span className="lab-upload-icon" aria-hidden="true"><Upload size={22}/></span>
   <div className="lab-upload-copy">
    <strong>{working?'Inspecting file…':dragging?'Release to inspect model':mesh?'Open another STL or OBJ file':'Drop an STL or OBJ file here'}</strong>
    <span>Processed locally in your browser — never uploaded to 3dmillionaire.</span>
   </div>
   <span className="lab-upload-btn" aria-hidden="true">{working?'Reading…':'Browse files'}</span>
   {!mesh&&<div className="lab-upload-tags" aria-hidden="true"><span>.STL</span><span>.OBJ</span><span>Local preview</span></div>}
  </label>
  {!mesh&&<div className="lab-upload-specs">
   <div><strong>Dimensions</strong><span>Width, depth and height in model units</span></div>
   <div><strong>Triangle count</strong><span>Check mesh complexity before slicing</span></div>
   <div><strong>Degenerate faces</strong><span>Flag zero-area triangles locally</span></div>
  </div>}
  {error&&<InlineNotice>{error}</InlineNotice>}
  {mesh&&<><div className="lab-mesh-header"><div><h2>{name}</h2><p className="lab-muted">{mesh.format} · {mesh.count.toLocaleString()} triangles</p></div><span className={`lab-pill${mesh.degenerate?' warn':''}`}>{mesh.degenerate?'Review recommended':'Mesh loaded'}</span></div><MeshCanvas mesh={mesh}/><div className="lab-stats lab-four">{mesh.dimensions.map((x,i)=><Metric key={i} title={['Width','Depth','Height'][i]} value={x.toFixed(2)+' units'}/>)}<Metric title="Degenerate faces" value={mesh.degenerate}/></div><InlineNotice>STL files do not encode physical units. Geometry inspection is preliminary, not a watertightness or printability certification. This tool does not modify your original model.</InlineNotice></>}
 </Panel></>
}
function Doctor(){
 const [query,setQuery]=useState(''),[active,setActive]=useState('warping');
 const filtered=SYMPTOMS.filter(x=>`${x.name} ${x.cause} ${x.fix}`.toLowerCase().includes(query.trim().toLowerCase()));
 const selected=SYMPTOMS.find(s=>s.name.toLowerCase().replaceAll(' ','-')===active)||SYMPTOMS[0];
 return <><Heading eyebrow="TROUBLESHOOTING" title="Print Doctor"/>
 <div className="lab-doctor-layout">
  <Panel className="lab-doctor-nav">
   <div className="lab-search">
    <Search size={15} aria-hidden="true"/>
    <input placeholder="Search symptoms" aria-label="Search symptoms" value={query} onChange={e=>setQuery(e.target.value)}/>
    {query&&<button type="button" className="lab-search-clear" aria-label="Clear search" onClick={()=>setQuery('')}><X size={14}/></button>}
   </div>
   <div className="lab-doctor-count">{filtered.length} {filtered.length===1?'issue':'issues'}</div>
   {filtered.length?<div className="lab-symptom-list">{filtered.map(s=>{
    const key=s.name.toLowerCase().replaceAll(' ','-');
    const isActive=selected.name===s.name;
    return <button type="button" aria-current={isActive?'true':undefined} className={isActive?'active':''} key={s.name} onClick={()=>setActive(key)}><span>{s.name}</span><ChevronRight size={15} aria-hidden="true"/></button>;
   })}</div>:<div className="lab-doctor-empty"><p>No matching issue for “{query}”.</p><button type="button" className="btn secondary" onClick={()=>setQuery('')}>Clear search</button></div>}
  </Panel>
  <Panel className="lab-doctor-detail">
   <header className="lab-doctor-head">
    <span className="lab-eyebrow">DIAGNOSIS</span>
    <h2>{selected.name}</h2>
   </header>
   <div className="lab-doctor-cards">
    <section className="lab-doctor-card causes">
     <span className="lab-doctor-tag">Likely causes</span>
     <p>{selected.cause}</p>
    </section>
    <section className="lab-doctor-card fixes">
     <span className="lab-doctor-tag">Suggested checks</span>
     <p>{selected.fix}</p>
    </section>
   </div>
   <div className="lab-doctor-safety">
    <ShieldAlert size={16} aria-hidden="true"/>
    <span>Always follow printer and filament manufacturer safety instructions, especially before servicing hot components.</span>
   </div>
  </Panel>
 </div></>;
}
function BusinessCalc(){const [x,setX]=useState({investment:150000,fixedMonthly:30000,price:800,variable:350,orders:120,months:12});
 const r=businessMetrics(x);return <><Heading eyebrow="BUSINESS PERFORMANCE" title="Business calculators"/><div className="lab-two"><Panel><div className="lab-fields">{[['investment','Initial investment (₹)'],['fixedMonthly','Monthly fixed cost (₹)'],['price','Average sale price (₹)'],['variable','Variable cost / unit (₹)'],['orders','Orders / month'],['months','Forecast months']].map(([k,t])=><NumberInput key={k} title={t} value={x[k]} onChange={v=>setX(y=>({...y,[k]:v}))}/>)}</div></Panel><Panel><h2>Forecast</h2><div className="lab-stats"><Metric title="Monthly sales" value={money(r.revenue)}/><Metric title="Monthly profit" value={money(r.profit)}/><Metric title="Break-even orders" value={r.breakEven??'Not feasible'}/><Metric title="Payback" value={r.payback==null?'Not profitable':r.payback.toFixed(1)+' months'}/><Metric title="ROI" value={r.roi==null?'—':r.roi.toFixed(1)+'%'}/><Metric title="Contribution per order" value={money(r.contribution)}/></div><InlineNotice>Illustrative forecast only. Verify taxes, financing, depreciation and demand before committing capital.</InlineNotice></Panel></div></>}
function Finder(){return <><Heading eyebrow="MODEL DISCOVERY" title="STL Finder"/><div className="lab-grid">{LIBRARIES.map(([name,url])=><a className="lab-feature" target="_blank" rel="noopener noreferrer" href={url} key={name}><span className="lab-feature-icon"><ExternalLink/></span><strong>{name}</strong><span>Browse models and check the creator's commercial-use licence before selling prints.</span><ExternalLink size={16} className="lab-feature-arrow"/></a>)}</div><InlineNotice>External sites maintain their own download, attribution and licensing policies. 3dmillionaire does not verify permissions automatically.</InlineNotice></>}
function Utilities(){const [value,setValue]=useState(100),[from,setFrom]=useState('mm');const mm=Number(value)*(from==='inch'?25.4:from==='cm'?10:1);return <><Heading eyebrow="MAKER TOOLKIT" title="Utilities"/><div className="lab-two"><Panel><h2>Length converter</h2><div className="lab-fields"><NumberInput title="Value" value={value} onChange={setValue}/><label className="lab-input"><span>Input unit</span><select value={from} onChange={e=>setFrom(e.target.value)}><option value="mm">Millimetres</option><option value="cm">Centimetres</option><option value="inch">Inches</option></select></label></div><div className="lab-stats"><Metric title="Millimetres" value={mm.toFixed(2)}/><Metric title="Centimetres" value={(mm/10).toFixed(2)}/><Metric title="Inches" value={(mm/25.4).toFixed(3)}/></div></Panel><Panel><h2>Download templates</h2>{[['Product costing',['Product','Material','Units','Unit cost','Price'],[['Sample','PLA','1','100','250']]],['Order tracking',['Customer','Item','Amount','Status'],[['Sample','Model','250','New']]],['Print checklist',['Step','Complete'],MILESTONES.map(s=>[s,'No'])]].map(([name,columns,rows])=><button className="lab-download" key={name} onClick={()=>downloadCSV(name.toLowerCase().replaceAll(' ','-')+'.csv',columns,rows)}><Download size={17}/>{name} CSV</button>)}</Panel></div></>}
function ToolsView({userId,view,onSelect}){if(!view)return <><Heading eyebrow="3DPM TOOLKIT" title="3D Printing Studio"/><ItemGrid items={TOOLS} onSelect={onSelect}/></>;
 return view==='print-cost'?<CostTool userId={userId}/>:view==='studio'?<MeshTool/>:view==='stl-fixer'?<MeshTool diagnostics/>:view==='stl-finder'?<Finder/>:view==='print-doctor'?<Doctor/>:view==='calculators'?<BusinessCalc/>:<Utilities/>}
function entryMargin(kind,content){
 if(kind!=='products'&&kind!=='pricing')return null;
 const cost=Number(content?.cost),price=Number(content?.price);
 if(!content?.cost&&content?.cost!==0||!content?.price&&content?.price!==0)return null;
 if(!Number.isFinite(cost)||!Number.isFinite(price)||price<=0)return null;
 const diff=price-cost,pct=(diff/price)*100;
 return {diff,pct,positive:diff>=0};
}
function formatFieldValue(key,val){
 if(val===''||val==null)return '';
 if(['cost','price','amount','investment'].includes(key)&&Number.isFinite(Number(val)))return money(Number(val));
 return String(val);
}
const LAUNCH_DEFS={
 setup:{heading:'Business setup',fields:[['name','Studio / business name','text','e.g. DeskCraft 3D'],['niche','Product niche','text','e.g. Desk organizers & home goods'],['audience','Target customer','text','e.g. Remote professionals, gamers'],['description','Business description','textarea','Short overview of your offer and positioning']]},
 plan:{heading:'Business plan',fields:[['name','Plan title','text','e.g. Q1 launch roadmap'],['investment','Initial investment (₹)','number','e.g. 75000'],['capacity','Expected orders / month','number','e.g. 40'],['strategy','Growth strategy','textarea','Channels, pricing approach and launch milestones']]},
 products:{heading:'Product idea',fields:[['name','Product name','text','e.g. Modular cable tray'],['category','Category','text','e.g. Desk accessories'],['material','Material','text','e.g. Matte PLA / PETG'],['cost','Estimated unit cost (₹)','number','e.g. 120'],['price','Planned selling price (₹)','number','e.g. 399'],['status','Sample status','text','e.g. Prototype',['Idea','Designing','Prototype','Testing','Ready to sell']]]},
 pricing:{heading:'Price model',fields:[['name','Product','text','e.g. Modular cable tray'],['cost','Unit production cost (₹)','number','e.g. 120'],['price','Selling price (₹)','number','e.g. 399'],['quantity','Monthly volume','number','e.g. 50'],['notes','Notes','textarea','Assumptions, discounts or bundle details']]},
 customers:{heading:'Customer / order',fields:[['name','Customer name','text','e.g. Ananya Rao'],['contact','Contact info','text','Phone or email'],['item','Product / interest','text','e.g. Custom bento organizer'],['amount','Order amount (₹)','number','e.g. 1499'],['stage','Current stage','text','e.g. Quoted',['Lead','Quoted','Sample sent','Confirmed','Delivered']],['notes','Follow-up notes','textarea','Next action, delivery date or custom requests']]}
};
function SimpleEntryForm({kind,placeholder,fields,userId,exportColumns}){
 const store=useWorkspace(kind,userId);
 const empty=useMemo(()=>Object.fromEntries(fields.map(([k])=>[k,''])),[kind]);
 const [values,setValues]=useState(empty),[notice,setNotice]=useState(''),[edit,setEdit]=useState(null),[busy,setBusy]=useState(false),[confirmId,setConfirmId]=useState(null),[query,setQuery]=useState('');
 useEffect(()=>{setValues(Object.fromEntries(fields.map(([k])=>[k,''])));setEdit(null);setNotice('');setConfirmId(null);setQuery('')},[kind]);
 const change=(k,v)=>setValues(x=>({...x,[k]:v}));
 const filtered=store.items.filter(x=>{
  if(!query.trim())return true;
  const hay=[x.title,...Object.values(x.content||{})].join(' ').toLowerCase();
  return hay.includes(query.trim().toLowerCase());
 });
 async function submit(e){
  e.preventDefault();if(busy)return;
  const title=String(values[fields[0][0]]||'').trim()||'Untitled';
  setBusy(true);setNotice('');
  try{
   await store.add({id:edit||undefined,title,content:values});
   setValues(empty);setEdit(null);
   setNotice(edit?'Entry updated.':'Saved to your workspace.');
  }catch(err){setNotice(err.message)}finally{setBusy(false)}
 }
 async function removeItem(id){
  setConfirmId(null);setNotice('');
  try{await store.del(id);if(edit===id){setEdit(null);setValues(empty)}setNotice('Entry deleted.')}catch(err){setNotice(err.message)}
 }
 const resetForm=()=>{setEdit(null);setValues(empty);setNotice('')};
 return <div className="lab-entry-layout">
  <Panel className="lab-entry-form-panel">
   <div className="lab-panel-head">
    <h2>{edit?'Edit '+placeholder.toLowerCase():placeholder}</h2>
    {edit&&<span className="lab-edit-badge">Editing</span>}
   </div>
   <form className="lab-entry-form" onSubmit={submit}>
    <div className="lab-fields">
     {fields.map(([k,title,type='text',ph='',options=null])=>{
      const listId=options?`lab-list-${kind}-${k}`:undefined;
      return <label className={`lab-input${type==='textarea'?' lab-input-wide':''}`} key={k}>
       <span>{title}</span>
       {type==='textarea'
        ?<textarea rows={3} placeholder={ph} value={values[k]??''} onChange={e=>change(k,e.target.value)} maxLength={4000}/>
        :<><input required={k===fields[0][0]} type={type} inputMode={type==='number'?'decimal':undefined} step={type==='number'?'any':undefined} min={type==='number'?'0':undefined} placeholder={ph} list={listId} value={values[k]??''} onChange={e=>change(k,e.target.value)} maxLength={type==='number'?undefined:240}/>{options&&<datalist id={listId}>{options.map(opt=><option key={opt} value={opt}/>)}</datalist>}</>}
      </label>;
     })}
    </div>
    <div className="lab-form-foot">
     <button className="btn" type="submit" disabled={busy}><Save size={15}/>{busy?'Saving…':edit?'Update entry':'Save entry'}</button>
     {edit&&<button className="btn secondary" type="button" onClick={resetForm}>Cancel</button>}
    </div>
   </form>
   {notice&&<InlineNotice>{notice}</InlineNotice>}
  </Panel>
  <Panel className="lab-entry-list-panel">
   <div className="lab-panel-head">
    <div className="lab-head-inline"><h3>Saved entries</h3><span className="lab-count">{store.items.length}</span></div>
    {exportColumns&&<button type="button" className="btn secondary lab-btn-sm" disabled={!store.items.length} onClick={()=>downloadCSV(kind+'.csv',fields.map(([,label])=>label),store.items.map(x=>fields.map(([k])=>x.content?.[k]??'')))}><Download size={14}/> Export CSV</button>}
   </div>
   {store.items.length>=3&&<div className="lab-search lab-entry-search">
    <Search size={14} aria-hidden="true"/>
    <input placeholder="Filter entries" aria-label="Filter saved entries" value={query} onChange={e=>setQuery(e.target.value)}/>
    {query&&<button type="button" className="lab-search-clear" aria-label="Clear filter" onClick={()=>setQuery('')}><X size={13}/></button>}
   </div>}
   {store.error&&<InlineNotice>{store.error}</InlineNotice>}
   <div className="lab-records">
    {store.loading?<p className="lab-muted lab-saved-empty">Loading saved entries…</p>:filtered.length?filtered.map(x=>{
     const meta=fields.slice(1).filter(([k,_,type])=>type!=='textarea'&&x.content?.[k]!==''&&x.content?.[k]!=null).slice(0,4);
     const notes=fields.find(([k,_,type])=>type==='textarea'&&x.content?.[k]);
     const margin=entryMargin(kind,x.content);
     const isEditing=edit===x.id;
     return <article key={x.id} className={`lab-record${isEditing?' is-editing':''}`}>
      <div className="lab-record-body">
       <div className="lab-record-top">
        <strong>{x.title}</strong>
        {margin&&<span className={`lab-margin-pill${margin.positive?'':' loss'}`}>{margin.pct.toFixed(0)}% margin</span>}
       </div>
       {meta.length>0&&<div className="lab-record-meta">{meta.map(([k,label])=><span key={k}><b>{label.replace(/\s*\(₹\)/,'')}:</b> {formatFieldValue(k,x.content[k])}</span>)}</div>}
       {notes&&<p className="lab-record-note">{x.content[notes[0]]}</p>}
      </div>
      <div className="lab-record-actions">
       {confirmId===x.id?<>
        <button type="button" className="lab-confirm-del" onClick={()=>removeItem(x.id)}>Delete</button>
        <button type="button" className="lab-confirm-cancel" onClick={()=>setConfirmId(null)}>Cancel</button>
       </>:<>
        <button type="button" className="lab-icon-act" aria-label={'Edit '+x.title} title="Edit" onClick={()=>{setEdit(x.id);setValues({...empty,...x.content});setConfirmId(null)}}><Edit3 size={14}/></button>
        <button type="button" className="lab-icon-del" aria-label={'Delete '+x.title} title="Delete" onClick={()=>setConfirmId(x.id)}><Trash2 size={14}/></button>
       </>}
      </div>
     </article>;
    }):query?<div className="lab-doctor-empty"><p>No entries match “{query}”.</p><button type="button" className="btn secondary" onClick={()=>setQuery('')}>Clear filter</button></div>:<Empty title="No entries yet" description={`Add your first ${placeholder.toLowerCase()} to track it here.`}/>}
   </div>
  </Panel>
 </div>;
}
function Checklist({userId}){
 const store=useWorkspace('checklist',userId),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[filter,setFilter]=useState('all');
 const doneSet=useMemo(()=>new Set(MILESTONES.map((_,i)=>i).filter(i=>store.items.some(e=>e.title===String(i)&&e.content?.done))),[store.items]);
 const progress=doneSet.size,pct=Math.round(progress/MILESTONES.length*100);
 const visible=MILESTONES.map((name,i)=>({name,i,done:doneSet.has(i)})).filter(item=>filter==='all'||(filter==='done'?item.done:!item.done));
 async function toggle(i){if(busy)return;setBusy(true);setNotice('');try{const existing=store.items.find(e=>e.title===String(i));await store.add({id:existing?.id,title:String(i),content:{done:!existing?.content?.done,label:MILESTONES[i]}})}catch(e){setNotice(e.message)}finally{setBusy(false)}}
 return <><Heading eyebrow="BUSINESS LAUNCHPAD" title="10-step launch checklist"/>
 <Panel className="lab-checklist-panel">
  <div className="lab-progress-card">
   <div className="lab-progress-head">
    <div>
     <strong>{progress} of {MILESTONES.length} steps completed</strong>
     <span className={`lab-pill${pct===100?'':' prog'}`}>{pct}%</span>
    </div>
    <div className="lab-filter-pills" role="group" aria-label="Filter milestones">
     {[['all','All'],['remaining','Remaining'],['done','Done']].map(([id,label])=><button key={id} type="button" aria-pressed={filter===id} className={filter===id?'active':''} onClick={()=>setFilter(id)}>{label}</button>)}
    </div>
   </div>
   <div className="lab-track"><i className={pct===100?'complete':''} style={{width:pct+'%'}}/></div>
  </div>
  {visible.length?<div className="lab-checklist">{visible.map(({name,i,done})=><label key={i} className={`lab-check-item${done?' is-done':''}`}>
   <input className="lab-check-input" type="checkbox" checked={done} disabled={busy||store.loading} onChange={()=>toggle(i)}/>
   <span className="lab-check-box" aria-hidden="true">{done&&<Check size={12} strokeWidth={3}/>}</span>
   <span className="lab-check-num">{String(i+1).padStart(2,'0')}</span>
   <strong>{name}</strong>
  </label>)}</div>:<div className="lab-doctor-empty"><p>{filter==='done'?'No steps completed yet.':'All 10 launch milestones completed.'}</p><button type="button" className="btn secondary" onClick={()=>setFilter('all')}>Show all steps</button></div>}
  {notice&&<InlineNotice>{notice}</InlineNotice>}
  {store.error&&<InlineNotice>{store.error}</InlineNotice>}
 </Panel></>;
}
function LaunchView({userId,view,onSelect}){if(!view)return <><Heading eyebrow="BUSINESS LAUNCHPAD" title="Launch your next idea."/><ItemGrid items={LAUNCH} onSelect={onSelect}/></>;
 return view==='checklist'?<Checklist userId={userId}/>:<><Heading eyebrow="BUSINESS LAUNCHPAD" title={LAUNCH.find(x=>x.id===view)?.name||'Workspace'}/><SimpleEntryForm key={view} kind={view} userId={userId} placeholder={LAUNCH_DEFS[view]?.heading||'Entry'} fields={LAUNCH_DEFS[view]?.fields||LAUNCH_DEFS.setup.fields} exportColumns/></>
}
export const TOOL_NAV=TOOLS.map(({id,name,icon})=>({id,name,icon}));
export const LAUNCH_NAV=LAUNCH.map(({id,name,icon})=>({id,name,icon}));
export default function Lab({userId,section='tools',publicMode=false}){
 const nav=useNavigate(),params=useParams();
 const available=section==='tools'?TOOLS:LAUNCH;
 const view=available.some(v=>v.id===params.tool)?params.tool:null;
 const root=section==='tools'?(publicMode?'/tools':'/app/tools'):'/app/launchpad';
 const select=id=>nav(id?`${root}/${id}`:root);
 return <div className="lab-root">
  {section==='tools'?<ToolsView userId={userId} view={view} onSelect={select}/>:<LaunchView userId={userId} view={view} onSelect={select}/>}
 </div>;
}
export function LabOverview({userId}){
 const calculations=useWorkspace('calculations',userId);
 const milestones=useWorkspace('checklist',userId);
 const products=useWorkspace('products',userId);
 const finished=MILESTONES.filter((_,i)=>milestones.items.some(e=>e.title===String(i)&&e.content?.done)).length;
 const tally=[{name:'Saved calculations',value:calculations.loading?'…':calculations.items.length,caption:'Costing and capacity estimates',icon:Calculator,href:'/app/tools/print-cost'},
 {name:'Launch roadmap',value:milestones.loading?'…':`${finished} / ${MILESTONES.length}`,caption:'Business launch milestones',icon:ClipboardCheck,href:'/app/launchpad/checklist'},
 {name:'Product ideas',value:products.loading?'…':products.items.length,caption:'Products in your shortlist',icon:Package,href:'/app/launchpad/products'}];
 return <section className="cf-studio-overview" aria-label="Your 3D printing workspace">
 <div className="lab-overview"><div className="lab-overview-copy"><span className="lab-eyebrow">3D STUDIO · YOUR WORKSPACE</span><h2>From course lessons to real projects.</h2><p>Inspect 3D models, estimate production costs and build your business plan from one connected dashboard.</p><div className="lab-actions"><Link className="btn" to="/app/tools/studio">Open 3D Studio <ArrowRight size={16}/></Link><Link className="btn secondary" to="/app/launchpad">Business Launchpad <Rocket size={16}/></Link></div></div><div className="lab-overview-visual"><div><Printer size={32}/><span>3D PRINTING LAB</span></div><div className="lab-overview-stats"><span><strong>7</strong> Tools</span><span><strong>6</strong> Launchpad areas</span><span><strong>10</strong> Milestones</span></div></div></div>
 <div className="cf-studio-metrics">{tally.map(({name,value,caption,icon:Icon,href})=><Link to={href} className="cf-studio-metric" key={name}><span className="cf-studio-metric-icon"><Icon size={20}/></span><span className="cf-studio-metric-label">{name}</span><strong>{value}</strong><small>{caption}</small><ArrowRight className="cf-studio-metric-arrow" size={17}/></Link>)}</div>
 {(calculations.error||milestones.error||products.error)&&<p className="lab-muted">Workspace metrics require Supabase and the 3DPM workspace migration. Course progress above remains available.</p>}
 </section>;
}
