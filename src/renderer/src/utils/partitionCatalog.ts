import type { Category, LiveStream, Movie, Series } from '../types/iptv'
import { classifyStream, isLiveLikeItem } from './streamKind'

function categoryNameMap(categories: Category[]): Map<string, string> {
  return new Map(categories.map((category) => [String(category.category_id), category.category_name]))
}

function toLive(item: any, categoryName?: string): LiveStream {
  return {
    num: Number(item.num ?? 0),
    name: item.name || item.title || 'Untitled',
    stream_type: 'live',
    stream_id: Number(item.stream_id ?? item.id ?? 0),
    stream_icon: item.stream_icon || item.cover || '',
    epg_channel_id: item.epg_channel_id || '',
    added: item.added != null ? String(item.added) : '',
    category_id: item.category_id != null ? String(item.category_id) : '',
    category_ids: item.category_ids,
    custom_sid: item.custom_sid || '',
    tv_archive: Number(item.tv_archive ?? 0),
    direct_source: item.direct_source || '',
    tv_archive_duration: Number(item.tv_archive_duration ?? 0),
    // Keep original category label available for debugging/grouping.
    ...(categoryName ? { category_name: categoryName } : {})
  } as LiveStream
}

export function partitionCatalog(input: {
  live: LiveStream[]
  vod: Movie[]
  series: Series[]
  liveCategories?: Category[]
  vodCategories?: Category[]
}): { live: LiveStream[]; vod: Movie[]; series: Series[]; liveCategories: Category[] } {
  const vodCategoryNames = categoryNameMap(input.vodCategories || [])
  const live: LiveStream[] = []
  const vod: Movie[] = []
  const seenLive = new Set<number>()
  const rescuedCategoryIds = new Set<string>()

  const pushLive = (item: any, categoryName?: string, rescued = false) => {
    const channel = toLive(item, categoryName)
    if (!channel.stream_id || seenLive.has(channel.stream_id)) return
    seenLive.add(channel.stream_id)
    live.push(channel)
    if (rescued && channel.category_id) rescuedCategoryIds.add(String(channel.category_id))
  }

  for (const item of input.live || []) {
    pushLive(item)
  }

  for (const item of input.vod || []) {
    const group = vodCategoryNames.get(String(item.category_id)) || ''
    const kind = classifyStream({
      url: item.direct_source,
      name: item.name,
      group,
      streamType: item.stream_type
    })

    if (kind === 'live' || isLiveLikeItem(item)) {
      pushLive(item, group, true)
      continue
    }
    vod.push({ ...item, stream_type: item.stream_type || 'movie' })
  }

  const liveCategories = [...(input.liveCategories || [])]
  const existing = new Set(liveCategories.map((category) => String(category.category_id)))
  for (const category of input.vodCategories || []) {
    const id = String(category.category_id)
    if (!rescuedCategoryIds.has(id) || existing.has(id)) continue
    liveCategories.push(category)
    existing.add(id)
  }

  // Ensure every live stream category appears even if the provider omitted it.
  for (const channel of live) {
    const id = String(channel.category_id || '')
    if (!id || existing.has(id)) continue
    liveCategories.push({
      category_id: id,
      category_name: id,
      parent_id: 0
    })
    existing.add(id)
  }

  return {
    live,
    vod,
    series: input.series || [],
    liveCategories
  }
}
