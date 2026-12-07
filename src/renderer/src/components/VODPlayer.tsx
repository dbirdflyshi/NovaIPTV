import React, { useEffect, useRef, useState } from 'react'
import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Maximize2, X, Loader2, Wifi, WifiOff, RefreshCw } from 'lucide-react'
import Hls, { LoaderContext, LoaderConfiguration, LoaderCallbacks, HlsConfig, Loader } from 'hls.js'
import mpegts from 'mpegts.js'
import { useAppStore } from '../store/useAppStore'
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

// Playback status types
type PlaybackStatus = 
  | 'connecting'
  | 'trying-mpegts'
  | 'trying-hls'
  | 'trying-direct'
  | 'playing'
  | 'buffering'
  | 'error'

interface VODPlayerProps {
  url: string
  title?: string
  autoPlay?: boolean
  onClose?: () => void
}

const VODPlayer: React.FC<VODPlayerProps> = ({ url, title, autoPlay = true, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const {} = useAppStore()
  const [error, setError] = useState<string | null>(null)
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('connecting')
  const [statusMessage, setStatusMessage] = useState<string>('Loading...')
  const [playbackMethod, setPlaybackMethod] = useState<'mpegts' | 'hls' | 'direct' | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isHoveringTimeline, setIsHoveringTimeline] = useState(false)
  const timelineRef = useRef<HTMLDivElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const wasPlayingBeforeDrag = useRef(false)
  const controlsTimeout = useRef<NodeJS.Timeout | null>(null)
  const hlsRef = useRef<Hls | null>(null)
  const mpegtsPlayerRef = useRef<mpegts.Player | null>(null)
  const hlsFailCount = useRef(0)

  // Get base URL without extension
  const getBaseUrl = () => {
    let baseUrl = url.split('?')[0]
    baseUrl = baseUrl.replace(/\.(mp4|m3u8|ts|mkv|avi)$/i, '')
    return baseUrl
  }

  // VOD extensions to try in order of preference
  const VOD_EXTENSIONS = ['mp4', 'mkv', 'avi']

  const updateSeek = (clientX: number) => {
    if (!timelineRef.current || !videoRef.current || !duration) return
    const rect = timelineRef.current.getBoundingClientRect()
    const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    videoRef.current.currentTime = pos * duration
    setCurrentTime(pos * duration)
  }

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (!isDragging) return
      updateSeek(e.clientX)
    }

    const handleGlobalMouseUp = () => {
      if (isDragging) {
        setIsDragging(false)
        if (wasPlayingBeforeDrag.current && videoRef.current) {
          videoRef.current.play().catch(() => {})
        }
      }
    }

    if (isDragging) {
      window.addEventListener('mousemove', handleGlobalMouseMove)
      window.addEventListener('mouseup', handleGlobalMouseUp)
    }

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove)
      window.removeEventListener('mouseup', handleGlobalMouseUp)
    }
  }, [isDragging, duration])

  const playDirectUrl = async (videoElement: HTMLVideoElement, directUrl: string): Promise<boolean> => {
    setPlaybackStatus('trying-direct')
    setStatusMessage('Loading video...')
    console.log('[VODPlayer] Trying direct URL:', directUrl)

    try {
      let proxyUrl = directUrl
      if (isElectron()) {
        proxyUrl = await window.electron.ipcRenderer.invoke('get-proxy-url', directUrl)
        console.log('[VODPlayer] Using proxy URL:', proxyUrl)
      }

      videoElement.src = proxyUrl

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timeout')), 10000)

        videoElement.onloadeddata = () => {
          clearTimeout(timeout)
          resolve()
        }

        videoElement.onerror = (e) => {
          clearTimeout(timeout)
          console.error('[VODPlayer] Video element error:', e)
          reject(new Error('Video load error'))
        }
      })

      if (autoPlay) {
        await videoElement.play()
      }

      console.log('[VODPlayer] Direct playback working:', directUrl)
      setPlaybackMethod('direct')
      setPlaybackStatus('playing')
      setStatusMessage('Video connected')
      setError(null)
      return true
    } catch (e) {
      console.error('[VODPlayer] Direct playback failed:', directUrl, e)
      videoElement.src = ''
      return false
    }
  }

  // Try the provider URL exactly, then common VOD extensions.
  const tryDirectPlayback = async (videoElement: HTMLVideoElement): Promise<boolean> => {
    if (await playDirectUrl(videoElement, url)) return true

    const baseUrl = getBaseUrl()
    for (const ext of VOD_EXTENSIONS) {
      const directUrl = `${baseUrl}.${ext}`
      if (directUrl === url.split('?')[0]) continue
      setStatusMessage(`Trying ${ext.toUpperCase()}...`)
      if (await playDirectUrl(videoElement, directUrl)) return true
    }

    return false
  }

  // Try mpegts.js for TS streams
  const tryMpegtsPlayback = async (videoElement: HTMLVideoElement): Promise<boolean> => {
    if (!mpegts.isSupported()) {
      console.log('[VODPlayer] mpegts.js not supported')
      return false
    }

    // Only try mpegts for TS streams
    if (!url.includes('.ts') && !url.includes('/live/')) {
      return false
    }

    setPlaybackStatus('trying-mpegts')
    setStatusMessage('Trying TS stream...')
    console.log('[VODPlayer] Trying mpegts.js:', url)

    try {
      const player = mpegts.createPlayer({
        type: 'mpegts',
        isLive: false,
        url: url,
        cors: true
      }, {
        enableWorker: true,
        lazyLoadMaxDuration: 10 * 60,
        seekType: 'range'
      })
      
      mpegtsPlayerRef.current = player
      player.attachMediaElement(videoElement)
      player.load()
      
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timeout')), 15000)
        
        player.on(mpegts.Events.ERROR, (type: string, detail: string) => {
          clearTimeout(timeout)
          reject(new Error(`${type}: ${detail}`))
        })
        
        videoElement.onloadeddata = () => {
          clearTimeout(timeout)
          resolve()
        }
      })
      
      if (autoPlay) {
        await player.play()
      }
      
      console.log('[VODPlayer] mpegts.js playback working!')
      setPlaybackMethod('mpegts')
      setPlaybackStatus('playing')
      setStatusMessage('TS stream connected')
      setError(null)
      return true
    } catch (e) {
      console.error('[VODPlayer] mpegts.js failed:', e)
      if (mpegtsPlayerRef.current) {
        mpegtsPlayerRef.current.destroy()
        mpegtsPlayerRef.current = null
      }
      return false
    }
  }

  // Try HLS.js
  const tryHlsPlayback = (videoElement: HTMLVideoElement): Promise<boolean> => {
    return new Promise((resolve) => {
      if (!Hls.isSupported()) {
        console.log('[VODPlayer] HLS.js not supported')
        resolve(false)
        return
      }

      const baseUrl = getBaseUrl()
      const hlsUrl = `${baseUrl}.m3u8`
      setPlaybackStatus('trying-hls')
      setStatusMessage('Trying HLS stream...')
      console.log('[VODPlayer] Trying HLS.js:', hlsUrl)

      const hls = new Hls({
        enableWorker: false,
        maxBufferLength: 60,
        maxMaxBufferLength: 600,
        manifestLoadingTimeOut: 15000,
        manifestLoadingMaxRetry: 3,
        manifestLoadingRetryDelay: 1000,
        fragLoadingTimeOut: 15000,
        fragLoadingMaxRetry: 5,
        fragLoadingRetryDelay: 1000,
        levelLoadingTimeOut: 15000,
        levelLoadingMaxRetry: 3,
        levelLoadingRetryDelay: 1000,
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
      }, 25000)

      hls.on(Hls.Events.ERROR, (_event, data) => {
        const statusCode = data.response?.code || (data.response as any)?.status
        console.error('[VODPlayer] HLS Error:', data.type, data.details, statusCode)
        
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
        if (autoPlay) {
          videoElement.play().then(() => {
            if (!resolved) {
              resolved = true
              clearTimeout(timeout)
              setPlaybackMethod('hls')
              setPlaybackStatus('playing')
              setStatusMessage('HLS stream connected')
              setError(null)
              resolve(true)
            }
          }).catch(() => {
            if (!resolved) {
              resolved = true
              clearTimeout(timeout)
              setPlaybackMethod('hls')
              setPlaybackStatus('playing')
              setStatusMessage('HLS stream ready')
              setError(null)
              resolve(true)
            }
          })
        } else {
          if (!resolved) {
            resolved = true
            clearTimeout(timeout)
            setPlaybackMethod('hls')
            setPlaybackStatus('playing')
            setStatusMessage('HLS stream ready')
            setError(null)
            resolve(true)
          }
        }
      })

      hls.loadSource(hlsUrl)
      hls.attachMedia(videoElement)
    })
  }

  // Main playback initialization
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    let cancelled = false
    hlsFailCount.current = 0
    setPlaybackStatus('connecting')
    setStatusMessage('Loading video...')
    setError(null)
    setPlaybackMethod(null)

    const initPlayback = async () => {
      // 1. Try direct playback first (mp4, mkv, avi)
      if (!cancelled && await tryDirectPlayback(video)) {
        return
      }

      // 2. Try HLS.js (for providers that transcode to HLS)
      if (!cancelled && await tryHlsPlayback(video)) {
        return
      }

      // 3. Try mpegts.js only if URL explicitly contains .ts
      if (!cancelled && url.includes('.ts') && await tryMpegtsPlayback(video)) {
        return
      }

      // All methods failed
      if (!cancelled) {
        setPlaybackStatus('error')
        setStatusMessage('Unable to play video')
        setError('Video unavailable. Try a different movie or check your subscription.')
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
    }
  }, [url, autoPlay])

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = Math.floor(seconds % 60)
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  const handleTimeUpdate = () => {
    if (videoRef.current && !isDragging) {
      setCurrentTime(videoRef.current.currentTime)
      setDuration(videoRef.current.duration)
    }
  }

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!videoRef.current || !duration) return
    e.preventDefault()

    wasPlayingBeforeDrag.current = !videoRef.current.paused
    if (wasPlayingBeforeDrag.current) {
      videoRef.current.pause()
    }

    setIsDragging(true)
    updateSeek(e.clientX)
  }

  const togglePlay = () => {
    if (!videoRef.current) return
    if (videoRef.current.paused) videoRef.current.play()
    else videoRef.current.pause()
  }

  const toggleMute = () => {
    if (!videoRef.current) return
    videoRef.current.muted = !videoRef.current.muted
    setIsMuted(videoRef.current.muted)
  }

  const handleMouseMove = () => {
    setShowControls(true)
    if (controlsTimeout.current) clearTimeout(controlsTimeout.current)
    controlsTimeout.current = setTimeout(() => setShowControls(false), 3000)
  }

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen()
    } else {
      document.exitFullscreen()
    }
  }

  const skip = (seconds: number) => {
    if (videoRef.current) videoRef.current.currentTime += seconds
  }

  const retryPlayback = () => {
    setError(null)
    setPlaybackStatus('connecting')
    setStatusMessage('Retrying...')
    const video = videoRef.current
    if (video) video.src = ''
    setTimeout(() => {
      if (hlsRef.current) hlsRef.current.destroy()
      if (mpegtsPlayerRef.current) mpegtsPlayerRef.current.destroy()
      hlsRef.current = null
      mpegtsPlayerRef.current = null
      hlsFailCount.current = 0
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
        case 'trying-direct':
        case 'buffering':
          return <Loader2 className="w-4 h-4 animate-spin" />
        case 'error':
          return <WifiOff className="w-4 h-4" />
        case 'playing':
          return <Wifi className="w-4 h-4" />
        default:
          return <Loader2 className="w-4 h-4 animate-spin" />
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
      <div className={`absolute top-4 left-4 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full border backdrop-blur-xl text-[10px] font-medium ${getStatusColor()}`}>
        {getStatusIcon()}
        <span>{statusMessage}</span>
        {playbackMethod && playbackStatus === 'playing' && (
          <span className="text-white/40">({playbackMethod})</span>
        )}
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="player-fill relative flex h-full w-full items-center justify-center overflow-hidden bg-black group"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setShowControls(false)}
      style={{ cursor: showControls || isDragging ? 'default' : 'none' }}
    >
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full bg-black object-contain"
        playsInline
        onPlay={() => { setIsPlaying(true); setPlaybackStatus('playing') }}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleTimeUpdate}
        onWaiting={() => { setPlaybackStatus('buffering'); setStatusMessage('Buffering...') }}
        onPlaying={() => { setPlaybackStatus('playing'); setStatusMessage('Playing') }}
        onClick={togglePlay}
      />

      {/* Status Indicator */}
      <StatusIndicator />

      {/* UI Overlay */}
      <div
        className={`absolute inset-0 z-20 bg-gradient-to-t from-black/80 via-transparent to-black/60 transition-opacity duration-500 flex flex-col ${showControls || !isPlaying || isDragging ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      >
        {/* Top Bar */}
        <div className="p-8 flex items-center justify-between">
          <div>
            <h3 className="text-2xl font-black text-white uppercase tracking-tighter italic drop-shadow-2xl">
              {title || 'VOD Playback'}
            </h3>
            <div className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mt-1">
              {playbackMethod === 'direct' && 'Direct Stream'}
              {playbackMethod === 'hls' && 'HLS Stream'}
              {playbackMethod === 'mpegts' && 'TS Stream'}
              {!playbackMethod && 'Loading...'}
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="p-3 rounded-full bg-white/5 hover:bg-white/10 text-white transition-all backdrop-blur-xl border border-white/10"
            >
              <X size={24} />
            </button>
          )}
        </div>

        {/* Bottom Bar */}
        <div className="mt-auto p-12 pt-0 flex flex-col space-y-4">
          {/* Timeline */}
          <div
            ref={timelineRef}
            className="relative group/timeline h-6 flex items-center cursor-pointer select-none"
            onMouseDown={handleMouseDown}
            onMouseEnter={() => setIsHoveringTimeline(true)}
            onMouseLeave={() => setIsHoveringTimeline(false)}
          >
            <div className="absolute inset-0 flex items-center">
              <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-theme transition-[width] duration-75"
                  style={{ width: `${(currentTime / duration) * 100}%` }}
                />
              </div>
            </div>
            <div
              className={`absolute h-4 w-4 bg-white rounded-full shadow-lg transition-all duration-75 transform -translate-x-1/2 ${isHoveringTimeline || isDragging ? 'scale-100' : 'scale-0'}`}
              style={{ left: `${(currentTime / duration) * 100}%` }}
            />
          </div>

          <div className="grid grid-cols-3 items-center">
            {/* Left: Volume & Time */}
            <div className="flex items-center space-x-6">
              <button
                onClick={toggleMute}
                className="text-white/70 hover:text-white transition-colors"
              >
                {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
              </button>
              <div className="text-[11px] font-black text-white/90 tracking-[0.2em] uppercase tabular-nums">
                {formatTime(currentTime)} <span className="text-zinc-600 mx-2">/</span>{' '}
                {formatTime(duration)}
              </div>
            </div>

            {/* Center: Playback Controls */}
            <div className="flex items-center justify-center space-x-8">
              <button
                onClick={() => skip(-10)}
                className="text-white/50 hover:text-white transition-all transform hover:scale-110 active:scale-95"
              >
                <SkipBack size={24} />
              </button>
              <button
                onClick={togglePlay}
                className="w-14 h-14 flex items-center justify-center rounded-full bg-theme text-white shadow-[0_0_30px_rgba(var(--theme-primary-rgb),0.3)] hover:scale-110 active:scale-95 transition-all"
              >
                {isPlaying ? (
                  <Pause size={28} fill="currentColor" />
                ) : (
                  <Play size={28} fill="currentColor" className="ml-1" />
                )}
              </button>
              <button
                onClick={() => skip(10)}
                className="text-white/50 hover:text-white transition-all transform hover:scale-110 active:scale-95"
              >
                <SkipForward size={24} />
              </button>
            </div>

            {/* Right: Fullscreen */}
            <div className="flex justify-end">
              <button
                onClick={toggleFullscreen}
                className="text-white/70 hover:text-white transition-colors transform hover:scale-110 active:scale-95"
              >
                <Maximize2 size={20} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Error Overlay */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 backdrop-blur-md z-50">
          <WifiOff className="w-12 h-12 text-red-400 mb-4" />
          <div className="text-white text-sm font-black uppercase mb-2 tracking-widest">
            Playback Error
          </div>
          <p className="text-zinc-400 text-xs mb-6 text-center max-w-md px-4">{error}</p>
          <div className="flex gap-3">
            <button
              onClick={retryPlayback}
              className="px-6 py-3 bg-theme text-white rounded-full text-xs font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95 flex items-center gap-2"
            >
              <RefreshCw size={14} />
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

    </div>
  )
}

export default VODPlayer
