import type { Build, Track } from './model';

export type Pose = [time:number,x:number,z:number,yaw:number,speed:number];
export type GhostRun = {milliseconds:number; poses:Pose[]; model?:Build["model"]};
const storageKey=(track:Track)=>'ahg-ghost-v1-'+track;
export function readGhost(track:Track):GhostRun|undefined {
  try{
    const value=JSON.parse(localStorage.getItem(storageKey(track))||'null');
    if(value&&Number.isFinite(value.milliseconds)&&Array.isArray(value.poses)&&value.poses.length>1&&value.poses.length<2000
      &&value.poses.every((pose:unknown)=>Array.isArray(pose)&&pose.length===5&&pose.every(Number.isFinite)))return value;
  }catch{}
}
export function saveGhost(track:Track,run:GhostRun){
  if((readGhost(track)?.milliseconds??Infinity)<=run.milliseconds)return;
  try{localStorage.setItem(storageKey(track),JSON.stringify(run));}catch{}
}
export function samplePose(poses:Pose[],time:number){
  let low=0,high=poses.length-1;
  while(high-low>1){
    const mid=(low+high)>>>1;
    if(poses[mid][0]<=time)low=mid;else high=mid;
  }
  const a=poses[low],b=poses[high];
  const t=Math.max(0,Math.min(1,(time-a[0])/Math.max(.001,b[0]-a[0])));
  const angle=Math.atan2(Math.sin(b[3]-a[3]),Math.cos(b[3]-a[3]));
  return {x:a[1]+(b[1]-a[1])*t,z:a[2]+(b[2]-a[2])*t,yaw:a[3]+angle*t,speed:a[4]+(b[4]-a[4])*t};
}
