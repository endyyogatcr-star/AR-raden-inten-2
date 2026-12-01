'use strict';
const address=document.getElementById('url');
const base=new URL('./',location.href);
address.value=(base.protocol==='https:'&&!base.hostname.endsWith('.localhost'))?base.href:'https://jejak-rajabasa-raden-inten-ii.grittybee16.chatgpt.site/';
function renderCode() {
  const out=document.getElementById('pesan-url');
  try {
    const site=new URL(address.value);
    if(site.protocol!=='https:'||site.username||site.password)throw new Error();
    const qr=qrcode(0,'M');
    qr.addData(site.href);qr.make();
    const img=new Image();img.src=qr.createDataURL(6,24);img.alt='Kode QR untuk membuka situs';
    document.getElementById('qr').replaceChildren(img);
    document.getElementById('url-kartu').textContent=site.href;
    out.textContent='Kode QR memakai alamat yang tertera pada kartu.';
  } catch (_) {out.textContent='Masukkan alamat HTTPS yang valid dan lebih singkat.';}
}
document.getElementById('form-url').onsubmit=e=>{e.preventDefault();renderCode();};
document.getElementById('cetak').onclick=()=>window.print();
renderCode();
