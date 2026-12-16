import { deckSize, ROLES, validateDeck } from '../model/deck'
import type { CardRole, Deck } from '../model/deck'
import { normalized } from '../competitive/model'
import { combinations, probabilityAtLeast } from '../math/probability'
import { changeLibraryQuantity } from '../library/deckBridge'
import type { LibraryCard } from '../library/catalog'

/** Use the same role definitions on both sides of a ratio comparison. Explicit [] overrides older roles. */
export function roleMap(deck: Deck, baseline: Deck | null = null) {
 const roles = new Map<string, CardRole[]>()
 for (const d of [baseline, deck]) for (const c of d?.cards ?? []) if (c.roles !== null) roles.set(normalized(c.name), c.roles); else roles.delete(normalized(c.name))
 return roles
}
/** Physical copies must be distinct; a dual-role card cannot satisfy both slots alone. */
export function openingProfile(deck: Deck, hand: number, roles = roleMap(deck)) {
 const n=deckSize(deck)
 if (!Number.isInteger(hand)||hand<1||hand>n||n>60||deck.cards.some(c=>!Number.isInteger(c.quantity)||c.quantity<0||c.quantity>3)) return null
 const sizes=[0,0,0,0];let unknown=0,reactive=0
 for(const c of deck.cards){const r=roles.get(normalized(c.name));if(!r)unknown+=c.quantity
 sizes[Number(r?.includes('independent-starter')??false)+2*Number(r?.includes('extender')??false)]+=c.quantity
 if(r?.includes('hand-trap'))reactive+=c.quantity}
 const total=combinations(n,hand);const bins=[0n,0n,0n,0n,0n];let twoExt=0n,starter=0n
 for(let s=0;s<=Math.min(hand,sizes[1]);s++)for(let e=0;e<=Math.min(hand-s,sizes[2]);e++)for(let d=0;d<=Math.min(hand-s-e,sizes[3]);d++){
 const o=hand-s-e-d;if(o>sizes[0])continue
 const w=combinations(sizes[1],s)*combinations(sizes[2],e)*combinations(sizes[3],d)*combinations(sizes[0],o)
 const a=s+d>0,b=e+d>0,distinct=a&&b&&s+e+d>=2
 bins[distinct?0:a&&b?4:a?1:b?2:3]+=w
 if(a)starter+=w
 if(a&&e+d>=2&&s+e+d>=3)twoExt+=w
 }
 const p=(x:bigint)=>Number(x)/Number(total)
 return {outcomes:bins.map(p), starter:p(starter), pair:p(bins[0]), twoExtenders:p(twoExt), conditional:starter===0n?null:Number(bins[0])/Number(starter), unknown, reactive:probabilityAtLeast(n,reactive,hand,1), tagged:n-unknown}
}
export function replaceCopy(deck:Deck,remove:string,add:LibraryCard){
 if(normalized(remove)===normalized(add.name))throw Error('Choose a different replacement.')
 const row=deck.cards.find(c=>normalized(c.name)===normalized(remove)&&c.quantity>0);if(!row)throw Error('Card to remove is absent.')
 return changeLibraryQuantity({...deck,cards:deck.cards.map(c=>c===row?{...c,quantity:c.quantity-1}:c)},add,1)
}
const key='decklab.role-profiles.v1'
type Profiles=Record<string,Record<string,CardRole[]>>
function readProfiles(storage:Pick<Storage,'getItem'>):Profiles {try{const raw:unknown=JSON.parse(storage.getItem(key)??'{}');if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};const out:Profiles=Object.create(null);for(const [scope,v] of Object.entries(raw)){if(!v||typeof v!=='object'||Array.isArray(v))continue;const rows:Record<string,CardRole[]>=Object.create(null);for(const [name,r] of Object.entries(v)){if(Array.isArray(r)&&r.every(x=>ROLES.includes(x))&&new Set(r).size===r.length)rows[name]=r}out[scope]=rows}return out}catch{return {}}}
function saveLegacyRoles(storage:Pick<Storage,'getItem'|'setItem'>,scope:string,deck:Deck){if(!scope.trim())throw Error('Choose an archetype first.');const profiles=readProfiles(storage);const k=normalized(scope);profiles[k]={...profiles[k],...Object.fromEntries(roleMap(deck))};storage.setItem(key,JSON.stringify(profiles))}
function applyLegacyRoles(storage:Pick<Storage,'getItem'>,scope:string,deck:Deck):Deck {const profile=readProfiles(storage)[normalized(scope)];if(!profile)return deck;return {...deck,cards:deck.cards.map(c=>c.roles===null&&Object.hasOwn(profile,normalized(c.name))?{...c,roles:[...profile[normalized(c.name)]]}:c)}}

const richKey='decklab.rich-profiles.v1'
function readRich(storage:Pick<Storage,'getItem'>):Record<string,Deck>{try{const v:unknown=JSON.parse(storage.getItem(richKey)??'{}');if(!v||typeof v!=='object'||Array.isArray(v))return {};return Object.fromEntries(Object.entries(v).filter(([,d])=>validateDeck(d).length===0))}catch{return {}}}
export function saveRoles(storage:Pick<Storage,'getItem'|'setItem'>,scope:string,deck:Deck){saveLegacyRoles(storage,scope,deck);const profiles=readRich(storage);const k=normalized(scope);const previous=profiles[k];const merged=new Map(previous?.cards.map(c=>[normalized(c.name),c])??[]);for(const c of deck.cards){const k=normalized(c.name),old=merged.get(k);const first=c.firstCopyUtility??old?.firstCopyUtility??null;const extra=c.additionalCopyUtility??old?.additionalCopyUtility??null;merged.set(k,{...c,roles:c.roles??old?.roles??null,utilityCategory:c.utilityCategory??old?.utilityCategory??null,firstCopyUtility:first,additionalCopyUtility:first!==null&&extra!==null?Math.min(first,extra):extra,brickSeverity:c.brickSeverity??old?.brickSeverity??null,requiredInDeck:c.requiredInDeck??old?.requiredInDeck??null,activationTiming:c.activationTiming??old?.activationTiming??null})}profiles[k]={...deck,cards:[...merged.values()],extraDeck:[]};storage.setItem(richKey,JSON.stringify(profiles))}
export function applyRoles(storage:Pick<Storage,'getItem'>,scope:string,deck:Deck):Deck{const base=applyLegacyRoles(storage,scope,deck);const profile=readRich(storage)[normalized(scope)];if(!profile)return base;const lookup=new Map(profile.cards.map(c=>[normalized(c.name),c]));const rules=profile.strategy?.groupedStarters??[];return {...base,cards:base.cards.map(c=>{const old=lookup.get(normalized(c.name));if(!old)return c;const first=c.firstCopyUtility??old.firstCopyUtility;const extra=c.additionalCopyUtility??old.additionalCopyUtility;return {...c,roles:c.roles??old.roles,utilityCategory:c.utilityCategory??old.utilityCategory,firstCopyUtility:first,additionalCopyUtility:first!==null&&extra!==null?Math.min(first,extra):extra,brickSeverity:c.brickSeverity??old.brickSeverity,requiredInDeck:c.requiredInDeck??old.requiredInDeck,activationTiming:c.activationTiming??old.activationTiming}}),...(rules.length&&!base.strategy?.groupedStarters?.length?{strategy:{routes:base.strategy?.routes??[],profiles:base.strategy?.profiles??[],groupedStarters:rules}}:{})}}
