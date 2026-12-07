import React from 'react'
import { useAppStore } from '../store/useAppStore'
import LivePlayer from './LivePlayer'
import VODPlayer from './VODPlayer'

const PlayerModal: React.FC = () => {
  const { activeStream, setActiveStream } = useAppStore()

  if (!activeStream) return null

  return (
    <div className="fixed inset-0 z-[100] bg-black">
      <div className="relative h-full w-full bg-black">
        {activeStream.type === 'live' ? (
          <LivePlayer
            url={activeStream.url}
            title={activeStream.title}
            onClose={() => setActiveStream(null)}
          />
        ) : (
          <VODPlayer
            url={activeStream.url}
            title={activeStream.title}
            onClose={() => setActiveStream(null)}
          />
        )}
      </div>
    </div>
  )
}

export default PlayerModal
