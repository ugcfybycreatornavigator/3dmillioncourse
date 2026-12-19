import React,{Suspense,lazy} from 'react';
import {Link,useParams} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Box,Calculator,FileSearch,IndianRupee,Layers,Layers3,LayoutGrid,Search,ShieldAlert,ShieldCheck,SlidersHorizontal,Unlock} from 'lucide-react';
import Lab from '../lab/Lab';
import './free-tools.css';
const BentoPage=lazy(()=>import('../../bento/BentoPage'));
const navigation=[
 ['Tools overview','/tools',LayoutGrid],
 ['Bento Builder','/tools/bento-builder',Layers3],
 ['3D Studio','/tools/studio',Box],
 ['Print Cost','/tools/print-cost',IndianRupee],
 ['STL Diagnostics','/tools/stl-fixer',FileSearch],
 ['STL Finder','/tools/stl-finder',Search],
 ['Print Doctor','/tools/print-doctor',ShieldAlert],
 ['Calculators','/tools/calculators',Calculator],
 ['Utilities','/tools/utilities',SlidersHorizontal]
];
export default function FreeTools(){
 const {tool}=useParams();
 if(tool==='bento-builder'){
  return <div className="free-tools-page free-tools-bento-shell">
   <header className="free-tools-head free-tools-bento-head">
    <div className="free-tools-head-inner">
     <div className="free-tools-bento-left">
      <Link className="free-tools-back" to="/tools"><ArrowLeft size={15}/><span>All tools</span></Link>
      <span className="free-tools-bento-sep" aria-hidden="true"/>
      <Link className="free-tools-brand" to="/">
       <span className="free-tools-logo"><Layers size={16}/></span>
       <strong>3dmillionaire<span className="free-tools-dot">.</span></strong>
      </Link>
     </div>
     <nav aria-label="Public navigation">
      <Link to="/courses">Courses</Link>
      <Link to="/community">Community</Link>
      <Link to="/app" className="free-tools-nav-cta">Dashboard</Link>
     </nav>
    </div>
   </header>
   <main className="free-tools-bento-stage">
    <Suspense fallback={<div className="free-tools-loading">Loading 3D designer…</div>}><BentoPage fullHeight/></Suspense>
   </main>
  </div>;
 }
 return <div className="free-tools-page">
  <header className="free-tools-head">
   <div className="free-tools-head-inner">
    <Link className="free-tools-brand" to="/">
     <span className="free-tools-logo"><Layers size={18}/></span>
     <strong>3dmillionaire<span className="free-tools-dot">.</span></strong>
    </Link>
    <nav aria-label="Public navigation">
     <Link to="/courses">Courses</Link>
     <Link to="/community">Community</Link>
     <Link to="/app" className="free-tools-nav-cta">Dashboard</Link>
    </nav>
   </div>
  </header>
  <main className="free-tools-wrap">
   <div className="free-tools-intro">
    <div>
     <span className="free-tools-kicker"><Unlock size={13}/> OPEN WORKSPACE · FREE FOR EVERYONE</span>
     <h1>3D tools workspace</h1>
    </div>
    <div className="free-tools-pill"><ShieldCheck size={15}/> Browser-first tools</div>
   </div>
   <div className="free-tools-layout">
    <aside className="free-tools-side" aria-label="3D workspace tools">
     <strong>3D WORKSPACE</strong>
     <div className="free-tools-side-links">
      {navigation.map(([name,path,Icon])=><Link key={path} to={path} className={(!tool&&path==='/tools'||tool&&path.endsWith('/'+tool))?'active':''}><Icon size={16}/><span>{name}</span></Link>)}
     </div>
     <div className="free-tools-note">Free access. Sign in only if you want cloud-synced workspace records.</div>
    </aside>
    <section className="free-tools-main">
     {!tool&&<div className="free-tools-bento-card">
      <div>
       <span className="free-tools-featured-tag">FEATURED TOOL</span>
       <h2>Build a custom tray with Bento Builder</h2>
       <p>Parametric 3D CAD, editable compartments and watertight STL/3MF exports — free in your browser.</p>
       <Link to="/tools/bento-builder" className="free-tools-featured-btn">Open Bento Builder <ArrowRight size={16}/></Link>
      </div>
      <div className="free-tools-featured-art" aria-hidden="true"><Layers3 size={48}/></div>
     </div>}
     <Lab userId={null} section="tools" publicMode/>
    </section>
   </div>
  </main>
 </div>;
}
