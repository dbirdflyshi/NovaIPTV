export type StreamKind = 'live' | 'vod' | 'series'

const VIDEO_FILE_EXT = new Set(['mp4', 'mkv', 'avi', 'mov', 'm4v', 'wmv', 'flv', 'webm'])
const LIVE_FILE_EXT = new Set(['ts', 'm3u8', 'mpd', 'mpegts'])

export function urlExtension(url: string): string {
  const clean = String(url || '').split('?')[0].split('#')[0]
  const match = clean.match(/\.([a-z0-9]{2,5})$/i)
  return match ? match[1].toLowerCase() : ''
}

export function looksLikeLiveUrl(url: string): boolean {
  const value = String(url || '').toLowerCase()
  if (!value) return false
  if (value.includes('/live/')) return true
  if (/[?&](type|output)=(ts|m3u8|hls)\b/.test(value)) return true
  const ext = urlExtension(value)
  return LIVE_FILE_EXT.has(ext)
}

export function looksLikeMovieUrl(url: string): boolean {
  const value = String(url || '').toLowerCase()
  if (!value || looksLikeLiveUrl(value) || looksLikeSeriesUrl(value)) return false
  if (value.includes('/movie/') || value.includes('/vod/')) return true
  const ext = urlExtension(value)
  return VIDEO_FILE_EXT.has(ext)
}

export function looksLikeSeriesUrl(url: string): boolean {
  return String(url || '').toLowerCase().includes('/series/')
}

function groupHint(group: string): StreamKind | null {
  const value = group.toLowerCase()
  if (!value) return null
  if (/\b(series|tv\s*shows?|seasons?)\b/.test(value)) return 'series'
  if (/\b(movies?|films?|cinema|vod)\b/.test(value) && !/\b(channel|channels|live)\b/.test(value)) {
    return 'vod'
  }
  if (/\b(channel|channels|live\s*tv|livetv|news|sports?|entertainment)\b/.test(value)) return 'live'
  return null
}

export function classifyStream(input: {
  url?: string
  name?: string
  group?: string
  streamType?: string
}): StreamKind {
  const url = input.url || ''
  const name = input.name || ''
  const streamType = String(input.streamType || '').toLowerCase()

  if (streamType.includes('live') || streamType === 'tv') return 'live'
  if (streamType.includes('series') || streamType === 'tv_show') return 'series'
  if (streamType.includes('movie') || streamType === 'vod') {
    // Some panels mark 24/7 channels as movie incorrectly; URL wins when clear.
    if (looksLikeLiveUrl(url)) return 'live'
    return 'vod'
  }

  if (looksLikeSeriesUrl(url) || /\bS\d{1,2}[\s._-]*E\d{1,3}\b/i.test(name)) return 'series'
  if (looksLikeLiveUrl(url)) return 'live'
  if (looksLikeMovieUrl(url)) return 'vod'

  const hint = groupHint(input.group || '')
  if (hint) return hint

  // Xtream-style extensionless paths are almost always live channels.
  return 'live'
}

export function isLiveLikeItem(item: {
  stream_type?: string
  direct_source?: string
  container_extension?: string
  name?: string
}): boolean {
  const type = String(item.stream_type || '').toLowerCase()
  if (type.includes('live')) return true
  if (looksLikeLiveUrl(item.direct_source || '')) return true
  const ext = String(item.container_extension || '').toLowerCase()
  return LIVE_FILE_EXT.has(ext)
}
