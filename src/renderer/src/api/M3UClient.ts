import type { Category, LiveStream, Movie, Series } from '../types/iptv'
import { request as platformRequest } from '../utils/platform'
import { mapIptvError } from '../utils/errorMapper'
import { parseM3U, type ParsedM3U } from './m3uCatalog'
import { fetchTmdbDetails } from './tmdb'

export class M3UClient {
  private m3uUrl: string
  private catalog: ParsedM3U | null = null
  private loadPromise: Promise<void> | null = null

  constructor(m3uUrl: string) {
    this.m3uUrl = m3uUrl
  }

  private ensureLoaded(): Promise<void> {
    if (this.catalog) return Promise.resolve()
    if (!this.loadPromise) {
      this.loadPromise = this.parse().catch((error) => {
        this.loadPromise = null
        throw error
      })
    }
    return this.loadPromise
  }

  private async parse(): Promise<void> {
    try {
      if (!this.m3uUrl.startsWith('http')) {
        throw new Error('Invalid URL: M3U Link must start with http:// or https://')
      }

      const response = await platformRequest({ method: 'GET', url: this.m3uUrl })
      if (!response.data) throw new Error('No data received from M3U URL')

      const content = response.data
      if (typeof content !== 'string') {
        throw new Error(`Expected text content from M3U but received ${typeof content}`)
      }

      this.catalog = parseM3U(content)
      const total = this.catalog.live.length + this.catalog.vod.length + this.catalog.series.length
      if (total === 0) {
        throw new Error('No valid streams found in M3U file')
      }
    } catch (error: any) {
      this.catalog = null
      throw new Error(mapIptvError(error))
    }
  }

  async authenticate(): Promise<void> {
    await this.ensureLoaded()
  }

  async getLiveCategories(): Promise<Category[]> {
    await this.ensureLoaded()
    return this.catalog?.categories.live || []
  }

  async getLiveStreams(categoryId?: string): Promise<LiveStream[]> {
    await this.ensureLoaded()
    const live = this.catalog?.live || []
    if (categoryId) return live.filter((stream) => stream.category_id === categoryId)
    return live
  }

  async getVodCategories(): Promise<Category[]> {
    await this.ensureLoaded()
    return this.catalog?.categories.vod || []
  }

  async getVodStreams(categoryId?: string): Promise<Movie[]> {
    await this.ensureLoaded()
    const vod = (this.catalog?.vod || []).filter((movie) => {
      const type = String(movie.stream_type || '').toLowerCase()
      return !type.includes('live')
    })
    if (categoryId) return vod.filter((movie) => movie.category_id === categoryId)
    return vod
  }

  async getSeriesCategories(): Promise<Category[]> {
    await this.ensureLoaded()
    return this.catalog?.categories.series || []
  }

  async getSeries(categoryId?: string): Promise<Series[]> {
    await this.ensureLoaded()
    const series = this.catalog?.series || []
    if (categoryId) return series.filter((show) => show.category_id === categoryId)
    return series
  }

  getLiveStreamUrl(streamId: number): string {
    return this.catalog?.live.find((stream) => stream.stream_id === streamId)?.direct_source || ''
  }

  getStreamUrl(streamId: number, _extension?: string): string {
    return this.catalog?.movieUrls.get(streamId) || this.getLiveStreamUrl(streamId)
  }

  getSeriesStreamUrl(streamId: number, _extension?: string): string {
    return this.catalog?.episodeUrls.get(streamId) || ''
  }

  async getShortEPG(): Promise<any> {
    return null
  }

  async getTmdbData(
    imdbId?: string,
    rawTitle?: string,
    preferredType: 'movie' | 'tv' = 'movie'
  ): Promise<any> {
    return fetchTmdbDetails(imdbId, rawTitle, preferredType)
  }

  async getSeriesInfo(seriesId: number): Promise<any> {
    await this.ensureLoaded()
    return this.catalog?.seriesDetails.get(seriesId) || null
  }

  async getMovieInfo(vodId: number): Promise<any> {
    await this.ensureLoaded()
    const movie = this.catalog?.vod.find((item) => item.stream_id === vodId)
    if (!movie) return null
    return {
      info: { name: movie.name, cover: movie.stream_icon },
      movie_data: {
        stream_id: vodId,
        container_extension: movie.container_extension || 'mp4'
      }
    }
  }
}
