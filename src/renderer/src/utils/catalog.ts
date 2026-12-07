import type { Category, Movie, Series, SessionData } from '../types/iptv'

export function sessionIdentity(session: SessionData | null | undefined): string {
  if (!session) return ''
  return `${session.type}|${session.connectionName}|${session.url}|${session.username || ''}`
}

export function playlistCacheKey(session: SessionData | null | undefined): string {
  const id = sessionIdentity(session) || 'default'
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `playlist-${(hash >>> 0).toString(16)}`
}

export function asCatalogArray(data: unknown): any[] {
  if (typeof data === 'string') {
    const trimmed = data.trim()
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return asCatalogArray(JSON.parse(trimmed))
      } catch {
        return []
      }
    }
    return []
  }

  if (Array.isArray(data)) return data

  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>
    // Auth payloads and other envelopes should not become a 1-item catalog.
    if (obj.user_info != null || obj.server_info != null) return []

    for (const key of [
      'data',
      'results',
      'movies',
      'series',
      'streams',
      'categories',
      'vod',
      'items',
      'js',
      'available_channels'
    ]) {
      if (Array.isArray(obj[key])) return obj[key] as any[]
    }

    const looksLikeItem =
      (obj.category_id != null || obj.stream_id != null || obj.series_id != null || obj.id != null) &&
      (obj.name != null || obj.title != null || obj.category_name != null)
    if (looksLikeItem) return [obj]

    const values = Object.values(obj)
    if (
      values.length > 0 &&
      values.every((value) => value && typeof value === 'object' && !Array.isArray(value))
    ) {
      return values
    }
  }

  return []
}

export function narrowToCategory<T extends { category_id?: string | number; category_ids?: Array<string | number> }>(
  items: T[],
  categoryId: string
): T[] {
  if (items.length === 0) return items
  const matching = items.filter((item) => inCategory(item, categoryId))
  if (matching.length > 0 && matching.length < items.length) return matching
  return items
}

function collectCategoryIds(value: unknown, into: string[]): void {
  if (value == null || value === '') return
  if (Array.isArray(value)) {
    value.forEach((entry) => collectCategoryIds(entry, into))
    return
  }
  String(value)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((id) => into.push(id))
}

export function inCategory(
  item: { category_id?: string | number | Array<string | number>; category_ids?: Array<string | number> },
  categoryId: string
): boolean {
  const target = String(categoryId)
  const ids: string[] = []
  collectCategoryIds(item.category_id, ids)
  collectCategoryIds(item.category_ids, ids)
  return ids.some((id) => id === target)
}

export function normalizeCategory(raw: any): Category {
  return {
    category_id: String(raw?.category_id ?? raw?.id ?? ''),
    category_name: String(raw?.category_name ?? raw?.name ?? 'Uncategorized'),
    parent_id: Number(raw?.parent_id ?? 0)
  }
}

export function normalizeMovie(raw: any): Movie {
  const categoryIds = Array.isArray(raw?.category_ids) ? raw.category_ids.map(String) : []
  const categoryId =
    raw?.category_id != null && raw.category_id !== '' ? String(raw.category_id) : categoryIds[0] || ''

  return {
    ...raw,
    num: Number(raw?.num ?? 0),
    name: raw?.name || raw?.title || 'Untitled',
    stream_type: raw?.stream_type || 'movie',
    stream_id: Number(raw?.stream_id ?? raw?.id ?? 0),
    stream_icon: raw?.stream_icon || raw?.cover || raw?.stream_icon || '',
    rating: raw?.rating != null ? String(raw.rating) : '',
    rating_5based: Number(raw?.rating_5based ?? 0),
    added: raw?.added != null ? String(raw.added) : '',
    category_id: categoryId,
    category_ids: categoryIds,
    container_extension: raw?.container_extension || 'mp4',
    custom_sid: raw?.custom_sid || '',
    direct_source: raw?.direct_source || ''
  }
}

export function normalizeSeries(raw: any): Series {
  const categoryIds = Array.isArray(raw?.category_ids) ? raw.category_ids.map(String) : []
  const categoryId =
    raw?.category_id != null && raw.category_id !== '' ? String(raw.category_id) : categoryIds[0] || ''

  return {
    ...raw,
    num: Number(raw?.num ?? 0),
    name: raw?.name || raw?.title || 'Untitled',
    series_id: Number(raw?.series_id ?? raw?.id ?? 0),
    cover: raw?.cover || raw?.stream_icon || '',
    plot: raw?.plot || '',
    cast: raw?.cast || '',
    director: raw?.director || '',
    genre: raw?.genre || '',
    releaseDate: raw?.releaseDate || raw?.release_date || '',
    last_modified: raw?.last_modified != null ? String(raw.last_modified) : '',
    rating: raw?.rating != null ? String(raw.rating) : '',
    rating_5based: Number(raw?.rating_5based ?? 0),
    backdrop_path: Array.isArray(raw?.backdrop_path) ? raw.backdrop_path : [],
    youtube_trailer: raw?.youtube_trailer || '',
    episode_run_time: raw?.episode_run_time != null ? String(raw.episode_run_time) : '',
    category_id: categoryId,
    category_ids: categoryIds
  }
}
