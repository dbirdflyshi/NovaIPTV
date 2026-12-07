export interface Category {
  category_id: string
  category_name: string
  parent_id: number
}

export interface LiveStream {
  num: number
  name: string
  stream_type: string
  stream_id: number
  stream_icon: string
  epg_channel_id: string
  added: string
  category_id: string
  category_ids?: string[]
  custom_sid: string
  tv_archive: number
  direct_source: string
  tv_archive_duration: number
}

export interface Movie {
  num: number
  name: string
  stream_type: string
  stream_id: number
  stream_icon: string
  rating: string
  rating_5based: number
  added: string
  category_id: string
  category_ids?: string[]
  container_extension: string
  custom_sid: string
  direct_source: string
}

export interface Series {
  num: number
  name: string
  series_id: number
  cover: string
  plot: string
  cast: string
  director: string
  genre: string
  releaseDate: string
  last_modified: string
  rating: string
  rating_5based: number
  backdrop_path: string[]
  youtube_trailer: string
  episode_run_time: string
  category_id: string
  category_ids?: string[]
}

export interface SessionData {
  connectionName: string
  type: 'xtream' | 'm3u'
  url: string // Base URL for xtream, M3U URL for m3u
  username?: string
  password?: string
  userInfo?: {
    status: string
    exp_date: string
    is_trial: string
    active_cons: string
    max_connections: string
    created_at: string
    auth: number
  }
  serverInfo?: {
    url: string
    port: string
    https_port: string
    server_protocol: string
    rtmp_port: string
    timezone: string
    timestamp_now: number
    time_now: string
  }
}
