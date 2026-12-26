document.documentElement.classList.add('js');
const $=selector=>document.querySelector(selector);
const $$=selector=>[...document.querySelectorAll(selector)];
const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
if('IntersectionObserver' in window&&!motion.matches){
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('visible');observer.unobserve(entry.target)}}),{threshold:.10});
 $$('.reveal').forEach(el=>observer.observe(el));
}else $$('.reveal').forEach(el=>el.classList.add('visible'));
const art=$('.hero-art');
if(art){let frame;window.addEventListener('scroll',()=>{if(motion.matches||innerWidth<=580)return;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const y=scrollY;if(y<innerHeight)art.style.setProperty('--parallax',Math.min(90,y*.17)+'px')})},{passive:true})}
const menu=$('#menuBtn'),nav=$('#mobileNav');
if(menu&&nav){
 function closeMenu(){menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Open menu');nav.hidden=true}
 menu.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')==='true';if(open)closeMenu();else{menu.setAttribute('aria-expanded','true');menu.setAttribute('aria-label','Close menu');nav.hidden=false}});
 nav.querySelectorAll('a,button').forEach(el=>el.addEventListener('click',closeMenu));
 window.addEventListener('resize',()=>{if(innerWidth>1100)closeMenu()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});
}
const currency=$('#currency'),monthly=$('#monthly'),months=$('#months'),honeycomb=$('#honeycomb');
if(currency&&monthly&&months&&honeycomb){
 for(let i=0;i<18;i++){let cell=document.createElement('div');cell.className='honey-cell';honeycomb.appendChild(cell)}
 const configs={USD:[25,1000,25,250],GBP:[20,1000,20,200],EUR:[20,1000,20,200]};
 const fmt=n=>new Intl.NumberFormat('en',{style:'currency',currency:currency.value,maximumFractionDigits:0}).format(n);
 function calculate(){const amount=Number(monthly.value),duration=Number(months.value);$('#monthlyValue').textContent=fmt(amount);$('#monthsValue').textContent=duration+' months';$('#minLabel').textContent=fmt(Number(monthly.min));$('#maxLabel').textContent=fmt(Number(monthly.max));$('#total').textContent=fmt(amount*duration);const count=Math.max(1,Math.round(duration/60*18));[...honeycomb.children].forEach((cell,i)=>cell.classList.toggle('filled',i<count))}
 currency.addEventListener('change',()=>{const [min,max,step,value]=configs[currency.value];monthly.min=min;monthly.max=max;monthly.step=step;monthly.value=value;calculate()});monthly.addEventListener('input',calculate);months.addEventListener('input',calculate);calculate();
}
function choose(selector,button){$$(selector).forEach(el=>{const active=el===button;el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active))})}
const spend={essentials:['Essentials','$780','78%','Groceries, utilities and household costs.'],lifestyle:['Lifestyle','$480','48%','Dining, entertainment and personal purchases.'],transport:['Transport','$230','23%','Fuel, transport and everyday travel.']};
$$('[data-spend]').forEach(btn=>btn.addEventListener('click',()=>{choose('[data-spend]',btn);let [name,amount,percent,desc]=spend[btn.dataset.spend];$('#spendLabel').textContent=name;$('#spendAmount').textContent=amount;$('#spendMeter').style.width=percent;$('#spendDescription').textContent=desc}));
const flows={month:['$12,600','$7,440','$5,160','59%'],quarter:['$38,400','$22,700','$15,700','59%'],year:['$158,500','$94,000','$64,500','59.3%']};
$$('[data-period]').forEach(btn=>btn.addEventListener('click',()=>{choose('[data-period]',btn);const [incoming,outgoing,net,percent]=flows[btn.dataset.period];$('#businessIn').textContent=incoming;$('#businessOut').textContent=outgoing;$('#businessNet').textContent=net;$('#businessMeter').style.width=percent}));
// Cards page: the Physical/Virtual chips bring that card to the front; Freeze greys it out.
$$('[data-card-type]').forEach(btn=>btn.addEventListener('click',()=>{choose('[data-card-type]',btn);const isVirtual=btn.dataset.cardType==='virtual';const stage=$('#card3dStage');if(stage)stage.classList.toggle('is-virtual',isVirtual);if($('#card3d'))$('#card3d').setAttribute('aria-label','VortaHive '+(isVirtual?'virtual':'physical')+' card concept');if($('#cardBackLabel'))$('#cardBackLabel').textContent=isVirtual?'PHYSICAL':'VIRTUAL';if($('#cardTypeLabel'))$('#cardTypeLabel').textContent=isVirtual?'VIRTUAL CONCEPT CARD':'PHYSICAL CONCEPT CARD'}));
if($('#freezeCard'))$('#freezeCard').addEventListener('change',e=>{const frozen=e.target.checked;$('#cardStatus').textContent=frozen?'Frozen preview':'Active preview';$('#cardStatus').classList.toggle('frozen',frozen);const stage=$('#card3dStage');if(stage)stage.classList.toggle('is-frozen',frozen)});
const contactForm=$('#contactForm');
if(contactForm){
 const topic=$('#contactTopic'),message=$('#contactMessage'),draft=$('#contactDraft');
 function setTopic(val){topic.value=val;$$('[data-topic]').forEach(btn=>btn.classList.toggle('selected',btn.dataset.topic===val))}
 $$('[data-topic]').forEach(btn=>btn.addEventListener('click',()=>{setTopic(btn.dataset.topic);message.focus()}));
 topic.addEventListener('change',()=>setTopic(topic.value));
 contactForm.addEventListener('submit',e=>{e.preventDefault();if(!contactForm.reportValidity())return;draft.value='Subject: VortaHive — '+topic.value+'\n\n'+message.value.trim();$('#contactResult').hidden=false;$('#copyStatus').textContent='';draft.focus()});
 $('#copyDraft').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(draft.value);$('#copyStatus').textContent='Draft copied to clipboard.'}catch{draft.focus();draft.select();$('#copyStatus').textContent='Select and copy the draft manually.'}})
}
if($('#year'))$('#year').textContent=new Date().getFullYear();

const trustMarquee=$('#trustMarquee');
if(trustMarquee&&!motion.matches){
 trustMarquee.setAttribute('role','button');
 trustMarquee.setAttribute('tabindex','0');
 trustMarquee.setAttribute('aria-label','Pause or resume the carousel of Visa, Mastercard, PayPal, Apple Pay and Google Pay');
 trustMarquee.setAttribute('aria-pressed','false');
 const toggleGlide=()=>{
  const paused=trustMarquee.classList.toggle('paused');
  trustMarquee.setAttribute('aria-pressed',String(paused));
 };
 trustMarquee.addEventListener('click',toggleGlide);
 trustMarquee.addEventListener('keydown',event=>{
  if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleGlide();}
 });
}

const trackedHero=$('#home');
const beeField=$('.bee-field');
if(trackedHero&&beeField){
 const beeNodes=$$('.hero-bee');
 const paths=[
  {period:4.4,phase:0.8,x:.125,y:.115,depth:1.35,tilt:14},
  {period:5.3,phase:2.5,x:.10,y:.10,depth:.80,tilt:13},
  {period:6.6,phase:4.3,x:.078,y:.087,depth:.47,tilt:10}
 ];
 const toggle=$('#beeMotionToggle');
 let frame=0,last=0,elapsed=0,px=0,py=0,targetX=0,targetY=0;
 let width=0,height=0,override=false,enabled=false,inView=true;
 const resize=()=>{width=beeField.clientWidth;height=beeField.clientHeight};
 resize();
 if('ResizeObserver' in window)new ResizeObserver(resize).observe(beeField);
 else window.addEventListener('resize',resize,{passive:true});
 function animate(now){
  frame=0;
  if(!enabled||!inView)return;
  const dt=last?Math.min((now-last)/1000,.05):0;
  last=now;elapsed+=dt;
  const smoothing=1-Math.exp(-dt*6);
  px+=(targetX-px)*smoothing;py+=(targetY-py)*smoothing;
  beeNodes.forEach((bee,i)=>{
   const p=paths[i],calm=motion.matches?.5:1,angle=elapsed*calm*Math.PI*2/p.period+p.phase;
   const x=Math.sin(angle)*Math.min(width*p.x,108)*calm+px*p.depth;
   const y=Math.sin(angle*2+p.phase)*Math.min(height*p.y,70)*calm+py*p.depth;
   const rotation=Math.cos(angle)*p.tilt+Math.sin(elapsed*15+p.phase)*1.6;
   const scale=1+Math.sin(angle+p.phase)*.055;
   bee.style.transform='translate3d(calc(-50% + '+x.toFixed(2)+'px),calc(-50% + '+y.toFixed(2)+'px),0)';
   bee.firstElementChild.style.transform='rotate('+rotation.toFixed(2)+'deg) scale('+scale.toFixed(3)+')';
  });
  frame=requestAnimationFrame(animate);
 }
 function sync(){
  enabled=true;
  beeField.classList.toggle('is-flying',enabled);
  if(toggle){toggle.hidden=!motion.matches;toggle.textContent=override?'Stop bees':'Animate bees';toggle.setAttribute('aria-pressed',String(override))}
  if(frame){cancelAnimationFrame(frame);frame=0}
  last=0;
  if(enabled&&inView)frame=requestAnimationFrame(animate);
  if(!enabled){beeNodes.forEach(bee=>{bee.style.transform='';bee.firstElementChild.style.transform=''})}
 }
 if(toggle)toggle.addEventListener('click',()=>{override=!override;sync()});
 motion.addEventListener('change',()=>{override=false;sync()});
 trackedHero.addEventListener('pointermove',event=>{
  if(!enabled||event.pointerType==='touch')return;
  const rect=trackedHero.getBoundingClientRect();
  targetX=((event.clientX-rect.left)/Math.max(rect.width,1)-.5)*92;
  targetY=((event.clientY-rect.top)/Math.max(rect.height,1)-.5)*64;
 },{passive:true});
 const reset=()=>{targetX=0;targetY=0};
 trackedHero.addEventListener('pointerleave',reset);
 trackedHero.addEventListener('pointercancel',reset);
 if('IntersectionObserver' in window)new IntersectionObserver(entries=>{
  inView=entries[0].isIntersecting;sync();
 },{threshold:0}).observe(trackedHero);
 sync();
}
// Signed in? Offer the way back to the dashboard instead of "Log in" / "Open an account".
(()=>{
 let token;try{token=localStorage.getItem('vorta_token')}catch{}
 if(!token)return;
 let payload;try{payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))}catch{return}
 if(payload.exp&&payload.exp*1000<Date.now())return;
 const home=['ADMIN','SUPER_ADMIN'].includes(payload.role)?'/admin':'/dashboard';
 document.querySelectorAll('a[href="login.html"]').forEach(a=>a.remove());
 document.querySelectorAll('.nav-cta, .mobile-nav a[href="open-account.html"]').forEach(a=>{a.href=home;a.textContent='Go to dashboard'});
 document.querySelectorAll('a[href="open-account.html"]').forEach(a=>{a.href=home});
})();

// Hero slides: crossfade every 7 s; the video plays only while it is showing.
(()=>{
 const slides=$$('.hero-slide'),dots=$$('.hero-dots button');
 if(slides.length<2)return;
 let current=0,timer=0;
 function show(n){
  current=(n+slides.length)%slides.length;
  slides.forEach((s,i)=>{
   s.classList.toggle('is-active',i===current);
   const v=s.querySelector('video');
   if(v){if(i===current){v.currentTime=0;v.play().catch(()=>{})}else v.pause()}
  });
  dots.forEach((d,i)=>{d.classList.toggle('is-active',i===current);d.setAttribute('aria-pressed',String(i===current))});
  // Bees fly only over the video slide; the two still images stay calm.
  const field=$('.bee-field');if(field)field.classList.toggle('on-video',slides[current].classList.contains('hero-slide-video'));
 }
 function start(){clearInterval(timer);timer=setInterval(()=>{if(!document.hidden)show(current+1)},7000)}
 dots.forEach((d,i)=>d.addEventListener('click',()=>{show(i);start()}));
 show(current);start();
})();

// Headline: Save. / Spend. / Send. / Invest. rolling in every 2.6 s.
(()=>{
 const words=$$('.h1-rotator>span');
 if(words.length<2)return;
 let i=0;
 setInterval(()=>{
  if(document.hidden)return;
  const out=words[i];i=(i+1)%words.length;const inn=words[i];
  out.classList.remove('is-on');out.classList.add('is-off');
  inn.classList.remove('is-off');inn.classList.add('is-on');
  setTimeout(()=>out.classList.remove('is-off'),750);
 },2600);
})();

// 24/7 support: open the live chat, or the contact page if the chat can't load.
(()=>{
 const pill=$('#supportPill');
 if(!pill)return;
 pill.addEventListener('click',()=>{
  if(typeof window.smartsupp==='function'){try{window.smartsupp('chat:open');return}catch{}}
  location.href='contact.html';
 });
})();

// Live markets strip: prices from /api/market/ticker, refreshed every minute.
// Benchmarks come from the Federal Reserve (FRED) and the ECB; crypto from Coinbase.
(()=>{
 const box=$('#market'),track=$('#marketTrack'),note=$('#marketNote');
 if(!box||!track)return;
 const num=(n,dp)=>n.toLocaleString('en-US',{minimumFractionDigits:dp,maximumFractionDigits:dp});
 const label={index:'Index',rate:'Rate',fx:'FX',stock:'Stock',crypto:'Crypto'};
 const SOURCE={FRED:'Federal Reserve',ECB:'European Central Bank',Coinbase:'Coinbase',Finnhub:'Finnhub'};
 const SHORT={FRED:'Federal Reserve',ECB:'ECB',Coinbase:'Coinbase',Finnhub:'Finnhub'};
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const day=d=>{const t=new Date(d+'T12:00:00Z');return isNaN(t)?'':t.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})};
 function price(x){
  if(x.unit==='pct')return num(x.price,2)+'%';
  if(x.unit==='points')return num(x.price,2);
  if(x.unit==='fx')return num(x.price,x.price>=20?2:4);
  return '$'+num(x.price,x.price>=1?2:4);
 }
 function change(x){
  if(x.change==null)return '';
  if(x.changeUnit==='bp'){
   const v=Math.round(x.change);
   return '<span class="chg '+(v>0?'up':v<0?'down':'flat')+'">'+(v>0?'▲ +':v<0?'▼ ':'')+v+' bp</span>';
  }
  return '<span class="chg '+(x.change>=0?'up':'down')+'">'+(x.change>=0?'▲ ':'▼ ')+Math.abs(x.change).toFixed(2)+'%</span>';
 }
 let last={};
 function item(x){
  const moved=last[x.symbol]!=null&&last[x.symbol]!==x.price;
  const daily=/^\d{4}-\d{2}-\d{2}$/.test(x.asOf);
  const tip=x.name+' · '+(SOURCE[x.source]||x.source)+(daily?', close '+day(x.asOf):', live');
  return '<li class="market-item'+(moved?' flash':'')+'" title="'+esc(tip)+'"><span class="kind">'+label[x.kind]+'</span><b>'+esc(x.symbol)+'</b><span class="px">'+price(x)+'</span>'+change(x)+'</li>';
 }
 async function load(){
  try{
   const res=await fetch('/api/market/ticker',{headers:{accept:'application/json'}});
   if(!res.ok)throw new Error(String(res.status));
   const data=await res.json();
   if(!data.items||!data.items.length){box.hidden=true;return}
   const one=data.items.map(item).join('');
   const repeat=Math.max(1,Math.ceil((innerWidth+200)/(data.items.length*170)));
   const html=one.repeat(repeat);
   track.innerHTML='<ul class="market-list">'+html+'</ul><ul class="market-list" aria-hidden="true">'+html+'</ul>';
   track.style.setProperty('--market-duration',Math.max(32,data.items.length*repeat*4.5)+'s');
   data.items.forEach(x=>{last[x.symbol]=x.price});
   if(note&&data.sources&&data.sources.length){
    note.textContent='Data: '+data.sources.map(k=>SHORT[k]||k).join(' · ');
    note.title='Sources: '+data.sources.map(k=>SOURCE[k]||k).join(', ')+'. Indices, Treasury yields and FX rates are the latest daily close; crypto is live. For information only, not investment advice.';
   }
   box.hidden=false;
  }catch{if(!track.children.length)box.hidden=true}
 }
 load();setInterval(()=>{if(!document.hidden)load()},60000);
})();

// 3D card: follows the pointer on desktop, the finger on touch; drifts on its own otherwise.
(()=>{
 const stage=$('#card3dStage'),card=$('#card3d');
 if(!stage||!card)return;
 const area=stage.closest('.intro-visual')||stage;
 let idle=0;
 function tilt(clientX,clientY){
  const r=area.getBoundingClientRect();
  const x=Math.min(Math.max((clientX-r.left)/r.width,0),1),y=Math.min(Math.max((clientY-r.top)/r.height,0),1);
  stage.classList.add('is-tilting');
  stage.style.setProperty('--ry',((x-.5)*36).toFixed(1)+'deg');
  stage.style.setProperty('--rx',((.5-y)*26+6).toFixed(1)+'deg');
  card.querySelector('.card3d-face').style.setProperty('--mx',(x*100).toFixed(0)+'%');
  card.querySelector('.card3d-face').style.setProperty('--my',(y*100).toFixed(0)+'%');
  clearTimeout(idle);idle=setTimeout(release,1600);
 }
 function release(){stage.classList.remove('is-tilting');stage.style.removeProperty('--rx');stage.style.removeProperty('--ry');const f=card.querySelector('.card3d-face');f.style.removeProperty('--mx');f.style.removeProperty('--my')}
 area.addEventListener('pointermove',e=>tilt(e.clientX,e.clientY));
 area.addEventListener('pointerleave',release);
 area.addEventListener('touchmove',e=>{const t=e.touches[0];if(t)tilt(t.clientX,t.clientY)},{passive:true});
 area.addEventListener('touchend',()=>{clearTimeout(idle);idle=setTimeout(release,900)},{passive:true});
})();
