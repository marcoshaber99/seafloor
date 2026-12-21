export function formatCount(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

export function formatCO2(tonnes: number): string {
  if (tonnes >= 1_000_000) return `${(tonnes / 1_000_000).toFixed(1)}M t`
  if (tonnes >= 1_000) return `${(tonnes / 1_000).toFixed(1)}K t`
  if (tonnes > 0 && tonnes < 0.001) return '<0.001 t'
  return tonnes.toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' t'
}

export function signedCO2(tonnes: number) {
  return (tonnes > 0 ? '+' : tonnes < 0 ? '−' : '') + formatCO2(Math.abs(tonnes))
}

export function changePct(now: number, before: number) {
  if (before <= 0) return '—'
  return (now / before - 1).toLocaleString('en-US', {
    style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).replace('-', '−')
}
