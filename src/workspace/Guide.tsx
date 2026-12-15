import type { ReactNode } from 'react'

export function Disclosure({title,subtitle,children}:{title:string;subtitle?:string;children:ReactNode}) {
  return <details className="panel disclosure"><summary><span>{title}{subtitle&&<small>{subtitle}</small>}</span><span className="disclosure-icon" aria-hidden="true">+</span></summary><div className="disclosure-body">{children}</div></details>
}
export function GuideText({children}:{children:ReactNode}) {return <p className="guide-text">{children}</p>}
