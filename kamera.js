'use strict';
(() => {
  const host=$('panggung'), shell=$('theatre'), hud=$('hud'), setup=$('setup'), dialog=$('detail');
  const message=t=>{ if($('pesan').textContent!==t)$('pesan').textContent=t; };
  const audio = new TataSuara(state=>{
    // Narasi Ketimbang selesai -> benteng rubuh, tersisa pasukan Belanda.
    if(state==='narration-ended'&&active===2&&window.Perang)Perang.rubuhkan();
    $('izin-suara').hidden=state!=='blocked' && state!=='unavailable';
    $('izin-suara').textContent=state==='unavailable'?'Muat ulang suara adegan':'Ketuk untuk mengaktifkan suara';
  });
  let mode,engaged=false,ready=false,tracked=false, AR,anchor,renderer,world,camera,frame,stage,turn,object;
  let canvasGallery;
  let modelRequest,modelSerial=0,runtimeSerial=0,raf,timer,lostTimer,viewYaw=0,elevation=.47,zoom=1,notice='',inScene=false,loadPct=null,everTracked=false;
  const scripts=new Map();
  function script(src) {
    if(!scripts.has(src)) scripts.set(src,new Promise((resolve,reject)=>{
      const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=()=>{scripts.delete(src);reject(Error(src));};document.head.append(el);
    }));
    return scripts.get(src);
  }
  function controls() {
    $('ganti-mode').textContent=mode==='ar'?'Mode 3D':'Mode kamera';
    $('buka-detail').textContent=active===4?'Narasi & kuis':'Baca narasi';
    $('zoom').textContent = zoom>1 ? 'Ukuran awal':'Perbesar';
    $('judul-detail').textContent=KISAH[active].title;
    $('mute').textContent=audio.muted?'Suara mati':'Suara aktif';
    $('mute').setAttribute('aria-pressed',String(audio.muted));
    $('expand').hidden=!document.fullscreenEnabled&&!document.webkitFullscreenEnabled;
    $('expand').textContent=document.fullscreenElement||document.webkitFullscreenElement?'Perkecil layar':'Layar penuh';
  }
  function synchronize() {
    if(!engaged)return;
    const visible=mode==='studio'||tracked;
    const audible=ready&&!!object&&visible&&!document.hidden;
    if(audible&&!inScene){ inScene=true;audio.play(); }
    if(!audible&&inScene){ inScene=false;audio.hold(); }
    $('aim').hidden=mode!=='ar'||tracked||!ready;
    if(notice)message(notice);
    else if(!ready)message(mode==='ar'?'Menyiapkan kamera…':'Menyiapkan ruang 3D…');
    else if(!object)message(loadPct===null?'Memuat model 3D…':'Memuat model 3D… '+loadPct+'%');
    else if(!visible)message(everTracked?'Kartu hilang dari pandangan. Arahkan lagi kamera ke seluruh kartu.':'Arahkan kamera ke seluruh kartu — jaga jarak sekitar 30 cm, cahaya cukup terang.');
    else message(mode==='ar'?'Kartu terbaca · Geser untuk memutar':'Geser untuk memutar model');
  }
  function resizeStudio() {
    if(canvasGallery){canvasGallery.view(viewYaw,elevation,zoom);return;}
    if(!renderer||mode!=='studio')return;
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    const top=document.querySelector('.hud-top').offsetHeight,lower=document.querySelector('.scene-bar').offsetHeight;
    const usable=Math.min(.87,Math.max(.43,(h-top-lower)/h));
    camera.aspect=w/h;
    const half=Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(camera.aspect*.93,usable));
    const radius=object?.userData.radius||1.25;
    const d=(radius*1.035)/Math.sin(half)/zoom;
    const cy=(object?.userData.height||1)*.48;
    camera.position.set(0,cy+d*Math.sin(elevation),d*Math.cos(elevation));
    camera.lookAt(0,cy,0);
    camera.setViewOffset(w,h,0,Math.round((lower-top)*.5),w,h);
    camera.updateProjectionMatrix();
  }
  function transform() {
    if(turn){turn.rotation.y=canvasGallery?0:viewYaw;if(mode==='ar')turn.scale.setScalar(.48*zoom);}
    resizeStudio();controls();
  }
  function clearModel() {
    if(canvasGallery)canvasGallery.clear();
    if (object) {turn?.remove(object);Pameran.dispose(object);object=null;}
  }
  async function showModel() {
    const serial=++modelSerial;modelRequest?.abort();modelRequest=new AbortController();
    clearModel();inScene=false;audio.select(active);notice='';loadPct=0;
    viewYaw=Pameran.initialYaw[active];zoom=1;elevation=active===1?.19:.48;transform();synchronize();
    if(!turn)return;
    try {
      const result=await Pameran.load(AFRAME.THREE,active,modelRequest.signal,pct=>{loadPct=pct;synchronize();});
      if(serial!==modelSerial||!engaged){Pameran.dispose(result);return;}
      object=result;loadPct=null;turn.add(object);if(canvasGallery)canvasGallery.setModel(object);transform();synchronize();
      // Preload model adegan berikutnya selagi narasi berjalan.
      const berikutnya=(active+1)%KISAH.length;
      if(window.requestIdleCallback)requestIdleCallback(()=>Pameran.preload(berikutnya),{timeout:4000});
      else setTimeout(()=>Pameran.preload(berikutnya),1500);
    } catch(e) {
      if(e.name==='AbortError'||serial!==modelSerial)return;
      notice='Model belum termuat. Ketuk Coba muat model.';synchronize();$('muat-ulang').hidden=false;
    }
  }
  function studio() {
    const T=AFRAME.THREE;
    try { renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'}); }
    catch (_) {
      canvasGallery=new GaleriKanvas(host);turn=new T.Group();ready=true;showModel();return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.setClearColor(0x000000,0);host.append(renderer.domElement);
    world=new T.Scene();camera=new T.PerspectiveCamera(36,1,.02,80);
    Pameran.lighting(T,world);turn=new T.Group();world.add(turn,Pameran.pedestalShadow(T));
    ready=true;resizeStudio();
    function render(){if(mode!=='studio')return;raf=requestAnimationFrame(render);if(!document.hidden)renderer.render(world,camera);}
    render();showModel();
  }
  function tracking(value) {
    clearTimeout(lostTimer);
    if(value){tracked=true;everTracked=true;synchronize();return;}
    // Gaps of a few tracking frames must not repeatedly start the narration.
    lostTimer=setTimeout(()=>{tracked=false;synchronize();},350);
  }
  function buildAR() {
    const T=AFRAME.THREE;
    AR=document.createElement('a-scene');
    for(const [key,value] of Object.entries({
      embedded:'','mindar-image':'imageTargetSrc: assets/kartu.mind; autoStart: false; maxTrack: 1; filterMinCF: 0.0005; filterBeta: 1000; warmupTolerance: 3; missTolerance: 8; uiLoading: no; uiScanning: no; uiError: no',
      renderer:'alpha: true; antialias: true; colorManagement: true; maxCanvasWidth: 1536; maxCanvasHeight: 1536',
      'vr-mode-ui':'enabled: false','xr-mode-ui':'enabled: false','device-orientation-permission-ui':'enabled: false',
    }))AR.setAttribute(key,value);
    AR.innerHTML='<a-camera position="0 0 0" look-controls="enabled: false" wasd-controls="enabled: false"></a-camera><a-entity id="target" mindar-image-target="targetIndex: 0"></a-entity>';
    anchor=AR.querySelector('#target');
    anchor.addEventListener('targetFound',()=>tracking(true));anchor.addEventListener('targetLost',()=>tracking(false));
    AR.addEventListener('arReady',()=>{
      if(!engaged)return;
      clearTimeout(timer);ready=true;
      frame=new T.Group();frame.rotation.x=Math.PI*.39;anchor.object3D.add(frame);
      turn=new T.Group();frame.add(turn);Pameran.lighting(T,frame);turn.add(Pameran.pedestalShadow(T)); // bayangan kontak di atas kartu
      showModel();
    },{once:true});
    AR.addEventListener('arError',()=>fail('Kamera belum dapat diakses. Periksa izin kamera di browser, atau pilih Jelajah 3D tanpa kamera.'));
    AR.addEventListener('renderstart',()=>{if(engaged)AR.systems['mindar-image-system'].start();},{once:true});
    host.append(AR);
  }
  function release() {
    engaged=false;ready=false;tracked=false;inScene=false;runtimeSerial++;modelSerial++;modelRequest?.abort();
    clearTimeout(lostTimer);clearTimeout(timer);cancelAnimationFrame(raf);audio.hold();
    host.querySelectorAll('video').forEach(v=>v.srcObject?.getTracks().forEach(t=>t.stop()));
    const sys=AR?.systems?.['mindar-image-system'];
    if(sys?.controller && sys?.video?.srcObject){try{sys.stop();}catch(_){}}
    clearModel();
    if(canvasGallery){canvasGallery.dispose();canvasGallery=null;}
    if(renderer){Pameran.dispose(world);renderer.dispose();renderer.forceContextLoss();renderer=null;}
  }
  function fail(t) {
    if(!engaged)return;
    release();$('petunjuk').textContent=t;hud.hidden=true;setup.hidden=false;
    $('nyalakan').disabled=false;$('studio').disabled=false;
    // A fresh document also releases any late MindAR permission callback / WebGL context.
    if(AR){$('nyalakan').onclick=()=>location.reload();$('studio').onclick=()=>goMode('studio');}
  }
  function goMode(next) {
    release();
    const url=new URL('ar.html',location.href);url.searchParams.set('mode',next);url.searchParams.set('adegan',String(active+1));location.href=url.href;
  }
  async function start(target) {
    if(engaged)return;
    if(location.protocol==='file:' || (target==='ar'&&(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia))){
      $('petunjuk').textContent=location.protocol==='file:'?'Untuk memuat model, buka situs HTTPS atau localhost. Mode baca tersedia langsung dari berkas lokal.':'Kamera memerlukan HTTPS dan izin browser. Mode 3D dapat dibuka tanpa kamera.';
      return;
    }
    audio.unlock().catch(()=>{});mode=target;engaged=true;inScene=false;ready=false;tracked=false;
    const token=++runtimeSerial;
    shell.classList.toggle('studio',mode==='studio');hud.hidden=false;setup.hidden=true;notice='';controls();synchronize();
    try {
      await script('vendor/aframe.min.js');
      if(token!==runtimeSerial)return;
      if(mode==='studio'){studio();return;}
      const probe=document.createElement('canvas').getContext('webgl2');
      if(!probe){fail('Perangkat ini belum menyediakan WebGL untuk pelacakan kamera. Pilih Jelajah 3D tanpa kamera untuk memutar model dan mendengar ceritanya.');return;}
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      await script('vendor/mindar-image-aframe.prod.js');
      if(token!==runtimeSerial)return;
      timer=setTimeout(()=>fail('Kamera belum siap. Periksa izin kamera, lalu coba lagi atau buka ruang 3D.'),65000);
      buildAR();
    } catch(_) {fail('Mesin 3D belum dapat dimuat. Periksa koneksi atau dukungan WebGL pada browser.');}
  }
  const retry=document.createElement('button');retry.id='muat-ulang';retry.textContent='Coba muat model';retry.hidden=true;
  retry.onclick=()=>{retry.hidden=true;showModel();};document.querySelector('.utility').append(retry);
  const touch=new Map();let pinch=null,dragged=false,down;
  host.addEventListener('pointerdown',e=>{
    if(!engaged)return;host.setPointerCapture(e.pointerId);touch.set(e.pointerId,[e.clientX,e.clientY]);
    if(touch.size===1){dragged=false;down=[e.clientX,e.clientY];}
    if(touch.size===2){dragged=true;const [a,b]=[...touch.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),z:zoom};}
  });
  host.addEventListener('pointermove',e=>{
    const old=touch.get(e.pointerId);if(!old)return;
    touch.set(e.pointerId,[e.clientX,e.clientY]);
    if(touch.size===2&&pinch){const [a,b]=[...touch.values()];zoom=Math.max(.75,Math.min(1.8,pinch.z*Math.hypot(a[0]-b[0],a[1]-b[1])/Math.max(1,pinch.d)));}
    else if(touch.size===1){viewYaw+=(e.clientX-old[0])*.012;if(mode==='studio')elevation=Math.max(.08,Math.min(1.24,elevation+(e.clientY-old[1])*.006));if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)dragged=true;}
    transform();
  });
  host.addEventListener('pointerup',e=>{
    if(touch.size===1&&!dragged&&object&&canvasGallery){openDetail();}
    else if(touch.size===1&&!dragged&&object&&(mode==='studio'||tracked)){
      const T=AFRAME.THREE,cam=mode==='ar'?AR.camera:camera,ray=new T.Raycaster(),rect=host.getBoundingClientRect();
      ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},cam);
      if(ray.intersectObject(object,true).length)openDetail();
    }
    touch.delete(e.pointerId);pinch=null;
  });
  host.addEventListener('pointercancel',e=>{touch.delete(e.pointerId);pinch=null;});
  function openDetail(){if(!dialog.open)dialog.showModal();}
  $('buka-detail').onclick=openDetail;$('tutup-detail').onclick=()=>dialog.close();
  $('nyalakan').onclick=()=>start('ar');$('studio').onclick=()=>start('studio');
  $('ganti-mode').onclick=()=>goMode(mode==='ar'?'studio':'ar');
  $('zoom').onclick=()=>{zoom=zoom>1?1:1.42;transform();};
  $('izin-suara').onclick=()=>{audio.unlock().catch(()=>{});if(inScene)audio.replay();};
  $('ulang-suara').onclick=()=>{audio.unlock().catch(()=>{});if(active===2&&window.Perang)Perang.bangunLagi();if(inScene)audio.replay();};
  $('mute').onclick=()=>{audio.unlock().catch(()=>{});audio.setMuted(!audio.muted);controls();};
  $('expand').onclick=async()=>{try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.webkitFullscreenElement)document.webkitExitFullscreen();
    else if(shell.requestFullscreen)await shell.requestFullscreen();else shell.webkitRequestFullscreen?.();
  }catch(_){message('Tampilan kamera sudah menggunakan seluruh halaman.');}};
  for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,controls);
  document.addEventListener('ganti-adegan',()=>{retry.hidden=true;controls();if(engaged&&ready)showModel();});
  document.addEventListener('visibilitychange',synchronize);
  window.addEventListener('resize',resizeStudio);
  window.addEventListener('pagehide',release);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  if(params.get('mode')==='studio'){
    $('petunjuk').textContent='Putar dan perbesar setiap diorama dengan jari. Ketuk Jelajah 3D untuk memulai cerita dengan suara.';
    document.querySelector('.intro-buttons').prepend($('studio'));
    $('studio').className='btn warm';$('nyalakan').className='btn outline';
  }
  controls();
})();
