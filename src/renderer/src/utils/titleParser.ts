const LEADING_PREFIXES = new Set([
  'us',
  'uk',
  'en',
  'fr',
  'de',
  'es',
  'ar',
  'nl',
  'pt',
  'tr',
  'ru',
  'pl',
  'br',
  'ca',
  'au',
  'nz',
  'eu',
  'vp',
  'vod',
  'top',
  '4k',
  'hd',
  'sd',
  'uhd',
  'fhd'
])

const QUALITY =
  /\b(4k-top|4k|uhd|fhd|hd|sd|720p|1080p|2160p|hevc|h\.?265|h\.?264|x264|x265|bluray|blu-ray|webrip|web-dl|webdl|dvdrip|remux|hdr|hdr10|dts|aac|dd5\.1|multi|dual|subbed|dubbed|extended|unrated|proper|repack)\b/gi

export interface ParsedMediaTitle {
  query: string
  year?: string
}

function stripLeadingTags(value: string): string {
  let title = value.trim()
  for (let i = 0; i < 3; i++) {
    const separated = title.match(/^([A-Z0-9][A-Z0-9 ._-]{0,16}?)\s*[:|]\s+(.+)$/)
    if (!separated || /[a-z]/.test(separated[1]) || separated[2].trim().length < 2) break
    title = separated[2].trim()
  }

  const dashed = title.match(/^([A-Z0-9][A-Z0-9_-]{1,16})\s+-\s+(.+)$/)
  if (dashed && !/[a-z]/.test(dashed[1]) && dashed[2].trim().length >= 2) {
    title = dashed[2].trim()
  }

  const words = title.split(/\s+/)
  if (
    words.length > 1 &&
    words[0] === words[0].toUpperCase() &&
    LEADING_PREFIXES.has(words[0].toLowerCase())
  ) {
    title = words.slice(1).join(' ')
  }

  return title.trim()
}

export function parseMediaTitle(raw: string): ParsedMediaTitle {
  let value = (raw || '').replace(/\s+/g, ' ').trim()
  if (!value) return { query: '' }

  if ((value.includes('.') || value.includes('_')) && !value.includes(' ')) {
    value = value.replace(/[._]+/g, ' ')
  }

  value = stripLeadingTags(value)

  const years = [...value.matchAll(/\b((?:19|20)\d{2})\b/g)].map((match) => match[1])
  let year: string | undefined
  if (years.length) {
    const candidate = years[years.length - 1]
    const numeric = Number(candidate)
    const newest = new Date().getFullYear() + 1
    if (numeric >= 1900 && numeric <= newest) year = candidate
  }

  value = value
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/\bS\d{1,2}\s*E\d{1,3}\b/gi, ' ')
    .replace(/\b\d{1,2}x\d{2,3}\b/gi, ' ')
    .replace(QUALITY, ' ')

  if (year) value = value.replace(new RegExp(`\\b${year}\\b`), ' ')

  value = value
    .replace(/[|•]+/g, ' ')
    .replace(/\s+-\s+/g, ' ')
    .replace(/[._]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (value.length < 2) {
    value = stripLeadingTags(raw || '').replace(/\s+/g, ' ').trim()
  }

  return { query: value, year }
}

export function normalizeMediaName(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function scoreTitleMatch(query: string, resultTitle: string, year?: string, resultYear?: string): number {
  const left = normalizeMediaName(query)
  const right = normalizeMediaName(resultTitle)
  if (!left || !right) return 0

  let score = 0
  if (left === right) score = 100
  else if (right.startsWith(`${left} `) || left.startsWith(`${right} `)) score = 70
  else return 0

  if (year && resultYear) {
    score += resultYear === year ? 20 : -40
  }
  return score
}
