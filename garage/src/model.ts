export const tracks = {
  redline: { name:"Midnight Proving Ground", description:"A floodlit test circuit with a fast straight and a technical infield.", color:0xdf5b46 },
  neon: { name:'Blackline Expressway', description:'A technical run between office towers and concrete barriers.', color:0xdb5d9c },
  dock: { name:'Freight Terminal', description:'A fast sprint past loading gantries and container yards.', color:0x57d8d0 }
} as const;
export type Track = keyof typeof tracks;
export const rivals = [
  { name:'Mika', color:0xff759d, speed:152, purse:420 },
  { name:'Rook', color:0x69cdff, speed:188, purse:650 },
  { name:'Vex', color:0xffcc67, speed:217, purse:950 }
] as const;
export type Rival = typeof rivals[number];
export const careerEvents = [
  {id:'grid-debut', name:'Grid Debut', track:'redline', rival:0, bonus:300},
  {id:'dock-qualifier', name:'Dock Qualifier', track:'dock', rival:0, bonus:400},
  {id:'city-trial', name:'City Trial', track:'neon', rival:1, bonus:550},
  {id:'redline-cup', name:'Redline Cup', track:'redline', rival:1, bonus:750},
  {id:'harbour-finals', name:'Harbour Finals', track:'dock', rival:2, bonus:1000},
  {id:'midnight-finale', name:'Midnight Finale', track:'neon', rival:2, bonus:1400},
] as const satisfies ReadonlyArray<{id:string;name:string;track:Track;rival:number;bonus:number}>;
export type CareerEvent = typeof careerEvents[number];
export const paint = { Lime:0xd3ef5e, Coral:0xd64837, Bronze:0x985e3c, Ice:0x68cee9, Pearl:0xe9edf3, "Dark Blue":0x16386a, Green:0x247846, Red:0xa71324 };
export const cars = {GT:'Porsche 911 GT3', Prototype:'Kestrel P1', Formula:'Renault F1'} as const;
export const carProfiles = {
  GT:{acceleration:1,grip:1,braking:1,topSpeed:1,description:'Balanced rear-engine GT racer.'},
  Prototype:{acceleration:1,grip:1,braking:1,topSpeed:1,description:'Low endurance prototype with a wide stance.'},
  Formula:{acceleration:1.23,grip:1.24,braking:1.19,topSpeed:1.12,description:'Open-wheel racer with quick steering and strong acceleration.'},
} as const;
export const upgrades = ['Acceleration','Handling','Braking'] as const;
export type Build = {
  careerWins?:CareerEvent["id"][]; bestTimes?:Partial<Record<Track,number>>; model:keyof typeof cars; credits:number; wins:number; levels:[number,number,number]; paint:keyof typeof paint;
  wheels:'Factory'|'Mesh'|'Track'; decal:'None'|'Stripes'|'Bolt'|'Race'; glow:'Off'|'Cyan'|'Pink'|'Amber';
};
export const stock:Build = {model:'GT',credits:400,wins:0,levels:[0,0,0],paint:'Coral',wheels:'Track',decal:'Race',glow:'Off'};
export const storageKey = 'ahg-guest-v1';
export function normalizeBuild(saved:Partial<Build>):Build {
  const build={...stock,...saved};
  if(!Object.hasOwn(cars,build.model))build.model=stock.model;
  return build;
}
export function guestBuild():Build {
  try { const value = localStorage.getItem(storageKey); return value ? normalizeBuild(JSON.parse(value)) : stock; }
  catch { return stock; }
}
export const cost = (level:number) => 240 + level * 190;
export interface Result { milliseconds:number; rivalMilliseconds:number; won:boolean; reward:number; finished:boolean }
