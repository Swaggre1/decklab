import { describe,it,expect } from 'vitest'
import { createDemoDeck } from '../workspace/demo'
import { searchDeck,ratioSweep,configurationCount,structuralViolations,valuesFor,MAX_CONFIGURATIONS } from './search'
import type { SearchOptions } from './search'
const opts:SearchOptions={adjustable:['Starter 1','Required deck target'],minSize:40,maxSize:42,objective:'combinedGarnetAvailability',requirements:[]}
describe('bounded optimization',()=>{
  it('matches a separately enumerated search and keeps the source intact',()=>{
    const d=createDemoDeck(), original=JSON.stringify(d)
    let best=-1,feasible=0
    for(let a=0;a<=3;a++)for(let b=1;b<=3;b++){
      const n=36+a+b
      if(n<40||n>42)continue
      feasible++
      // For one required copy, failure means drawing all b physical targets.
      let fail=1;for(let i=0;i<b;i++)fail*=(5-i)/(n-i)
      best=Math.max(best,1-fail)
    }
    const r=searchDeck(d,5,opts)
    expect(r.total).toBe(16);expect(r.evaluated).toBe(16);expect(r.feasible).toBe(feasible)
    expect(r.best?.values.combinedGarnetAvailability).toBeCloseTo(best,12)
    expect(r.optimal).toBe(true);expect(JSON.stringify(d)).toBe(original)
  })
  it('enforces fixed size, explicit locks and group minima',()=>{
    const d=createDemoDeck();d.groupConstraints=[{group:'Core',minCopies:22,minDistinctNames:8}]
    const r=searchDeck(d,5,{...opts,minSize:40,maxSize:40})
    expect(r.best).not.toBeNull();expect(structuralViolations(r.best!.deck,40,40)).toEqual([])
    expect(r.best!.deck.cards.filter(c=>!opts.adjustable.includes(c.name))).toEqual(d.cards.filter(c=>!opts.adjustable.includes(c.name)))
  })
  it('enforces minimum and maximum statistical constraints',()=>{
    const d=createDemoDeck(),v=valuesFor(d,5)
    const r=searchDeck(d,5,{...opts,requirements:[{key:'independentStarterAccess',direction:'at-least',threshold:v.independentStarterAccess!},{key:'expectedBrickBurden',direction:'at-most',threshold:v.expectedBrickBurden!}]})
    expect(r.best?.deck.cards.find(c=>c.name==='Required deck target')?.quantity).toBe(1)
    expect(searchDeck(d,5,{...opts,requirements:[{key:'independentStarterAccess',direction:'at-least',threshold:1}]}).best).toBeNull()
  })
  it('does not claim optimality if relevant metadata is missing',()=>{
    const d=createDemoDeck();d.cards[0].roles=null
    const r=searchDeck(d,5,{...opts,objective:'independentStarterAccess'})
    expect(r.unknown).toBeGreaterThan(0);expect(r.optimal).toBe(false)
  })
  it('can add zero-copy candidates without changing the original',()=>{
    const d=createDemoDeck();d.cards.push({...d.cards[8],name:'New disruption',quantity:0,firstCopyUtility:5,additionalCopyUtility:5})
    const r=searchDeck(d,5,{...opts,adjustable:['New disruption'],maxSize:43,objective:'turnZeroNonEngineUtility'})
    expect(r.best?.deck.cards.at(-1)?.quantity).toBe(3);expect(d.cards.at(-1)?.quantity).toBe(0)
  })
  it('rejects oversized search spaces',()=>{
    const d=createDemoDeck(),adjustable=d.cards.map(c=>c.name)
    expect(configurationCount(d,adjustable)).toBeGreaterThan(MAX_CONFIGURATIONS)
    expect(()=>searchDeck(d,5,{...opts,adjustable})).toThrow()
  })
  it('sweeps additions and fixed-size replacements without changing the source',()=>{
    const d=createDemoDeck()
    const rows=ratioSweep(d,5,'Required deck target')
    expect(rows.map(r=>r.size)).toEqual([39,40,41,42]);expect(rows[0].violations.length).toBeGreaterThan(0)
    const fixed=ratioSweep(d,5,'Required deck target','Starter 1')
    expect(fixed.map(r=>r.size)).toEqual([40,40,40,40]);expect(fixed[0].candidate).toBeNull();expect(fixed[2].candidate?.deck.cards[0].quantity).toBe(2)
    expect(d.cards[0].quantity).toBe(3)
  })
})
