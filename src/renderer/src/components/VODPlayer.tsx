import React, { useEffect, useRef, useState } from 'react'
import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Maximize2, X } from 'lucide-react'
import Hls from 'hls.js'
import { useAppStore } from '../store/useAppStore'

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

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    let hls: Hls | null = null
    setError(null)

    const handleHlsError = (_event: any, data: any) => {
      const statusCode = data.response?.code || data.response?.status
      console.error('[VODPlayer] HLS Error:', {
        type: data.type,
        details: data.details,
        fatal: data.fatal,
        status: statusCode
      })

      if (data.fatal) {
        switch (data.type) {
          case Hls.ErrorTypes.NETWORK_ERROR:
            if (statusCode === 403) {
              setError('Access Denied (403).')
              hls?.destroy()
            } else {
              console.log('[VODPlayer] Network error, recovering...')
              hls?.startLoad()
            }
            break
          case Hls.ErrorTypes.MEDIA_ERROR:
            console.log('[VODPlayer] Media error, recovering...')
            hls?.recoverMediaError()
            break
          default:
            setError(`Playback failed: ${data.details}`)
            hls?.destroy()
            break
        }
      }
    }

    if (url.includes('.m3u8') || !url.includes('.')) {
      if (Hls.isSupported()) {
        // Robust VOD Configuration
        hls = new Hls({
          enableWorker: false, // Consistent with LivePlayer for Windows stability
          maxBufferLength: 60,
          maxMaxBufferLength: 600,
          manifestLoadingTimeOut: 30000,
          manifestLoadingMaxRetry: 10,
          manifestLoadingRetryDelay: 2000,
          fragLoadingTimeOut: 30000,
          fragLoadingMaxRetry: 20,
          fragLoadingRetryDelay: 1000,
          fragLoadingMaxRetryTimeout: 64000,
          levelLoadingTimeOut: 30000,
          levelLoadingMaxRetry: 10,
          levelLoadingRetryDelay: 2000,
          xhrSetup: (xhr: XMLHttpRequest): void => {
            xhr.withCredentials = false
          }
        })

        hls.on(Hls.Events.ERROR, handleHlsError)
        hls.loadSource(url)
        hls.attachMedia(video)
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (autoPlay) video.play().catch(() => {})
        })
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url
        if (autoPlay) video.play().catch(() => {})
      }
    } else {
      video.src = url
      if (autoPlay) video.play().catch(() => {})
    }

    return () => {
      if (hls) hls.destroy()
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

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden group"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setShowControls(false)}
      style={{ cursor: showControls || isDragging ? 'default' : 'none' }}
    >
      <video
        ref={videoRef}
        className="w-full h-full object-contain"
        playsInline
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleTimeUpdate}
        onClick={togglePlay}
      />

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
              High Definition Stream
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

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md z-50">
          <div className="text-white text-sm font-black uppercase mb-4 tracking-widest">
            Playback Error
          </div>
          <p className="text-zinc-500 text-xs mb-8">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-8 py-3 bg-theme text-white rounded-full text-xs font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  )
}

export default VODPlayer
