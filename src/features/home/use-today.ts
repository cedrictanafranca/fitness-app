import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { todayKey } from '../progress/dates';

export function useToday() {
  const [today,setToday] = useState(todayKey);
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>;
    function sync() {
      clearTimeout(timer);
      setToday(todayKey());
      const midnight = new Date();
      midnight.setHours(24,0,0,0);
      timer = setTimeout(sync, midnight.getTime()-Date.now()+1);
    }
    sync();
    const sub = AppState.addEventListener('change',state=>{if(state==='active') sync();});
    return ()=>{clearTimeout(timer); sub.remove();};
  },[]);
  return today;
}
