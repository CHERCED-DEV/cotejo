function dayParts(date: Date, timeZone: string | undefined): Intl.DateTimeFormatPart[] {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
}

export function localDay(date: Date, timeZone?: string): string {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = dayParts(date, timeZone || undefined)
  } catch {
    parts = dayParts(date, undefined)
  }
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}
