export function selectNames(current:readonly string[], ordered:readonly string[], name:string, anchor:string|null, range:boolean, multi:boolean):string[]{
  const available=new Set(ordered), retained=current.filter(n=>available.has(n))
  if(!available.has(name))return retained
  if(range&&anchor){const a=ordered.indexOf(anchor),b=ordered.indexOf(name);if(a>=0&&b>=0)return [...new Set([...retained,...ordered.slice(Math.min(a,b),Math.max(a,b)+1)])]}
  if(multi)return retained.includes(name)?retained.filter(n=>n!==name):[...retained,name]
  return [name]
}
