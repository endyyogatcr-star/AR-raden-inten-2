'use strict';
// Renderer ortografis berbasis z-buffer. Hanya menggambar ulang ketika model atau pandangan berubah.
// Memakai mesh GLB, UV dan warna verteks yang sama dengan jalur WebGL.
window.GaleriKanvas = class {
  constructor(host) {
    this.host=host;this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-label','Model 3D yang dapat diputar');
    host.append(this.canvas);this.ctx=this.canvas.getContext('2d');this.parts=[];this.pending=0;
    this.lut=new Uint8Array(1025);
    for(let i=0;i<=1024;i++){const v=i/1024;this.lut[i]=Math.round(255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055));}
  }
  material(m) {
    let tex=null;
    const im=m.map?.image;
    if(im&&im.width&&im.height){
      const c=document.createElement('canvas'),f=Math.min(1,768/Math.max(im.width,im.height));
      c.width=Math.max(1,Math.round(im.width*f));c.height=Math.max(1,Math.round(im.height*f));
      const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,c.width,c.height);
      tex={data:g.getImageData(0,0,c.width,c.height).data,w:c.width,h:c.height};
    }
    return {rgb:[m.color.r,m.color.g,m.color.b],tex};
  }
  setModel(model) {
    const T=AFRAME.THREE;this.parts=[];model.updateMatrixWorld(true);const cache=new Map();
    model.traverse(o=>{
      if(!o.isMesh)return;
      const geom=o.geometry, p=geom.attributes.position,n=geom.attributes.normal,uv=geom.attributes.uv,colors=geom.attributes.color;
      const packed=new Float32Array(p.count*11),vec=new T.Vector3(),norm=new T.Vector3(),nm=new T.Matrix3().getNormalMatrix(o.matrixWorld);
      for(let i=0;i<p.count;i++){
        vec.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);if(n)norm.fromBufferAttribute(n,i).applyNormalMatrix(nm);else norm.set(0,1,0);
        const k=i*11;packed[k]=vec.x;packed[k+1]=vec.y;packed[k+2]=vec.z;packed[k+3]=norm.x;packed[k+4]=norm.y;packed[k+5]=norm.z;
        if(uv){packed[k+6]=uv.getX(i);packed[k+7]=uv.getY(i);}
        packed[k+8]=colors?colors.getX(i):1;packed[k+9]=colors?colors.getY(i):1;packed[k+10]=colors?colors.getZ(i):1;
      }
      const mats=Array.isArray(o.material)?o.material:[o.material],indices=geom.index?.array||Uint32Array.from({length:p.count},(_,i)=>i);
      const groups=Array.isArray(o.material)?geom.groups:[{start:0,count:indices.length,materialIndex:0}];
      for(const g of groups){
        const m=mats[g.materialIndex];if(!cache.has(m))cache.set(m,this.material(m));
        this.parts.push({packed,indices:indices.subarray(g.start,g.start+g.count),mat:cache.get(m),projected:new Float32Array(p.count*6)});
      }
    });
  }
  view(yaw,pitch,zoom) {
    this.viewpoint=[yaw,pitch,zoom];
    if(!this.pending)this.pending=requestAnimationFrame(()=>{this.pending=0;this.render();});
  }
  render() {
    if(!this.parts.length)return;
    const W=this.host.clientWidth,H=this.host.clientHeight;
    if(!W||!H)return;
    const scale=Math.min(1.45,840/Math.max(W,H)),w=Math.max(1,Math.round(W*scale)),h=Math.max(1,Math.round(H*scale));
    const [yaw,pitch,zoom]=this.viewpoint,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;this.frame=this.ctx.createImageData(w,h);this.depth=new Float32Array(w*h);}
    const data=this.frame.data;data.fill(0);this.depth.fill(-Infinity);
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(const {packed:a,projected:q,mat} of this.parts){
      for(let k=0,j=0;k<a.length;k+=11,j+=6){
        const x=cy*a[k]+sy*a[k+2],z=-sy*a[k]+cy*a[k+2],y=cp*a[k+1]-sp*z;
        q[j]=x;q[j+1]=y;q[j+2]=sp*a[k+1]+cp*z;
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
        const nx=cy*a[k+3]+sy*a[k+5],nz=-sy*a[k+3]+cy*a[k+5];
        const light=.53+.59*Math.max(0,-.46*nx+.76*a[k+4]+.45*nz)+.13*Math.max(0,.66*nx+.45*a[k+4]-.55*nz);
        for(let ch=0;ch<3;ch++)q[j+3+ch]=this.lut[Math.min(1024,Math.max(0,Math.round(1024*mat.rgb[ch]*a[k+8+ch]*light)))];
      }
    }
    const top=document.querySelector('.hud-top').offsetHeight*scale,bot=document.querySelector('.scene-bar').offsetHeight*scale;
    const room=Math.max(h*.36,h-top-bot),sz=zoom*Math.min(.87*w/(x1-x0||1),.87*room/(y1-y0||1));
    const ox=w*.5-(x0+x1)*sz/2,oy=top+room*.50+(y0+y1)*sz/2;
    for(const part of this.parts){
      const {projected:q,packed:a,indices:ix,mat}=part;
      for(let j=0;j<q.length;j+=6){q[j]=ox+q[j]*sz;q[j+1]=oy-q[j+1]*sz;}
      for(let t=0;t<ix.length;t+=3){
        const ia=ix[t],ib=ix[t+1],ic=ix[t+2],i=ia*6,j=ib*6,k=ic*6;
        const ax=q[i],ay=q[i+1],bx=q[j],by=q[j+1],cx=q[k],cyy=q[k+1];
        const den=(by-cyy)*(ax-cx)+(cx-bx)*(ay-cyy);if(Math.abs(den)<.035)continue;
        const xmin=Math.max(0,Math.floor(Math.min(ax,bx,cx))),xmax=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx)));
        const ymin=Math.max(0,Math.floor(Math.min(ay,by,cyy))),ymax=Math.min(h-1,Math.ceil(Math.max(ay,by,cyy)));
        const inv=1/den, da=(by-cyy)*inv, db=(cyy-ay)*inv;
        for(let y=ymin;y<=ymax;y++){
          let aa=((by-cyy)*(xmin+.5-cx)+(cx-bx)*(y+.5-cyy))*inv;
          let bb=((cyy-ay)*(xmin+.5-cx)+(ax-cx)*(y+.5-cyy))*inv;
          for(let x=xmin;x<=xmax;x++,aa+=da,bb+=db){
            const cc=1-aa-bb;if(aa<0||bb<0||cc<0)continue;
            const off=y*w+x,depth=aa*q[i+2]+bb*q[j+2]+cc*q[k+2];if(depth<=this.depth[off])continue;
            const pos=off*4,tex=mat.tex;let sample=0;
            if(tex){
              const u=aa*a[ia*11+6]+bb*a[ib*11+6]+cc*a[ic*11+6],v=aa*a[ia*11+7]+bb*a[ib*11+7]+cc*a[ic*11+7];
              sample=4*(Math.min(tex.w-1,((u-Math.floor(u))*tex.w)|0)+tex.w*Math.min(tex.h-1,((v-Math.floor(v))*tex.h)|0));
              if(tex.data[sample+3]<100)continue;
            }
            this.depth[off]=depth;
            for(let chan=0;chan<3;chan++)data[pos+chan]=(aa*q[i+3+chan]+bb*q[j+3+chan]+cc*q[k+3+chan])*(tex?tex.data[sample+chan]/255:1);
            data[pos+3]=255;
          }
        }
      }
    }
    this.ctx.putImageData(this.frame,0,0);
  }
  clear(){this.parts=[];this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);}
  dispose(){cancelAnimationFrame(this.pending);this.clear();this.canvas.remove();}
};
