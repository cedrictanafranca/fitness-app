import { useEffect, useState } from 'react';
import type { FitnessGoal } from '@/core/types';
import { draftFromProfile, validateDraft } from '@/features/settings/draft';
import { DEFAULT_PROFILE } from '@/data/repos';
import { todayKey } from '@/features/progress/dates';
import { notify, subscribe } from '@/data/events';
import { openStore, prepareDiaryWrite, transactionDone, transact } from '@/data/db.web';

const goalLabels: Record<string, string> = {
  heightCm: 'Height', weight: 'Weight', age: 'Age', calorieTarget: 'Daily calories',
  proteinTarget: 'Protein', carbTarget: 'Carbohydrates', fatTarget: 'Fat',
};

export function DailyTools({date,needsSetup}:{date:string;needsSetup:boolean}) {
  const [water,setWater]=useState(0);
  const [error,setError]=useState('');
  const [setup,setSetup]=useState(false);
  useEffect(()=>{
    let active=true;
    const read = () => transact('water','readonly',s=>s.get(date)).then(row=>{if(active)setWater(row?.ml??0);}).catch(()=>setError('Could not read water log.'));
    void read();
    const unsubscribe = subscribe(table=>{if (table === 'water') void read();});
    return ()=>{active=false; unsubscribe();};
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
      setError('');
      const f=new FormData(e.currentTarget);
      try {
        const field = (key:string) => String(f.get(key) ?? '').trim();
        const errors = validateDraft({...draftFromProfile(DEFAULT_PROFILE),units:'metric',heightCm:field('height'),
          weight:field('weight'),age:field('age'),calorieTarget:field('calories'),proteinTarget:field('protein'),
          carbTarget:field('carbs'),fatTarget:field('fat')});
        if (Object.keys(errors).length) { setError(Object.entries(errors).map(([name,error])=>goalLabels[name]+' — '+error).join('. ')); return; }
        prepareDiaryWrite();
        const db = await openStore();
        const tx = db.transaction(['profile','weight_records'],'readwrite');
        const optional = (key:string) => f.get(key) ? Number(f.get(key)) : undefined;
        const weightKg = Number(f.get('weight'));
        const today = todayKey();
        const weights = tx.objectStore('weight_records');
        const read = weights.index('date').getKey(today);
        read.onsuccess = () => {
          if (read.result === undefined) weights.add({id:today,date:today,weightKg});
        };
        tx.objectStore('profile').add({...DEFAULT_PROFILE,units:'metric',age:optional('age'),heightCm:Number(f.get('height')),
          weightKg,activityLevel:String(f.get('activity')),goal:f.get('goal') as FitnessGoal,
          calorieTarget:Math.round(Number(f.get('calories'))),proteinTarget:Number(f.get('protein')),
          carbTarget:optional('carbs'),fatTarget:optional('fat'),updatedAt:new Date().toISOString()});
        await transactionDone(tx);
        notify('weight_records');
        notify('profile');
        setSetup(false);
      } catch { setError('Could not save goals.'); }
    }}><h2>Your daily goals</h2><p>Calories and protein start with Fuel’s editable defaults. Choose your own targets. Age, activity and goal do not calculate a personalized intake. Your submitted weight starts today’s chart if you haven’t logged a weight today.</p>
    {([['age','Age (years, optional)'],['height','Height (cm)'],['weight','Weight (kg)'],['calories','Daily calories (kcal)'],['protein','Protein (g)'],['carbs','Carbohydrates (g, optional)'],['fat','Fat (g, optional)']] as const).map(([name,label])=><label key={name}>{label}<input type="number" min={name==='age'||name==='calories'?1:0.000001} step={name==='age'?1:'any'} defaultValue={name==='calories'?DEFAULT_PROFILE.calorieTarget:name==='protein'?DEFAULT_PROFILE.proteinTarget:undefined} name={name} required={!['age','carbs','fat'].includes(name)}/></label>)}
    <label>Activity<select name="activity"><option>Light</option><option>Moderate</option><option>High</option></select></label>
    <label>Goal<select name="goal"><option value="maintenance">Maintain weight</option><option value="fat_loss">Lose fat</option><option value="muscle_gain">Gain muscle</option><option value="recomposition">Recomposition</option></select></label><button>Save goals</button></form>}
    <h2>Water · {water} mL</h2><div style={{display:'flex',gap:8}}>
    {[-250,250].map(delta=><button key={delta} disabled={delta<0 && water===0} onClick={()=>drink(delta).catch(()=>setError('Could not save water.'))}>{delta>0?'+':''}{delta} mL</button>)}</div>
    {error && <p role="alert">{error}</p>}
  </section>;
}
