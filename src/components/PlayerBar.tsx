import {
  CheckCircle2,
  ChevronUp,
  ExternalLink,
  FileText,
  ListMusic,
  MonitorPlay,
  MonitorSpeaker,
  Moon,
  Pause,
  Play,
  PlusCircle,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { usePlaybackClock } from '../lib/playbackClock';
import type { TrackItem, ViewRoute } from '../types/music';
import { Artwork } from './Artwork';

interface PlayerBarProps {
  track: TrackItem | null;
  isPlaying: boolean;
  isBuffering: boolean;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  isLiked: boolean;
  showVideo: boolean;
  queueOpen: boolean;
  activePanelTab: 'queue' | 'lyrics';
  playbackError: string | null;
  sleepRemainingSec: number | null;
  sleepEndOfTrack: boolean;
  onSetSleepTimer: (minutes: number) => void;
  onToggleSleepEndOfTrack: () => void;
  onCancelSleepTimer: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (track: TrackItem) => void;
  onToggleVideo: () => void;
  onOpenPanelTab: (tab: 'queue' | 'lyrics') => void;
  onOpenNowPlaying: () => void;
  onNavigate: (route: ViewRoute) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const PlayerBar = memo(function PlayerBar({
  track,
  isPlaying,
  isBuffering,
  volume,
  muted,
  shuffle,
  repeat,
  isLiked,
  showVideo,
  queueOpen,
  activePanelTab,
  playbackError,
  sleepRemainingSec,
  sleepEndOfTrack,
  onSetSleepTimer,
  onToggleSleepEndOfTrack,
  onCancelSleepTimer,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onToggleVideo,
  onOpenPanelTab,
  onOpenNowPlaying,
  onNavigate,
}: PlayerBarProps) {
  const { currentTime, duration } = usePlaybackClock();
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('');
  const sleepMenuRef = useRef<HTMLDivElement>(null);
  const deviceMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sleepMenuOpen && !deviceMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (sleepMenuRef.current && !sleepMenuRef.current.contains(target)) {
        setSleepMenuOpen(false);
      }
      if (deviceMenuRef.current && !deviceMenuRef.current.contains(target)) {
        setDeviceMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSleepMenuOpen(false);
        setDeviceMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [sleepMenuOpen, deviceMenuOpen]);

  const sleepActive = sleepRemainingSec !== null || sleepEndOfTrack;

  const effectiveDuration = duration > 0 ? duration : track?.durationSeconds || 0;
  const progressPct = effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;
  const formattedTotal = effectiveDuration > 0 ? formatTime(effectiveDuration) : track?.duration || '0:00';
  const seekValueText = `${formatTime(currentTime)} of ${formattedTotal}`;

  const externalTrackUrl = track
    ? track.externalUrl ||
      (track.audioUrl ? track.audioUrl : `https://music.youtube.com/watch?v=${encodeURIComponent(track.id)}`)
    : null;
  const externalLabel = track?.audioUrl ? 'Open Audio Source' : 'Open in YouTube Music';

  return (
    <footer
      aria-label="Music player controls"
      className="mx-2 mb-1 rounded-xl bg-[#421A20] border border-white/[0.1] px-2.5 py-2 shadow-xl md:mx-0 md:mb-0 md:rounded-none md:bg-[#111116] md:border-x-0 md:border-b-0 md:border-t md:border-white/[0.09] md:shadow-none md:h-[84px] md:px-6 md:py-0 flex flex-col md:flex-row md:items-center md:justify-between gap-2 md:gap-4 shrink-0 z-40 relative"
    >
      {/* Inline playback error banner */}
      {playbackError && (
        <div
          role="status"
          aria-live="polite"
          className="absolute -top-10 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-t-lg bg-[#1F171A] border border-[#FF2D55]/40 text-xs text-zinc-200 flex items-center gap-3 shadow-lg whitespace-nowrap"
        >
          <span>{playbackError}</span>
          {externalTrackUrl && (
            <a
              href={externalTrackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-white font-semibold hover:underline inline-flex items-center gap-1"
            >
              <span>{externalLabel}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={onNext}
            className="text-[#1ED760] font-semibold hover:underline cursor-pointer"
          >
            Skip Track
          </button>
        </div>
      )}

      {/* Connect to Device Dialog Popover (Accessible on Mobile & Desktop) */}
      {deviceMenuOpen && (
        <div
          ref={deviceMenuRef}
          role="dialog"
          aria-label="Connect to a device"
          className="absolute bottom-full right-2 md:right-6 mb-3 w-72 rounded-2xl bg-[#18181D] border border-white/[0.12] shadow-2xl p-4 z-50 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">Connect to a device</span>
            <button
              type="button"
              onClick={() => setDeviceMenuOpen(false)}
              aria-label="Close device menu"
              className="p-1 text-zinc-400 hover:text-white rounded cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-xl bg-[#1ED760]/12 border border-[#1ED760]/35 px-3.5 py-3 flex items-center gap-3">
            <MonitorSpeaker className="w-5 h-5 text-[#1ED760] shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#1ED760]">Current Device</div>
              <div className="text-xs text-zinc-200 truncate">
                {showVideo ? 'Video Embed Output' : 'HTML5 Background Audio · Active'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <button
              type="button"
              disabled={!track}
              onClick={() => {
                onToggleVideo();
                setDeviceMenuOpen(false);
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-left text-xs font-medium text-zinc-200 flex items-center justify-between disabled:opacity-40 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <MonitorPlay className="w-4 h-4 text-zinc-300" aria-hidden="true" />
                <span>{showVideo ? 'Switch to Audio-Only Mode' : 'Switch to Music Video Mode'}</span>
              </span>
            </button>

            {externalTrackUrl && (
              <a
                href={externalTrackUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setDeviceMenuOpen(false)}
                className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-left text-xs font-medium text-zinc-200 flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <ExternalLink className="w-4 h-4 text-zinc-300" aria-hidden="true" />
                  <span>{externalLabel}</span>
                </span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* Main Row: Track Info + Compact Mobile Actions / Full Desktop Stack */}
      <div className="flex items-center justify-between gap-2 md:contents">
        {/* Left: Track Info with Clickable Artwork + Title to Open Full Player */}
        <div className="flex items-center gap-2.5 md:gap-3 min-w-0 flex-1 md:flex-initial md:w-1/3 md:max-w-[340px]">
          {track ? (
            <>
              <button
                type="button"
                onClick={onOpenNowPlaying}
                aria-label={`Open full player for ${track.title}`}
                className="group relative w-10 h-10 md:w-12 md:h-12 shrink-0 rounded-md overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1ED760] cursor-pointer"
              >
                <Artwork
                  src={track.thumbnail}
                  alt={`${track.title} album cover`}
                  className="w-full h-full"
                  rounded="md"
                  width={48}
                  height={48}
                  sizes="48px"
                />
                <div
                  aria-hidden="true"
                  className="hidden md:flex absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity items-center justify-center"
                >
                  <ChevronUp className="w-4 h-4 text-white" />
                </div>
              </button>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={onOpenNowPlaying}
                  className="text-left text-[13px] md:text-sm font-semibold text-white truncate block w-full hover:underline cursor-pointer"
                >
                  {track.title}
                </button>
                <div className="text-[11px] md:text-xs text-zinc-300/90 md:text-zinc-400 truncate flex items-center gap-1">
                  {track.artists.map((a, idx) => (
                    <span key={`${a.name}-${idx}`} className="inline-flex items-center">
                      {idx > 0 && <span className="mr-1">,</span>}
                      {a.id ? (
                        <button
                          type="button"
                          onClick={() => onNavigate({ view: 'artist', id: a.id! })}
                          className="hover:text-white hover:underline truncate cursor-pointer"
                        >
                          {a.name}
                        </button>
                      ) : (
                        <span>{a.name}</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {/* Desktop Green Like/Check Button */}
              <button
                type="button"
                onClick={() => onToggleLike(track)}
                aria-pressed={isLiked}
                aria-label={isLiked ? `Remove ${track.title} from Liked Songs` : `Add ${track.title} to Liked Songs`}
                className={`hidden md:inline-flex p-2 rounded-md transition-colors shrink-0 cursor-pointer ${
                  isLiked ? 'text-[#1ED760]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {isLiked ? (
                  <CheckCircle2 className="w-5 h-5 fill-[#1ED760] text-black" aria-hidden="true" />
                ) : (
                  <PlusCircle className="w-5 h-5" aria-hidden="true" />
                )}
              </button>
            </>
          ) : (
            <div className="text-xs text-zinc-300/90 md:text-zinc-400 py-1.5">
              Tap any track to play on Meloori
            </div>
          )}
        </div>

        {/* Mobile Right Controls: Connect Device, Green Liked/Check, Play/Pause */}
        <div className="flex md:hidden items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setDeviceMenuOpen((v) => !v)}
            aria-label="Connect to a device"
            aria-expanded={deviceMenuOpen}
            className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
              deviceMenuOpen ? 'text-[#1ED760]' : 'text-zinc-200 hover:text-white'
            }`}
          >
            <MonitorSpeaker className="w-5 h-5" aria-hidden="true" />
          </button>

          {track && (
            <button
              type="button"
              onClick={() => onToggleLike(track)}
              aria-pressed={isLiked}
              aria-label={isLiked ? `Remove ${track.title} from Liked Songs` : `Add ${track.title} to Liked Songs`}
              className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                isLiked ? 'text-[#1ED760]' : 'text-zinc-200 hover:text-white'
              }`}
            >
              {isLiked ? (
                <CheckCircle2 className="w-5 h-5 fill-[#1ED760] text-black" aria-hidden="true" />
              ) : (
                <PlusCircle className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!track}
            aria-busy={isBuffering}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="min-w-[40px] min-h-[40px] text-white hover:scale-105 active:scale-95 disabled:opacity-40 transition-transform flex items-center justify-center shrink-0 cursor-pointer"
          >
            {isBuffering ? (
              <span
                aria-hidden="true"
                className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"
              />
            ) : isPlaying ? (
              <Pause className="w-6 h-6 fill-white" aria-hidden="true" />
            ) : (
              <Play className="w-6 h-6 fill-white ml-0.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Desktop Center Transport */}
        <div className="hidden md:flex md:flex-1 md:max-w-xl md:flex-col md:justify-center md:gap-1.5 shrink-0">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-pressed={shuffle}
              aria-label="Toggle shuffle"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                shuffle ? 'text-[#1ED760]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              disabled={!track}
              aria-label="Previous track"
              className="p-1.5 text-zinc-300 hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
            >
              <SkipBack className="w-5 h-5 fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!track}
              aria-busy={isBuffering}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-9 h-9 rounded-full bg-white text-black hover:scale-105 active:scale-95 disabled:opacity-40 transition-transform flex items-center justify-center shrink-0 cursor-pointer"
            >
              {isBuffering ? (
                <span
                  aria-hidden="true"
                  className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin"
                />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-black" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 fill-black ml-0.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!track}
              aria-label="Next track"
              className="p-1.5 text-zinc-300 hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
            >
              <SkipForward className="w-5 h-5 fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                repeat !== 'off' ? 'text-[#1ED760]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {repeat === 'one' ? (
                <Repeat1 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Repeat className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Desktop inline scrubber */}
          <div className="flex w-full items-center gap-2.5">
            <span className="font-mono text-[11px] tabular-nums text-zinc-400 w-10 text-right shrink-0">
              {formatTime(currentTime)}
            </span>

            <div className="relative flex-1 h-4 flex items-center">
              <div className="w-full h-1 rounded-full bg-white/[0.15] overflow-hidden" aria-hidden="true">
                <div
                  className="h-full bg-[#1ED760] transition-[width] duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={effectiveDuration || 100}
                step={1}
                value={Math.min(currentTime, effectiveDuration || 100)}
                disabled={!track || effectiveDuration === 0}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek track position"
                aria-valuetext={seekValueText}
                className="studio-range absolute inset-0 w-full h-full opacity-0 hover:opacity-100 focus:opacity-100"
              />
            </div>

            <span className="font-mono text-[11px] tabular-nums text-zinc-400 w-10 shrink-0">
              {formattedTotal}
            </span>
          </div>
        </div>
      </div>

      {/* Mobile slim progress line along bottom edge of floating mini-player */}
      {track && (
        <div
          className="md:hidden absolute inset-x-2 bottom-0 h-[2.5px] bg-white/20 rounded-full overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="h-full bg-white transition-[width] duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {/* Desktop Right Controls */}
      <div className="hidden md:flex items-center justify-end gap-1.5 md:w-1/3 md:max-w-[360px]">
        {/* Sleep Timer Popover Trigger */}
        <div ref={sleepMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setSleepMenuOpen((prev) => !prev)}
            title="Sleep timer"
            aria-label="Sleep timer"
            aria-expanded={sleepMenuOpen}
            aria-haspopup="dialog"
            className={`h-8 px-2 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              sleepActive || sleepMenuOpen
                ? 'text-[#1ED760] bg-white/[0.08]'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
            {sleepRemainingSec !== null && (
              <span className="font-mono text-[11px] tabular-nums font-medium">
                {formatTime(sleepRemainingSec)}
              </span>
            )}
            {sleepEndOfTrack && sleepRemainingSec === null && (
              <span className="text-[11px] font-medium hidden sm:inline">End of track</span>
            )}
          </button>

          {sleepMenuOpen && (
            <div
              role="dialog"
              aria-label="Sleep timer settings"
              className="absolute bottom-full right-0 mb-3 w-64 rounded-xl bg-[#16161C] border border-white/[0.1] shadow-2xl p-3.5 z-50 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Sleep Timer</span>
                {sleepActive ? (
                  <button
                    type="button"
                    onClick={() => {
                      onCancelSleepTimer();
                      setSleepMenuOpen(false);
                    }}
                    className="text-xs font-medium text-[#1ED760] hover:underline cursor-pointer"
                  >
                    Turn off
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSleepMenuOpen(false)}
                    aria-label="Close sleep timer menu"
                    className="p-0.5 text-zinc-400 hover:text-white rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {sleepRemainingSec !== null && (
                <div className="px-3 py-2 rounded-lg bg-white/[0.05] flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Stopping in</span>
                  <span className="font-mono tabular-nums font-semibold text-white">
                    {formatTime(sleepRemainingSec)}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                {[15, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      onSetSleepTimer(mins);
                      setSleepMenuOpen(false);
                    }}
                    className="px-3 py-2 rounded-lg bg-[#1E1E26] hover:bg-white/[0.12] text-xs font-medium text-zinc-200 transition-colors text-left font-mono tabular-nums cursor-pointer"
                  >
                    {mins} min
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!track}
                onClick={() => {
                  onToggleSleepEndOfTrack();
                  setSleepMenuOpen(false);
                }}
                className={`w-full px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors disabled:opacity-40 cursor-pointer ${
                  sleepEndOfTrack
                    ? 'bg-[#1ED760]/15 text-[#1ED760] border border-[#1ED760]/40'
                    : 'bg-[#1E1E26] hover:bg-white/[0.12] text-zinc-200'
                }`}
              >
                Stop after current track
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number.parseInt(customMinutes, 10);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    onSetSleepTimer(Math.min(480, parsed));
                    setCustomMinutes('');
                    setSleepMenuOpen(false);
                  }
                }}
                className="flex items-center gap-1.5 pt-1 border-t border-white/[0.08]"
              >
                <label htmlFor="sleep-timer-minutes" className="sr-only">
                  Custom sleep timer minutes
                </label>
                <input
                  id="sleep-timer-minutes"
                  type="number"
                  min={1}
                  max={480}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  placeholder="Custom min"
                  aria-label="Custom sleep timer minutes"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-xs text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#1ED760] font-mono tabular-nums"
                />
                <button
                  type="submit"
                  className="h-8 px-3 rounded-lg bg-[#1ED760] hover:bg-[#1FDF64] text-black text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  Set
                </button>
              </form>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setDeviceMenuOpen((v) => !v)}
          title="Connect to a device"
          aria-label="Connect to a device"
          aria-expanded={deviceMenuOpen}
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            deviceMenuOpen ? 'text-[#1ED760] bg-white/[0.08]' : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <MonitorSpeaker className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onOpenPanelTab('lyrics')}
          title="Lyrics"
          aria-label="Toggle lyrics"
          aria-pressed={queueOpen && activePanelTab === 'lyrics'}
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            queueOpen && activePanelTab === 'lyrics'
              ? 'text-[#1ED760] bg-white/[0.08]'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <FileText className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleVideo}
          title="Toggle video frame"
          aria-label="Toggle music video"
          aria-pressed={showVideo}
          disabled={!track}
          className={`p-2 rounded-lg transition-colors disabled:opacity-40 cursor-pointer ${
            showVideo
              ? 'text-[#1ED760] bg-white/[0.08]'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <MonitorPlay className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onOpenPanelTab('queue')}
          title="Up Next Queue"
          aria-label="Toggle queue"
          aria-pressed={queueOpen && activePanelTab === 'queue'}
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            queueOpen && activePanelTab === 'queue'
              ? 'text-[#1ED760] bg-white/[0.08]'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <ListMusic className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2 ml-1 pl-2 border-l border-white/[0.08]">
          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={muted}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="p-1.5 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <div className="relative w-20 h-4 flex items-center">
            <div className="w-full h-1 rounded-full bg-white/[0.12] overflow-hidden" aria-hidden="true">
              <div
                className="h-full bg-zinc-200"
                style={{ width: `${muted ? 0 : volume}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Volume"
              aria-valuetext={`${muted ? 0 : volume} percent`}
              className="studio-range absolute inset-0 w-full h-full opacity-0 hover:opacity-100 focus:opacity-100"
            />
          </div>
        </div>
      </div>
    </footer>
  );
});
