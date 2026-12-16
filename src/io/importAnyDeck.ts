import { importDeckText } from './deckFiles'
import { importYdk } from '../library/packageOperations'
import type { LibraryCard } from '../library/catalog'
import type { Deck } from '../model/deck'

export function importAnyDeck(text:string, name:string|undefined, library:readonly LibraryCard[]): {deck:Deck;format:string;warnings:string[]} {
  let input=text.replace(/^\uFEFF/,'').trim()
  const ydke=input.startsWith('ydke://')
  if(ydke){
    const sections=input.slice(7).split('!')
    if(sections.length!==4||sections[3]!=='')throw Error('Invalid YDKE code')
    const ids=sections.slice(0,3).map(s=>{const raw=atob(s);if(raw.length%4)throw Error('Invalid YDKE card bytes');const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const view=new DataView(bytes.buffer);return Array.from({length:raw.length/4},(_,i)=>String(view.getUint32(i*4,true)))})
    input=['#main',...ids[0],'#extra',...ids[1],'!side',...ids[2]].join('\n')
  }
  if(ydke||(/^#main\s*$/im.test(input)&&input.split(/\r?\n/).some(line=>/^\d+$/.test(line.trim())))){
    if(!library.length)throw Error('Card catalog is required for YDK/YDKE import. Wait for it to load.')
    return {deck:importYdk(input,name??'Imported deck',library),format:ydke?'YDKE':'YDK',warnings:[]}
  }
  if(!library.length&&!input.startsWith('{'))throw Error('Card catalog is not loaded. Wait for it to load before importing a named list.')
  return importDeckText(input,name,library)
}
