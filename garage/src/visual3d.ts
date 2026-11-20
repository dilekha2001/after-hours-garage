import * as T from 'three';
import { CanvasRenderer } from './canvas3d';
import { paint, type Build } from './model';

export const metal = (color:number,roughness=.4,metalness=.45) =>
  new T.MeshStandardMaterial({color,roughness,metalness});
export function box(parent:T.Object3D,w:number,h:number,d:number,material:T.Material,x=0,y=0,z=0) {
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}

type Section = [z:number,y:number,width:number];

export class RaceCar extends T.Group {
  readonly wheels: {steering:T.Group; rolling:T.Group; front:boolean}[]=[];
  wheelAngle=0;
  steerAngle=0;
  animateWheels(distance:number,steering:number,delta:number){
    this.wheelAngle=(this.wheelAngle-distance/.37)%(2*Math.PI);
    this.steerAngle=T.MathUtils.lerp(this.steerAngle,steering*.25,1-Math.exp(-12*delta));
    for(const wheel of this.wheels){
      wheel.rolling.rotation.x=this.wheelAngle;
      if(wheel.front)wheel.steering.rotation.y=this.steerAngle;
    }
  }
}
function shell(sections:Section[],lower:number,mat:T.Material){
  const positions:number[]=[],indices:number[]=[];
  for(const [z,y,w] of sections){
    positions.push(-w*.94,lower,z,-w,y-.12,z,-w*.82,y,z,w*.82,y,z,w,y-.12,z,w*.94,lower,z);
  }
  for(let i=0;i<sections.length-1;i++)for(let j=0;j<6;j++){
    const a=i*6+j,b=i*6+(j+1)%6,c=b+6,d=a+6;indices.push(a,d,b,b,d,c);
  }
  for(let i=1;i<5;i++){
    indices.push(0,i,i+1);
    const end=(sections.length-1)*6;indices.push(end,end+i+1,end+i);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,mat);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}

function quad(parent:T.Object3D,points:number[][],mat:T.Material){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
  geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,mat);parent.add(mesh);return mesh;
}

export function makeCar(build:Build,override?:number){
  const group=new RaceCar(),prototype=build.model==='Prototype';
  const color=override??paint[build.paint];
  const body=new T.MeshPhysicalMaterial({color,metalness:.48,roughness:.24,clearcoat:.85,clearcoatRoughness:.18,side:T.DoubleSide});
  const rubber=metal(0x1b1e22,.96,.04), carbon=metal(0x14171b,.47,.32);
  const glass=new T.MeshPhysicalMaterial({color:0x182a35,metalness:.48,roughness:.15,clearcoat:.9,side:T.DoubleSide});
  const chrome=metal(0xc1ccd8,.27,.68), accent=metal(0xe33424,.42,.35);
  const head=new T.MeshStandardMaterial({color:0xf7f4eb,emissive:0xffedbe,emissiveIntensity:.67,roughness:.22});
  const rear=new T.MeshStandardMaterial({color:0xef2840,emissive:0xff1327,emissiveIntensity:.75});
  const nose=prototype?-2.49:-2.26,tail=prototype?2.32:2.17,frontAxle=-1.40,rearAxle=1.39;
  const width=prototype?1.065:1.01;
  const wheelRadius=prototype?.36:.375;
  group.add(shell([
    [nose,.51,width*.79],[nose+.08,.56,width*.88],[nose+.22,.635,width*.95],
    [-1.48,prototype?.69:.82,width],[-1.02,prototype?.70:.861,width*.991],
    [-.64,prototype?.69:.876,width*.966],[.35,prototype?.66:.849,width*.948],
    [1.04,prototype?.742:.868,width*1.014],[1.49,prototype?.73:.857,width*1.025],
    [tail-.32,.738,width*.998],[tail-.12,.687,width*.947],[tail,.62,width*.874]
  ],.24,body));
  box(group,width*1.84,.064,(tail-nose)*.95,carbon,0,.204,(tail+nose)/2);
  const splitter=box(group,width*1.92,.035,.52,carbon,0,.23,nose+.095);
  splitter.scale.x=prototype?1.08:1;
  box(group,width*1.82,.018,.06,accent,0,.222,nose-.17);
  box(group,prototype?1.05:.82,.17,.065,carbon,0,.39,nose-.01);

  const sill=prototype?.65:.83,roofHeight=prototype?1.22:1.36;
  const cabFront=prototype?-.77:-.86,cabRear=prototype?.93:1.45;
  const roofFront=prototype?-.35:-.24,roofRear=prototype?.53:.66;
  const topWidth=prototype?.395:.53,lowerWidth=prototype?.545:.733;
  const top=[[-topWidth,roofHeight,roofFront],[topWidth,roofHeight,roofFront],[topWidth*.94,roofHeight,roofRear],[-topWidth*.94,roofHeight,roofRear]];
  const bottom=[[-lowerWidth,sill,cabFront],[lowerWidth,sill,cabFront],[lowerWidth*.95,sill,cabRear],[-lowerWidth*.95,sill,cabRear]];
  quad(group,top,prototype?carbon:body);
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    const points=[bottom[i],bottom[j],top[j],top[i]].map(row=>new T.Vector3(...(row as [number,number,number])));
    const at=(u:number,v:number)=>points[0].clone().lerp(points[1],u).lerp(points[3].clone().lerp(points[2],u),v).toArray();
    const span=(a:number,b:number,mat:T.Material)=>quad(group,[at(a,0),at(b,0),at(b,1),at(a,1)],mat);
    span(0,.075,body);span(.075,.925,glass);span(.925,1,body);
    if(!prototype&&i%2===1)quad(group,[at(.62,0),at(.665,0),at(.665,1),at(.62,1)],carbon);
  }
  if(prototype){
    box(group,.38,.095,.29,carbon,0,roofHeight+.05,roofRear-.04);
    const fin=quad(group,[[0,.69,.54],[0,roofHeight-.06,.62],[0,.93,tail-.26],[0,.72,tail-.26]],carbon);
    (fin.material as T.Material).side=T.DoubleSide;
  }
  const wingHeight=prototype?1.13:1.19;
  box(group,width*(prototype?2.08:1.99),.067,.38,carbon,0,wingHeight,tail-.28).rotation.x=-.12;
  box(group,width*1.83,.028,.04,accent,0,wingHeight+.031,tail-.088);
  box(group,width*1.62,.204,.028,rear,0,.54,tail+.003).scale.y=.26;
  box(group,1.45,.115,.18,carbon,0,.27,tail);
  const diffuser=box(group,width*1.58,.065,.46,carbon,0,.24,tail-.18);
  diffuser.rotation.x=.20;
  if(!prototype)for(const x of [-.41,.41]){
    const pipe=new T.Mesh(new T.CylinderGeometry(.077,.077,.11,12,1,true),chrome);
    pipe.rotation.x=Math.PI/2;pipe.position.set(x,.388,tail+.005);group.add(pipe);
    const core=new T.Mesh(new T.CircleGeometry(.062,12),carbon);core.position.set(x,.388,tail+.063);group.add(core);
  }
  for(const x of [-.62,-.35,.35,.62])box(group,.032,.105,.34,carbon,x,.239,tail+.04);
  const ventPositions=prototype?[-1.2,-.91,.94,1.17]:[-1.18,-1.05,.93,1.06];
  for(const sign of [-1,1]){
    const side=sign*width;
    box(group,.047,.19,.43,carbon,side*1.004,wingHeight-.008,tail-.27);
    box(group,.085,wingHeight-.73,.13,carbon,sign*(prototype?.735:.69),(wingHeight+.73)/2,tail-.38).rotation.x=-.20;
    box(group,.16,.10,.17,carbon,sign*(lowerWidth+.09),sill+.16,cabFront+.19);
    box(group,.033,.066,1.31,carbon,side,.285,.015);
    box(group,.024,.019,1.26,accent,side*1.016,.252,.02);
    box(group,.035,prototype?.31:.215,.52,carbon,side*.978,.507,.71);
    const lampZ=nose+(prototype?.19:.26),lampX=sign*width*.707;
    const bezel=box(group,prototype?.164:.365,.037,prototype?.405:.285,carbon,lampX,prototype?.583:.646,lampZ);
    bezel.rotation.y=sign*(prototype?.35:.21);bezel.rotation.x=.25;
    for(let i=0;i<(prototype?3:2);i++){
      const lamp=box(group,prototype?.067:.120,.022,prototype?.086:.115,head,
        lampX+(prototype?.018*i*sign:(i-.5)*.130),prototype?.601+i*.018:.665,lampZ+(prototype?(i-1)*.099:0));
      lamp.rotation.y=bezel.rotation.y;lamp.rotation.x=bezel.rotation.x;
    }
    box(group,.28,.094,.038,carbon,sign*width*.65,.379,nose+.015);
    box(group,.32,.061,.046,rear,sign*width*.66,.568,tail+.013);
    for(const z of ventPositions)box(group,.23,.012,.032,carbon,sign*.73,(z<0?(prototype?.69:.80):(prototype?.723:.838)),z);
    if(prototype){
      box(group,.23,.29,.72,carbon,sign*width*.85,.426,-.06);
      box(group,.20,.032,.98,body,sign*width*.88,.605,-.08);
    }
    for(const z of [frontAxle,rearAxle]){
      const arch=new T.Mesh(new T.TorusGeometry(wheelRadius+.066,.052,8,24,Math.PI),body);
      arch.rotation.y=sign*Math.PI/2;
      arch.position.set(side*.99,wheelRadius+.012,z);group.add(arch);
      const steering=new T.Group(),wheel=new T.Group();
      steering.position.set(sign*(width-.075),wheelRadius,z);
      steering.add(wheel);group.add(steering);
      group.wheels.push({steering,rolling:wheel,front:z===frontAxle});
      const tire=new T.Mesh(new T.CylinderGeometry(wheelRadius,wheelRadius,.325,32),rubber);
      tire.rotation.z=Math.PI/2;tire.castShadow=true;wheel.add(tire);
      const rimMat=build.wheels==='Track'?metal(0xbd9959,.25,.66):chrome;
      const hub=new T.Mesh(new T.CylinderGeometry(.264,.264,.023,24),carbon);
      hub.rotation.z=Math.PI/2;hub.position.x=sign*.166;wheel.add(hub);
      const rim=new T.Mesh(new T.TorusGeometry(.268,.021,8,26),rimMat);
      rim.rotation.y=Math.PI/2;rim.position.x=sign*.185;wheel.add(rim);
      const spokes=build.wheels==='Mesh'?12:build.wheels==='Track'?6:8;
      for(let n=0;n<spokes;n++){
        const angle=n/spokes*Math.PI*2;
        const spoke=box(wheel,.026,.213,spokes>8?.022:.036,rimMat,sign*.189,Math.cos(angle)*.115,Math.sin(angle)*.115);
        spoke.rotation.x=angle;spoke.castShadow=false;
      }
      const center=new T.Mesh(new T.CylinderGeometry(.061,.061,.026,14),accent);
      center.rotation.z=Math.PI/2;center.position.x=sign*.189;wheel.add(center);
    }
  }
  if(build.decal==='Stripes'||build.decal==='Race'){
    const ivory=metal(0xf2e4cf,.52,.12);
    for(const x of [-.09,.09]){
      const hood=box(group,.05,.012,.84,ivory,x,prototype?.665:.771,nose+.72);
      hood.rotation.x=prototype?-.15:-.235;
      box(group,.05,.011,roofRear-roofFront,ivory,x,roofHeight+.01,(roofRear+roofFront)/2);
    }
    for(const side of [-1,1])box(group,.016,.063,.79,ivory,side*width*.976,.515,-.14).rotation.x=.19;
  }
  if(build.decal==='Race'){
    const panel=metal(0xf2dec2,.66,.14);
    const print=metal(0x211911,.78,.04);
    for(const side of [-1,1]){
      const edge=side*width*.9905;
      box(group,.023,.205,.339,panel,edge,.447,-.33);
      const z=-.38;
      box(group,.029,.126,.021,print,edge,.447,z);
      box(group,.029,.024,.069,print,edge,.499,z+.024);
      box(group,.029,.024,.067,print,edge,.447,z+.027);
      box(group,.029,.024,.069,print,edge,.395,z+.024);
      box(group,.029,.064,.020,print,edge,.470,z+.057);
      box(group,.029,.024,.069,print,edge,.394,z-.063);
      box(group,.029,.124,.021,print,edge,.445,z-.080);
    }
    const noseStripe=box(group,.28,.015,.74,carbon,0,prototype?.646:.75,nose+.69);
    noseStripe.rotation.x=prototype?-.16:-.24;
  }
  if(build.decal==='Bolt'){
    const decal=new T.MeshStandardMaterial({color:0xffd594,side:T.DoubleSide});
    for(const sign of [-1,1]){
      const x=sign*(width*.98);
      quad(group,[[x,.60,.59],[x,.69,.07],[x,.51,.19],[x,.53,-.30]],decal);
      quad(group,[[x,.54,.23],[x,.46,-.16],[x,.36,-.58],[x,.38,-.07]],decal);
    }
  }
  const glow={Off:0,Cyan:0x5cf9ed,Pink:0xff51ae,Amber:0xffa544}[build.glow];
  if(glow){
    const light=new T.PointLight(glow,10,4.5);light.position.y=.19;group.add(light);
    const lamp=new T.MeshBasicMaterial({color:glow});
    for(const x of [-.83,.83])box(group,.07,.042,2.6,lamp,x,.185,0);
  }
  return group;
}

export type Display = T.WebGLRenderer | CanvasRenderer;
export function renderer(parent:HTMLElement):Display{
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance'});
  let display:Display;
  if(context){
    const r=new T.WebGLRenderer({canvas,context,antialias:true});
    r.setPixelRatio(Math.min(window.devicePixelRatio,1.6));r.outputColorSpace=T.SRGBColorSpace;
    r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.28;
    r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
    display=r;
  }else display=new CanvasRenderer();
  display.domElement.setAttribute('aria-hidden','true');
  parent.append(display.domElement);
  return display;
}
export function resize(r:Display,camera:T.PerspectiveCamera,parent:HTMLElement,onResize?:()=>void) {
  const update=()=>{const w=parent.clientWidth,h=parent.clientHeight;if(w&&h){r.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();onResize?.();}};
  const observer=new ResizeObserver(update);observer.observe(parent);update();return ()=>observer.disconnect();
}
export function disposeCar(scene:T.Object3D) {
  const materials=new Set<T.Material>();
  scene.traverse(o=>{if(o instanceof T.Mesh){
    o.geometry.dispose();
    for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
  }});
  for(const m of materials)m.dispose();
}

export function dispose(scene:T.Scene,r:Display) {
  disposeCar(scene);
  r.dispose();r.domElement.remove();
}
export function lights(scene:T.Scene) {
  scene.add(new T.HemisphereLight(0xdbeaff,0x6d6561,2.1));
  const sun=new T.DirectionalLight(0xffdfb0,3.15);sun.position.set(-50,80,-35);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:.5,far:180});
  sun.shadow.normalBias=.025;sun.shadow.bias=-.0003;scene.add(sun,sun.target);return sun;
}

export async function loadCar(build:Build,override?:number){
  if(build.model==="GT"||build.model==="Formula"){
    const {makeImportedCar}=await import("./imported-car");
    return makeImportedCar(build,override);
  }
  return makeCar(build,override);
}

export async function mountGarage(parent:HTMLElement,build:Build,signal:AbortSignal){
  const car=await loadCar(build);
  if(signal.aborted){disposeCar(car);return ()=>{};}
  const scene=new T.Scene();scene.background=new T.Color(0x2b1b18);
  const r=renderer(parent),camera=new T.PerspectiveCamera(34,1,.1,100);

  const key=lights(scene);key.position.set(-4,8,-4);
  const floor=metal(0x4c3832,.78,.12),wall=metal(0x301d1c,.8,.15);
  box(scene,21,.23,16,floor,0,-.13,0);
  box(scene,21,6,.25,wall,0,2.9,5);
  for(let i=0;i<17;i++)box(scene,13,.065,.07,metal(0x50332d),0,.65+i*.24,4.84);
  const lightMat=new T.MeshBasicMaterial({color:0xffb5a1});
  for(const x of [-6.2,6.2]){
    box(scene,.06,3,.06,lightMat,x,2.4,4.75);
    const lamp=new T.PointLight(0xff4f37,32,14);lamp.position.set(x,3,3);scene.add(lamp);
  }
  const stripe=metal(0xcb6f56,.8,.05);
  for(const x of [-2.9,2.9])box(scene,.08,.006,7.5,stripe,x,.005,0);
  if(r.domElement.dataset.renderer==="canvas"){
    const shadow=new T.Mesh(new T.CircleGeometry(1,36),new T.MeshBasicMaterial({color:0x291814,side:T.DoubleSide}));
    shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.24,2.22,1);shadow.position.set(.18,.007,.18);scene.add(shadow);
  }
  scene.add(car);
  let azimuth=.96,drag=false,previous=0;
  const down=(event:PointerEvent)=>{drag=true;previous=event.clientX;r.domElement.setPointerCapture(event.pointerId);};
  const move=(event:PointerEvent)=>{if(drag){azimuth+=(event.clientX-previous)*.012;previous=event.clientX;render();}};
  const up=()=>{drag=false;};
  r.domElement.addEventListener('pointerdown',down);r.domElement.addEventListener('pointermove',move);
  r.domElement.addEventListener('lostpointercapture',up);
  function render(){
    camera.position.set(Math.sin(azimuth)*7.2,2.9,Math.cos(azimuth)*-7.2);
    camera.lookAt(0,.73,0);r.render(scene,camera);
  }
  const stopResize=resize(r,camera,parent,render);
  return ()=>{stopResize();dispose(scene,r);};
}
