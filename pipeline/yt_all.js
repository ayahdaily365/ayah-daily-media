// Fully-JS YouTube Studio scheduler (no real input). Run on studio.youtube.com/channel/<id>/videos/short?authuser=1
// job = {blob (or url), filename, title, caption, day:'27', time:'8:30 PM'}; date must be in the current month shown first in the calendar
// (for the next month set job.monthIdx=1 and job.mon='Jan'). Start without awaiting: window.__r=null; ytAll(job).then(r=>window.__r=r,e=>window.__r={err:''+e}); then poll window.__r.
async function ytAll(job){
  const S=ms=>new Promise(r=>setTimeout(r,ms));
  function deep(root, sel, out=[]) { root.querySelectorAll(sel).forEach(e=>out.push(e)); root.querySelectorAll('*').forEach(e=>{ if(e.shadowRoot) deep(e.shadowRoot, sel, out); }); return out; }
  const vis=e=>{const r=e.getBoundingClientRect(); return r.width>0&&r.height>0;};
  const norm=s=>(s||'').replace(/[\u202f\u00a0]/g,' ').replace(/\s+/g,' ').trim();
  const log=[];
  async function poll(fn,ms=15000){const t=Date.now(); while(Date.now()-t<ms){const v=fn(); if(v) return v; await S(400);} return null;}
  function paste(el,text,start,end){ el.focus(); const sel=document.getSelection(); const r=document.createRange();
    const tn=[]; const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT); let n; while(n=w.nextNode()) tn.push(n);
    if(!tn.length || (start===0&&end===undefined)){ r.selectNodeContents(el); if(end===undefined && start===0 && tn.length) r.collapse(true); }
    else { let off=0, s=null, e=null; for(const t of tn){const L=t.length; if(!s&&start<=off+L){r.setStart(t,start-off); s=1;} if(!e&&end<=off+L){r.setEnd(t,end-off); e=1;} off+=L;} }
    sel.removeAllRanges(); sel.addRange(r);
    const dt=new DataTransfer(); dt.setData('text/plain',text); el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true})); }
  // close leftover dialogs (the 'Video scheduled' one can appear late)
  await poll(()=>deep(document,'ytcp-video-share-dialog,tp-yt-paper-dialog').filter(vis).some(d=>/set to public/i.test(d.innerText)),job.first?10:6000);
  deep(document,'ytcp-button,button').filter(b=>vis(b)&&/^close$/i.test(norm(b.innerText))).forEach(b=>b.click()); await S(800);
  // open
  let inp=deep(document,'input[type=file][name=Filedata]')[0];
  if(!inp){ const b=deep(document,'ytcp-button,button').find(x=>/upload videos/i.test(x.innerText||'')&&vis(x));
    if(b) b.click(); else { deep(document,'ytcp-button,button').find(x=>norm(x.innerText)==='Create').click(); await S(800); deep(document,'tp-yt-paper-item,[role=menuitem]').find(x=>/upload videos/i.test(x.innerText||'')).click(); }
    inp=await poll(()=>deep(document,'input[type=file][name=Filedata]')[0]); }
  if(!inp) return {err:'no file input'};
  const blob=job.blob||await (await fetch(job.url)).blob(); log.push('size '+blob.size); if(blob.size<100000) return {err:'blob too small '+blob.size};
  const dt=new DataTransfer(); dt.items.add(new File([blob], job.filename, {type:'video/mp4'})); inp.files=dt.files; inp.dispatchEvent(new Event('change',{bubbles:true}));
  const boxes=await poll(()=>{const b=deep(document,'ytcp-uploads-dialog #textbox').filter(vis); return b.length>=2?b:null;},90000);
  if(!boxes) return {err:'no textboxes',log};
  await S(2500);
  const tb=boxes[0]; paste(tb,job.title,0,tb.innerText.length); await S(800);
  const db=deep(document,'ytcp-uploads-dialog #textbox').filter(vis)[1]; paste(db,job.caption+'\n\n',0); await S(800);
  log.push('title='+norm(tb.innerText)); log.push('descStart='+norm(db.innerText).slice(0,60)+' len '+db.innerText.length);
  deep(document,'ytcp-uploads-dialog tp-yt-paper-radio-button[name=VIDEO_MADE_FOR_KIDS_NOT_MFK]')[0].click();
  const more=deep(document,'ytcp-uploads-dialog ytcp-button#toggle-button').find(b=>/show more/i.test(b.innerText)); if(more){more.click(); await S(1200);}
  const pick=n=>{const r=deep(document,`ytcp-uploads-dialog tp-yt-paper-radio-button[name=${n}]`)[0]; r&&r.click();};
  pick('VIDEO_PAID_PRODUCT_PLACEMENT_NO'); pick('VIDEO_HAS_ALTERED_CONTENT_NO'); await S(500);
  for(let i=0;i<3;i++){ deep(document,'ytcp-uploads-dialog ytcp-button#next-button')[0].click(); await S(2000); }
  deep(document,'ytcp-uploads-dialog #second-container-expand-button')[0].click(); await S(1500);
  const picker=deep(document,'ytcp-uploads-dialog ytcp-datetime-picker')[0];
  const tin=deep(picker,'input').find(i=>/AM|PM/.test(i.value)); tin.focus(); tin.click(); await S(1000);
  let it=await poll(()=>deep(document,'tp-yt-paper-item').find(i=>norm(i.textContent)===job.time&&vis(i)),8000); if(!it){ for(let k=0;k<3&&!it;k++){ tin.focus(); tin.click(); it=await poll(()=>deep(document,'tp-yt-paper-item').find(i=>norm(i.textContent)===job.time&&vis(i)),12000); } } if(!it) return {err:'no time item',log}; it.click(); await S(800);
  for(let k=0;k<3;k++){
    let cal=deep(document,'ytcp-scrollable-calendar').find(vis); // clicking the trigger while it is open closes it
    if(!cal){ deep(picker,'#datepicker-trigger, ytcp-dropdown-trigger')[0].click(); cal=await poll(()=>deep(document,'ytcp-scrollable-calendar').find(vis),12000); } if(!cal) continue;
    await S(600);
    const months=deep(cal,'.calendar-month'); // no vis filter: index 0 = current month
    const root=months.length?months[job.monthIdx||0]:cal;
    const day=deep(root,'span.calendar-day').find(s=>norm(s.textContent)===job.day); if(day) day.click(); await S(900);
    const dtxt=norm(picker.innerText.split('\n')[0]); if(dtxt.includes((job.mon||'')+' '+job.day+',')) break;
  }
  const when=norm(picker.innerText.split('\n')[0])+' '+norm(tin.value); log.push('when '+when);
  if(norm(tin.value)!==job.time || !when.includes((job.mon||'')+' '+job.day+',')) return {err:'date/time not set',log};
  deep(document,'ytcp-uploads-dialog ytcp-button#done-button')[0].click();
  const dlg=await poll(()=>deep(document,'tp-yt-paper-dialog, ytcp-video-share-dialog').filter(vis).find(d=>/scheduled|published|processing/i.test(d.innerText)),30000);
  let link=''; if(dlg){ const a=deep(dlg,'a').find(a=>/youtu/.test(a.href)); link=a?a.href:''; }
  log.push('link '+link);
  const close=deep(document,'ytcp-button,button').filter(b=>vis(b) && /^close$/i.test(norm(b.innerText)))[0]; close&&close.click(); await S(1500);
  return {ok:1,log,link};
}
