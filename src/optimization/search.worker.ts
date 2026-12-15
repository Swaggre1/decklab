import { searchDeck } from './search'
import type { SearchOptions } from './search'
import type { Deck } from '../model/deck'
const port=self as unknown as {onmessage:((e:MessageEvent<{deck:Deck;hand:5|6;options:SearchOptions}>)=>void)|null;postMessage:(message:unknown)=>void}
port.onmessage=e=>{
  try {
    const {deck,hand,options}=e.data
    const result=searchDeck(deck,hand,options,(done,total)=>port.postMessage({type:'progress',done,total}))
    port.postMessage({type:'result',result})
  }catch(error){port.postMessage({type:'error',message:error instanceof Error?error.message:String(error)})}
}
