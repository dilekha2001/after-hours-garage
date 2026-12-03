import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Session } from '@supabase/supabase-js';
import { cloud } from './cloud';
import { careerEvents, carProfiles, cars, cost, guestBuild, normalizeBuild, paint, rivals, storageKey, tracks, upgrades, type Build, type CareerEvent, type Result, type Track } from './model';
import type { Controls, RaceStatus } from './race';
import { readGhost } from './ghost';
import { Intro } from './intro';
import './style.css';

type Screen = 'garage'|'race'|'results';
type Entry = {driver:string; milliseconds:number};
const clock = (ms:number) => (ms/1000).toFixed(2)+' s';
function GarageArt({build}:{build:Build}) {
  const container=useRef<HTMLDivElement>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    let release:(()=>void)|undefined;
    setError(false);
    import('./visual3d').then(async ({mountGarage})=>{
      if(!controller.signal.aborted&&container.current){
        const cleanup=await mountGarage(container.current,build,controller.signal);
        if(controller.signal.aborted)cleanup();
        else release=cleanup;
      }
    }).catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>{controller.abort();release?.();};
  },[build]);
  return <div className="garage-render" ref={container} aria-label={"Interactive 3D preview of " + cars[build.model]}>
    {error?<p role="alert">The garage preview could not load. Reload the page to retry.</p>:<span className="orbit-hint">Drag to orbit</span>}
  </div>;
}

function Race({track, rival, build, onFinish, leave, restart, fullscreen, toggleFullscreen, musicOn, toggleMusic, effectsOn, toggleEffects}:{
  track:Track;rival:number|null;build:Build;onFinish:(result:Result)=>void;leave:()=>void;restart:()=>void;
  fullscreen:boolean;toggleFullscreen:()=>void;
  musicOn:boolean;toggleMusic:()=>void;effectsOn:boolean;toggleEffects:()=>void;
}) {
  const mount=useRef<HTMLDivElement>(null);
  const controls=useRef<Controls>({left:false,right:false,throttle:false,brake:false,drift:false});
  const [autoGas,setAutoGas]=useState(()=>window.matchMedia('(pointer: coarse)').matches&&readTogglePreference('auto-gas'));
  const autoThrottle=useRef(autoGas);
  autoThrottle.current=autoGas;
  function toggleAutoGas(){
    setAutoGas(!autoGas);
    saveTogglePreference('auto-gas',!autoGas);
  }
  const callback=useRef(onFinish);
  callback.current=onFinish;
  const effects=useRef(effectsOn);
  effects.current=effectsOn;
  const [hud,setHud]=useState([0,0,0,0]);
  const [status,setStatus]=useState<RaceStatus>({phase:"grid"});
  const [ghost]=useState(()=>rival===null?readGhost(track):undefined);
  const [loadError,setLoadError]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    let close:(()=>void)|undefined;
    import('./race3d').then(async ({createRace3D})=>{
      if(!controller.signal.aborted&&mount.current){
        const release=await createRace3D(mount.current,{
        track,rival:rival===null?null:rivals[rival],build,controls:controls.current,ghost,status:setStatus,autoThrottle:()=>autoThrottle.current,soundEnabled:()=>effects.current,
        update:(...values)=>setHud(values),finish:r=>callback.current(r)
        },controller.signal);
        if(controller.signal.aborted)release();else close=release;
      }
    }).catch(()=>{if(!controller.signal.aborted)setLoadError(true);});
    return ()=>{controller.abort();close?.();};
  },[track,rival,build,ghost]);
  const touch=(key:keyof Controls,label:string)=>(
    <button type="button" className="touch-key" onPointerDown={e=>{
      e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);controls.current[key]=true;
    }} onPointerUp={()=>{controls.current[key]=false;}} onPointerCancel={()=>{controls.current[key]=false;}}
    onLostPointerCapture={()=>{controls.current[key]=false;}}>{label}</button>
  );
  return <section className="panel race">
    <div ref={mount} className="race-canvas" aria-label="3D chase camera on the racing track"/>
    <div className="race-overlay">
      <div className="race-top">
        <div className="race-panel race-identity"><h2>{tracks[track].name}</h2><span>{rival===null?(ghost?"Solo practice / Ghost loaded":"Solo practice"):"vs "+rivals[rival].name}</span>
          {status.place&&<div className="race-standing"><strong>{status.place===1?"1st":"2nd"}</strong><span>{Math.abs(status.gap??0)<.05?"Side by side":Math.abs(status.gap??0).toFixed(1)+" s "+((status.gap??0)>0?"ahead":"behind")}</span></div>}
        </div>
        <div className="race-panel race-timing">
          <div><strong>{clock(hud[0]*1000)}</strong><span>Checkpoint {hud[2]}/{hud[3] || '-'}</span></div>
          <progress className="race-progress" aria-label="Checkpoints completed" max={hud[3]||1} value={hud[2]}/>
        </div>
        <div className="race-panel race-actions">
          <button className="auto-gas-toggle" aria-pressed={autoGas} onClick={toggleAutoGas}>Auto gas {autoGas?"on":"off"}</button>
          <button aria-pressed={musicOn} onClick={toggleMusic}>Music</button>
          <button aria-pressed={effectsOn} onClick={toggleEffects}>Engine SFX</button>
          {document.fullscreenEnabled&&<button onClick={toggleFullscreen}>{fullscreen?"Exit fullscreen":"Fullscreen"}</button>}
          <button onClick={restart}>Restart</button><button onClick={leave}>Exit race</button>
        </div>
      </div>
      {loadError&&<p className="race-panel race-load" role="alert">The race could not load. Return to the garage and try again.</p>}
      {!loadError&&status.phase!=="driving"&&<div className="race-sequence" role="status">
        {status.phase==="grid"&&<span>Starting grid</span>}
        {status.phase==="countdown"&&<><div className="grid-lights" aria-hidden="true">{[1,2,3].map(light=><i key={light} className={light<=(status.lights??0)?"lit":undefined}/>)}</div><span>{4-(status.lights??1)}</span></>}
        {status.phase==="go"&&<span className="race-go">GO</span>}
        {status.phase==="replay"&&<span>Finish replay</span>}
      </div>}
      <div className="race-bottom">
        <div className="race-panel speedometer"><strong>{hud[1]}</strong><span>km/h</span></div>
        {!loadError&&status.phase==="driving"&&hud[0]===0&&!autoGas&&<p className="race-panel race-ready">Accelerate to start</p>}
        <p className="race-panel controls-note">WASD / arrows to drive &middot; Space to drift &middot; R to reset</p>
      </div>
      <div className={autoGas?"touch-controls auto-gas-active":"touch-controls"}>{touch("left","Left")}{touch("right","Right")}{touch("drift","Drift")}{touch("brake","Brake")}{!autoGas&&touch("throttle","Gas")}</div>
    </div>
  </section>;
}

function Select<T extends string>({label,value,options,labels,onChange}:{label:string;value:T;options:readonly T[];labels?:Record<T,string>;onChange:(value:T)=>void}) {
  return <label>{label}<select value={value} onChange={e=>onChange(e.target.value as T)}>{options.map(option=><option key={option} value={option}>{labels?.[option]??option}</option>)}</select></label>;
}

function readTogglePreference(key:string){
  try{return localStorage.getItem("ahg-"+key)!=="off";}catch{return true;}
}
function saveTogglePreference(key:string,enabled:boolean){
  try{localStorage.setItem("ahg-"+key,enabled?"on":"off");}catch{}
}
function App() {
  const [intro,setIntro]=useState(true);
  const closeIntro=useCallback(()=>setIntro(false),[]);
  const [build,setBuild]=useState(guestBuild);
  const buildRef=useRef(build);
  function apply(value:Build){buildRef.current=value;setBuild(value);}
  const [screen,setScreen]=useState<Screen>('garage');
  const music=useRef<HTMLAudioElement>(null);
  const [musicOn,setMusicOn]=useState(()=>readTogglePreference('music'));
  const [effectsOn,setEffectsOn]=useState(()=>readTogglePreference('effects'));
  useEffect(()=>{
    if(screen!=="race")music.current?.pause();
  },[screen]);
  function toggleMusic(){
    const enabled=!musicOn;
    setMusicOn(enabled);saveTogglePreference('music',enabled);
    const audio=music.current;
    if(enabled&&audio){audio.volume=.23;void audio.play().catch(()=>{});}
    else audio?.pause();
  }
  function toggleEffects(){
    setEffectsOn(!effectsOn);saveTogglePreference('effects',!effectsOn);
  }
  const [fullscreen,setFullscreen]=useState(()=>!!document.fullscreenElement);
  useEffect(()=>{
    const sync=()=>setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange',sync);
    return ()=>document.removeEventListener('fullscreenchange',sync);
  },[]);
  function enterFullscreen(){
    if(document.fullscreenEnabled&&!document.fullscreenElement){
      void document.documentElement.requestFullscreen().catch(()=>{});
    }
  }
  function toggleFullscreen(){
    if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
    else enterFullscreen();
  }
  const [track,setTrack]=useState<Track>('redline');
  const [rival,setRival]=useState(0);
  const [mode,setMode]=useState<"race"|"practice">("race");
  const [attempt,setAttempt]=useState(0);
  const [activeEvent,setActiveEvent]=useState<CareerEvent>();
  const [careerBonus,setCareerBonus]=useState(0);
  const [finaleWon,setFinaleWon]=useState(false);
  const careerWins=build.careerWins??[];
  const nextEvent=careerEvents.find(event=>!careerWins.includes(event.id));
  function launchEvent(event:CareerEvent){
    if(busy||(!careerWins.includes(event.id)&&nextEvent?.id!==event.id))return;
    setTrack(event.track);setRival(event.rival);setMode("race");setActiveEvent(event);
    startRun();
  }
  function leaveRun(){setScreen("garage");setActiveEvent(undefined);}
  const [newBest,setNewBest]=useState(false);
  const best=build.bestTimes?.[track];
  function startRun(){
    if(musicOn&&music.current){music.current.volume=.23;void music.current.play().catch(()=>{});}
    settled.current=false;
    setAttempt(value=>value+1);
    setNewBest(false);
    setCareerBonus(0);
    setFinaleWon(false);
    setScreen("race");
  }
  const [result,setResult]=useState<Result>();
  const [session,setSession]=useState<Session|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [entryMessage,setEntryMessage]=useState('');
  const [entries,setEntries]=useState<Entry[]>([]);
  const [email,setEmail]=useState('');
  const queue=useRef(Promise.resolve());
  const settled=useRef(false);

  useEffect(()=>{
    if(!cloud)return;
    const {data:{subscription}}=cloud.auth.onAuthStateChange((_event,value)=>setSession(value));
    return ()=>subscription.unsubscribe();
  },[]);

  const userId=session?.user.id;
  useEffect(()=>{
    const service=cloud;
    if(!service)return;
    if(!userId){setBusy(false);apply(guestBuild());return;}
    let current=true;
    setBusy(true);
    service.from('garages').select('build').eq('user_id',userId).maybeSingle().then(({data,error})=>{
      if(!current)return;
      if(error){setMessage(error.message);return;}
      apply(data ? normalizeBuild(data.build) : guestBuild());
      setBusy(false);
    });
    return ()=>{current=false;};
  },[userId]);

  useEffect(()=>{
    if(!cloud)return;
    let current=true;
    setEntries([]);
    setEntryMessage('');
    cloud.from('leaderboard').select('driver,milliseconds').eq('track',track).order('milliseconds').limit(8)
      .then(({data,error})=>{if(current){setEntries(data??[]);setEntryMessage(error?.message??'');}});
    return ()=>{current=false;};
  },[track,screen]);

  function persist(value:Build) {
    apply(value);
    const service=cloud;
    if(userId&&service){
      queue.current=queue.current.catch(()=>{}).then(async()=>{
        const {error}=await service.from('garages').upsert({user_id:userId,build:value,updated_at:new Date().toISOString()});
        if(error)setMessage('Cloud save failed. '+error.message);
      });
    }else{
      try{localStorage.setItem(storageKey,JSON.stringify(value));}
      catch{setMessage('Browser storage is unavailable. Progress is saved for this session.');}
    }
  }

  function update<K extends keyof Build>(key:K,value:Build[K]) {
    if(!busy)persist({...buildRef.current,[key]:value});
  }

  function buy(index:number){
    const value=buildRef.current, level=value.levels[index];
    const price=cost(level);
    if(busy||level>=4||value.credits<price)return;
    const levels:[number,number,number]=[...value.levels];
    levels[index]++;
    persist({...value,levels,credits:value.credits-price});
  }

  function finish(done:Result) {
    if(settled.current)return;
    settled.current=true;
    const value=buildRef.current;
    const previous=value.bestTimes?.[track];
    const improved=done.finished&&(previous===undefined||done.milliseconds<previous);
    setNewBest(improved);
    const completed=value.careerWins??[];
    const next=careerEvents.find(event=>!completed.includes(event.id));
    const matched=next&&next.track===track&&next.rival===rival;
    const cleared=mode==="race"&&done.finished&&done.won&&matched&&(!activeEvent||activeEvent.id===next.id)?next:undefined;
    const bonus=cleared?.bonus??0;
    setCareerBonus(bonus);
    const finale=done.won&&(cleared?.id==="midnight-finale"||activeEvent?.id==="midnight-finale");
    setFinaleWon(finale);
    if(finale&&effectsOn){
      const victory=new Audio(import.meta.env.BASE_URL+"victory.wav");
      victory.volume=.35;
      void victory.play().catch(()=>{});
    }
    if(improved||done.reward||cleared){
      persist({...value,credits:value.credits+done.reward+bonus,careerWins:cleared?[...completed,cleared.id]:value.careerWins,wins:value.wins+Number(done.won),
        bestTimes:improved?{...value.bestTimes,[track]:done.milliseconds}:value.bestTimes});
    }
    setResult(done);setScreen('results');
    if(mode==="race"&&cloud&&userId&&done.finished&&done.milliseconds>=5000){
      const driver=(session?.user.user_metadata?.driver as string|undefined)?.trim().slice(0,24)||'Garage driver';
      cloud.from('leaderboard').insert({user_id:userId,track,milliseconds:done.milliseconds,driver})
        .then(({error})=>{if(error)setMessage('Time submission failed. '+error.message);});
    }
  }

  return <>
    <audio ref={music} src={import.meta.env.BASE_URL+"night-run.wav"} loop preload="none"/>
    {intro&&<Intro close={closeIntro}/>}
    <main className={intro?"preparing":undefined} data-screen={screen} aria-hidden={intro||undefined}>
    <header><span className="brand">AHG <b>//</b> MOTOR CLUB</span><div className="display-actions">{document.fullscreenEnabled&&<button onClick={toggleFullscreen}>{fullscreen?"Exit fullscreen":"Fullscreen"}</button>}<strong className="credits">{build.credits.toLocaleString()} CR</strong></div></header>
    <div className="intro"><p>MIDNIGHT ENDURANCE</p><h1>After Hours <em>Garage</em></h1></div>
    {screen==='garage'&&<>
      <div className="garage-grid">
        <section className="panel garage">
          <div className="panel-head"><h2>Garage bay</h2><span>{cars[build.model]}</span></div>
          <GarageArt build={build}/>
          <p className="car-profile">{carProfiles[build.model].description}</p>
          <fieldset className="custom" disabled={busy}>
            <Select label="Car" value={build.model} options={Object.keys(cars) as (keyof typeof cars)[]} labels={cars} onChange={v=>update("model",v)}/>
            <Select label="Paint" value={build.paint} options={Object.keys(paint) as (keyof typeof paint)[]} onChange={v=>update('paint',v)}/>
            <Select label={(build.model==="GT"||build.model==="Formula")?"Wheel finish":"Wheels"} value={build.wheels} options={['Factory','Mesh','Track']} onChange={v=>update('wheels',v)}/>
            {(build.model==="GT"||build.model==="Formula")
              ? <Select label="Livery" value={build.decal==="None"?"None":"Race"} options={["None","Race"]} onChange={v=>update("decal",v)}/>
              : <Select label="Decal" value={build.decal} options={["None","Stripes","Bolt","Race"]} onChange={v=>update("decal",v)}/>}
            <Select label="Underglow" value={build.glow} options={['Off','Cyan','Pink','Amber']} onChange={v=>update('glow',v)}/>
          </fieldset>
        </section>
        <div className="side">
          <section className="panel"><div className="panel-head"><h2>Upgrade shop</h2></div><div className="panel-body">
            {upgrades.map((label,index)=>{
              const level=build.levels[index];
              return <div key={label} className="upgrade"><div>{label}<div className="bars" aria-label={'Level '+level+' of 4'}>{[0,1,2,3].map(i=><i key={i} className={i<level?'lit':''}/>)}</div></div>
                <button disabled={busy||level>=4||build.credits<cost(level)} aria-label={level>=4?label+' max level':'Upgrade '+label+' for '+cost(level)+' credits'} onClick={()=>buy(index)}>{level>=4?'Max':cost(level)+' CR'}</button></div>;
            })}
          </div></section>
          <section className="panel"><div className="panel-head"><h2>Race board</h2><span>{build.wins} wins</span></div><div className="panel-body">
            <div className="event"><Select label="Mode" value={mode} options={["race","practice"]} labels={{race:"Rival race",practice:"Solo practice"}} onChange={setMode}/><label>Track<select value={track} onChange={e=>setTrack(e.target.value as Track)}>{Object.entries(tracks).map(([id,t])=><option key={id} value={id}>{t.name}</option>)}</select></label>
            {mode==="race"&&<label>Rival<select value={rival} onChange={e=>setRival(Number(e.target.value))}>{rivals.map((r,i)=><option key={r.name} value={i}>{r.name}</option>)}</select></label>}</div>
            <p className="hint">{tracks[track].description}</p>
            <p className="hint">Personal best <strong>{best===undefined?"?":clock(best)}</strong></p>
            {mode==="race"&&nextEvent?.track===track&&nextEvent.rival===rival&&<p className="hint">Win this race to complete {nextEvent.name}.</p>}
            <button className="primary" disabled={busy} onClick={()=>{setActiveEvent(undefined);startRun();}}>{mode==="race"?"Start race":"Start practice"}</button>
          </div></section>
        </div>
      </div>
      <section className="panel career">
        <div className="panel-head"><h2>Career</h2><span>{careerEvents.filter(event=>careerWins.includes(event.id)).length} / {careerEvents.length} won</span></div>
        <div className="career-grid">{careerEvents.map(event=>{
          const won=careerWins.includes(event.id);
          const unlocked=won||nextEvent?.id===event.id;
          return <article className="career-event" key={event.id}>
            <h3>{event.name}</h3>
            <p>{tracks[event.track].name} ? vs {rivals[event.rival].name}</p>
            <p>{won?"Completed":unlocked?"First win bonus: "+event.bonus+" CR":"Win the previous event to unlock"}</p>
            <button disabled={!unlocked||busy} onClick={()=>launchEvent(event)}>{won?"Replay":unlocked?"Enter event":"Locked"}</button>
          </article>;
        })}</div>
      </section>
      <div className="support">
        <section className="panel"><div className="panel-head"><h2>Player account</h2></div><div className="panel-body">
          {!cloud?<p className="hint">Playing as a guest. Progress is saved on this device.</p>:session?
            <><p className="hint">{session.user.email} Â· {busy?'Loading cloud garage':'Cloud garage'}</p><button onClick={async()=>{await queue.current;const response=await cloud?.auth.signOut();if(response?.error)setMessage(response.error.message);}}>Sign out</button></>:
            <form onSubmit={async e=>{e.preventDefault();const response=await cloud?.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});setMessage(response?.error?.message??'Check your inbox for a sign-in link.');}}>
              <label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><button type="submit">Send sign-in link</button>
            </form>}
        </div></section>
        <section className="panel"><div className="panel-head"><h2>{tracks[track].name} leaderboard</h2></div><div className="panel-body">
          {entries.length?<ol>{entries.map((entry,i)=><li key={i}>{entry.driver}<strong>{clock(entry.milliseconds)}</strong></li>)}</ol>:<p className="hint">{entryMessage || (cloud?'No times posted yet.':'Online times appear when Supabase is connected.')}</p>}
        </div></section>
      </div>
    </>}
    {screen==='race'&&<Race key={attempt} track={track} rival={mode==="race"?rival:null} build={build} onFinish={finish} restart={startRun} leave={leaveRun} fullscreen={fullscreen} toggleFullscreen={toggleFullscreen} musicOn={musicOn} toggleMusic={toggleMusic} effectsOn={effectsOn} toggleEffects={toggleEffects}/>}
    {screen==='results'&&result&&<section className={finaleWon?"panel results finale-results":"panel results"}>
      <div className="result-car"><GarageArt build={build}/>
        {finaleWon&&<div className="finale-overlay">
          <div className="finale-confetti" aria-hidden="true">{Array.from({length:32},(_,i)=>
            <i key={i} style={{left:((i*37)%101)+"%",top:(8+(i*23)%79)+"%",animationDelay:((i%9)*-0.21)+"s"}}/>)}</div>
          <div className="finale-badge"><span aria-hidden="true">&#9733;</span> Career champion</div>
        </div>}
      </div><div className="result-content">
      <p className="eyebrow">{activeEvent?.name??tracks[track].name} / {mode==="race"?"vs "+rivals[rival].name:"Solo practice"}</p>
      <h2>{finaleWon?"Midnight Finale won":!result.finished?'Time expired':result.won?'Race won':mode==='practice'?'Practice complete':'Race complete'}</h2>
      {finaleWon&&<p className="finale-summary">Career complete. All {careerEvents.length} events won.</p>}
      {newBest&&<p className="eyebrow">New personal best</p>}
      <div className="results-grid"><div><span>Your time</span><strong>{result.finished?clock(result.milliseconds):'DNF'}</strong></div><div><span>Personal best</span><strong>{best===undefined?"?":clock(best)}</strong></div>{mode==="race"&&<><div><span>Rival time</span><strong>{clock(result.rivalMilliseconds)}</strong></div><div><span>Credits earned</span><strong>+{result.reward+careerBonus} CR</strong></div></>}</div>
      {result.won&&careerBonus===0&&nextEvent&&<p className="hint">Next Career challenge: {nextEvent.name} at {tracks[nextEvent.track].name} against {rivals[nextEvent.rival].name}.</p>}
      {careerBonus>0&&<p className="hint">{nextEvent?nextEvent.name+" unlocked.":null} First win bonus: +{careerBonus} CR.</p>}
      <div className="result-actions">{careerBonus>0&&nextEvent&&<button className="primary" onClick={()=>launchEvent(nextEvent)}>Next event</button>}<button className="primary" onClick={startRun}>Run again</button><button onClick={leaveRun}>Return to garage</button></div>
      </div>
    </section>}
    <p className="message" role="status">{message}</p>
    </main>
  </>;
}
createRoot(document.getElementById('root')!).render(<App/>);
