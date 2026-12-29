// Each bit represents a friction category. An overlap earns no extra credit.
// Costs are editable estimates in effort points, not hours or visitor data.
export const categories = ['Finding information','Comparing offers','Mobile layout','Accessibility','Checkout hesitation']
export const defaults = [8,5,4,3,6]
export const catalog = [
  [2,1],[3,17],[2,1],[2,5],[1,1],[4,2],[3,8],[3,4],[2,1],[2,12],
  [2,17],[3,1],[4,16],[3,3],[2,8],[1,8],[3,12],[3,1],[3,18],[2,16]
].map(([cost,mask],id)=>({id,cost,mask}))

// Seeded sampling makes the same inputs reproducible across sessions.
function randomSource(seed) {
  let state=seed>>>0
  return () => {
    state=(Math.imul(1664525,state)+1013904223)>>>0
    return state/4294967296
  }
}

export function plan(weights,budget,{seed=42,rounds=12}={}) {
  if(!Array.isArray(weights)||weights.length!==categories.length||
     categories.some((_,i)=>!Number.isInteger(weights[i])||weights[i]<0||weights[i]>100))
    throw new RangeError('Use five whole weights from 0 to 100')
  if(!Number.isInteger(budget)||budget<0||budget>20||
     !Number.isInteger(rounds)||rounds<0||rounds>40||!Number.isInteger(seed))
    throw new RangeError('Invalid search settings')
  const scores=Array.from({length:32},(_,mask)=>weights.reduce((sum,w,i)=>sum+((mask>>i)&1?w:0),0))
  const random=randomSource(seed)
  const memory=catalog.map(()=>1)
  function build(greedy) {
    let mask=0, cost=0
    const ids=[]
    while(cost<budget) {
      let total=0, best=0, choice
      const options=[]
      for(const item of catalog) {
        if(item.cost+cost>budget) continue
        const gain=scores[mask|item.mask]-scores[mask]
        if(!gain) continue
        const rate=gain/item.cost
        if(rate>best){best=rate;choice=item}
        total+=memory[item.id]*rate*rate
        options.push([total,item])
      }
      if(!choice) break
      if(!greedy) {
        const threshold=random()*total
        choice=options.find(([limit])=>limit>threshold)[1]
      }
      mask|=choice.mask
      cost+=choice.cost
      ids.push(choice.id)
    }
    return {ids,cost,mask,score:scores[mask]}
  }
  function better(a,b) {
    return a.score>b.score || (a.score===b.score &&
      (a.cost<b.cost || (a.cost===b.cost && a.ids.length<b.ids.length)))
  }
  const baseline=build(true)
  let best=baseline
  for(let round=0;round<rounds;round++) {
    let leader=build(false)
    for(let k=1;k<16;k++) {
      const candidate=build(false)
      if(better(candidate,leader)) leader=candidate
    }
    if(better(leader,best)) best=leader
    // Favor useful shortlists, but keep exploring alternatives.
    for(let i=0;i<memory.length;i++) memory[i]=Math.max(.15,memory[i]*.8)
    for(const id of leader.ids) memory[id]+=leader.score/Math.max(1,scores[31])
    for(const id of best.ids) memory[id]+=.5
  }
  return {...best,baseline,possible:scores[31]}
}
