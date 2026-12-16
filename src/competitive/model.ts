import { createCard, deckSize, extraDeckSize, validateDeck } from '../model/deck'
import type { Deck } from '../model/deck'
import { probabilityAtLeast } from '../math/probability'
import { importAnyDeck } from '../io/importAnyDeck'
import { importDeckText } from '../io/deckFiles'
import type { LibraryCard } from '../library/catalog'

export type SourceKind = 'tournament' | 'ranked' | 'other'
export interface ReferenceDeck { id:string; archetype:string; source:string; date:string; kind:SourceKind; result:string; deck:Deck }
export interface Note { id:string; topic:string; text:string; updated:string }
export interface Game { id:string; date:string; opponent:string; turn:'first'|'second'|'unknown'; result:'win'|'loss'|'draw'; version:string; note:string }
export interface Revision { id:string; date:string; label:string; deck:Deck }
export interface Project { notes:Note[]; games:Game[]; revisions:Revision[]; references:string[] }
export const emptyProject = ():Project => ({notes:[],games:[],revisions:[],references:[]})
export const normalized = (s:string) => s.trim().toLowerCase()
export function newId():string { return crypto.randomUUID() }
export const today = () => new Date().toISOString().slice(0,10)
const obj = (x:unknown):x is Record<string,unknown> => typeof x==='object' && x!==null && !Array.isArray(x)
const str = (x:unknown):x is string => typeof x==='string'
const nonempty = (x:unknown):x is string => str(x)&&x.trim().length>0
const date = (x:unknown):x is string => str(x)&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x
export function safeSource(x:unknown):boolean { if(x==='')return true; if(!str(x))return false; try{return ['https:','http:'].includes(new URL(x).protocol)}catch{return false} }
const validDeck = (x:unknown):x is Deck => validateDeck(x).length===0
function validRows(x:unknown, check:(r:Record<string,unknown>)=>boolean):boolean { if(!Array.isArray(x))return false; const ids=new Set<string>();return x.every(r=>{if(!obj(r)||!nonempty(r.id)||ids.has(r.id)||!check(r))return false;ids.add(r.id);return true}) }
export function validReferences(x:unknown):x is ReferenceDeck[]{ return validRows(x,r=>nonempty(r.archetype)&&safeSource(r.source)&&date(r.date)&&str(r.kind)&&['tournament','ranked','other'].includes(r.kind)&&str(r.result)&&validDeck(r.deck)&&deckSize(r.deck)>=40&&deckSize(r.deck)<=60) }
export function validProject(x:unknown):x is Project { return obj(x)&&validRows(x.notes,r=>nonempty(r.topic)&&nonempty(r.text)&&date(r.updated))&&validRows(x.games,r=>date(r.date)&&nonempty(r.opponent)&&str(r.turn)&&['first','second','unknown'].includes(r.turn)&&str(r.result)&&['win','loss','draw'].includes(r.result)&&str(r.version)&&str(r.note))&&validRows(x.revisions,r=>date(r.date)&&nonempty(r.label)&&validDeck(r.deck))&&Array.isArray(x.references)&&x.references.every(nonempty)&&new Set(x.references).size===x.references.length&&(x.games as Game[]).every(g=>(x.revisions as Revision[]).some(v=>v.id===g.version)) }
export function parseReferenceBatch(text:string):ReferenceDeck[] { const x:unknown=JSON.parse(text.replace(/^\uFEFF/,'')); if(!validReferences(x))throw new Error('Invalid research file. Use the exported research JSON format.');return x }
function signature(r:ReferenceDeck):string { const counts=(rows:{name:string;quantity:number}[])=>rows.filter(c=>c.quantity>0).map(c=>[normalized(c.name),c.quantity]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));return JSON.stringify([normalized(r.archetype),normalized(r.deck.name),r.source.trim(),r.date,r.kind,normalized(r.result),counts(r.deck.cards),counts(r.deck.extraDeck??[])]) }
export function mergeReferences(existing:ReferenceDeck[],incoming:ReferenceDeck[]):ReferenceDeck[]{ if(!validReferences(incoming))throw new Error('Invalid reference deck'); const out=[...existing];const signatures=new Set(existing.map(signature));const ids=new Set(existing.map(r=>r.id));for(const r of incoming){const s=signature(r);if(signatures.has(s))continue;if(ids.has(r.id))throw new Error('Reference ID conflict. Import cancelled.');out.push(structuredClone(r));signatures.add(s);ids.add(r.id)}return out }
export function parseResearchDeck(text:string,name:string,library:readonly LibraryCard[]=[]):Deck {
  const parsed=library.length||text.trim().startsWith('ydke://')||/^#main\s*$/m.test(text)?importAnyDeck(text,name,library):importDeckText(text,name)
  if(parsed.warnings.some(w=>/side deck/i.test(w)))throw new Error('Side Deck is not supported. Import Main and Extra only.')
  const deck=parsed.deck
  if(deckSize(deck)<40||deckSize(deck)>60||extraDeckSize(deck)>15)throw new Error('Reference must have 40–60 Main Deck cards and at most 15 Extra Deck cards.');return {...deck,name:name.trim()||deck.name}
}
export interface RatioRow { name:string; zone:'main'|'extra'; counts:[number,number,number,number]; inclusion:number; average:number; own:number }
export function ratios(refs:readonly ReferenceDeck[], own:Deck):RatioRow[]{
 const rows:RatioRow[]=[]
 for(const zone of ['main','extra'] as const){
  const cards=(d:Deck)=>zone==='main'?d.cards:d.extraDeck??[]
  const byName=new Map<string,RatioRow>()
  function get(name:string){const k=normalized(name);let row=byName.get(k);if(!row){row={name,zone,counts:[refs.length,0,0,0],inclusion:0,average:0,own:0};byName.set(k,row)}row.name=name;return row}
  for(const r of refs)for(const c of cards(r.deck)){if(c.quantity<=0||c.quantity>3||!Number.isInteger(c.quantity))continue;const row=get(c.name);row.counts[0]--;row.counts[c.quantity]++}
  for(const c of cards(own))if(c.quantity>0)get(c.name).own=c.quantity
  for(const row of byName.values()){const n=refs.length;row.inclusion=n?(n-row.counts[0])/n:0;row.average=n?(row.counts[1]+2*row.counts[2]+3*row.counts[3])/n:0;rows.push(row)}
 }
 return rows.sort((a,b)=>b.inclusion-a.inclusion||a.name.localeCompare(b.name))
}
export function compareLists(reference:Deck, own:Deck,hand:5|6){return ratios([{id:'compare',archetype:'',source:'',date:'',kind:'other',result:'',deck:reference}],own).map(r=>{const quantity=r.counts[1]+2*r.counts[2]+3*r.counts[3];const access=(d:Deck,q:number)=>r.zone==='main'&&deckSize(d)>=hand&&deckSize(d)<=60?probabilityAtLeast(deckSize(d),q,hand,1):null;return {...r,quantity,ownAccess:access(own,r.own),referenceAccess:access(reference,quantity)}})}
export function transferCopy(deck:Deck,name:string,zone:'main'|'extra'):Deck {const next=structuredClone(deck);const rows=zone==='main'?next.cards:(next.extraDeck??=[]);const old=rows.find(c=>normalized(c.name)===normalized(name));if(old)old.quantity++;else if(zone==='main')next.cards.push(createCard(name));else (next.extraDeck??=[]).push({name,quantity:1});const errors=validateDeck(next);if(deckSize(next)>60)errors.push('Main Deck exceeds 60 cards');if(errors.length)throw new Error(errors.join('; '));return next}
export function gameSummary(games:readonly Game[]){const wins=games.filter(g=>g.result==='win').length,losses=games.filter(g=>g.result==='loss').length,draws=games.length-wins-losses;return {wins,losses,draws,total:games.length,winRate:games.length?wins/games.length:null}}
export function snapshot(deck:Deck,label:string,id:string,day:string):Revision {if(!label.trim()||!validDeck(deck)||!date(day))throw new Error('Invalid version');return {id,label:label.trim(),date:day,deck:structuredClone(deck)}}
/** Attach games to a frozen copy of the deck actually played. */
export function recordGame(project:Project,deck:Deck,game:Omit<Game,'version'>,versionId:string):Project {
  const existing=project.revisions.find(r=>JSON.stringify(r.deck)===JSON.stringify(deck))
  const revision=existing??snapshot(deck,`Build ${project.revisions.length+1}`,versionId,game.date)
  const next={...project,revisions:existing?project.revisions:[revision,...project.revisions],games:[{...game,version:revision.id},...project.games]}
  if(!validProject(next))throw new Error('Invalid game record');return next
}
