import React, { useEffect, useRef, useState } from 'react'
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Star,
  Volume2,
  VolumeX,
  Maximize2,
  X,
  Loader2,
  Wifi,
  WifiOff,
  RefreshCw
} from 'lucide-react'
import Hls, { LoaderContext, LoaderConfiguration, LoaderCallbacks, HlsConfig, Loader } from 'hls.js'
import mpegts from 'mpegts.js'
import { isElectron } from '../utils/platform'

// Custom loader that proxies requests through main process to bypass CORS/header issues
class IPCLoader implements Loader<LoaderContext> {
  public context!: LoaderContext
  public config!: LoaderConfiguration
  public callbacks!: LoaderCallbacks<LoaderContext>
  public stats: any

  constructor(_config: HlsConfig) {
    this.stats = {
      loading: { start: 0, first: 0, end: 0 },
      parsing: { start: 0, end: 0 },
      buffering: { start: 0, first: 0, end: 0 },
      aborted: false,
      loaded: 0,
      total: 0,
      retry: 0,
      bwEstimate: 0,
      chunkCount: 0
    }
  }

  destroy(): void {}

  abort(): void {
    this.stats.aborted = true
    if (this.callbacks.onAbort) {
      this.callbacks.onAbort(this.stats, this.context, null)
    }
  }

  load(context: LoaderContext, _config: LoaderConfiguration, callbacks: LoaderCallbacks<LoaderContext>): void {
    this.context = context
    this.callbacks = callbacks
    this.stats.loading.start = performance.now()

    if (isElectron()) {
      window.electron.ipcRenderer
        .invoke('iptv-request', {
          method: 'GET',
          url: context.url,
          responseType: context.responseType === 'arraybuffer' ? 'arraybuffer' : 'text'
        })
        .then((response: any) => {
          this.stats.loading.first = this.stats.loading.end = performance.now()
          this.stats.loaded = response.data?.byteLength || response.data?.length || 0
          this.stats.total = this.stats.loaded

          const loaderResponse = {
            url: context.url,
            data: response.data
          }

          callbacks.onSuccess(loaderResponse, this.stats, context, null)
        })
        .catch((error: Error) => {
          console.error('[IPCLoader] Request failed:', context.url, error)
          callbacks.onError({ code: 403, text: error.message }, context, null, this.stats)
        })
    } else {
      const xhr = new XMLHttpRequest()
      xhr.open('GET', context.url, true)
      xhr.responseType = context.responseType as XMLHttpRequestResponseType
      xhr.onload = () => {
        this.stats.loading.first = this.stats.loading.end = performance.now()
        this.stats.loaded = xhr.response?.byteLength || xhr.response?.length || 0
        this.stats.total = this.stats.loaded

        if (xhr.status >= 200 && xhr.status < 300) {
          callbacks.onSuccess({ url: context.url, data: xhr.response }, this.stats, context, xhr)
        } else {
          callbacks.onError({ code: xhr.status, text: xhr.statusText }, context, xhr, this.stats)
        }
      }
      xhr.onerror = () => {
        callbacks.onError({ code: 0, text: 'Network error' }, context, xhr, this.stats)
      }
      xhr.send()
    }
  }
}
import { useAppStore } from '../store/useAppStore'
import GuideSidebar from './GuideSidebar'
import EPGChart from './EPGChart'

// Playback status types
type PlaybackStatus = 
  | 'connecting'
  | 'trying-mpegts'
  | 'trying-hls'
  | 'trying-external'
  | 'playing'
  | 'buffering'
  | 'error'
  | 'recovering'

interface LivePlayerProps {
  url: string
  title?: string
  autoPlay?: boolean
  onClose?: () => void
}

const LivePlayer: React.FC<LivePlayerProps> = ({ url, title, autoPlay = true, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const {
    activeStream,
    setActiveStream,
    allLiveStreams,
    toggleFavorite,
    favorites,
    client,
    isGuideOpen,
    toggleGuide,
    isEPGOpen,
    toggleEPG,
    setPipStream
  } = useAppStore()
  const [error, setError] = useState<string | null>(null)
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('connecting')
  const [statusMessage, setStatusMessage] = useState<string>('Connecting to stream...')
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [usingExternalPlayer, setUsingExternalPlayer] = useState(false)
  const [playbackMethod, setPlaybackMethod] = useState<'mpegts' | 'hls' | 'external' | null>(null)
  const controlsTimeout = useRef<NodeJS.Timeout | null>(null)
  const hlsRef = useRef<Hls | null>(null)
  const mpegtsPlayerRef = useRef<mpegts.Player | null>(null)
  const hlsFailCount = useRef(0)

  const currentStreamId = activeStream?.streamId
  const isFavorited = currentStreamId ? favorites.live.includes(currentStreamId) : false

  // Get direct .ts URL from the stream URL
  const getDirectTsUrl = () => {
    let streamUrl = url
    if (url.includes('.m3u8')) {
      streamUrl = url.replace('.m3u8', '.ts').replace('?output=hls', '')
    } else if (!url.includes('.ts') && !url.includes('.mp4')) {
      streamUrl = url.replace(/\?.*$/, '') + '.ts'
    }
    return streamUrl
  }

  // Get HLS URL
  const getHlsUrl = () => {
    let hlsUrl = url.replace(/\.ts$/, '.m3u8')
    if (hlsUrl.includes('/live/') && !hlsUrl.includes('output=')) {
      hlsUrl = hlsUrl + (hlsUrl.includes('?') ? '&' : '?') + 'output=hls'
    }
    return hlsUrl
  }

  // Try mpegts.js for direct TS stream (prioritized)
  const tryMpegtsStream = async (videoElement: HTMLVideoElement): Promise<boolean> => {
    if (!mpegts.isSupported()) {
      console.log('[LivePlayer] mpegts.js not supported')
      return false
    }
    
    const directUrl = getDirectTsUrl()
    setPlaybackStatus('trying-mpegts')
    setStatusMessage('Trying direct stream...')
    console.log('[LivePlayer] Trying mpegts.js with:', directUrl)
    
    try {
      const player = mpegts.createPlayer({
        type: 'mpegts',
        isLive: true,
        url: directUrl,
        cors: true
      }, {
        enableWorker: true,
        lazyLoadMaxDuration: 3 * 60,
        seekType: 'range'
      })
      
      mpegtsPlayerRef.current = player
      player.attachMediaElement(videoElement)
      player.load()
      
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timeout')), 10000)
        
        player.on(mpegts.Events.ERROR, (type: string, detail: string) => {
          clearTimeout(timeout)
          console.error('[LivePlayer] mpegts error:', type, detail)
          reject(new Error(`${type}: ${detail}`))
        })
        
        videoElement.onloadeddata = () => {
          clearTimeout(timeout)
          resolve()
        }
      })
      
      await player.play()
      console.log('[LivePlayer] mpegts.js stream playing!')
      setPlaybackMethod('mpegts')
      setPlaybackStatus('playing')
      setStatusMessage('Direct stream connected')
      setError(null)
      setIsPlaying(true)
      return true
    } catch (e) {
      console.error('[LivePlayer] mpegts.js failed:', e)
      if (mpegtsPlayerRef.current) {
        mpegtsPlayerRef.current.destroy()
        mpegtsPlayerRef.current = null
      }
      return false
    }
  }

  // Try HLS.js as fallback
  const tryHlsStream = (videoElement: HTMLVideoElement): Promise<boolean> => {
    return new Promise((resolve) => {
      if (!Hls.isSupported()) {
        console.log('[LivePlayer] HLS.js not supported')
        resolve(false)
        return
      }

      const hlsUrl = getHlsUrl()
      setPlaybackStatus('trying-hls')
      setStatusMessage('Trying HLS stream...')
      console.log('[LivePlayer] Trying HLS.js with:', hlsUrl)

      const hls = new Hls({
        enableWorker: false,
        lowLatencyMode: false,
        backBufferLength: 90,
        maxBufferLength: 30,
        maxMaxBufferLength: 120,
        manifestLoadingTimeOut: 15000,
        manifestLoadingMaxRetry: 3,
        manifestLoadingRetryDelay: 1000,
        fragLoadingTimeOut: 15000,
        fragLoadingMaxRetry: 3,
        fragLoadingRetryDelay: 1000,
        levelLoadingTimeOut: 15000,
        levelLoadingMaxRetry: 3,
        levelLoadingRetryDelay: 1000,
        maxFragLookUpTolerance: 0.25,
        startFragPrefetch: false,
        loader: isElectron() ? IPCLoader : undefined,
        xhrSetup: (xhr: XMLHttpRequest): void => {
          xhr.withCredentials = false
        }
      })

      hlsRef.current = hls
      let resolved = false
      const timeout = setTimeout(() => {
        if (!resolved) {
          resolved = true
          hls.destroy()
          hlsRef.current = null
          resolve(false)
        }
      }, 20000)

      hls.on(Hls.Events.ERROR, (_event, data) => {
        const statusCode = data.response?.code || (data.response as any)?.status
        console.error('[LivePlayer] HLS Error:', data.type, data.details, statusCode)
        
        if (statusCode === 403) {
          hlsFailCount.current++
        }
        
        if (data.fatal || hlsFailCount.current >= 3) {
          if (!resolved) {
            resolved = true
            clearTimeout(timeout)
            hls.destroy()
            hlsRef.current = null
            resolve(false)
          }
        }
      })

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        videoElement.play().then(() => {
          if (!resolved) {
            resolved = true
            clearTimeout(timeout)
            setPlaybackMethod('hls')
            setPlaybackStatus('playing')
            setStatusMessage('HLS stream connected')
            setError(null)
            setIsPlaying(true)
            resolve(true)
          }
        }).catch(() => {
          if (!resolved) {
            resolved = true
            clearTimeout(timeout)
            resolve(false)
          }
        })
      })

      hls.loadSource(hlsUrl)
      hls.attachMedia(videoElement)
    })
  }

  // Try external player as last resort
  const tryExternalPlayer = async (): Promise<boolean> => {
    if (!isElectron()) return false
    
    const streamUrl = getDirectTsUrl()
    setPlaybackStatus('trying-external')
    setStatusMessage('Opening external player...')
    console.log('[LivePlayer] Trying external player:', streamUrl)
    
    try {
      const result = await window.electron.ipcRenderer.invoke('play-external', { url: streamUrl, title })
      if (result.success) {
        console.log('[LivePlayer] External player started:', result.player)
        setPlaybackMethod('external')
        setUsingExternalPlayer(true)
        setPlaybackStatus('playing')
        setStatusMessage(`Playing in ${result.player}`)
        setError(null)
        setIsPlaying(true)
        return true
      }
    } catch (e) {
      console.error('[LivePlayer] External player failed:', e)
    }
    return false
  }

  // Main playback initialization
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    let cancelled = false
    hlsFailCount.current = 0
    setPlaybackStatus('connecting')
    setStatusMessage('Connecting to stream...')
    setError(null)
    setPlaybackMethod(null)

    const initPlayback = async () => {
      // 1. Try mpegts.js first (direct .ts stream - most reliable for IPTV)
      if (!cancelled && await tryMpegtsStream(video)) {
        return
      }

      // 2. Fall back to HLS.js
      if (!cancelled && await tryHlsStream(video)) {
        return
      }

      // 3. Try external player as last resort
      if (!cancelled && await tryExternalPlayer()) {
        return
      }

      // All methods failed
      if (!cancelled) {
        setPlaybackStatus('error')
        setStatusMessage('Unable to play stream')
        setError('Stream unavailable. The provider may be blocking playback.')
      }
    }

    initPlayback()

    return () => {
      cancelled = true
      if (hlsRef.current) {
        hlsRef.current.destroy()
        hlsRef.current = null
      }
      if (mpegtsPlayerRef.current) {
        mpegtsPlayerRef.current.destroy()
        mpegtsPlayerRef.current = null
      }
      if (isElectron() && usingExternalPlayer) {
        window.electron.ipcRenderer.invoke('stop-external')
      }
    }
  }, [url, autoPlay])

  // Channel navigation
  const currentIndex = allLiveStreams.findIndex((s) => s.stream_id === currentStreamId)
  const hasPrev = currentIndex > 0
  const hasNext = currentIndex < allLiveStreams.length - 1

  const goToChannel = (direction: 'prev' | 'next') => {
    const newIndex = direction === 'prev' ? currentIndex - 1 : currentIndex + 1
    if (newIndex >= 0 && newIndex < allLiveStreams.length) {
      const stream = allLiveStreams[newIndex]
      const direct = (stream as any).direct_source
      const streamUrl =
        (typeof direct === 'string' && direct.startsWith('http') && direct) ||
        client?.getLiveStreamUrl(stream.stream_id) ||
        ''
      setActiveStream({ url: streamUrl, title: stream.name, type: 'live', streamId: stream.stream_id })
    }
  }

  const handleMouseMove = () => {
    setShowControls(true)
    if (controlsTimeout.current) clearTimeout(controlsTimeout.current)
    controlsTimeout.current = setTimeout(() => setShowControls(false), 3000)
  }

  const togglePlay = () => {
    if (!videoRef.current || usingExternalPlayer) return
    if (videoRef.current.paused) videoRef.current.play()
    else videoRef.current.pause()
  }

  const toggleMute = () => {
    if (!videoRef.current) return
    videoRef.current.muted = !videoRef.current.muted
    setIsMuted(videoRef.current.muted)
  }

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen()
    } else {
      document.exitFullscreen()
    }
  }

  const handlePiP = () => {
    if (activeStream) {
      setPipStream(activeStream)
      onClose?.()
    }
  }

  const handleToggleFavorite = () => {
    if (currentStreamId) toggleFavorite('live', currentStreamId)
  }

  const retryPlayback = () => {
    // Force re-render with same URL
    setError(null)
    setPlaybackStatus('connecting')
    setStatusMessage('Retrying...')
    // Trigger useEffect by forcing a state change
    const video = videoRef.current
    if (video) {
      video.src = ''
    }
    // Small delay then reinit
    setTimeout(() => {
      if (hlsRef.current) hlsRef.current.destroy()
      if (mpegtsPlayerRef.current) mpegtsPlayerRef.current.destroy()
      hlsRef.current = null
      mpegtsPlayerRef.current = null
      hlsFailCount.current = 0
      // Trigger effect
      setPlaybackMethod(null)
    }, 100)
  }

  // Status indicator component
  const StatusIndicator = () => {
    if (playbackStatus === 'playing' && isPlaying) return null
    
    const getStatusIcon = () => {
      switch (playbackStatus) {
        case 'connecting':
        case 'trying-mpegts':
        case 'trying-hls':
        case 'trying-external':
        case 'buffering':
        case 'recovering':
          return <Loader2 className="w-5 h-5 animate-spin" />
        case 'error':
          return <WifiOff className="w-5 h-5" />
        case 'playing':
          return <Wifi className="w-5 h-5" />
        default:
          return <Loader2 className="w-5 h-5 animate-spin" />
      }
    }

    const getStatusColor = () => {
      switch (playbackStatus) {
        case 'error':
          return 'bg-red-500/20 border-red-500/50 text-red-400'
        case 'playing':
          return 'bg-green-500/20 border-green-500/50 text-green-400'
        default:
          return 'bg-white/10 border-white/20 text-white/80'
      }
    }

    return (
      <div className={`absolute top-4 left-4 z-30 flex items-center gap-2 px-3 py-2 rounded-full border backdrop-blur-xl text-xs font-medium ${getStatusColor()}`}>
        {getStatusIcon()}
        <span>{statusMessage}</span>
        {playbackMethod && playbackStatus === 'playing' && (
          <span className="text-white/40 ml-1">({playbackMethod})</span>
        )}
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="player-fill relative h-full w-full overflow-hidden bg-black"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setShowControls(false)}
    >
      {/* Guide Sidebar */}
      {isGuideOpen && <GuideSidebar isOpen={isGuideOpen} onClose={toggleGuide} />}
      
      {/* EPG Chart */}
      {isEPGOpen && <EPGChart />}

      <div className="relative h-full w-full bg-black">
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full bg-black object-contain"
          autoPlay={autoPlay}
          playsInline
          muted={isMuted}
          onPlay={() => { setIsPlaying(true); setPlaybackStatus('playing') }}
          onPause={() => setIsPlaying(false)}
          onWaiting={() => { setPlaybackStatus('buffering'); setStatusMessage('Buffering...') }}
          onPlaying={() => { setPlaybackStatus('playing'); setStatusMessage('Connected') }}
          onClick={togglePlay}
          style={{ cursor: showControls ? 'default' : 'none' }}
        />

        {/* Status Indicator */}
        <StatusIndicator />

        {/* UI Overlay */}
        <div
          className={`absolute inset-0 z-20 bg-gradient-to-t from-black/80 via-transparent to-black/60 transition-opacity duration-500 flex flex-col ${showControls || !isPlaying ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        >
          {/* Top Bar */}
          <div className="p-8 flex items-center justify-between">
            <div>
              <h3 className="text-2xl font-black text-white uppercase tracking-tighter italic drop-shadow-2xl">
                {title || 'Live TV'}
              </h3>
              <div className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1 flex items-center gap-2">
                {playbackMethod === 'mpegts' && 'Direct Stream'}
                {playbackMethod === 'hls' && 'HLS Stream'}
                {playbackMethod === 'external' && 'External Player'}
                {!playbackMethod && 'Connecting...'}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleToggleFavorite}
                className={`p-3 rounded-full transition-all backdrop-blur-xl border ${
                  isFavorited
                    ? 'bg-theme/20 border-theme/50 text-theme'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
                }`}
              >
                <Star size={20} fill={isFavorited ? 'currentColor' : 'none'} />
              </button>
              {onClose && (
                <button
                  onClick={onClose}
                  className="p-3 rounded-full bg-white/5 hover:bg-white/10 text-white transition-all backdrop-blur-xl border border-white/10"
                >
                  <X size={24} />
                </button>
              )}
            </div>
          </div>

          {/* Center Play Button (when paused) */}
          {!isPlaying && !error && playbackStatus === 'playing' && (
            <div className="flex-1 flex items-center justify-center">
              <button
                onClick={togglePlay}
                className="w-24 h-24 flex items-center justify-center rounded-full bg-white/10 backdrop-blur-xl text-white hover:scale-110 active:scale-95 transition-all border border-white/20"
              >
                <Play size={48} fill="currentColor" className="ml-2" />
              </button>
            </div>
          )}

          {/* Bottom Bar */}
          <div className="mt-auto p-8 flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <button
                onClick={toggleMute}
                className="text-white/70 hover:text-white transition-colors"
              >
                {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
              </button>
              <button
                onClick={toggleGuide}
                className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider transition-all ${
                  isGuideOpen
                    ? 'bg-theme text-white'
                    : 'bg-white/5 text-white/70 hover:bg-white/10 hover:text-white border border-white/10'
                }`}
              >
                Guide
              </button>
              <button
                onClick={toggleEPG}
                className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider transition-all ${
                  isEPGOpen
                    ? 'bg-theme text-white'
                    : 'bg-white/5 text-white/70 hover:bg-white/10 hover:text-white border border-white/10'
                }`}
              >
                EPG
              </button>
            </div>

            <div className="flex items-center space-x-6">
              <button
                onClick={() => goToChannel('prev')}
                disabled={!hasPrev}
                className={`text-white/50 hover:text-white transition-all transform hover:scale-110 active:scale-95 ${!hasPrev && 'opacity-30 cursor-not-allowed'}`}
              >
                <SkipBack size={28} />
              </button>
              <button
                onClick={togglePlay}
                disabled={usingExternalPlayer}
                className="w-16 h-16 flex items-center justify-center rounded-full bg-theme text-white shadow-[0_0_30px_rgba(var(--theme-primary-rgb),0.3)] hover:scale-110 active:scale-95 transition-all disabled:opacity-50"
              >
                {isPlaying ? (
                  <Pause size={32} fill="currentColor" />
                ) : (
                  <Play size={32} fill="currentColor" className="ml-1" />
                )}
              </button>
              <button
                onClick={() => goToChannel('next')}
                disabled={!hasNext}
                className={`text-white/50 hover:text-white transition-all transform hover:scale-110 active:scale-95 ${!hasNext && 'opacity-30 cursor-not-allowed'}`}
              >
                <SkipForward size={28} />
              </button>
            </div>

            <div className="flex items-center space-x-4">
              <button
                onClick={handlePiP}
                className="px-4 py-2 rounded-full bg-white/5 text-white/70 hover:bg-white/10 hover:text-white text-xs font-black uppercase tracking-wider transition-all border border-white/10"
              >
                PiP
              </button>
              <button
                onClick={toggleFullscreen}
                className="text-white/70 hover:text-white transition-colors transform hover:scale-110 active:scale-95"
              >
                <Maximize2 size={24} />
              </button>
            </div>
          </div>
        </div>

        {/* Error Overlay */}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 backdrop-blur-md z-50">
            <WifiOff className="w-16 h-16 text-red-400 mb-4" />
            <div className="text-white text-lg font-black uppercase mb-2 tracking-widest">
              Playback Error
            </div>
            <p className="text-zinc-400 text-sm mb-6 text-center max-w-md px-4">{error}</p>
            <div className="flex gap-3">
              <button
                onClick={retryPlayback}
                className="px-6 py-3 bg-theme text-white rounded-full text-xs font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95 flex items-center gap-2"
              >
                <RefreshCw size={16} />
                Retry
              </button>
              {onClose && (
                <button
                  onClick={onClose}
                  className="px-6 py-3 bg-white/10 text-white rounded-full text-xs font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        )}

        {/* External Player Notice */}
        {usingExternalPlayer && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md z-40">
            <div className="text-6xl mb-4">🎬</div>
            <div className="text-white text-lg font-black uppercase mb-2 tracking-widest">
              Playing in External Player
            </div>
            <p className="text-zinc-400 text-sm mb-6">
              The stream is playing in {playbackMethod === 'external' ? 'mpv' : 'external player'}
            </p>
            {onClose && (
              <button
                onClick={onClose}
                className="px-6 py-3 bg-white/10 text-white rounded-full text-xs font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95"
              >
                Close
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default LivePlayer
