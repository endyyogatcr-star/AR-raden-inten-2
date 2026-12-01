'use strict';
(() => {
  const button=document.getElementById('nyalakan');
  const setup=document.getElementById('setup');
  const stage=document.getElementById('panggung');
  const state=document.getElementById('status');
  const message=document.getElementById('pesan');
  const stop=document.getElementById('matikan');
  let scene, anchor, obj, ready=false, tracked=false, generation=0, timer, started=false, failed=false;
  const texCache = new Map();
  function script(src) {
    return new Promise((resolve,reject)=>{
      const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=reject;document.head.append(el);
    });
  }
  function release() {
    clearTimeout(timer);
    try { const sys=scene?.systems?.['mindar-image-system']; if (sys?.controller && sys.video?.srcObject) sys.stop(); } catch (_) {}
    stage.querySelectorAll('video').forEach(v=>v.srcObject?.getTracks().forEach(t=>t.stop()));
  }
  function showError(text) {
    failed=true;ready=false; release();
    setup.hidden=false; state.hidden=stop.hidden=true;
    document.getElementById('petunjuk').textContent=text;
    button.textContent='Coba lagi';button.disabled=false;
    button.onclick=()=>location.reload();
  }
  function clearModel() {
    if(!obj)return;
    anchor.object3D.remove(obj);
    obj.traverse(el=>{el.geometry?.dispose(); el.material?.dispose();});obj=null;
  }
  async function updateModel() {
    if(!ready)return;
    const rev=++generation, n=active, T=AFRAME.THREE;
    const path='assets/'+KISAH[n].image;
    try {
      if(!texCache.has(path))texCache.set(path,new T.TextureLoader().loadAsync(path));
      const tex=await texCache.get(path);
      if(rev!==generation||!ready)return;
      tex.colorSpace=T.SRGBColorSpace;
      clearModel();obj=window.buatDiorama(T,n,tex);anchor.object3D.add(obj);
    } catch (_) {showError('Ilustrasi adegan gagal dimuat. Muat ulang kamera atau lanjutkan di mode baca.');}
  }
  function tracking(found) {
    tracked=found;
    message.textContent=found?'Kartu terbaca · Ketuk diorama untuk detail':'Arahkan kamera ke seluruh gambar pada kartu.';
  }
  function createScene() {
    scene=document.createElement('a-scene');
    scene.setAttribute('embedded','');
    scene.setAttribute('mindar-image','imageTargetSrc: assets/kartu.mind; autoStart: false; maxTrack: 1; uiLoading: no; uiScanning: no; uiError: no');
    scene.setAttribute('renderer','alpha: true; antialias: true; colorManagement: true');
    scene.setAttribute('vr-mode-ui','enabled: false');
    scene.setAttribute('xr-mode-ui','enabled: false');
    scene.setAttribute('device-orientation-permission-ui','enabled: false');
    scene.innerHTML='<a-camera position="0 0 0" look-controls="enabled:false" wasd-controls="enabled:false"></a-camera><a-entity light="type: ambient; intensity: 1.6"></a-entity><a-entity light="type: directional; intensity: 2.1" position="1 2 3"></a-entity><a-entity id="target" mindar-image-target="targetIndex: 0"></a-entity>';
    anchor=scene.querySelector('#target');
    anchor.addEventListener('targetFound',()=>tracking(true));
    anchor.addEventListener('targetLost',()=>tracking(false));
    scene.addEventListener('arReady',()=>{
      if(failed){release();return;}
      clearTimeout(timer);ready=true;setup.hidden=true;state.hidden=stop.hidden=false;
      tracking(false);updateModel();
    });
    scene.addEventListener('arError',()=>showError('Kamera belum dapat dibuka. Izinkan akses kamera di browser, periksa apakah kamera sedang dipakai, lalu coba lagi.'));
    scene.addEventListener('renderstart',()=>scene.systems['mindar-image-system'].start(),{once:true});
    stage.append(scene);
  }
  stage.addEventListener('click',ev=>{
    if(!ready||!tracked||!obj)return;
    const T=AFRAME.THREE,r=stage.getBoundingClientRect(),ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(ev.clientX-r.left)/r.width-1,1-2*(ev.clientY-r.top)/r.height),scene.camera);
    if(ray.intersectObject(obj,true).length)document.getElementById('rincian').open=true;
  });
  button.onclick=async()=>{
    if(started)return;
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||location.protocol==='file:'){
      document.getElementById('petunjuk').textContent='Untuk kamera, buka situs melalui HTTPS di HP atau localhost di komputer. Mode baca tetap bisa dibuka dari berkas.';
      return;
    }
    started=true;button.disabled=true;button.textContent='Menyiapkan kamera…';
    try {
      await script('vendor/aframe.min.js');
      await script('vendor/mindar-image-aframe.prod.js');
      timer=setTimeout(()=>showError('Kamera belum siap. Periksa izin kamera dan dukungan WebGL, lalu muat ulang atau gunakan mode baca.'),60000);
      createScene();
    } catch(_) {showError('Komponen AR gagal dimuat. Muat ulang atau buka mode baca.');}
  };
  stop.onclick=()=>{release();location.reload();};
  window.addEventListener('pagehide',release);
  window.addEventListener('pageshow',e=>{if(e.persisted&&started)location.reload();});
  document.addEventListener('ganti-adegan',updateModel);
})();
