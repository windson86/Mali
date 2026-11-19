/* Approximate local weather; no GPS permission, no Firebase writes. */
(function(){
  'use strict';
  const box=document.getElementById('weather-window');
  if(!box)return;
  const KEY='mali-window-weather-v2',TTL=30*60*1000,RETRY=10*60*1000;
  let busy=false,nextAttempt=0;
  const flag=document.getElementById('country-flag'),image=document.getElementById('country-flag-image'),fallback=document.getElementById('country-flag-fallback');
  const localFlags=new Set(["hr","ph","de","at","ba","rs","si","us","gb","in","id","au"]);
  function validCountry(code){return typeof code==='string'&&/^[A-Z]{2}$/.test(code)&&code!=='XX'&&code!=='ZZ'}
  function renderFlag(code){
    if(!flag||!image||!fallback)return;
    flag.hidden=!validCountry(code);
    if(flag.hidden){image.hidden=true;fallback.hidden=true;return}
    let name=code;
    try{name=new Intl.DisplayNames(['en'],{type:'region'}).of(code)||code}catch(_){}
    flag.setAttribute('aria-label','Approximate visitor country: '+name);flag.title='Approximate visitor country: '+name;
    fallback.textContent=String.fromCodePoint(...Array.from(code,c=>0x1F1E6+c.charCodeAt(0)-65));
    image.hidden=true;fallback.hidden=false;
    const key=code.toLowerCase();
    if(localFlags.has(key)){const src='./assets/flags/'+key+'.svg';if(image.getAttribute('src')!==src)image.setAttribute('src',src);image.hidden=false;fallback.hidden=true}
  }
  if(image)image.addEventListener('error',()=>{image.hidden=true;fallback.hidden=false});
  function kind(code){
    if(code===0)return 'clear';
    if(code===1||code===2)return 'partly';
    if(code===3)return 'cloud';
    if(code===45||code===48)return 'fog';
    if([71,73,75,77,85,86].includes(code))return 'snow';
    if([95,96,99].includes(code))return 'storm';
    if([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code))return 'rain';
    return 'unknown';
  }
  function valid(d){return d&&(validCountry(d.country)||(Number.isInteger(d.code)&&kind(d.code)!=='unknown'&&(d.day===0||d.day===1)))&&Number.isFinite(d.at)&&d.at<=Date.now()+60000}
  function apply(d){
    const fresh=valid(d)&&Date.now()-d.at<TTL;
    const has=fresh&&Number.isInteger(d.code)&&kind(d.code)!=='unknown'&&(d.day===0||d.day===1);
    renderFlag(fresh?d.country:null);
    const hour=new Date().getHours(),state=has?kind(d.code):'unknown',day=has?d.day:Number(hour>=6&&hour<20);
    box.dataset.weather=state;box.dataset.day=String(day);
    const label=has?'Approximate local weather: '+({clear:'clear',partly:'partly cloudy',cloud:'cloudy',fog:'fog',snow:'snow',storm:'thunderstorm',rain:'rain'}[state])+(day?' · day':' · night'):'Local weather unavailable';
    box.setAttribute('aria-label',label);box.title=label;
  }
  let current=null;
  try{current=JSON.parse(localStorage.getItem(KEY)||'null')}catch(_){}
  apply(current);
  async function refresh(){
    if(document.hidden||busy)return;
    const now=Date.now();
    if(valid(current)&&now-current.at<TTL){apply(current);return}
    apply(null);
    if(now<nextAttempt)return;
    busy=true;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
    try{
      const r=await fetch('/.netlify/functions/window-weather',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
      if(!r.ok)throw Error('Weather unavailable');
      const d=await r.json();
      if(!valid(d)||Date.now()-d.at>=TTL)throw Error('Missing or stale weather');
      current=d;try{localStorage.setItem(KEY,JSON.stringify(d))}catch(_){}
      apply(d);
    }catch(_){nextAttempt=Date.now()+RETRY;apply(null)}
    finally{clearTimeout(timeout);busy=false}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh()});
  setInterval(refresh,60000);
  void refresh();
}());
