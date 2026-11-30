import { useEffect, useState } from 'react';
import type { FitnessGoal } from '@/core/types';
import { profileRepo } from '@/data/repos';
import { transact } from '@/data/db.web';

export function DailyTools({date,needsSetup}:{date:string;needsSetup:boolean}) {
  const [water,setWater]=useState(0);
  const [error,setError]=useState('');
  const [setup,setSetup]=useState(false);
  useEffect(()=>{
    let active=true;
    transact('water','readonly',s=>s.get(date)).then(row=>{if(active)setWater(row?.ml??0);}).catch(()=>setError('Could not read water log.'));
    return ()=>{active=false;};
  },[date]);
  async function drink(delta:number) {
    let ml=0;
    await transact('water','readwrite',s=>{
      const read=s.get(date);
      read.onsuccess=()=>{ ml=Math.max(0,(read.result?.ml??0)+delta); s.put({id:date,ml}); };
      return read;
    });
    setWater(ml);
  }
  return <section className="fuel-form">
    {needsSetup && <button onClick={()=>setSetup(!setup)}>Set up daily goals</button>}
    {setup && needsSetup && <form onSubmit={async e=>{
      e.preventDefault();
      const f=new FormData(e.currentTarget);
      try {
        await profileRepo.save({age:Number(f.get('age')),heightCm:Number(f.get('height')),weightKg:Number(f.get('weight')),activityLevel:String(f.get('activity')),goal:f.get('goal') as FitnessGoal,calorieTarget:Number(f.get('calories')),proteinTarget:Number(f.get('protein')),carbTarget:Number(f.get('carbs')),fatTarget:Number(f.get('fat'))});
        setSetup(false);
        void navigator.storage?.persist?.();
      } catch { setError('Could not save goals.'); }
    }}><h2>Your daily goals</h2>
    {([['age','Age (years)'],['height','Height (cm)'],['weight','Weight (kg)'],['calories','Daily calories (kcal)'],['protein','Protein (g)'],['carbs','Carbohydrates (g)'],['fat','Fat (g)']] as const).map(([name,label])=><label key={name}>{label}<input type="number" min="1" step={name==='weight'||name==='height'?'0.1':'1'} name={name} required/></label>)}
    <label>Activity<select name="activity"><option>Light</option><option>Moderate</option><option>High</option></select></label>
    <label>Goal<select name="goal"><option value="maintenance">Maintain weight</option><option value="fat_loss">Lose fat</option><option value="muscle_gain">Gain muscle</option><option value="recomposition">Recomposition</option></select></label><button>Save goals</button></form>}
    <h2>Water · {water} mL</h2><div style={{display:'flex',gap:8}}>
    {[-250,250].map(delta=><button key={delta} disabled={delta<0 && water===0} onClick={()=>drink(delta).catch(()=>setError('Could not save water.'))}>{delta>0?'+':''}{delta} mL</button>)}</div>
    {error && <p role="alert">{error}</p>}
  </section>;
}
