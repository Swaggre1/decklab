import type { Deck } from '../model/deck'
import { deckSize } from '../model/deck'
import { combinations, drawDistribution, probabilityAtLeast } from '../math/probability'
import type { ReferenceDeck } from '../competitive/model'
import { normalized } from '../competitive/model'
// Explicit finite set; not an exhaustive strategic classification.
export const COMMON_DISRUPTION = ['Droll & Lock Bird','Maxx "C"','Ash Blossom & Joyous Spring','Mulcharmy Fuwalos','Mulcharmy Purulia','Mulcharmy Meowls','Ghost Ogre & Snow Rabbit','Ghost Belle & Haunted Mansion','Effect Veiler','Infinite Impermanence','Nibiru, the Primal Being','Dominus Impulse','Dominus Purge','D.D. Crow','Skull Meister','PSY-Framegear Gamma','Dimension Shifter']
export function copies(deck:Deck,names:readonly string[]){const keys=new Set(names.map(normalized));return deck.cards.reduce((s,c)=>s+(keys.has(normalized(c.name))?c.quantity:0),0)}
export function groupDistribution(deck:Deck,names:readonly string[],h:number){return drawDistribution(deckSize(deck),copies(deck,names),h)}
export function groupAccess(deck:Deck,names:readonly string[],h:number,min=1){return probabilityAtLeast(deckSize(deck),copies(deck,names),h,min)}
/** Exact four-category multivariate hypergeometric; overlapping groups count one physical card in both. */
export function jointGroups(deck:Deck,A:readonly string[],B:readonly string[],h:number,minA:number,minB:number){
 const n=deckSize(deck); if(!Number.isInteger(h)||h<0||h>6||h>n||n>60||![minA,minB].every(x=>Number.isInteger(x)&&x>=0&&x<=h))throw Error('Invalid hand condition')
 const a=new Set(A.map(normalized)),b=new Set(B.map(normalized));const sizes=[0,0,0,0];for(const c of deck.cards){const k=normalized(c.name);sizes[Number(a.has(k))+2*Number(b.has(k))]+=c.quantity}
 let both=0n,onlyA=0n,onlyB=0n,neither=0n;const total=combinations(n,h)
 for(let x=0;x<=Math.min(h,sizes[1]);x++)for(let y=0;y<=Math.min(h-x,sizes[2]);y++)for(let z=0;z<=Math.min(h-x-y,sizes[3]);z++){
 const other=h-x-y-z;if(other>sizes[0])continue;const w=combinations(sizes[1],x)*combinations(sizes[2],y)*combinations(sizes[3],z)*combinations(sizes[0],other);const aa=x+z>=minA,bb=y+z>=minB;if(aa&&bb)both+=w;else if(aa)onlyA+=w;else if(bb)onlyB+=w;else neither+=w
 }const p=(v:bigint)=>Number(v)/Number(total);return {both:p(both),onlyA:p(onlyA),onlyB:p(onlyB),neither:p(neither),bGivenA:both+onlyA===0n?null:Number(both)/Number(both+onlyA)}
}
export function inferredArchetype(deck:Deck,baseline:Deck|null,refs:readonly ReferenceDeck[]){const source=baseline??deck;return refs.find(r=>r.deck.name===source.name)?.archetype??''}
export function ratioChanges(deck:Deck,baseline:Deck|null){const rows=new Map<string,{name:string;zone:'main'|'extra';before:number;after:number}>();for(const zone of ['main','extra'] as const){for(const [d,k] of [[baseline,'before'],[deck,'after']] as const){if(!d)continue;for(const c of zone==='main'?d.cards:d.extraDeck??[]){const id=zone+normalized(c.name);const r=rows.get(id)??{name:c.name,zone,before:0,after:0};r[k]=c.quantity;rows.set(id,r)}}}return [...rows.values()].filter(r=>r.before!==r.after).sort((a,b)=>Math.abs(b.after-b.before)-Math.abs(a.after-a.before)||a.name.localeCompare(b.name))}

export interface PracticalSettings { peerOverride:string|null; customA:string[]|null; customB:string[]|null; minA:number; minB:number; focus:string }
export const defaultPracticalSettings=():PracticalSettings=>({peerOverride:null,customA:null,customB:null,minA:1,minB:1,focus:''})
