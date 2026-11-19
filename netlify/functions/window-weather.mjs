/* Approximate weather from IP-derived Netlify geography.
   Rounded coordinates only, no visitor IP returned or stored by this code. */
const TTL=25*60*1000;
const regional=new Map();
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}
export default async function handler(request,context){
  if(request.method!=='GET')return json({error:'method'},405);
  const raw=context?.geo?.country?.code;
  const country=typeof raw==='string'&&/^[A-Za-z]{2}$/.test(raw)&&!['XX','ZZ'].includes(raw.toUpperCase())?raw.toUpperCase():null;
  const unavailable=()=>country?json({country,code:null,day:null,at:Date.now()}):json({error:'weather unavailable'},503);
  const lat=context?.geo?.latitude,lon=context?.geo?.longitude;
  if(typeof lat!=='number'||!Number.isFinite(lat)||Math.abs(lat)>90||typeof lon!=='number'||!Number.isFinite(lon)||Math.abs(lon)>180)return unavailable();
  const a=lat.toFixed(1),b=lon.toFixed(1),key=a+','+b;
  const old=regional.get(key);
  if(old&&Date.now()-old.at<TTL)return json({...old,country});
  try{
    const url='https://api.open-meteo.com/v1/forecast?latitude='+a+'&longitude='+b+'&current=weather_code,is_day&forecast_days=1';
    const r=await fetch(url,{signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error('Weather unavailable');
    const d=(await r.json()).current;
    if(!Number.isInteger(d?.weather_code)||![0,1].includes(d?.is_day))throw Error('Invalid weather');
    const result={code:d.weather_code,day:d.is_day,at:Date.now()};
    if(regional.size>=200)regional.delete(regional.keys().next().value);
    regional.set(key,result);
    return json({...result,country});
  }catch(_){return unavailable()}
}
