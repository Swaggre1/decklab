import {describe,it,expect} from 'vitest'
import {createDemoDeck} from '../workspace/demo'
import {searchDeck,valuesFor,structuralViolations,MAX_CONFIGURATIONS} from './search'
import type {SearchOptions} from './search'
import {weightSensitivity} from './sensitivity'
const opts:SearchOptions={adjustable:['Starter 1','Required deck target'],minSize:40,maxSize:42,objective:'independentStarterAccess',secondary:'combinedGarnetAvailability',requirements:[]}
describe('advanced optimizer',()=>{
  it('matches independently enumerated non-dominated metric pairs',()=>{
    const d=createDemoDeck(),points:{x:number;y:number}[]=[]
    for(let a=0;a<=3;a++)for(let b=0;b<=3;b++){
      const candidate={...d,cards:d.cards.map(c=>({...c,quantity:c.name==='Starter 1'?a:c.name==='Required deck target'?b:c.quantity}))}
      if(structuralViolations(candidate,40,42).length)continue
      const v=valuesFor(candidate,5);points.push({x:v.independentStarterAccess!,y:v.combinedGarnetAvailability!})
    }
    const expected=points.filter(p=>!points.some(q=>q.x>=p.x&&q.y>=p.y&&(q.x>p.x||q.y>p.y)))
    const unique=[...new Set(expected.map(p=>`${p.x},${p.y}`))].sort()
    const r=searchDeck(d,5,opts)
    expect(r.frontier.map(p=>`${p.values.independentStarterAccess},${p.values.combinedGarnetAvailability}`).sort()).toEqual(unique)
    expect(r.frontierCount).toBe(unique.length);expect(r.frontierUnknown).toBe(0)
  })
  it('prunes impossible sizes and still accounts for every configuration',()=>{
    const d=createDemoDeck(),r=searchDeck(d,5,{...opts,minSize:40,maxSize:40})
    expect(r.evaluated).toBe(r.total);expect(r.pruned).toBeGreaterThan(0);expect(r.analyzed+r.pruned).toBeLessThanOrEqual(r.total);expect(r.optimal).toBe(true)
  })
  it('supports larger bounded spaces without analyzing impossible branches',()=>{
    const d=createDemoDeck(),adjustable=d.cards.slice(0,8).map(c=>c.name)
    const r=searchDeck(d,5,{...opts,adjustable,minSize:60,maxSize:60})
    expect(MAX_CONFIGURATIONS).toBe(65536);expect(r.total).toBe(65536);expect(r.pruned).toBe(r.total);expect(r.analyzed).toBe(0);expect(r.best).toBeNull()
  })
  it('keeps primary optimality distinct from unknown secondary values',()=>{
    const d=createDemoDeck();d.cards[0].brickSeverity=null
    const r=searchDeck(d,5,{...opts,secondary:'expectedBrickBurden'})
    expect(r.optimal).toBe(true);expect(r.frontierUnknown).toBeGreaterThan(0)
  })
  it('supports minimizing the secondary metric and rejects duplicate objectives',()=>{
    const d=createDemoDeck(),r=searchDeck(d,5,{...opts,secondary:'expectedBrickBurden'})
    for(let i=1;i<r.frontier.length;i++)expect(r.frontier[i].values.expectedBrickBurden!).toBeLessThan(r.frontier[i-1].values.expectedBrickBurden!)
    expect(()=>searchDeck(d,5,{...opts,secondary:opts.objective})).toThrow()
  })
  it('sweeps weights in both builds without changing their assignments',()=>{
    const d=createDemoDeck(),next={...d,cards:d.cards.map(c=>({...c}))};next.cards[0].quantity=2
    const original=JSON.stringify([d,next]),name=d.cards[0].name,rows=weightSensitivity(d,next,5,name,'totalUtility')
    expect(rows).toHaveLength(11);expect(rows[0].weight).toBe(0);expect(rows[10].weight).toBe(5)
    expect(rows[10].base!).toBeGreaterThan(rows[0].base!);expect(JSON.stringify([d,next])).toBe(original)
    expect(weightSensitivity(d,d,5,name,'totalUtility').every(r=>r.delta===0)).toBe(true)
  })
})
