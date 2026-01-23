import { Category, LiveStream, Movie, Series, SessionData } from '../types/iptv';
import { request as platformRequest } from '../utils/platform';

export class XStreamClient {
  private baseUrl: string;
  private username: string;
  private password: string;
  private connectionName: string;

  constructor(session: SessionData) {
    this.connectionName = session.connectionName;
    this.baseUrl = session.url.endsWith('/') ? session.url : `${session.url}/`;
    this.username = session.username;
    this.password = session.password;
  }

  private queue: (() => Promise<any>)[] = [];
  private activeRequests = 0;
  private maxConcurrency = 1; // Strict sequential to avoid 403/503

  private async request(action?: string, extraParams: Record<string, any> = {}): Promise<any> {
    return new Promise((resolve, reject) => {
      const task = async () => {
        this.activeRequests++;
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
          };

          // Use abstracted request to bypass CORS
          const result = await platformRequest(config);
          resolve(result.data);
        } catch (error) {
          reject(error);
        } finally {
          this.activeRequests--;
          this.processQueue();
        }
      };

      this.queue.push(task);
      this.processQueue();
    });
  }

  private processQueue() {
    while (this.activeRequests < this.maxConcurrency && this.queue.length > 0) {
      const task = this.queue.shift();
      if (task) task();
    }
  }

  async authenticate(): Promise<SessionData> {
    const data = await this.request();
    if (!data || !data.user_info || data.user_info.auth === 0) {
      throw new Error('Authentication failed');
    }
    return {
      connectionName: this.connectionName,
      url: this.baseUrl,
      username: this.username,
      password: this.password,
      userInfo: data.user_info,
      serverInfo: data.server_info,
    };
  }

  // Live TV
  async getLiveCategories(): Promise<Category[]> {
    return this.request('get_live_categories');
  }

  async getLiveStreams(categoryId?: string): Promise<LiveStream[]> {
    return this.request('get_live_streams', categoryId ? { category_id: categoryId } : {});
  }

  // VOD (Movies)
  async getVodCategories(): Promise<Category[]> {
    return this.request('get_vod_categories');
  }

  async getVodStreams(categoryId?: string): Promise<Movie[]> {
    return this.request('get_vod_streams', categoryId ? { category_id: categoryId } : {});
  }

  async getMovieInfo(streamId: number): Promise<any> {
    return this.request('get_vod_info', { vod_id: streamId });
  }

  // Series (TV Shows)
  async getSeriesCategories(): Promise<Category[]> {
    return this.request('get_series_categories');
  }

  async getSeries(categoryId?: string): Promise<Series[]> {
    return this.request('get_series', categoryId ? { category_id: categoryId } : {});
  }

  async getSeriesInfo(seriesId: number): Promise<any> {
    return this.request('get_series_info', { series_id: seriesId });
  }

  async getShortEPG(streamId: number): Promise<any> {
    return this.request('get_short_epg', { stream_id: streamId });
  }
  
  private cleanTitle(title: string): string {
    const cleaned = title
      // 1. Remove leading service/server tags (e.g., "VP -", "4K-TOP -", "NOVA -", "VP:")
      .replace(/^[A-Z0-9_-]+(?:\s*-\s*|\s+-\s*|\s*:\s*)/i, '')
      // 2. Remove common tags anywhere in the string
      .replace(/\[[^\]]*\]|\([^\)]*\)/g, '') // Remove [Tags] and (Years)
      .replace(/4K-TOP|4K|UHD|HD|FHD|1080P|720P|HEVC|H265|x264|MULTI|DTS|DD5.1|BLURAY|REMUX/gi, '')
      // 3. Remove year patterns like 2024 or (2024)
      .replace(/\d{4}$/, '')
      // 4. Clean up separators and whitespace
      .replace(/ - | \/ | -|:/g, ' ')
      .replace(/\s\s+/g, ' ')
      .trim();
    
    // Fallback if cleaning removed everything or made it too short
    return cleaned.length < 2 ? title.trim() : cleaned;
  }

  // TMDB API Integration
  async getTmdbData(imdbId: string, rawTitle?: string, preferredType: 'movie' | 'tv' = 'movie'): Promise<any> {
    try {
      const apiKey = '206397f2a577368bcedeada23c2aee17'; 
      
      let basicInfo = null;
      let mediaType: 'movie' | 'tv' = preferredType;

      // Helper for IPC fetch
      const ipcFetch = async (url: string) => {
        const res = await platformRequest({ 
          method: 'GET', 
          url 
        });
        return res.data;
      };

      // Step 1: Try finding by IMDB ID first
      if (imdbId) {
        const findData = await ipcFetch(`https://api.themoviedb.org/3/find/${imdbId}?api_key=${apiKey}&external_source=imdb_id`);
        if (findData) {
          basicInfo = findData.movie_results?.[0] || findData.tv_results?.[0];
          mediaType = findData.movie_results?.length > 0 ? 'movie' : 'tv';
        }
      }

      // Step 2: Fallback to Search if find failed or if IMDB ID wasn't provided
      if (!basicInfo && rawTitle) {
        const cleanedTitle = this.cleanTitle(rawTitle);
        // Use movie or tv specific search based on preferredType
        const searchPath = preferredType === 'movie' ? 'search/movie' : 'search/tv';
        const searchData = await ipcFetch(`https://api.themoviedb.org/3/${searchPath}?api_key=${apiKey}&query=${encodeURIComponent(cleanedTitle)}`);
        
        if (searchData && searchData.results?.length > 0) {
          basicInfo = searchData.results[0];
          mediaType = preferredType;
        } else if (preferredType === 'movie') {
          // One more try with multi-search if movie search failed
          const multiData = await ipcFetch(`https://api.themoviedb.org/3/search/multi?api_key=${apiKey}&query=${encodeURIComponent(cleanedTitle)}`);
          basicInfo = (multiData?.results as any[])?.find((r: any) => r.media_type !== 'person');
          if (basicInfo) mediaType = (basicInfo as any).media_type === 'tv' ? 'tv' : 'movie';
        }
      }
      
      if (!basicInfo) return null;
      const tmdbId = (basicInfo as any).id;

      // Step 3: Get full details with videos and credits
      const details = await ipcFetch(`https://api.themoviedb.org/3/${mediaType}/${tmdbId}?api_key=${apiKey}&append_to_response=videos,credits`);
      if (!details) return null;

      const videos = (details.videos?.results as any[]) || [];
      const trailer = videos.find((v: any) => v.type === 'Trailer' && v.site === 'YouTube' && v.name?.includes('Official')) ||
                      videos.find((v: any) => v.type === 'Trailer' && v.site === 'YouTube') ||
                      videos.find((v: any) => v.type === 'Teaser' && v.site === 'YouTube') ||
                      videos.find((v: any) => v.site === 'YouTube');

      return {
        tmdb_id: tmdbId,
        media_type: mediaType,
        rating: details.vote_average?.toFixed(1),
        description: details.overview,
        backdrop: details.backdrop_path ? `https://image.tmdb.org/t/p/original${details.backdrop_path}` : null,
        poster: details.poster_path ? `https://image.tmdb.org/t/p/w500${details.poster_path}` : null,
        genres: details.genres?.map((g: any) => g.name) || [],
        release_date: details.release_date || details.first_air_date,
        runtime: details.runtime || (details.episode_run_time ? details.episode_run_time[0] : null),
        cast: (details.credits?.cast || []).slice(0, 8).map((c: any) => ({
          name: c.name,
          character: c.character,
          profile_path: c.profile_path ? `https://image.tmdb.org/t/p/w200${c.profile_path}` : null
        })),
        trailer_key: trailer?.key,
        tagline: details.tagline
      };
    } catch (error) {
      console.error('Failed to fetch TMDB data', error);
      return null;
    }
  }

  // Helpers
  getStreamUrl(streamId: number, extension: string = 'mp4'): string {
    return `${this.baseUrl}movie/${this.username}/${this.password}/${streamId}.${extension}`;
  }

  getLiveStreamUrl(streamId: number): string {
    return `${this.baseUrl}live/${this.username}/${this.password}/${streamId}.m3u8`;
  }

  getSeriesStreamUrl(streamId: number, extension: string = 'mp4'): string {
    return `${this.baseUrl}series/${this.username}/${this.password}/${streamId}.${extension}`;
  }
}
