import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, type Build } from './model';
import { box, RaceCar } from './visual3d';

type Part = {position:T.Vector3; wheel:boolean; front:boolean; livery:boolean; meshes:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]};
type ImportedModel='GT'|'Formula';
const cached=new Map<ImportedModel,Promise<Part[]>>();
const sources={
  GT:{file:'911-gt3.glb',root:'Rossa_GT_Group',wheelbase:2.75},
  Formula:{file:'renault-f1.glb',root:'Grand_Prix_Renault_Group',wheelbase:3.14},
} as const;

async function prepare(key:ImportedModel):Promise<Part[]> {
  const config=sources[key];
  const model=await new GLTFLoader().loadAsync(import.meta.env.BASE_URL+config.file);
  const source=model.scene.getObjectByName(config.root);
  if(!source)throw new Error(config.file+' is missing its body group');
  model.scene.updateMatrixWorld(true);
  const positions=source.children.filter(node=>node.name.includes('_wheel_Group')).map(node=>({
    node, center:node.getWorldPosition(new T.Vector3()),front:/(^|_)Front_/.test(node.name)
  }));
  const front=positions.filter(wheel=>wheel.front),rear=positions.filter(wheel=>!wheel.front);
  if(front.length!==2||rear.length!==2)throw new Error(config.file+' is missing its wheel groups');
  const midpoint=(wheels:typeof positions)=>wheels[0].center.clone().add(wheels[1].center).multiplyScalar(.5);
  const frontAxle=midpoint(front),rearAxle=midpoint(rear);
  const direction=frontAxle.clone().sub(rearAxle);
  const scale=config.wheelbase/Math.hypot(direction.x,direction.z);
  const origin=frontAxle.clone().lerp(rearAxle,.5);
  origin.y=new T.Box3().setFromObject(source).min.y;
  const orient=new T.Matrix4().makeRotationY(Math.atan2(direction.x,-direction.z));
  const normalize=new T.Matrix4().makeScale(scale,scale,scale).multiply(orient)
    .multiply(new T.Matrix4().makeTranslation(-origin.x,-origin.y,-origin.z));
  const parts:Part[]=[];
  const bake=(nodes:T.Object3D[],part:Part)=>{
    const groups=new Map<T.MeshStandardMaterial,T.BufferGeometry[]>();
    for(const node of nodes)node.traverse(object=>{
      if(!(object instanceof T.Mesh)||!(object.material instanceof T.MeshStandardMaterial))return;
      const geometry=object.geometry.clone() as T.BufferGeometry;
      for(const attribute of Object.keys(geometry.attributes)){
        if(attribute!=='position'&&attribute!=='normal')geometry.deleteAttribute(attribute);
      }
      if(!geometry.hasAttribute('normal'))geometry.computeVertexNormals();
      for(const name of ['position','normal']){
        const attribute=geometry.getAttribute(name);
        const values=new Float32Array(attribute.count*3);
        for(let i=0;i<attribute.count;i++){
          values[i*3]=attribute.getX(i);
          values[i*3+1]=attribute.getY(i);
          values[i*3+2]=attribute.getZ(i);
        }
        geometry.setAttribute(name,new T.BufferAttribute(values,3));
      }
      if(!geometry.index)geometry.setIndex(new T.BufferAttribute(Uint32Array.from({length:geometry.getAttribute("position").count},(_,i)=>i),1));
      geometry.applyMatrix4(object.matrixWorld).applyMatrix4(normalize);
      geometry.translate(-part.position.x,-part.position.y,-part.position.z);
      const list=groups.get(object.material)??[];
      list.push(geometry);groups.set(object.material,list);
    });
    for(const [material,geometries] of groups){
      const merged=mergeGeometries(geometries);
      if(merged){
        part.meshes.push(new T.Mesh(merged,material));
        for(const geometry of geometries)geometry.dispose();
      }else for(const geometry of geometries)part.meshes.push(new T.Mesh(geometry,material));
    }
    parts.push(part);
  };
  const livery=source.children.find(node=>node.name.includes('Competition_livery'));
  const body=source.children.filter(node=>node!==livery&&!positions.some(wheel=>wheel.node===node));
  bake(body,{position:new T.Vector3(),wheel:false,front:false,livery:false,meshes:[]});
  if(livery)bake([livery],{position:new T.Vector3(),wheel:false,front:false,livery:true,meshes:[]});
  for(const wheel of positions){
    bake([wheel.node],{position:wheel.center.clone().applyMatrix4(normalize),wheel:true,front:wheel.front,livery:false,meshes:[]});
  }
  const originalGeometries=new Set<T.BufferGeometry>();
  model.scene.traverse(object=>{if(object instanceof T.Mesh)originalGeometries.add(object.geometry);});
  for(const geometry of originalGeometries)geometry.dispose();
  return parts;
}

export async function makeImportedCar(build:Build,override?:number){
  const key:ImportedModel=build.model==='Formula'?'Formula':'GT';
  let ready=cached.get(key);
  if(!ready){
    ready=prepare(key).catch(error=>{cached.delete(key);throw error;});
    cached.set(key,ready);
  }
  const parts=await ready;
  const car=new RaceCar();
  const finish=new T.Color(override??paint[build.paint]);
  const materials=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>();
  for(const part of parts){
    if(part.livery&&build.decal==='None')continue;
    const pivot=new T.Group();
    pivot.position.copy(part.position);
    car.add(pivot);
    const rolling=new T.Group();
    pivot.add(rolling);
    if(part.wheel)car.wheels.push({steering:pivot,rolling,front:part.front});
    for(const template of part.meshes){
      let material=materials.get(template.material);
      if(!material){
        material=template.material.clone();
        if(material.name.startsWith('Rosso corsa')||material.name.startsWith('Glacier cyan'))material.color.copy(finish);
        if(key==='Formula'&&build.decal==='None'&&['Porcelain pinline','Atlantic blue','Deep pool blue','Sky blue highlights'].includes(material.name)){
          material.color.copy(finish).multiplyScalar(.83);
        }
        if(key==='Formula'&&material.name==='Forged magnesium'&&build.wheels!=='Factory'){
          material.color.set(build.wheels==='Track'?0xc2a573:0xadb6c2);
        }
        if(material.name.startsWith('Carmine shadow'))material.color.copy(finish).multiplyScalar(.42);
        if(material.name.startsWith('Satin anthracite')&&build.wheels!=='Factory'){
          material.color.set(build.wheels==='Track'?0xb59159:0x9ca9b2);
        }
        if(material.name.startsWith('Diamond cut')&&build.wheels==='Track')material.color.set(0xd3b981);
        materials.set(template.material,material);
      }
      const mesh=new T.Mesh(template.geometry.clone(),material);
      mesh.castShadow=true;mesh.receiveShadow=true;
      rolling.add(mesh);
    }
  }
  const glow={Off:0,Cyan:0x5cf9ed,Pink:0xff51ae,Amber:0xffa544}[build.glow];
  if(glow){
    const lamp=new T.PointLight(glow,10,4.5);lamp.position.y=.14;car.add(lamp);
    const strip=new T.MeshBasicMaterial({color:glow});
    for(const x of [-.8,.8])box(car,.075,.035,2.3,strip,x,.14,0);
  }
  return car;
}
