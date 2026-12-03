import { useRef, type PointerEvent } from 'react';
import type { Controls } from './race';

export function TouchCockpit({controls,autoGas}:{controls:Controls;autoGas:boolean}){
  const grip=useRef<{pointer:number;x:number;travel:number}>();
  function steer(element:HTMLDivElement,value:number){
    controls.steering=value;
    element.style.setProperty('--wheel-turn',(-value*112)+'deg');
    element.setAttribute('aria-valuenow',String(Math.round(-value*100)));
  }
  function release(event:PointerEvent<HTMLDivElement>){
    if(grip.current?.pointer!==event.pointerId)return;
    grip.current=undefined;
    steer(event.currentTarget,0);
  }
  const pedal=(key:'brake'|'throttle',label:string)=>(
    <button type="button" className={'race-pedal race-pedal-'+key}
      onPointerDown={event=>{
        event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);controls[key]=true;
      }}
      onPointerUp={()=>{controls[key]=false;}}
      onPointerCancel={()=>{controls[key]=false;}}
      onLostPointerCapture={()=>{controls[key]=false;}}>
      <span className="pedal-grip" aria-hidden="true"/><span>{label}</span>
    </button>
  );
  return <div className="touch-cockpit">
    <div className="steering-control" role="slider" aria-label="Steering wheel" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={0}
      onPointerDown={event=>{
        if(grip.current)return;
        event.preventDefault();
        const element=event.currentTarget;
        element.setPointerCapture(event.pointerId);
        grip.current={pointer:event.pointerId,x:event.clientX,travel:element.clientWidth*.43};
      }}
      onPointerMove={event=>{
        const current=grip.current;
        if(!current||current.pointer!==event.pointerId)return;
        const distance=event.clientX-current.x;
        steer(event.currentTarget,Math.max(-1,Math.min(1,-distance/current.travel)));
      }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <div className="steering-wheel" aria-hidden="true"><i/><i/><i/><span/></div>
    </div>
    <div className="race-pedals">{pedal('brake','Brake')}{pedal('throttle',autoGas?'Gas override':'Gas')}</div>
  </div>;
}
