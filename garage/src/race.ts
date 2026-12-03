import type { GhostRun } from './ghost';
import type { Build, Result, Rival, Track } from './model';

export interface Controls { left:boolean; right:boolean; throttle:boolean; brake:boolean; drift:boolean }
export interface RaceOptions {
  track:Track;
  rival:Rival|null;
  build:Build;
  controls:Controls;
  ghost?:GhostRun;
  autoThrottle:()=>boolean;
  soundEnabled:()=>boolean;
  update:(seconds:number,speed:number,checkpoint:number,count:number)=>void;
  status:(status:RaceStatus)=>void;
  finish:(result:Result)=>void;
}

export type RaceStatus = {
  phase:'grid'|'countdown'|'go'|'driving'|'replay';
  lights?:number;
  place?:1|2;
  gap?:number;
};
