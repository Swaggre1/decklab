import type { LibraryCard } from './catalog'

/** Normalization is deliberately conservative: no fuzzy substring imports. */
export const importNameKey = (name:string) => name.normalize('NFKC').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/[‐‑–—]/g,'-').trim().replace(/\s+/g,' ').toLowerCase()
const aliases: Readonly<Record<string,string>> = {
  droll:'Droll & Lock Bird', 'droll and lock bird':'Droll & Lock Bird',
  ash:'Ash Blossom & Joyous Spring', imperm:'Infinite Impermanence',
  'maxx c':'Maxx "C"', 'maxx "c"':'Maxx "C"',
  fuwa:'Mulcharmy Fuwalos', fuwalos:'Mulcharmy Fuwalos', purulia:'Mulcharmy Purulia',
  nib:'Nibiru, the Primal Being', nibiru:'Nibiru, the Primal Being',
  'ghost ogre':'Ghost Ogre & Snow Rabbit', 'ghost belle':'Ghost Belle & Haunted Mansion',
  veiler:'Effect Veiler', droplet:'Forbidden Droplet', 'called by':'Called by the Grave',
  crossout:'Crossout Designator', 's:p':'S:P Little Knight', 'i:p':'I:P Masquerena',
}
export function knownAlias(name:string):string|null {const key=importNameKey(name);return Object.prototype.hasOwnProperty.call(aliases,key)?aliases[key]:null}
export function createImportResolver(cards:readonly LibraryCard[]) {
  const byName=new Map<string,LibraryCard[]>(),byId=new Map<number,LibraryCard>()
  for(const card of cards){const k=importNameKey(card.name);const rows=byName.get(k)??[];rows.push(card);byName.set(k,rows);byId.set(card.id,card)}
  return (name:string):LibraryCard=>{
    const k=importNameKey(name)
    if(/^\d+$/.test(k)){const c=byId.get(Number(k));if(c)return c}
    // An exact catalog name wins even if it is also a known abbreviation.
    const exact=byName.get(k)
    const target=knownAlias(k)
    const found=exact??(target?byName.get(importNameKey(target)):undefined)
    if(found?.length===1)return found[0]
    if(found?.length)throw Error(`Ambiguous card "${name}" (${found.length} catalog records); use a card ID.`)
    const suggestions=cards.filter(c=>importNameKey(c.name).includes(k)).slice(0,5).map(c=>c.name)
    throw Error(`${suggestions.length?'Unresolved shorthand':'Unknown card'} "${name}"${suggestions.length?`; use a full name: ${suggestions.join(' / ')}`:''}`)
  }
}
