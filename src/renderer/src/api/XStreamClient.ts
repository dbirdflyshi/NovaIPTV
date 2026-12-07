import { Category, LiveStream, Movie, Series, SessionData } from '../types/iptv'
import { request as platformRequest } from '../utils/platform'
import { mapIptvError } from '../utils/errorMapper'
import { fetchTmdbDetails } from './tmdb'
import {
  asCatalogArray,
  inCategory,
  narrowToCategory,
  normalizeCategory,
  normalizeMovie,
  normalizeSeries
} from '../utils/catalog'

export class XStreamClient {
  private baseUrl: string
  private username: string
  private password: string
  private streamFormat: 'ts' | 'm3u8'
  private connectionName: string
  private allLive: LiveStream[] | null = null
  private allVod: Movie[] | null = null
  private allSeries: Series[] | null = null

  constructor(session: SessionData, streamFormat: 'ts' | 'm3u8' = 'ts') {
    this.connectionName = session.connectionName
    this.baseUrl = session.url.endsWith('/') ? session.url : `${session.url}/`
    this.username = session.username || ''
    this.password = session.password || ''
    this.streamFormat = streamFormat
  }

  private queue: (() => Promise<any>)[] = []
  private activeRequests = 0
  private maxConcurrency = 3 // Allowed slight parallel to avoid sync deadlocks

  private async request(action?: string, extraParams: Record<string, any> = {}): Promise<any> {
    console.log(`[XStreamClient] Queueing ${action || 'auth'}...`)
    return new Promise((resolve, reject) => {
      const task = async () => {
        this.activeRequests++
        try {
          const config = {
            method: 'GET',
            url: `${this.baseUrl}player_api.php`,
            params: {
              username: this.username,
              password: this.password,
              ...(action && { action }),
              ...extraParams
            }
          }

          // Use abstracted request to bypass CORS
          const result = await platformRequest(config)
          resolve(result.data)
        } catch (error: any) {
          reject(new Error(mapIptvError(error)))
        } finally {
          this.activeRequests--
          this.processQueue()
        }
      }

      this.queue.push(task)
      this.processQueue()
    })
  }

  private processQueue() {
    while (this.activeRequests < this.maxConcurrency && this.queue.length > 0) {
      const task = this.queue.shift()
      if (task) task()
    }
  }

  async authenticate(): Promise<SessionData> {
    const epgUrl = `${this.baseUrl}xmltv.php?username=${this.username}&password=${this.password}`
    console.log('[XStreamClient] EPG URL:', epgUrl)

    const data = await this.request()
    if (!data || !data.user_info || data.user_info.auth === 0) {
      throw new Error('Authentication failed')
    }
    return {
      connectionName: this.connectionName,
      type: 'xtream',
      url: this.baseUrl,
      username: this.username,
      password: this.password,
      userInfo: data.user_info,
      serverInfo: data.server_info
    }
  }

  private categoryParams(categoryId?: string): Record<string, string> {
    if (categoryId === undefined || categoryId === null || categoryId === '') return {}
    return { category_id: String(categoryId) }
  }

  // Live TV
  async getLiveCategories(): Promise<Category[]> {
    const data = await this.request('get_live_categories')
    return asCatalogArray(data).map(normalizeCategory).filter((category) => category.category_id !== '')
  }

  private normalizeLive(stream: any): LiveStream {
    const categoryIds: string[] = []
    if (Array.isArray(stream?.category_ids)) {
      stream.category_ids.forEach((id: any) => {
        String(id)
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean)
          .forEach((part) => categoryIds.push(part))
      })
    } else if (stream?.category_ids != null && stream.category_ids !== '') {
      String(stream.category_ids)
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((part) => categoryIds.push(part))
    }

    const categoryId =
      stream?.category_id != null && stream.category_id !== ''
        ? String(stream.category_id).split(',')[0].trim()
        : categoryIds[0] || ''

    return {
      ...stream,
      stream_type: 'live',
      stream_id: Number(stream?.stream_id ?? stream?.id ?? 0),
      name: stream?.name || stream?.title || 'Untitled',
      stream_icon: stream?.stream_icon || stream?.cover || '',
      category_id: categoryId,
      category_ids: categoryIds,
      direct_source: stream?.direct_source || ''
    }
  }

  private async loadAllLiveStreams(): Promise<LiveStream[]> {
    if (this.allLive?.length) return this.allLive
    const all = asCatalogArray(await this.request('get_live_streams'))
      .map((stream) => this.normalizeLive(stream))
      .filter((stream) => Number.isFinite(stream.stream_id) && stream.stream_id > 0)
    this.allLive = all
    return all
  }

  async getLiveStreams(categoryId?: string): Promise<LiveStream[]> {
    if (!categoryId) return this.loadAllLiveStreams()

    const streams = asCatalogArray(
      await this.request('get_live_streams', this.categoryParams(categoryId))
    )
      .map((stream) => this.normalizeLive(stream))
      .filter((stream) => Number.isFinite(stream.stream_id) && stream.stream_id > 0)

    if (streams.length > 0) {
      const narrowed = narrowToCategory(streams, categoryId)
      return narrowed.length > 0 ? narrowed : streams
    }

    const all = await this.loadAllLiveStreams()
    const matched = all.filter((stream) => inCategory(stream, categoryId))
    return matched.length > 0 ? matched : all
  }

  // VOD (Movies)
  async getVodCategories(): Promise<Category[]> {
    const data = await this.request('get_vod_categories')
    return asCatalogArray(data).map(normalizeCategory).filter((category) => category.category_id !== '')
  }

  private keepMoviesOnly(items: Movie[]): Movie[] {
    return items.filter((movie) => {
      const type = String(movie.stream_type || '').toLowerCase()
      if (type.includes('live')) return false
      const ext = String(movie.container_extension || '').toLowerCase()
      if (ext === 'ts' || ext === 'm3u8' || ext === 'mpd') return false
      return true
    })
  }

  async getVodStreams(categoryId?: string): Promise<Movie[]> {
    if (!categoryId) {
      const all = this.keepMoviesOnly(
        asCatalogArray(await this.request('get_vod_streams')).map(normalizeMovie)
      )
      this.allVod = all
      return all
    }

    const filtered = this.keepMoviesOnly(
      asCatalogArray(await this.request('get_vod_streams', this.categoryParams(categoryId))).map(
        normalizeMovie
      )
    )
    if (filtered.length > 0) return narrowToCategory(filtered, categoryId)

    if (!this.allVod) {
      this.allVod = this.keepMoviesOnly(
        asCatalogArray(await this.request('get_vod_streams')).map(normalizeMovie)
      )
    }
    return this.allVod.filter((movie) => inCategory(movie, categoryId))
  }

  async getMovieInfo(streamId: number): Promise<any> {
    return this.request('get_vod_info', { vod_id: streamId })
  }

  // Series (TV Shows)
  async getSeriesCategories(): Promise<Category[]> {
    const data = await this.request('get_series_categories')
    return asCatalogArray(data).map(normalizeCategory).filter((category) => category.category_id !== '')
  }

  async getSeries(categoryId?: string): Promise<Series[]> {
    if (!categoryId) {
      const all = asCatalogArray(await this.request('get_series')).map(normalizeSeries)
      this.allSeries = all
      return all
    }

    const filtered = asCatalogArray(
      await this.request('get_series', this.categoryParams(categoryId))
    ).map(normalizeSeries)
    if (filtered.length > 0) return narrowToCategory(filtered, categoryId)

    if (!this.allSeries) {
      this.allSeries = asCatalogArray(await this.request('get_series')).map(normalizeSeries)
    }
    return this.allSeries.filter((show) => inCategory(show, categoryId))
  }

  async getSeriesInfo(seriesId: number): Promise<any> {
    return this.request('get_series_info', { series_id: seriesId })
  }

  async getShortEPG(streamId: number): Promise<any> {
    const data = await this.request('get_short_epg', { stream_id: streamId })

    // Some providers base64 encode EPG titles/descriptions
    if (data?.epg_listings && Array.isArray(data.epg_listings)) {
      data.epg_listings = data.epg_listings.map((item: any) => ({
        ...item,
        title: this.decodeIfBase64(item.title),
        description: this.decodeIfBase64(item.description)
      }))
    }

    return data
  }

  private decodeIfBase64(text: string | null | undefined): string {
    if (!text || typeof text !== 'string') return text || ''

    // Common heuristic for base64:
    // - Length is multiple of 4
    // - Only contains valid base64 chars
    const base64Regex = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

    if (text.length > 4 && base64Regex.test(text)) {
      try {
        const decoded = atob(text)
        // Only return if it contains printable characters and looks like words
        if (/^[\x20-\x7E\s\u00A0-\u00FF]*$/.test(decoded)) {
          return decoded
        }
      } catch (e) {
        // Not actually base64
      }
    }
    return text
  }

  async getTmdbData(
    imdbId: string,
    rawTitle?: string,
    preferredType: 'movie' | 'tv' = 'movie'
  ): Promise<any> {
    return fetchTmdbDetails(imdbId, rawTitle, preferredType)
  }

  // Helpers
  // Movies use mp4/mkv extensions, not ts
  getStreamUrl(streamId: number): string {
    const ext = this.streamFormat === 'm3u8' ? 'm3u8' : 'mp4'
    return `${this.baseUrl}movie/${this.username}/${this.password}/${streamId}.${ext}`
  }

  // Live streams use ts extension
  getLiveStreamUrl(streamId: number): string {
    const cached = this.allLive?.find((stream) => stream.stream_id === streamId)
    if (cached?.direct_source && String(cached.direct_source).startsWith('http')) {
      return String(cached.direct_source)
    }
    const ext = this.streamFormat === 'm3u8' ? 'm3u8' : 'ts'
    return `${this.baseUrl}live/${this.username}/${this.password}/${streamId}.${ext}`
  }

  // Series episodes use mp4/mkv extensions, not ts
  getSeriesStreamUrl(streamId: number): string {
    const ext = this.streamFormat === 'm3u8' ? 'm3u8' : 'mp4'
    return `${this.baseUrl}series/${this.username}/${this.password}/${streamId}.${ext}`
  }
}
