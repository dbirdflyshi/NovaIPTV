import { Category, LiveStream, Movie, Series } from '../types/iptv';
import { request as platformRequest } from '../utils/platform';
import { mapIptvError } from '../utils/errorMapper';

export class M3UClient {
  private m3uUrl: string;

  constructor(m3uUrl: string) {
    this.m3uUrl = m3uUrl;
  }

  private streams: { live: LiveStream[]; vod: Movie[]; series: Series[] } = {
    live: [],
    vod: [],
    series: []
  };
  private categories: { live: Category[]; vod: Category[]; series: Category[] } = {
    live: [],
    vod: [],
    series: []
  };

  private async parse() {
    try {
      if (!this.m3uUrl.startsWith('http')) {
        throw new Error('Invalid URL: M3U Link must start with http:// or https://');
      }
      
      const response = await platformRequest({ method: 'GET', url: this.m3uUrl });
      if (!response.data) throw new Error('No data received from M3U URL');
      
      const content = response.data;
      if (typeof content !== 'string') {
        throw new Error(`Expected text content from M3U but received ${typeof content}`);
      }

      if (!content.includes('#EXTM3U')) {
        throw new Error('Invalid M3U format: Missing #EXTM3U header');
      }

      const lines = content.split('\n');
      const headerLine = lines[0]?.trim() || '';
      
      if (headerLine.startsWith('#EXTM3U')) {
        const epgMatch = headerLine.match(/url-tvg="([^"]+)"/);
        if (epgMatch) {
          console.log('[M3UClient] EPG URL (from header):', epgMatch[1]);
        }
      }

      let currentItem: any = null;

      const live: LiveStream[] = [];
      const groups = new Set<string>();

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line.startsWith('#EXTINF:')) {
          const name = line.split(',').pop() || 'Unknown';
          const groupMatch = line.match(/group-title="([^"]+)"/);
          const iconMatch = line.match(/tvg-logo="([^"]+)"/);
          const idMatch = line.match(/tvg-id="([^"]+)"/);
          
          const group = groupMatch ? groupMatch[1] : 'Uncategorized';
          groups.add(group);

          currentItem = {
            num: live.length + 1,
            name: name.trim(),
            stream_type: 'live',
            stream_id: live.length + 1, // Synthetic ID
            stream_icon: iconMatch ? iconMatch[1] : '',
            epg_channel_id: idMatch ? idMatch[1] : '',
            category_id: group,
            added: '',
            custom_sid: '',
            tv_archive: 0,
            direct_source: '',
            tv_archive_duration: 0
          };
        } else if (line.startsWith('http') && currentItem) {
          currentItem.direct_source = line;
          live.push(currentItem);
          currentItem = null;
        }
      }

      if (live.length === 0) {
        throw new Error('No valid streams found in M3U file');
      }

      this.streams.live = live;
      this.categories.live = Array.from(groups).map(g => ({
        category_id: g,
        category_name: g,
        parent_id: 0
      }));

    } catch (error: any) {
      throw new Error(mapIptvError(error));
    }
  }

  async authenticate(): Promise<void> {
    await this.parse();
  }

  async getLiveCategories(): Promise<Category[]> {
    return this.categories.live;
  }

  async getLiveStreams(categoryId?: string): Promise<LiveStream[]> {
    if (categoryId) {
      return this.streams.live.filter(s => s.category_id === categoryId);
    }
    return this.streams.live;
  }

  async getVodCategories(): Promise<Category[]> { return []; }
  async getVodStreams(): Promise<Movie[]> { return []; }
  async getSeriesCategories(): Promise<Category[]> { return []; }
  async getSeries(): Promise<Series[]> { return []; }
  
  getLiveStreamUrl(streamId: number): string {
    return this.streams.live.find(s => s.stream_id === streamId)?.direct_source || '';
  }

  getStreamUrl(streamId: number, _extension?: string): string {
    return this.getLiveStreamUrl(streamId);
  }

  async getShortEPG(): Promise<any> { return null; }
  async getTmdbData(_imdbId?: string, _rawTitle?: string, _preferredType?: 'movie' | 'tv'): Promise<any> { return null; }
  async getSeriesInfo(_seriesId: number): Promise<any> { return null; }
  async getMovieInfo(_vodId: number): Promise<any> { return null; }
  getSeriesStreamUrl(_streamId: number, _extension: string): string { return ''; }
}
