import * as T from 'three';

type Face = {a:number;b:number;c:number;depth:number;points:Float32Array;color:string;opacity:number;layer:number};
const light=new T.Vector3(-.45,.88,-.32).normalize();

export class CanvasRenderer {
  readonly domElement=document.createElement('canvas');
  readonly shadowMap={enabled:false};
  private readonly context=this.domElement.getContext('2d',{willReadFrequently:true})!;
  private readonly projection=new T.Matrix4();
  private readonly transform=new T.Matrix4();
  private readonly normalMatrix=new T.Matrix3();
  private readonly normal=new T.Vector3();
  private readonly palette=new WeakMap<T.Material,string[]>();
  private readonly buffers=new WeakMap<T.BufferGeometry,Float32Array>();
  private faces:Face[]=[];
  private vehicleFaces:Face[]=[];
  constructor(){
    if(!this.context)throw new Error('Canvas is unavailable');
    this.domElement.dataset.renderer='canvas';
  }
  setSize(width:number,height:number,_updateStyle?:boolean){
    const scale=Math.min(1,820/width);
    this.domElement.width=Math.max(1,Math.round(width*scale));
    this.domElement.height=Math.max(1,Math.round(height*scale));
  }
  private colors(material:T.Material){
    let palette=this.palette.get(material);
    if(palette)return palette;
    const color=material.name==='asphalt'?new T.Color(0x393331):material.name==='circuit-gravel'?new T.Color(0x9b8466):material.name==='circuit-terrain'?new T.Color(0x53614b):'color' in material && material.color instanceof T.Color? material.color:new T.Color(0x49403a);
    const emissive='emissive' in material && material.emissive instanceof T.Color;
    palette=Array.from({length:20},(_,i)=>{
      const value=color.clone().multiplyScalar(.43+i*.047);
      if(emissive)value.lerp(material.emissive as T.Color,.21);
      return '#'+value.getHexString();
    });
    this.palette.set(material,palette);return palette;
  }
  private rasterFaces(width:number,height:number,faces:Face[]){
    const pixels=this.context.getImageData(0,0,width,height);
    const z=new Float32Array(width*height);
    for(const {a,b,c,points,color,opacity} of faces){
      const ax=points[a],ay=points[a+1],bx=points[b],by=points[b+1],cx=points[c],cy=points[c+1];
      const area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      const wa=1/points[a+2],wb=1/points[b+2],wc=1/points[c+2];
      const x0=Math.max(0,Math.floor(Math.min(ax,bx,cx))),x1=Math.min(width-1,Math.ceil(Math.max(ax,bx,cx)));
      const y0=Math.max(0,Math.floor(Math.min(ay,by,cy))),y1=Math.min(height-1,Math.ceil(Math.max(ay,by,cy)));
      const rgb=Number.parseInt(color.slice(1),16);
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const u=((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/area;
        const v=((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/area;
        const w=1-u-v;
        if(u<0||v<0||w<0)continue;
        if(opacity<1&&((x+y*3)&7)>=Math.round(opacity*8))continue;
        const index=y*width+x,depth=u*wa+v*wb+w*wc;
        if(depth<=z[index])continue;
        z[index]=depth;
        pixels.data[index*4]=rgb>>16;
        pixels.data[index*4+1]=(rgb>>8)&255;
        pixels.data[index*4+2]=rgb&255;
      }
    }
    this.context.putImageData(pixels,0,0);
  }
  render(scene:T.Scene,camera:T.PerspectiveCamera){
    const {context:g,domElement:{width,height}}=this;
    if(!width||!height)return;
    const background=scene.background instanceof T.Color?'#'+scene.background.getHexString():'#48302b';
    const horizon=scene.fog ? height*.37 : height*.60;
    const gradient=g.createLinearGradient(0,0,0,height);
    gradient.addColorStop(0,scene.fog?'#343b43':'#2b2f34');
    gradient.addColorStop(horizon/height,background);
    gradient.addColorStop(Math.min(.99,horizon/height+.012),scene.fog?'#735749':'#454c4e');
    gradient.addColorStop(1,scene.fog?'#514038':'#202427');
    g.fillStyle=gradient;g.fillRect(0,0,width,height);
    scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.faces.length=0;
    this.vehicleFaces.length=0;
    scene.traverseVisible(object=>{
      if(!(object instanceof T.Mesh)||Array.isArray(object.material)||object.material instanceof T.ShaderMaterial)return;
      const {geometry,material}=object;
      const faces=scene.fog&&object.userData.raceVehicle?this.vehicleFaces:this.faces;
      const position=geometry.getAttribute('position'),normals=geometry.getAttribute('normal'),indices=geometry.getIndex();
      if(!position)return;
      if(!geometry.boundingSphere)geometry.computeBoundingSphere();
      if((geometry.boundingSphere?.radius??0)>200)return;
      let points=this.buffers.get(geometry);
      if(!points){points=new Float32Array(position.count*4);this.buffers.set(geometry,points);}
      const matrix=this.transform.multiplyMatrices(this.projection,object.matrixWorld).elements;
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i),p=i*4;
        const w=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];
        points[p+3]=w;
        if(w<.10)continue;
        points[p]=(1+(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/w)*width*.5;
        points[p+1]=(1-(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/w)*height*.5;
        points[p+2]=w;
      }
      if(normals)this.normalMatrix.getNormalMatrix(object.matrixWorld);
      const palette=this.colors(material);
      const flat=material instanceof T.MeshBasicMaterial;
      for(let i=0,count=indices?.count??position.count;i<count;i+=3){
        const ia=indices?.getX(i)??i,ib=indices?.getX(i+1)??i+1,ic=indices?.getX(i+2)??i+2;
        const a=ia*4,b=ib*4,c=ic*4;
        if(points[a+3]<.10||points[b+3]<.10||points[c+3]<.10)continue;
        const ax=points[a],ay=points[a+1],bx=points[b],by=points[b+1],cx=points[c],cy=points[c+1];
        if(Math.max(ax,bx,cx)<0||Math.min(ax,bx,cx)>width||Math.max(ay,by,cy)<0||Math.min(ay,by,cy)>height)continue;
        const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
        if(Math.abs(area)<.17||(material.side===T.FrontSide&&area>0)||(material.side===T.BackSide&&area<0))continue;
        const depth=(points[a+2]+points[b+2]+points[c+2])/3;
        if(depth>180)continue;
        let shade=17;
        if(normals&&!flat){
          this.normal.set(normals.getX(ia)+normals.getX(ib)+normals.getX(ic),
            normals.getY(ia)+normals.getY(ib)+normals.getY(ic),normals.getZ(ia)+normals.getZ(ib)+normals.getZ(ic));
          this.normal.applyNormalMatrix(this.normalMatrix);
          shade=Math.min(19,Math.max(0,Math.round(5+this.normal.dot(light)*12)));
        }
        faces.push({a,b,c,depth,points,color:palette[shade],opacity:material.opacity,layer:material.name==='circuit-terrain'?0:1});
      }
    });
    if(!scene.fog){this.rasterFaces(width,height,this.faces);return;}
    this.faces.sort((a,b)=>a.layer-b.layer||b.depth-a.depth);
    for(const {a,b,c,points,color} of this.faces){
      g.beginPath();g.moveTo(points[a],points[a+1]);g.lineTo(points[b],points[b+1]);g.lineTo(points[c],points[c+1]);g.closePath();
      g.fillStyle=color;g.fill();
      g.strokeStyle=color;g.lineWidth=.6;g.stroke();
    }
    if(this.vehicleFaces.length)this.rasterFaces(width,height,this.vehicleFaces);
  }
  dispose(){this.faces=[];this.vehicleFaces=[];}
}
