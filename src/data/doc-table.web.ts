import { transact } from './db.web';
import { notify, type Table } from './events';

export function docTable<T extends {id:string}>(table:Table, columns:(doc:T)=>Record<string,string|number|null>) {
  return {
    async get(id:string):Promise<T|undefined> { return transact(table,'readonly', s=>s.get(id)); },
    async upsert(doc:T) {
      await transact(table,'readwrite', s=>s.put(doc));
      notify(table);
      return doc;
    },
    async remove(id:string) {
      await transact(table,'readwrite', s=>s.delete(id));
      notify(table);
    },
    async query(where='', params:(string|number)[]=[], order=''):Promise<T[]> {
      const docs:T[] = await transact(table,'readonly', s=>s.getAll());
      const rows = docs.map(doc=>({doc, fields:columns(doc)})).filter(({fields})=>{
        if (!where) return true;
        if (where === 'saved = 1') return fields.saved === 1;
        if (where === 'name LIKE ? COLLATE NOCASE') return String(fields.name).toLowerCase().includes(String(params[0]).slice(1,-1).toLowerCase());
        if (where === 'date >= ? AND date <= ?') return String(fields.date)>=params[0] && String(fields.date)<=params[1];
        if (where.endsWith(' = ?')) return fields[where.split(' ')[0]] === params[0];
        throw new Error('Unsupported diary filter: '+where);
      });
      const [ordering, limit] = order.split(' LIMIT ');
      if (ordering) rows.sort((a,b)=>{
        for (const clause of ordering.split(', ')) {
          const [key, direction] = clause.split(' ');
          const cmp = String(a.fields[key]).localeCompare(String(b.fields[key]), undefined, {sensitivity:'base'});
          if (cmp) return direction==='DESC' ? -cmp : cmp;
        }
        return 0;
      });
      return rows.slice(0,limit===undefined ? rows.length : Number(limit)).map(row=>row.doc);
    }
  };
}
