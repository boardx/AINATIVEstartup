import { handoff } from './handoff.js'

// Only three distinct candidates from the current response are eligible.
export async function preview(selected,english,report){
  const candidates=new Set(report.rows.flatMap(row=>row.candidates))
  if(selected.length!==3||new Set(selected.map(c=>c.id)).size!==3||
    selected.some(c=>!candidates.has(c)))throw Error('Invalid selection')
  await handoff(selected,english,report.revision)
}
