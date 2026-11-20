import {useEffect,useRef} from 'react';

export function Intro({close}:{close:()=>void}) {
  const audio=useRef<HTMLAudioElement>(null);
  useEffect(()=>{
    const sound=audio.current;
    if(sound){sound.volume=.37;void sound.play().catch(()=>{});}
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer=window.setTimeout(close,reduced?1000:2850);
    return ()=>window.clearTimeout(timer);
  },[close]);
  const play=()=>{
    const sound=audio.current;
    if(sound){sound.currentTime=0;void sound.play().catch(()=>{});}
  };
  return <section className="startup" aria-label="After Hours Garage opening screen">
    <audio ref={audio} src={import.meta.env.BASE_URL+'ignition.wav'} preload="auto"/>
    <div className="startup-stage">
      <div className="startup-emblem">
        <span className="startup-lights" aria-hidden="true"><i/><i/><i/></span>
        <h1>After Hours <span>Garage</span></h1>
        <div className="startup-stripes" aria-hidden="true"><i/><i/><i/></div>
      </div>
      <div className="startup-actions"><button onClick={play}>Play ignition</button><button onClick={close}>Skip intro</button></div>
    </div>
  </section>;
}
