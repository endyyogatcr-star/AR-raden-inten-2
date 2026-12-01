'use strict';
// Sumbu X/Y mengikuti permukaan kartu. Sumbu Z mengarah keluar dari kertas.
window.buatDiorama = function(T, index, texture) {
  const group = new T.Group();
  const material = c => new T.MeshStandardMaterial({color:c,roughness:1});
  function solid(g, c, x, y, z) {
    const obj = new T.Mesh(g,material(c));
    obj.position.set(x,y,z); group.add(obj); return obj;
  }
  function box(x,y,z,w,h,d,c) { return solid(new T.BoxGeometry(w,h,d),c,x,y,z); }
  function cone(x,y,h,r,c,base=0.033) {
    const obj=solid(new T.ConeGeometry(r,h,9),c,x,y,base+h/2);
    obj.rotation.x=Math.PI/2;
  }
  const brass=0xc99a5d, moss=0x637a4b, pine=0x244d3e, clay=0x9f5638;
  box(0,0,0,0.97,0.63,0.038,0x413628);
  box(0,0,.023,.93,.595,.016,0xe8d8ad);
  const art = new T.Mesh(new T.PlaneGeometry(.88,.48),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}));
  art.position.set(0,.027,.039);group.add(art);
  if(index===0) {
    cone(-.09,-.07,.17,.21,moss,.042);cone(.10,-.09,.1,.145,pine,.044);
    const pin=solid(new T.SphereGeometry(.023,12,8),clay,-.09,-.07,.236);
    pin.name='Rajabasa';
  } else if(index===1) {
    const portrait=new T.Mesh(new T.PlaneGeometry(.42,.33),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}));
    portrait.position.set(.005,-.055,.215);portrait.rotation.x=.95;group.add(portrait);
    box(0,-.17,.055,.5,.08,.06,brass);
  } else if(index===2) {
    box(0,-.09,.055,.67,.24,.024,0x705d3c);
    for(let n=0;n<15;n++){
      const x=-.30+n*.043;
      if(Math.abs(x)<.070)continue;
      box(x,-.185,.126,.033,.026,.127,n%2?0x89623d:0x61492f);
      cone(x,-.185,.028,.020,0x80603c,.189);
    }
    box(0,-.186,.209,.179,.04,.025,0x785638);
    box(.14,-.02,.11,.17,.09,.095,0x996f43);
    cone(.14,-.02,.071,.125,0x675134,.155);
  } else if(index===3) {
    box(0,-.20,.056,.63,.019,.020,brass);
    [-.295,.295].forEach((x,n)=>solid(new T.SphereGeometry(.037,14,10),n?clay:pine,x,-.20,.083));
  } else {
    box(0,-.18,.064,.58,.115,.05,brass);
    box(0,-.18,.101,.46,.085,.026,pine);
  }
  return group;
};
