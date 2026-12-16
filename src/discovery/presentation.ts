import type { LibraryCard } from '../library/catalog'
import type { ReferenceDeck } from '../competitive/model'
import { normalized } from '../competitive/model'
const key=normalized
const aliases:Record<string,string[]>={'synchron':['Stardust Dragon','Junk Speeder'],'synchrons':['Stardust Dragon','Junk Speeder'],'resonator':['Red Supernova Dragon','Red Dragon Archfiend'],'resonators':['Red Supernova Dragon','Red Dragon Archfiend'],'chaos ritual':['Magician of Dark Chaos - Black Chaos','Black Luster Soldier - Soldier of Light and Darkness','Black Chaos'],'dark magician chaos ritual':['Magician of Dark Chaos - Black Chaos','Dark Magician of Destruction']}
const boss=(c:LibraryCard)=>/fusion|synchro|xyz|link|ritual/i.test(c.type)
export function chooseCover(cards:readonly LibraryCard[],refs:readonly ReferenceDeck[],available?:ReadonlySet<number>){
 const names=new Map(cards.map(c=>[key(c.name),c]));const byType=new Map<string,LibraryCard[]>();for(const c of cards){if(!c.archetype)continue;const k=key(c.archetype);const a=byType.get(k)??[];a.push(c);byType.set(k,a)}
 const latest=new Map<string,ReferenceDeck>();for(const r of refs){const k=key(r.archetype);const old=latest.get(k);if(!old||r.date>old.date)latest.set(k,r)}
 const out=new Map<string,LibraryCard|null>();for(const k of new Set([...byType.keys(),...latest.keys()])){const list=byType.get(k)??[],ref=latest.get(k),main=(ref?.deck.cards??[]).filter(c=>c.quantity>0).map(c=>names.get(key(c.name))).filter((c):c is LibraryCard=>!!c),extra=(ref?.deck.extraDeck??[]).filter(c=>c.quantity>0).map(c=>names.get(key(c.name))).filter((c):c is LibraryCard=>!!c);const alias=(aliases[k]??[]).map(n=>names.get(key(n))).find(Boolean);const engine=(r:LibraryCard)=>key(r.archetype)===k||key(r.name).includes(k);const preferred=[alias,extra.find(engine),main.find(engine),list.find(boss),list.find(c=>/monster/i.test(c.type)),list[0],extra[0],main[0]].find(Boolean)??null;const alternatives=[...extra.filter(engine),...main.filter(engine),...list.filter(boss),...list.filter(c=>/monster/i.test(c.type)),...list];out.set(k,preferred&&available&&!available.has(preferred.id)?alternatives.find(c=>available.has(c.id))??preferred:preferred)}return out
}
export function engineLabel(r:ReferenceDeck){const engines='engines' in r&&Array.isArray(r.engines)?r.engines.filter((v):v is string=>typeof v==='string'&&!!v.trim()):[];return [...new Set(engines)].sort((a,b)=>a.localeCompare(b)).join(' + ')||'No engine tags'}
export function groupReferences(rows:readonly ReferenceDeck[]){const groups=new Map<string,{name:string;rows:ReferenceDeck[]}>();for(const r of rows){const k=key(r.archetype),g=groups.get(k)??{name:r.archetype,rows:[]};g.rows.push(r);groups.set(k,g)}return [...groups.values()].map(g=>{const rows=[...g.rows].sort((a,b)=>b.date.localeCompare(a.date));const variants=new Map<string,ReferenceDeck[]>();for(const r of rows){const v=engineLabel(r),a=variants.get(v)??[];a.push(r);variants.set(v,a)}return {name:g.name,rows,variants:[...variants].map(([name,rows])=>({name,rows})).sort((a,b)=>b.rows.length-a.rows.length||a.name.localeCompare(b.name))}}).sort((a,b)=>b.rows.length-a.rows.length||a.name.localeCompare(b.name))}

const featuredNames=['Unchained','DoomZ','Dracotail','Branded','Vanquish Soul','Yummy','Mitsurugi','Blitzclique','Blue-Eyes','Dark Magician','Rikka','Synchron','Resonator','Orcust','Spright','Witchcrafter','Invoked','HERO','Gem-Knight','Sky Striker','K9','Fiendsmith','Chaos Ritual']
export function discoveryNames(cards:readonly LibraryCard[],refs:readonly ReferenceDeck[],featuredOnly=false){
 const actual=new Map<string,string>();for(const r of refs){const n=r.archetype.trim();if(n)actual.set(key(n),n)}
 const counts=new Map<string,{name:string;count:number}>();for(const c of cards){const n=c.archetype.trim();if(!n||n.length>60||/[|_<>\n\r]/.test(n)||/^[-/]/.test(n)||/\btoken\b/i.test(n)||/token/i.test(c.type))continue;const k=key(n),v=counts.get(k)??{name:n,count:0};v.count++;counts.set(k,v)}
 const out=new Map(actual);for(const n of featuredNames){const k=key(n);if(!out.has(k)&&counts.has(k))out.set(k,counts.get(k)!.name)}
 if(!featuredOnly)for(const [k,v] of counts)if(v.count>=3&&!out.has(k))out.set(k,v.name)
 return [...out.values()]
}
