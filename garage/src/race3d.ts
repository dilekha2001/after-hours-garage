import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, dispose, disposeCar, lights, loadCar, makeCar, metal, renderer, resize } from './visual3d';
import type { RaceOptions } from './race';
import { samplePose, saveGhost, type Pose } from './ghost';
import { carProfiles, type Result } from './model';

type Course = {layers:[unknown,{objects:{x:number;y:number}[]}]};
type RoutePoint = { position:T.Vector3; direction:T.Vector3; distance:number; bank:number; grade:number };

const smooth=(rate:number,dt:number)=>1-Math.exp(-rate*dt);

function roadMaterial(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  const image=ctx.createImageData(128,128);
  let seed=87;
  for(let i=0;i<image.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const x=(i/4)%128,z=Math.floor(i/512);
    const value=44+(seed>>>27)+4*Math.sin(x*.098)*Math.cos(z*.098)+2*Math.sin((x+z)*.147);
    image.data.set([value,value+2,value+4,255],i);
  }
  ctx.putImageData(image,0,0);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
  const material=new T.MeshStandardMaterial({map:texture,roughness:1});
  material.name="asphalt";
  return material;
}

function surfaceHeight(point:RoutePoint,x:number,z:number){
  const dx=x-point.position.x,dz=z-point.position.z;
  const along=dx*point.direction.x+dz*point.direction.z;
  const lateral=-dx*point.direction.z+dz*point.direction.x;
  return point.position.y+along*point.grade+lateral*point.bank;
}

function ribbon(route:RoutePoint[],left:number,right:number,material:T.Material,y:number){
  const pos:number[]=[],uv:number[]=[],indices:number[]=[];
  route.forEach(({position:p,direction:d,distance,bank},i)=>{
    pos.push(p.x-d.z*left,p.y+y+bank*left,p.z+d.x*left,p.x-d.z*right,p.y+y+bank*right,p.z+d.x*right);
    uv.push(left*.42,distance*.4,right*.42,distance*.4);
    if(i){const v=i*2;indices.push(v-2,v-1,v,v-1,v+1,v);}
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material);mesh.receiveShadow=true;return mesh;
}

function nearest(route:RoutePoint[],x:number,z:number,progress:number,local=true){
  let best=Infinity,index=progress,px=0,pz=0;
  const lower=local?Math.max(0,progress-22):0,upper=local?Math.min(route.length,progress+29):route.length;
  for(let i=lower;i<upper;i++){
    const p=route[i].position,d=(x-p.x)**2+(z-p.z)**2;
    if(d<best){best=d;index=i;px=p.x;pz=p.z;}
  }
  return {index,px,pz,distance:Math.sqrt(best)};
}

function batchScenery(scene:T.Scene,scenery:T.Group) {
  const batches=new Map<T.Material,T.BufferGeometry[]>();
  scenery.updateMatrixWorld(true);
  for(const object of scenery.children){
    if(!(object instanceof T.Mesh)||Array.isArray(object.material))continue;
    const geometries=batches.get(object.material)??[];
    geometries.push(object.geometry.applyMatrix4(object.matrixWorld));
    batches.set(object.material,geometries);
  }
  for(const [material,geometries] of batches){
    const geometry=mergeGeometries(geometries);
    if(geometry){scene.add(new T.Mesh(geometry,material));for(const original of geometries)original.dispose();}
    else for(const original of geometries)scene.add(new T.Mesh(original,material));
  }
}

function buildCourse(scene:T.Scene,route:RoutePoint[],dock:boolean,roadWidth:number) {
  const scenery=new T.Group();
  const asphalt=roadMaterial();asphalt.side=T.DoubleSide;
  const shoulder=metal(dock?0x66615d:0x625f60,.96,.04);shoulder.side=T.DoubleSide;
  const paint=metal(0xe7e8df,.87,.05);paint.side=T.DoubleSide;
  const grass=metal(dock?0x484b52:0x4c485b,.96,.02);
  box(scenery,550,.1,550,grass,0,-.10,0);
  scene.add(ribbon(route,-roadWidth-.62,roadWidth+.62,shoulder,.003));
  scene.add(ribbon(route,-roadWidth,roadWidth,asphalt,.012));
  for(const edge of [-roadWidth+.28,roadWidth-.28])scene.add(ribbon(route,edge-.06,edge+.06,paint,.025));
  const base=metal(0x95999c,.5,.32),red=metal(0xb83b41,.77,.13),white=metal(0xe0dfcf,.77,.14);
  const pole=metal(0x343b41,.57,.55),lamp=new T.MeshBasicMaterial({color:dock?0xffdc95:0xe0f5ff});
  let dash=0,barrier=0,lampAt=0;
  for(let i=0;i<route.length-1;i++){
    const {position:p,direction:d,distance}=route[i];
    const angle=Math.atan2(d.x,d.z);
    if(distance>=dash){
      box(scenery,.105,.018,2.18,paint,p.x,.031,p.z).rotation.y=angle;
      dash=distance+4.8;
    }
    if(distance>=barrier){
      for(const side of [-1,1]){
        const x=p.x-d.z*(roadWidth+.75)*side,z=p.z+d.x*(roadWidth+.75)*side;
        box(scenery,.17,.37,2.15,base,x,.32,z).rotation.y=angle;
        box(scenery,.40,.13,2.15,i%2===0?red:white,x,.064,z).rotation.y=angle;
      }
      barrier=distance+2.03;
    }
    if(distance>=lampAt){
      const x=p.x-d.z*(roadWidth+1.15),z=p.z+d.x*(roadWidth+1.15);
      box(scenery,.10,4.9,.10,pole,x,2.45,z);
      box(scenery,.60,.08,.28,lamp,x+d.z*.23,4.83,z-d.x*.23);
      lampAt=distance+20;
    }
  }
  const finish=route[route.length-2];
  const fd=finish.direction,p=finish.position;
  for(let row=0;row<2;row++)for(let col=0;col<18;col++){
    const width=roadWidth*2/18, offset=(col-8.5)*width;
    const square=box(scenery,width,.018,.56,(col+row)%2?white:pole,p.x-fd.z*offset+fd.x*row*.56,.039,p.z+fd.x*offset+fd.z*row*.56);
    square.rotation.y=Math.atan2(fd.x,fd.z);
  }
  const colors=(dock?[0x515b61,0x755744,0x39464e,0x5e6251,0x8a7852]:[0x505760,0x66676b,0x414951,0x696966,0x54595c]).map(c=>metal(c,.83,.18));
  const containerRib=metal(0x67747d,.8,.34);
  const windows=new T.MeshBasicMaterial({color:dock?0xd4ae69:0x9ed0dc});
  const pink=new T.MeshBasicMaterial({color:0xffb558}), cyan=new T.MeshBasicMaterial({color:0xdfe7e9});
  for(let x=-88;x<=88;x+=11)for(let z=-57;z<=57;z+=11){
    if(dock&&z>37)continue;
    const gap=nearest(route,x,z,0,false).distance;
    if(gap<roadWidth+6 || (Math.abs(x*3+z*7)%6)<2)continue;
    const hash=Math.abs(x*47+z*29), material=colors[hash%colors.length];
    if(dock&&hash%3!==0){
      const container=box(scenery,3.2,2.8,7.8,material,x,1.4,z);
      container.rotation.y=hash%2===0?Math.PI/2:0;
      for(let i=-6;i<=6;i++){
        const offset=i*.54;
        for(const side of [-1,1]){
          const across=side*1.615,rotated=container.rotation.y!==0;
          box(scenery,.052,2.52,.055,containerRib,x+(rotated?offset:across),1.4,z+(rotated?-across:offset));
        }
      }
      if(hash%3===1)box(scenery,3.2,2.8,7.8,colors[(hash+2)%colors.length],x,4.2,z).rotation.y=container.rotation.y;
      continue;
    }
    const tall=dock?3+hash%6:5+hash%17;
    box(scenery,6.6,tall,7.4,material,x,tall/2,z);
    box(scenery,6.9,.19,7.7,base,x,tall+.08,z);
    if(!dock){
      const trim=hash%2?pink:cyan;
      for(const side of [-1,1]){
        box(scenery,6.75,.09,.08,trim,x,tall-.52,z+side*3.75);
        box(scenery,5.8,.11,.64,trim,x,2.36,z+side*3.96);
      }
    }
    if(!dock)for(let floor=2;floor<tall-1;floor+=3){
      for(const side of [-1,1]){
        for(const offset of [-2,0,2]) box(scenery,.78,.48,.018,windows,x+offset,floor,z+side*3.71).castShadow=false;
      }
    }
  }
  for(let i=0;i<13;i++){
    const x=-155+i*23,z=-108-Math.sin(i)*19;
    const mountain=new T.Mesh(new T.ConeGeometry(27+i%4*7,18+i%5*5,6),metal(dock?0x68727b:0x56614f,.98,.02));
    mountain.position.set(x,2,z);mountain.rotation.y=i*.71;scene.add(mountain);
  }
  batchScenery(scene,scenery);
}

function buildCircuit(scene:T.Scene,route:RoutePoint[],width:number){
  const props=new T.Group();
  const asphalt=roadMaterial(),runoff=metal(0x423733,.94,.08),curb=metal(0x9d2722,.68,.08);
  const white=metal(0xe9ded0,.83,.08),line=metal(0xded8c9,.87,.05),tire=metal(0x292525,.96,.02);
  const barrier=metal(0x75726c,.8,.18),fence=metal(0x514943,.7,.44),grass=metal(0x59604a,.98,.01);
  const steel=metal(0x293142,.74,.45),warm=new T.MeshBasicMaterial({color:0xffbe9e});
  const gravel=metal(0x9b8466,.98,.02);
  const gravelImage=document.createElement('canvas');gravelImage.width=gravelImage.height=64;
  const gravelContext=gravelImage.getContext('2d')!;
  const grains=gravelContext.createImageData(64,64);
  let random=472;
  for(let i=0;i<grains.data.length;i+=4){
    random=(Math.imul(random,1664525)+1013904223)>>>0;
    const tone=143+(random>>>26);
    grains.data.set([tone,tone-18,tone-36,255],i);
  }
  gravelContext.putImageData(grains,0,0);
  const gravelMap=new T.CanvasTexture(gravelImage);
  gravelMap.colorSpace=T.SRGBColorSpace;gravelMap.wrapS=gravelMap.wrapT=T.RepeatWrapping;
  gravel.map=gravelMap;gravel.color.setHex(0xffffff);gravel.name='circuit-gravel';
  const green=metal(0x435a4d,.88,.04);
  green.side=T.DoubleSide;
  for(const mat of [asphalt,runoff,line,tire,gravel])mat.side=T.DoubleSide;
  const terrain=new T.PlaneGeometry(300,250,64,56);
  terrain.rotateX(-Math.PI/2);
  const ground=terrain.getAttribute('position');
  const groundColors=new Float32Array(ground.count*3);
  const tone=new T.Color();
  const groundHeight=(x:number,z:number)=>{
    const near=nearest(route,x,z,0,false);
    const gap=near.distance;
    const baseHeight=surfaceHeight(route[near.index],x,z);
    const verge=T.MathUtils.smoothstep(gap,14,35);
    const ridge=Math.max(0,Math.min(1,(-z-52)/70));
    return baseHeight*(1-verge)-.32+verge*(.55*Math.sin(x*.08+z*.04)+.54*Math.cos(z*.074-x*.11)+ridge*(7+3*Math.sin(x*.035)));
  };
  for(let i=0;i<ground.count;i++){
    const x=ground.getX(i),z=ground.getZ(i);
    ground.setY(i,groundHeight(x,z));
    const tint=.78+.15*Math.sin(x*.17+z*.07)*Math.cos(z*.18)+.07*Math.sin(x*.41-z*.25);
    tone.setRGB(.29*tint,.35*tint,.22*tint);
    groundColors.set(tone.toArray(),i*3);
  }
  terrain.setAttribute('color',new T.BufferAttribute(groundColors,3));
  terrain.computeVertexNormals();
  grass.color.setHex(0xffffff);
  grass.vertexColors=true;
  grass.name='circuit-terrain';
  const turf=new T.Mesh(terrain,grass);turf.receiveShadow=true;scene.add(turf);

  scene.add(ribbon(route,-width,width,asphalt,.015));
  for(const side of [-1,1]){
    const span=(inner:number,outer:number,material:T.Material,y:number)=>{
      const ends=[inner*side,outer*side].sort((a,b)=>a-b);
      scene.add(ribbon(route,ends[0],ends[1],material,y));
    };
    span(width,width+1.02,green,.009);
    span(width+1.02,width+2.9,runoff,.006);
    span(width+2.9,width+4.5,gravel,.001);
    span(width-.27,width-.18,line,.028);

  }
  for(let index=30;index<route.length-32;index+=12){
    const bend=route[index-12].direction.dot(route[index+12].direction);
    if(bend>.972)continue;
    const strip=route.slice(index-14,index+9);
    const offset=.78+Math.sin(index*.12)*.34;
    scene.add(ribbon(strip,offset,offset+.085,tire,.024));
    scene.add(ribbon(strip,offset-1.48,offset-1.395,tire,.024));
  }
  let curbAt=0,railAt=0,poleAt=8,red=true;
  for(const point of route){
    const {position:p,direction:d,distance}=point;
    const angle=Math.atan2(d.x,d.z);
    if(distance>=curbAt){
      for(const side of [-1,1]){
        const edge=width+.25;
        box(props,.48,.085,1.28,red?curb:white,p.x-d.z*edge*side,p.y+point.bank*edge*side+.039,p.z+d.x*edge*side).rotation.y=angle;
      }
      red=!red;curbAt=distance+1.2;
    }
    if(distance>=railAt){
      const edge=width+4.6;
      for(const side of [-1,1]){
        const x=p.x-d.z*edge*side,z=p.z+d.x*edge*side;
        const edgeHeight=p.y+point.bank*edge*side;
        box(props,.30,.32,3.22,barrier,x,edgeHeight+.16,z).rotation.y=angle;
        for(const y of [.37,.57,.77])box(props,.15,.12,3.22,barrier,x,edgeHeight+y,z).rotation.y=angle;
        box(props,.075,2.04,.075,fence,x,edgeHeight+1.33,z);
        for(const y of [1.1,1.65,2.28])box(props,.022,.021,3.22,fence,x,edgeHeight+y,z).rotation.y=angle;
      }
      railAt=distance+2.95;
    }
    if(distance>=poleAt){
      const x=p.x+d.z*(width+6.4),z=p.z-d.x*(width+6.4),base=p.y-point.bank*(width+6.4);
      box(props,.20,10,.20,steel,x,base+5,z);
      box(props,2.04,.75,.24,steel,x,base+10,z);
      for(let row=0;row<2;row++)for(let col=0;col<4;col++)
        box(props,.35,.23,.26,warm,x+(col-1.5)*.42,base+9.79+row*.38,z);
      poleAt=distance+30;
    }
  }
  const finish=route.at(-2)!;
  const {position:p,direction:d}=finish;
  for(let row=0;row<2;row++)for(let col=0;col<20;col++){
    const cell=width/10,offset=(col-9.5)*cell;
    box(props,cell,.018,.48,(col+row)%2?white:steel,p.x-d.z*offset+d.x*row*.48,.036,p.z+d.x*offset+d.z*row*.48).rotation.y=Math.atan2(d.x,d.z);
  }
  const pitZ=58.8,trackZ=42.5,standZ=25;
  const concrete=metal(0x847164,.87,.06),roof=metal(0x3c2d28,.64,.22),glass=metal(0x272b33,.26,.46);
  const seatColors=[0x6d322b,0x966047,0x75413a,0x433734].map(c=>metal(c,.85,.08));
  for(const center of [-20,7,34]){
    for(let row=0;row<6;row++){
      const y=.42+row*.57,z=standZ-row*1.02;
      box(props,23,y,1.18,concrete,center,y/2,z);
      for(let col=0;col<21;col++){
        if(col===10)continue;
        box(props,.74,.32,.47,seatColors[(col*7+row*3)%seatColors.length],center+col-10,y+.16,z-.05);
      }
    }
    box(props,24,.19,8,roof,center,6.04,22.4).rotation.x=-.071;
    for(const x of [center-10.5,center+10.5]){
      box(props,.16,6,.16,steel,x,3,19);
      box(props,.16,6,.16,steel,x,3,25.8);
      box(props,.10,.11,6.5,steel,x,5.8,22.4);
    }
    for(const x of [center-7,center,center+7])box(props,1.1,.055,.23,warm,x,5.9,25.4);
  }
  box(props,87,.05,5.35,asphalt,9,.011,56.3);
  const pitYellow=metal(0xf8c95d,.72,.06),pitStripe=metal(0xe8e5db,.86,.04);
  box(props,83,.015,.075,pitYellow,9,.044,58.69);
  for(let x=-29;x<50;x+=3.4)box(props,1.7,.015,.082,pitStripe,x,.044,55.19);
  for(let i=0;i<7;i++){
    const z=55.8+i*.43;
    box(props,.10,.014,1.9,pitYellow,-31.8+i*.37,.05,z).rotation.y=-.40;
  }
  box(props,66,.02,.09,white,13,.053,54.25);
  box(props,66,1.05,.28,concrete,13,.52,54.18);
  for(let i=0;i<9;i++){
    const x=i*6.8-13;
    box(props,6.62,3.5,6.9,concrete,x,1.75,pitZ+5.2);
    box(props,5.34,2.44,.14,roof,x,1.27,pitZ+1.72);
    for(const dx of [-2.62,2.62]){
      box(props,.09,.012,2.45,pitStripe,x+dx,.048,59.12);
      box(props,.15,.34,.17,pitYellow,x+dx,.17,60.18);
    }
    box(props,1.38,.28,.035,steel,x,2.91,pitZ+1.61);
    for(let segment=0;segment<=i;segment++)box(props,.073,.098,.022,warm,x-.48+segment*.112,2.91,pitZ+1.585);
    box(props,5.52,.085,.16,warm,x,2.65,pitZ+1.62);
    box(props,6.70,.19,7.24,roof,x,3.58,pitZ+5.1);
    for(let row=0;row<6;row++)box(props,5.32,.027,.028,concrete,x,.5+row*.28,pitZ+1.64);
  }
  box(props,19,5.8,6.5,concrete,38,6.48,pitZ+5.3);
  box(props,18.4,2.17,.12,glass,38,7.16,pitZ+1.98);
  box(props,19.3,.25,7,roof,38,9.45,pitZ+5.3);
  for(let x=30;x<48;x+=2.3)box(props,.09,2.18,.13,steel,x,7.16,pitZ+1.9);
  for(let x=-39;x<47;x+=9.5)for(const z of [trackZ-2.3,trackZ+2.3]){
    box(props,3.8,.012,.065,white,x,.037,z-.82);
    box(props,3.8,.012,.065,white,x,.037,z+.82);
    box(props,.065,.012,1.7,white,x-1.9,.037,z);
  }
  for(const z of [trackZ-width-1,trackZ+width+1])box(props,.30,5.6,.30,steel,-27,2.8,z);
  box(props,.31,.32,width*2+2.2,steel,-27,5.55,trackZ);
  box(props,.17,.82,5.15,steel,-27,5.09,trackZ);
  for(let i=0;i<5;i++)box(props,.20,.22,.28,new T.MeshBasicMaterial({color:0xf94a33}),-27.15,5.08,trackZ+(i-2)*.76);
  const wood=metal(0x4c4032,.97,.02);
  const canopy=[0x334432,0x43513d,0x505b41].map(color=>metal(color,.98,.02));
  for(let i=0;i<65;i++){
    const x=-143+(i*37.77)%284,z=-113+(i*16.37)%153;
    if(nearest(route,x,z,0,false).distance<18)continue;
    const y=groundHeight(x,z),h=2.8+(i%7)*.37;
    const trunk=new T.Mesh(new T.CylinderGeometry(.11,.19,h,6),wood);
    trunk.position.set(x,y+h/2,z);props.add(trunk);
    for(let j=0;j<3;j++){
      const cluster=new T.Mesh(new T.SphereGeometry(1.3+(i%5)*.13,7,5),canopy[(i+j)%3]);
      cluster.position.set(x+(j-1)*.85,y+h+.55+(j%2)*.88,z+Math.sin(j+i)*.75);
      cluster.scale.set(1.14,1.2,.93);props.add(cluster);
    }
  }
  let hairpin=Math.min(60,Math.floor(route.length*.5));
  let sharpest=Infinity;
  for(let i=90;i<route.length-70;i++){
    const bend=route[i-13].direction.dot(route[i+13].direction);
    if(bend<sharpest){sharpest=bend;hairpin=i;}
  }
  const turnStart=Math.max(0,hairpin-20),turnEnd=Math.min(route.length,hairpin+22);
  const turn=route.slice(turnStart,turnEnd);
  const turnPaint=metal(0x9b352a,.87,.14);
  turnPaint.side=T.DoubleSide;
  scene.add(ribbon(turn,width+.70,width+2.5,turnPaint,.032));
  for(let i=turnStart;i<turnEnd;i+=5){
    const {position:point,direction:dir}=route[i],edge=width+2;
    const lamp=box(props,.44,.12,.54,warm,point.x-dir.z*edge,point.y+route[i].bank*edge+.035,point.z+dir.x*edge);
    lamp.rotation.y=Math.atan2(dir.x,dir.z);
  }
  const digits:Record<string,number[]>={'0':[0,1,2,4,5,6],'1':[2,5],'5':[0,1,3,5,6]};
  const segments=[[0,.20,.18,.033],[-.10,.105,.031,.17],[.10,.105,.031,.17],[0,0,.18,.033],
    [-.10,-.105,.031,.17],[.10,-.105,.031,.17],[0,-.20,.18,.033]];
  for(const [meters,text] of [[100,'100'],[50,'50']] as const){
    const brakingDistance=route[hairpin].distance-meters;
    if(brakingDistance<2)continue;
    const bracket=route.find(point=>point.distance>=brakingDistance)!;
    const dir=bracket.direction,point=bracket.position;
    const x=point.x-dir.z*(width+3.25),z=point.z+dir.x*(width+3.25),yaw=Math.atan2(dir.x,dir.z);
    const base=surfaceHeight(bracket,x,z);
    box(props,.11,1.5,.11,steel,x,base+.75,z);
    box(props,1.18,.64,.08,steel,x,base+1.56,z).rotation.y=yaw;
    box(props,1.10,.56,.017,white,x-dir.x*.047,base+1.56,z-dir.z*.047).rotation.y=yaw;
    for(let j=0;j<text.length;j++)for(const segment of digits[text[j]]){
      const [dx,dy,w,h]=segments[segment],u=(j-(text.length-1)/2)*.29+dx;
      box(props,w,h,.017,steel,x+dir.z*u-dir.x*.059,base+1.56+dy,z-dir.x*u-dir.z*.059).rotation.y=yaw;
    }
  }
  for(let i=0;i<9;i++){
    const x=i*6.8-13;
    box(props,5.7,.085,.18,warm,x,3.36,pitZ+1.58);
    box(props,.15,2.42,.18,warm,x-2.78,1.28,pitZ+1.59);
  }
  batchScenery(scene,props);
}


function addTrackEquipment(scene:T.Scene,route:RoutePoint[],roadWidth:number,circuit:boolean,dock:boolean){
  const props=new T.Group();
  const steel=metal(0x444748,.78,.27),concrete=metal(0x6b6a64,.9,.08);
  const marking=new T.MeshBasicMaterial({color:0xffbc59});
  const lamp=new T.MeshBasicMaterial({color:0xf8ecce});
  let next=14,index=0;
  for(const {position:p,direction:d,distance} of route){
    if(distance<next)continue;
    next=distance+(dock?28:22);
    const side=index++%2?1:-1,edge=roadWidth+(circuit?6.2:4.9);
    const x=p.x-d.z*edge*side,z=p.z+d.x*edge*side;
    if(nearest(route,x,z,0,false).distance<roadWidth+2.7)continue;
    const height=dock?7.8:5.6;
    box(props,.39,.43,.39,concrete,x,.215,z);
    box(props,.135,height,.135,steel,x,height/2,z);
    box(props,.69,.11,.27,lamp,x+d.z*.31*side,height-.1,z-d.x*.31*side);
    const panel=box(props,.95,.55,.07,steel,x,1.26,z);
    panel.rotation.y=Math.atan2(d.x,d.z);
    for(let stripe=-1;stripe<=1;stripe++){
      const offset=stripe*.23,face=.042;
      const tag=box(props,.093,.35,.014,marking,x+d.z*offset-d.x*face,1.26,z-d.x*offset-d.z*face);
      tag.rotation.y=panel.rotation.y;tag.rotation.z=-.35;
    }
    if(dock){
      const far=8,fx=x-d.z*far*side,fz=z+d.x*far*side;
      if(nearest(route,fx,fz,0,false).distance<=roadWidth+4)continue;
      box(props,.24,height,.24,steel,fx,height/2,fz);
      const beam=box(props,far,.26,.26,steel,(x+fx)/2,height-.08,(z+fz)/2);
      beam.rotation.y=Math.atan2(d.x,d.z);
    }
  }
  batchScenery(scene,props);
}

function addSky(scene:T.Scene,dock:boolean,circuit:boolean){
  const shader=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{low:{value:new T.Color(circuit?0x8b969d:dock?0x8e8475:0x767f8c)},high:{value:new T.Color(circuit?0x121b24:dock?0x22262b:0x151b25)}},
    vertexShader:`
      varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec3 direction;
      uniform vec3 low;
      uniform vec3 high;
      void main(){
        vec3 d=normalize(direction);
        float t=smoothstep(-.04,.63,d.y);
        float cloud=sin(d.x*21.+d.z*14.)*.36+sin(d.x*45.-d.y*37.+d.z*18.)*.23+sin(d.x*96.+d.z*39.)*.12;
        float w=smoothstep(.2,.59,cloud)*smoothstep(.09,.29,d.y)*.35;
        gl_FragColor=vec4(mix(mix(low,high,t),vec3(.84,.86,.89),w),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const sky=new T.Mesh(new T.SphereGeometry(223,28,16),shader);sky.renderOrder=-20;scene.add(sky);
}

export async function createRace3D(parent:HTMLElement,options:RaceOptions,signal:AbortSignal){
  const response=await fetch(import.meta.env.BASE_URL+options.track+'.tmj',{signal});
  if(!response.ok)throw new Error('Track geometry could not load');
  const course=await response.json() as Course;
  if(signal.aborted)return ()=>{};
  const rival=options.rival;
  const [car,opponent]=await Promise.all([
    loadCar(options.build),
    rival?loadCar({...options.build,model:rival.name==='Mika'?'GT':'Prototype',glow:'Off',decal:'Stripes',wheels:'Track'},rival.color):null
  ]);
  if(signal.aborted){disposeCar(car);if(opponent)disposeCar(opponent);return ()=>{};}
  const points=course.layers[1].objects.map(p=>new T.Vector3((p.x-660)/8,0,(p.y-380)/8));
  const curve=new T.CatmullRomCurve3(points,false,'catmullrom',.38);
  const length=curve.getLength();
  const elevated=options.track==="redline"&&length>=220;
  const surfaceBump=(distance:number,center:number,halfWidth:number)=>{
    const t=(distance-center)/halfWidth;
    return Math.abs(t)<1?(1+Math.cos(Math.PI*t))/2:0;
  };
  const elevation=(distance:number)=>elevated?4.1*surfaceBump(distance,129,50):0;
  const route=curve.getSpacedPoints(Math.ceil(length/0.52)).map((position,i,points)=>{
    const previous=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];
    const distance=i/(points.length-1)*length;
    const direction=next.clone().sub(previous).setY(0).normalize();
    return {position:position.clone().setY(elevation(distance)),direction,distance,
      bank:elevated?.105*surfaceBump(distance,153,30):0,
      grade:(elevation(distance+.1)-elevation(distance-.1))/.2};
  });
  const dock=options.track==='dock',circuit=options.track==='redline',scene=new T.Scene();
  const roadWidth=circuit?7.15:5.4;
  const barrierEdge=roadWidth+(circuit?4.23:-.42);
  scene.background=new T.Color(circuit?0x69747d:dock?0x71695f:0x616b78);
  scene.fog=new T.FogExp2(scene.background,dock ? .008 : .010);
  const renderer3d=renderer(parent);
  renderer3d.shadowMap.enabled=false;
  const camera=new T.PerspectiveCamera(61,1,.13,260),stopResize=resize(renderer3d,camera,parent);
  const sun=lights(scene);sun.position.set(-46,67,34);sun.intensity=2.8;
  addSky(scene,dock,circuit);
  if(circuit)buildCircuit(scene,route,roadWidth);
  else buildCourse(scene,route,dock,roadWidth);
  addTrackEquipment(scene,route,roadWidth,circuit,dock);
  scene.add(car);if(opponent)scene.add(opponent);
  const ghost=options.ghost?makeCar({...options.build,model:options.ghost.model==='Prototype'?'Prototype':'GT',glow:'Off',decal:'None'},0x97e8f3):null;
  if(ghost){
    ghost.visible=false;
    ghost.traverse(part=>{
      if(part instanceof T.Mesh){
        part.userData.raceVehicle=true;
        part.material=part.material.clone();
        part.material.transparent=true;
        part.material.opacity=.38;
        part.material.depthWrite=false;
      }
    });
    scene.add(ghost);
  }
  for(const vehicle of [car,opponent])vehicle?.traverse(part=>{part.userData.raceVehicle=true;});
  const shadow=new T.Mesh(new T.CircleGeometry(1.52,28),new T.MeshBasicMaterial({color:0x111218,opacity:.34,transparent:true,depthWrite:false}));
  shadow.scale.set(.72,1.42,1);shadow.rotation.x=-Math.PI/2;scene.add(shadow);
  const otherShadow=shadow.clone();if(opponent)scene.add(otherShadow);
  const checkpoint=new T.Group(),markerMat=new T.MeshBasicMaterial({color:0xff694e,transparent:true,opacity:.86});
  if(circuit){
    markerMat.color.setHex(0xffc060);
    const board=new T.MeshStandardMaterial({color:0x252727,roughness:.88});
    for(const side of [-1,1]){
      const x=(roadWidth+.72)*side;
      box(checkpoint,.1,1.08,.1,board,x,.54,0);
      box(checkpoint,.75,.40,.065,board,x,.88,-.05);
      for(let stripe=-1;stripe<=1;stripe++){
        const mark=box(checkpoint,.079,.255,.026,markerMat,x+stripe*.16,.88,-.092);
        mark.rotation.z=-.39;
      }
    }
  }else{
    for(const x of [-4.1,4.1])box(checkpoint,.23,2.75,.23,markerMat,x,1.38,0);
    box(checkpoint,8.35,.16,.18,markerMat,0,2.8,0);
  }
  scene.add(checkpoint);
  const count=circuit?14:dock?9:13;
  let checkpointIndex=1;
  function updateCheckpoint(){
    const location=route[Math.min(route.length-1,Math.round((checkpointIndex/count)*(route.length-1)))];
    checkpoint.position.copy(location.position);
    checkpoint.rotation.z=Math.atan(location.bank);
    checkpoint.rotation.y=Math.atan2(location.direction.x,location.direction.z);
  }
  updateCheckpoint();
  const start=route[0],pos=start.position.clone().add(new T.Vector3(start.direction.z,0,-start.direction.x).multiplyScalar(1.6));
  let yaw=Math.atan2(-start.direction.x,-start.direction.z),index=0,rivalDistance=0,rivalTime=0,elapsed=0,hud=0,frameId=0,last=performance.now(),finished=false;
  const velocity=new T.Vector3(),keys=new Set<string>(),look=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3();
  const engine=new Audio(import.meta.env.BASE_URL+'race-motor.wav');
  const rivalEngine=new Audio(import.meta.env.BASE_URL+'race-motor.wav');
  for(const sound of [engine,rivalEngine]){sound.loop=true;sound.preservesPitch=false;}
  const skid=new Audio(import.meta.env.BASE_URL+'skid.wav');skid.volume=.17;
  const crowd=new Audio(import.meta.env.BASE_URL+'crowd.wav');crowd.volume=.25;
  const sequenceStarted=performance.now();
  const gridSeconds=1.75,goAt=gridSeconds+3;
  const poses:Pose[]=[];
  const rivalPoses:Pose[]=[];
  let sampleAt=0,stage=-1,activeResult:Result|undefined,replayStart=0;
  let audioRetryAt=0,lastSkid=-1,entered=false,accelerating=false;
  const callBeep=new Audio(import.meta.env.BASE_URL+'start-tone.wav');callBeep.volume=.36;
  const greenBeep=new Audio(import.meta.env.BASE_URL+'go-tone.wav');greenBeep.volume=.39;
  function updateSound(){
    if(!options.soundEnabled()){
      engine.pause();rivalEngine.pause();skid.pause();return;
    }
    const speed=velocity.length();
    engine.volume=accelerating?.26:.14;
    engine.playbackRate=.69+Math.min(1.67,speed/15)+(accelerating?.13:0);
    if(opponent){
      rivalEngine.volume=.18/(1+pos.distanceTo(opponent.position)*.14);
      rivalEngine.playbackRate=.60+Math.min(1.38,opponentSpeed/15);
    }
    const now=performance.now();
    if(now>=audioRetryAt){
      audioRetryAt=now+400;
      if(engine.paused)void engine.play().catch(()=>{});
      if(opponent&&rivalEngine.paused)void rivalEngine.play().catch(()=>{});
    }
  }
  const clear=()=>keys.clear();
  const down=(event:KeyboardEvent)=>{
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyW','KeyA','KeyS','KeyD','KeyR'].includes(event.code)){
      event.preventDefault();keys.add(event.code);
    }
  };
  const up=(event:KeyboardEvent)=>keys.delete(event.code);
  addEventListener('keydown',down);addEventListener('keyup',up);addEventListener('blur',clear);
  const key=(a:string,b:string)=>keys.has(a)||keys.has(b);
  const [accel,grip,braking]=options.build.levels;
  const profile=carProfiles[options.build.model];
  let opponentSpeed=0;
  let steerInput=0;
  function simulate(dt:number){
    const c=options.controls,brake=c.brake||key('ArrowDown','KeyS');
    const autoGas=options.autoThrottle();
    const ahead=route[Math.min(route.length-1,index+26)].direction;
    const corner=T.MathUtils.clamp((1-route[index].direction.dot(ahead))*3.8,0,1);
    const assistedLimit=(21+accel*2.1)*(1-corner*.44);
    const throttle=!brake&&(c.throttle||key('ArrowUp','KeyW')||(autoGas&&velocity.length()<assistedLimit));
    const drift=c.drift||keys.has('Space');
    const steer=T.MathUtils.clamp(c.steering+Number(key('ArrowLeft','KeyA'))-Number(key('ArrowRight','KeyD')),-1,1);
    steerInput=steer;
    accelerating=throttle;
    if(throttle||brake||steer)entered=true;
    if(!entered)return;
    elapsed+=dt;
    const speed=velocity.length();
    if(options.soundEnabled()&&drift&&steer&&speed>7&&elapsed-lastSkid>.55){lastSkid=elapsed;skid.currentTime=0;void skid.play().catch(()=>{});}
    yaw+=steer*(1.38+grip*.11+(drift ? .35 : 0))*profile.grip*dt*Math.min(1,speed/5);
    forward.set(-Math.sin(yaw),0,-Math.cos(yaw));
    right.set(-forward.z,0,forward.x);
    const forwardSpeed=velocity.dot(forward);
    if(throttle)velocity.addScaledVector(forward,(7.7+accel*1.3)*profile.acceleration*dt);
    if(brake){
      if(forwardSpeed>.55)velocity.multiplyScalar(Math.exp(-(3.9+braking*.64)*profile.braking*dt));
      else if(!autoGas&&!throttle&&forwardSpeed>-3.4)velocity.addScaledVector(forward,-3.7*dt);
    }
    velocity.addScaledVector(right,-velocity.dot(right)*smooth(drift ? 1.30 : (5.7+grip*1.25)*profile.grip,dt));
    velocity.multiplyScalar(Math.exp(-(throttle ? .28 : .68)*dt)).clampLength(0,(22+accel*3.45)*profile.topSpeed);
    if(elevated)velocity.addScaledVector(route[index].direction,-route[index].grade*6.2*dt);
    pos.addScaledVector(velocity,dt);
    if(opponent){
      const separation=pos.clone().sub(opponent.position);
      const lateral=separation.dot(right);
      if(Math.abs(separation.dot(forward))<3.75&&Math.abs(lateral)<2.25){
        const side=Math.sign(lateral)||1;
        pos.addScaledVector(right,(2.25-Math.abs(lateral))*side);
        velocity.addScaledVector(right,side*.48);
      }
    }
    let nearestPoint=nearest(route,pos.x,pos.z,index);
    index=nearestPoint.index;
    if(circuit&&nearestPoint.distance>roadWidth+.18)velocity.multiplyScalar(Math.exp(-1.6*dt));
    if(nearestPoint.distance>barrierEdge){
      const offset=new T.Vector3(pos.x-nearestPoint.px,0,pos.z-nearestPoint.pz).normalize();
      pos.set(nearestPoint.px+offset.x*barrierEdge,0,nearestPoint.pz+offset.z*barrierEdge);
      const hit=velocity.dot(offset);
      if(hit>0)velocity.addScaledVector(offset,-hit*1.19).multiplyScalar(.88);
    }
    if(keys.delete('KeyR')){
      const anchor=route[index];pos.copy(anchor.position);velocity.setScalar(0);
      yaw=Math.atan2(-anchor.direction.x,-anchor.direction.z);
      nearestPoint=nearest(route,pos.x,pos.z,index);
    }
    const progress=route[nearestPoint.index].distance;
    if(checkpointIndex<count&&progress>=checkpointIndex/count*length){
      checkpointIndex++;updateCheckpoint();
    }
    if(rival){
      const aiIndex=Math.min(route.length-1,Math.round(rivalDistance/length*(route.length-1)));
      const ai=route[aiIndex],next=route[Math.min(route.length-1,aiIndex+14)];
      const target=(rival.speed/9.4)*(.46+.54*Math.max(0,ai.direction.dot(next.direction)));
      opponentSpeed=T.MathUtils.lerp(opponentSpeed,target,smooth(2.3,dt));
      rivalDistance=Math.min(length,rivalDistance+opponentSpeed*dt);
      if(!rivalTime&&rivalDistance>=length-.5)rivalTime=elapsed;
    }
    if(elapsed>=sampleAt){
      sampleAt=elapsed+.115;
      poses.push([elapsed,pos.x,pos.z,yaw,speed]);
      if(opponent){
        const ai=route[Math.min(route.length-1,Math.round(rivalDistance/length*(route.length-1)))];
        rivalPoses.push([elapsed,ai.position.x-ai.direction.z*1.65,ai.position.z+ai.direction.x*1.65,
          Math.atan2(-ai.direction.x,-ai.direction.z),opponentSpeed]);
      }
    }
    if(elapsed>=hud){
      hud=elapsed+.08;
      options.update(elapsed,Math.round(speed*3.6),checkpointIndex-1,count);
      if(rival&&stage===5){
        const difference=progress-rivalDistance;
        options.status({phase:'driving',place:difference>=0?1:2,gap:difference/Math.max(8,opponentSpeed)});
      }
    }
    const passed=checkpointIndex===count&&progress>=length-.8;
    if(passed||elapsed>=150){
      finished=true;
      if(passed)options.update(elapsed,Math.round(speed*3.6),count,count);
      engine.pause();rivalEngine.pause();if(options.soundEnabled())void crowd.play().catch(()=>{});
      const won=!!rival&&passed&&!rivalTime;
      activeResult={milliseconds:Math.round(elapsed*1000),rivalMilliseconds:rival?Math.round((rivalTime||elapsed+(length-rivalDistance)/(rival.speed/10.5))*1000):0,
        won,finished:passed,reward:rival?(won?rival.purse:passed?125:0):0};
      if(passed){
        poses.push([elapsed,pos.x,pos.z,yaw,speed]);
        saveGhost(options.track,{milliseconds:activeResult.milliseconds,poses,model:options.build.model});
        replayStart=performance.now();
        checkpoint.visible=false;
        if(ghost)ghost.visible=false;
        options.status({phase:'replay'});
      }
    }
  }
  const upAxis=new T.Vector3(),facing=new T.Vector3(),cross=new T.Vector3(),basis=new T.Matrix4();
  const shadowTurn=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
  function placeVehicle(vehicle:T.Object3D,x:number,z:number,heading:number,point:RoutePoint,shade?:T.Object3D,lift=0){
    vehicle.position.set(x,surfaceHeight(point,x,z)+lift,z);
    const {direction:d,grade,bank}=point;
    upAxis.set(-d.x*grade+d.z*bank,1,-d.z*grade-d.x*bank).normalize();
    facing.set(Math.sin(heading),0,Math.cos(heading)).projectOnPlane(upAxis).normalize();
    cross.crossVectors(upAxis,facing);
    vehicle.quaternion.setFromRotationMatrix(basis.makeBasis(cross,upAxis,facing));
    if(shade){
      shade.position.copy(vehicle.position).addScaledVector(upAxis,.037);
      shade.quaternion.copy(vehicle.quaternion).multiply(shadowTurn);
    }
  }
  function draw(dt:number,gridTime?:number){
    placeVehicle(car,pos.x,pos.z,yaw,route[index],shadow);
    forward.set(-Math.sin(yaw),0,-Math.cos(yaw));
    car.animateWheels(velocity.dot(forward)*dt,steerInput,dt);
    if(opponent){
      opponent.animateWheels(opponentSpeed*dt,0,dt);
      const ai=route[Math.min(route.length-1,Math.round(rivalDistance/length*(route.length-1)))];
      placeVehicle(opponent,ai.position.x-ai.direction.z*1.65,ai.position.z+ai.direction.x*1.65,Math.atan2(-ai.direction.x,-ai.direction.z),ai,otherShadow);
    }
    const behind=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const follow=pos.clone().addScaledVector(behind,10.2+velocity.length()*.055);follow.y=car.position.y+4.7;
    camera.position.lerp(follow,dt?smooth(6,dt):1);
    const target=pos.clone().addScaledVector(behind,-4);target.y=car.position.y+.94;
    look.lerp(target,dt?smooth(8,dt):1);
    if(ghost&&options.ghost){
      ghost.visible=elapsed>0&&elapsed*1000<=options.ghost.milliseconds;
      if(ghost.visible){
        const pose=samplePose(options.ghost.poses,elapsed);
        const ghostPoint=route[nearest(route,pose.x,pose.z,0,false).index];
        placeVehicle(ghost,pose.x,pose.z,pose.yaw,ghostPoint,undefined,.022);
      }
    }
    if(gridTime!==undefined){
      const angle=yaw+T.MathUtils.lerp(1.94,.46,gridTime);
      camera.position.set(pos.x+8.5*Math.sin(angle),2.8+gridTime,pos.z+8.5*Math.cos(angle));
      look.set(pos.x,.85,pos.z);
    }
    camera.lookAt(look);renderer3d.render(scene,camera);updateSound();
  }
  function drawReplay(time:number){
    const t=Math.max(poses[0][0],elapsed-2.4)+time*.92;
    const pose=samplePose(poses,t);
    placeVehicle(car,pose.x,pose.z,pose.yaw,route[nearest(route,pose.x,pose.z,index).index],shadow);
    car.animateWheels(pose.speed/60,0,1/60);
    if(opponent&&rivalPoses.length){
      const other=samplePose(rivalPoses,t);
      placeVehicle(opponent,other.x,other.z,other.yaw,route[nearest(route,other.x,other.z,0,false).index],otherShadow);
    }
    const finish=route[route.length-1];
    const side=new T.Vector3(-finish.direction.z,0,finish.direction.x);
    camera.position.copy(finish.position).addScaledVector(side,12.8).addScaledVector(finish.direction,-3.8+time*1.8);
    camera.position.y=finish.position.y+3.2;camera.lookAt(pose.x,car.position.y+.8,pose.z);
    renderer3d.render(scene,camera);
  }
  function update(now:number){
    const dt=Math.min(.095,(now-last)/1000);last=now;
    if(activeResult){
      if(!activeResult.finished||(now-replayStart)>=2750){options.finish(activeResult);return;}
      drawReplay((now-replayStart)/1000);
      frameId=requestAnimationFrame(update);return;
    }
    const pre=(now-sequenceStarted)/1000;
    const phase=pre<gridSeconds?0:pre<goAt?1+Math.min(2,Math.floor(pre-gridSeconds)):pre<goAt+.72?4:5;
    if(phase!==stage){
      stage=phase;
      if(stage===0)options.status({phase:'grid'});
      if(stage>=1&&stage<=3){
        options.status({phase:'countdown',lights:stage});
        if(options.soundEnabled()){callBeep.currentTime=0;void callBeep.play().catch(()=>{});}
      }
      if(stage===4){
        options.status({phase:'go'});
        if(options.soundEnabled())void greenBeep.play().catch(()=>{});
      }
      if(stage===5)options.status({phase:'driving'});
    }
    if(pre<goAt){
      accelerating=options.controls.throttle||key('ArrowUp','KeyW');
      draw(dt,pre<gridSeconds?Math.min(1,pre/gridSeconds):undefined);
    }else{
      const steps=Math.max(1,Math.ceil(dt/.017));
      for(let i=0;i<steps&&!finished;i++)simulate(dt/steps);
      if(!finished)draw(dt);
    }
    frameId=requestAnimationFrame(update);
  }
  options.update(0,0,0,count);draw(0,0);
  frameId=requestAnimationFrame(update);
  return ()=>{
    cancelAnimationFrame(frameId);removeEventListener('keydown',down);removeEventListener('keyup',up);removeEventListener('blur',clear);
    engine.pause();rivalEngine.pause();skid.pause();stopResize();dispose(scene,renderer3d);
  };
}
