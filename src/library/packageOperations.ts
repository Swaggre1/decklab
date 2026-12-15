import { createCard, createDeck, deckSize, validateDeck } from '../model/deck'
import type { CardAssignment, Deck } from '../model/deck'
import type { LibraryCard } from './catalog'
import { mainDeckEligible, extraDeckEligible } from './deckBridge'

const key = (s: string) => s.trim().toLowerCase()
const clone = <T>(x: T): T => structuredClone(x)
function checked(deck: Deck): Deck {
  const errors = validateDeck(deck)
  if (deckSize(deck)>60) errors.push('Main Deck exceeds 60 cards')
  if (errors.length) throw new Error(errors.join('; '))
  return deck
}
/** A package is a reusable snapshot of selected names, not a live link. */
export function capturePackage(deck: Deck, name: string, main: string[], extra: string[]): Deck {
  const m = new Set(main.map(key)), e = new Set(extra.map(key))
  const cards = deck.cards.filter(c => m.has(key(c.name)))
  const extras = (deck.extraDeck??[]).filter(c => e.has(key(c.name)))
  if (cards.length!==m.size || extras.length!==e.size) throw new Error('Selected card no longer exists')
  if (!cards.length&&!extras.length) throw new Error('Select at least one card')
  return checked({...createDeck(name.trim()), cards: clone(cards), extraDeck: clone(extras)})
}
/** Ensure at least the stored quantities; existing assignments and limits win. */
export function applyPackage(deck: Deck, pack: Deck): Deck {
  checked(pack); checked(deck)
  let cards = clone(deck.cards), extraDeck = clone(deck.extraDeck??[])
  for (const c of pack.cards) {
    const old=cards.find(x=>key(x.name)===key(c.name))
    cards=old?cards.map(x=>x===old?{...x,quantity:Math.max(x.quantity,c.quantity)}:x):[...cards,clone(c)]
  }
  for (const c of pack.extraDeck??[]) {
    const old=extraDeck.find(x=>key(x.name)===key(c.name))
    extraDeck=old?extraDeck.map(x=>x===old?{...x,quantity:Math.max(x.quantity,c.quantity)}:x):[...extraDeck,clone(c)]
  }
  return checked({...deck,cards,extraDeck})
}
/** Explicitly reuse generic assignments only where the destination is unknown. */
export function reuseAssignments(deck: Deck, source: Deck, names: string[]): Deck {
  checked(source); checked(deck)
  const selected=new Set(names.map(key)), from=new Map(source.cards.map(c=>[key(c.name),c]))
  return checked({...deck,cards:deck.cards.map(c=>{
    const s=from.get(key(c.name)); if(!s||!selected.has(key(c.name)))return c
    const compatible=c.utilityCategory===null||s.utilityCategory===null||c.utilityCategory===s.utilityCategory
    const first=c.firstCopyUtility??(compatible?s.firstCopyUtility:null)
    const extra=c.additionalCopyUtility??(compatible?s.additionalCopyUtility:null)
    const next:CardAssignment={...c,roles:c.roles??clone(s.roles),utilityCategory:c.utilityCategory??s.utilityCategory,firstCopyUtility:first,additionalCopyUtility:extra,activationTiming:c.activationTiming??s.activationTiming}
    if(next.firstCopyUtility!==null&&next.additionalCopyUtility!==null&&next.additionalCopyUtility>next.firstCopyUtility){next.firstCopyUtility=c.firstCopyUtility;next.additionalCopyUtility=c.additionalCopyUtility}
    if(JSON.stringify(next)===JSON.stringify(c))return c
    return {...next,reviewStatus:'provisional',reasoning:[c.reasoning,`Reused generic assignments from ${source.name}; review in this deck.`].filter(Boolean).join('\n')}
  })})
}
export function addCandidate(deck:Deck, card:LibraryCard):Deck {
  if(!mainDeckEligible(card))throw new Error('Only Main Deck cards can be optimization candidates')
  if((deck.extraDeck??[]).some(c=>key(c.name)===key(card.name)))throw new Error('Card is already in Extra Deck')
  if(deck.cards.some(c=>key(c.name)===key(card.name)))return deck
  return checked({...deck,cards:[...deck.cards,createCard(card.name,0)]})
}
export function bulkEdit(deck:Deck,names:string[],action:'lock'|'unlock'|'zero'|'group',group=''):Deck {
  const selected=new Set(names.map(key));if(!selected.size)throw new Error('Select at least one Main Deck card')
  if(action==='group'&&!group.trim())throw new Error('Enter an engine group name')
  return checked({...deck,cards:deck.cards.map(c=>!selected.has(key(c.name))?c:action==='lock'?{...c,minCopies:c.quantity,maxCopies:c.quantity}:action==='unlock'?{...c,minCopies:0,maxCopies:3}:action==='zero'?{...c,quantity:0}:{...c,engineGroup:group.trim()})})
}
/** IDs are authoritative for YDK exchange; unresolved IDs reject the entire import. */
export function importYdk(text:string, name:string, library:readonly LibraryCard[]):Deck {
  const byId=new Map(library.map(c=>[c.id,c])), deck=createDeck(name.trim()||'Imported YDK')
  let zone:'main'|'extra'|'side'|null=null
  for(const [i,raw] of text.replace(/^\uFEFF/,'').split(/\r?\n/).entries()){
    const line=raw.trim();if(!line)continue
    if(line==='#main'){zone='main';continue}if(line==='#extra'){zone='extra';continue}if(line==='!side'){zone='side';continue}
    if(line.startsWith('#')||line.startsWith('//'))continue
    if(!zone||!/^\d+$/.test(line))throw new Error(`Invalid YDK line ${i+1}`)
    if(zone==='side')throw new Error('Side Deck contains cards; remove or export them separately before importing into DeckLab')
    const card=byId.get(Number(line));if(!card)throw new Error(`Unknown card ID ${line} on line ${i+1}`)
    if(zone==='main'){
      if(!mainDeckEligible(card))throw new Error(`${card.name} is not a Main Deck card`)
      const old=deck.cards.find(c=>key(c.name)===key(card.name));if(old)old.quantity++;else deck.cards.push(createCard(card.name))
    }else{
      if(!extraDeckEligible(card))throw new Error(`${card.name} is not an Extra Deck card`)
      const extra=deck.extraDeck??(deck.extraDeck=[]);const old=extra.find(c=>key(c.name)===key(card.name));if(old)old.quantity++;else extra.push({name:card.name,quantity:1})
    }
  }
  if(!deck.cards.length)throw new Error('No Main Deck cards found')
  return checked(deck)
}
export function exportYdk(deck:Deck,library:readonly LibraryCard[]):string {
  checked(deck)
  const index=new Map<string,LibraryCard|null>();for(const c of library){const k=key(c.name);index.set(k,index.has(k)?null:c)}
  const ids=(rows:{name:string;quantity:number}[],zone:'main'|'extra')=>rows.filter(c=>c.quantity>0).flatMap(c=>{const record=index.get(key(c.name));if(!record)throw new Error(`No unique card ID for ${c.name}`);if(!(zone==='main'?mainDeckEligible(record):extraDeckEligible(record)))throw new Error(`${c.name} is in the wrong deck zone`);return Array.from({length:c.quantity},()=>String(record.id))})
  return ['#main',...ids(deck.cards,'main'),'#extra',...ids(deck.extraDeck??[],'extra'),'!side',''].join('\n')
}
