import {createCard,deckSize,extraDeckSize,validateDeck} from '../model/deck'
import type {Deck} from '../model/deck'
import {extraDeckEligible,mainDeckEligible,lookupLibrary} from './deckBridge'
import type {LibraryCard} from './catalog'

/** Audit only exact catalog identities; never modify an original or baseline automatically. */
export function auditZones(deck:Deck,index:ReadonlyMap<string,LibraryCard|null>){
  const toExtra=deck.cards.filter(c=>c.quantity>0&&(()=>{const r=lookupLibrary(index,c.name);return !!r&&extraDeckEligible(r)})())
  const toMain=(deck.extraDeck??[]).filter(c=>{const r=lookupLibrary(index,c.name);return !!r&&mainDeckEligible(r)})
  return {toExtra,toMain,count:[...toExtra,...toMain].reduce((n,c)=>n+c.quantity,0)}
}
export function repairZones(deck:Deck,index:ReadonlyMap<string,LibraryCard|null>):Deck{
  const {toExtra,toMain,count}=auditZones(deck,index);if(!count)return deck
  const next:Deck={...deck,cards:deck.cards.map(c=>toExtra.includes(c)?{...c,quantity:0}:c),extraDeck:(deck.extraDeck??[]).filter(c=>!toMain.includes(c))}
  for(const c of toExtra){const existing=next.extraDeck!.find(r=>r.name.toLowerCase()===c.name.toLowerCase());if(existing)next.extraDeck=next.extraDeck!.map(r=>r===existing?{...r,quantity:r.quantity+c.quantity}:r);else next.extraDeck!.push({name:c.name,quantity:c.quantity})}
  for(const c of toMain){const existing=next.cards.find(r=>r.name.toLowerCase()===c.name.toLowerCase());if(existing)next.cards=next.cards.map(r=>r===existing?{...r,quantity:r.quantity+c.quantity}:r);else next.cards.push(createCard(c.name,c.quantity))}
  const errors=validateDeck(next);if(deckSize(next)>60)errors.push('Main Deck exceeds 60 cards after repair.');if(extraDeckSize(next)>15)errors.push('Extra Deck exceeds 15 cards after repair.');if(errors.length)throw Error(errors.join(' '));return next
}
