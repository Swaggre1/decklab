import type { analyzeDeck } from '../math/analysis'

type Analysis = ReturnType<typeof analyzeDeck>
export function BuilderSummary({analysis, hand, incomplete, onAnalyze, onAssignments}: {analysis: Analysis | null; hand: 5 | 6; incomplete: number; onAnalyze: () => void; onAssignments: () => void}) {
  const metrics = [
    {label:'Open a starter', metric:analysis?.independentStarterAccess, pct:true},
    {label:'Open a hand trap', metric:analysis?.handTrapAccess, pct:true},
    {label:'Keep required targets', metric:analysis?.combinedGarnetAvailability, pct:true},
    {label:'Turn-zero disruption value', metric:analysis?.turnZeroNonEngineUtility, pct:false},
  ]
  return <section className="panel builder-summary" aria-label="Live deck analysis"><div className="builder-summary-title"><div><h2>Live deck analysis</h2><small>{hand}-card hand · disruption always uses five cards</small></div><button onClick={onAnalyze}>Full analysis →</button></div><div className="builder-summary-grid">{metrics.map(({label,metric,pct})=><div key={label}><span>{label}</span><strong>{metric?.value==null?'—':pct?`${(metric.value*100).toFixed(1)}%`:metric.value.toFixed(2)}</strong><small>{!analysis?'Not available for this deck':metric?.value==null?'Assignments needed':pct?'Exact probability':'Expected weighted value'}</small></div>)}</div>{incomplete>0&&<div className="builder-summary-note"><span>{incomplete} card names have incomplete assignments. Unknown values are not treated as zero.</span><button onClick={onAssignments}>Review assignments</button></div>}</section>
}
