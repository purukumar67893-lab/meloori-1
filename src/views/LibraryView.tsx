import {
  CheckCircle2,
  Cloud,
  Download,
  FileAudio,
  Heart,
  History,
  ListMusic,
  LogIn,
  Play,
  Plus,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { useDownloads } from '../lib/downloadContext';
import type { AuthUser } from '../lib/firebase';
import type { TrackItem, UserPlaylist, ViewRoute } from '../types/music';
import { Artwork } from '../components/Artwork';
import { TrackRow } from '../components/TrackRow';

export type LibraryTab = 'liked' | 'playlists' | 'recent' | 'downloads';

interface LibraryViewProps {
  tab: LibraryTab;
  selectedPlaylistId?: string;
  likedTracks: TrackItem[];
  recentTracks: TrackItem[];
  userPlaylists: UserPlaylist[];
  currentTrack: TrackItem | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  authUser?: AuthUser | null;
  onOpenAuth?: (mode?: 'signin' | 'signup' | 'verify') => void;
  onSelectTab: (tab: LibraryTab, playlistId?: string) => void;
  onPlayTrack: (track: TrackItem, queue?: TrackItem[]) => void;
  onToggleLike: (track: TrackItem) => void;
  onAddToQueue: (track: TrackItem) => void;
  onAddToPlaylist: (playlistId: string, track: TrackItem) => void;
  onRemoveFromPlaylist: (playlistId: string, trackId: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onOpenCreatePlaylist: () => void;
  onCreatePlaylistWithTrack: (track: TrackItem) => void;
  onNavigate: (route: ViewRoute) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 10) return `${mb.toFixed(1)} MB`;
  if (mb >= 0.1) return `${mb.toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function LibraryView({
  tab,
  selectedPlaylistId,
  likedTracks,
  recentTracks,
  userPlaylists,
  currentTrack,
  isPlaying,
  likedIds,
  authUser = null,
  onOpenAuth,
  onSelectTab,
  onPlayTrack,
  onToggleLike,
  onAddToQueue,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  onDeletePlaylist,
  onOpenCreatePlaylist,
  onCreatePlaylistWithTrack,
  onNavigate,
}: LibraryViewProps) {
  const {
    downloadedRecords,
    downloadedTracks,
    downloadedIds,
    totalBytes,
    downloadTracksBatch,
    exportToDevice,
    removeDownload,
    clearDownloads,
  } = useDownloads();

  const activePlaylist = selectedPlaylistId
    ? userPlaylists.find((p) => p.id === selectedPlaylistId) || null
    : null;

  if (activePlaylist) {
    const allPlaylistDownloaded =
      activePlaylist.tracks.length > 0 &&
      activePlaylist.tracks.every((t) => downloadedIds.has(t.id));

    return (
      <div className="space-y-8 pb-8">
        <section
          aria-labelledby="playlist-detail-title"
          className="flex flex-col md:flex-row md:items-end gap-6 pb-6 border-b border-white/[0.08]"
        >
          <Artwork
            src={activePlaylist.tracks[0]?.thumbnail || activePlaylist.coverUrl}
            alt={`${activePlaylist.name} playlist cover`}
            width={176}
            height={176}
            sizes="176px"
            priority
            className="w-44 h-44 shadow-2xl"
            rounded="lg"
          />

          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="text-xs font-medium text-zinc-400">Personal Playlist</div>
            <h1
              id="playlist-detail-title"
              className="font-display text-2xl md:text-4xl font-bold text-white truncate"
            >
              {activePlaylist.name}
            </h1>
            {activePlaylist.description && (
              <p className="text-sm text-zinc-400">{activePlaylist.description}</p>
            )}
            <div className="text-xs text-zinc-400 font-mono tabular-nums">
              {activePlaylist.tracks.length} tracks
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {activePlaylist.tracks.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onPlayTrack(activePlaylist.tracks[0], activePlaylist.tracks)}
                    className="h-10 px-5 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Play aria-hidden="true" className="w-4 h-4 fill-white" />
                    <span>Play All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const s = [...activePlaylist.tracks].sort(() => Math.random() - 0.5);
                      onPlayTrack(s[0], s);
                    }}
                    className="h-10 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Shuffle aria-hidden="true" className="w-4 h-4" />
                    <span>Shuffle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadTracksBatch(activePlaylist.tracks)}
                    className="h-10 px-4 rounded-lg bg-[#141418] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-200 hover:text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download aria-hidden="true" className="w-4 h-4 text-[#1ED760]" />
                    <span>{allPlaylistDownloaded ? 'Saved Offline' : 'Download Playlist'}</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => onDeletePlaylist(activePlaylist.id)}
                className="h-10 px-3.5 rounded-lg bg-white/[0.05] hover:bg-red-500/20 text-zinc-300 hover:text-red-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                <span>Delete Playlist</span>
              </button>
            </div>
          </div>
        </section>

        {activePlaylist.tracks.length === 0 ? (
          <div className="py-14 text-center space-y-3">
            <p className="text-sm text-zinc-300">This playlist has no tracks yet.</p>
            <p className="text-xs text-zinc-400">
              Use the + button on any song across Home, Search, or Charts to add it here.
            </p>
          </div>
        ) : (
          <section aria-label="Playlist tracks" className="space-y-1">
            {activePlaylist.tracks.map((track, idx) => (
              <div key={`${track.id}-${idx}`} className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <TrackRow
                    track={track}
                    index={idx}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isLiked={likedIds.has(track.id)}
                    userPlaylists={userPlaylists}
                    onPlay={(t) => onPlayTrack(t, activePlaylist.tracks)}
                    onToggleLike={onToggleLike}
                    onAddToQueue={onAddToQueue}
                    onAddToPlaylist={onAddToPlaylist}
                    onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
                    onNavigate={onNavigate}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveFromPlaylist(activePlaylist.id, track.id)}
                  aria-label={`Remove ${track.title} from playlist`}
                  className="p-2 text-zinc-400 hover:text-red-400 transition-colors shrink-0"
                >
                  <Trash2 aria-hidden="true" className="w-4 h-4" />
                </button>
              </div>
            ))}
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white">Your Library</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Saved tracks, custom playlists, offline downloads, and listening history.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCreatePlaylist}
          className="h-10 px-4 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus aria-hidden="true" className="w-4 h-4" />
          <span>New Playlist</span>
        </button>
      </div>

      {(!authUser || !authUser.emailVerified) && onOpenAuth && (
        <div className="rounded-xl bg-[#16161C] border border-white/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-zinc-300">
            <Cloud className="w-4 h-4 text-[#1ED760] shrink-0" aria-hidden="true" />
            <span>
              {authUser
                ? `Saved on this device. Verify ${authUser.email} to sync your library across devices.`
                : 'Listening as a guest — your liked songs, playlists, downloads, and history are saved on this device.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuth(authUser ? 'verify' : 'signin')}
            className="h-8 px-3.5 rounded-lg bg-white text-black hover:bg-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{authUser ? 'Verify Email' : 'Sign in / Create Account'}</span>
          </button>
        </div>
      )}

      {/* Segmented Tabs (Responsive horizontal scroll on small phones) */}
      <div
        role="tablist"
        aria-label="Library sections"
        className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-lg bg-[#141418] border border-white/[0.08]"
      >
        <button
          id="library-tab-liked"
          type="button"
          role="tab"
          aria-selected={tab === 'liked'}
          aria-controls="library-panel-liked"
          onClick={() => onSelectTab('liked')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'liked' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Heart aria-hidden="true" className="w-3.5 h-3.5" />
          <span>Liked Songs ({likedTracks.length})</span>
        </button>
        <button
          id="library-tab-downloads"
          type="button"
          role="tab"
          aria-selected={tab === 'downloads'}
          aria-controls="library-panel-downloads"
          onClick={() => onSelectTab('downloads')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'downloads' ? 'bg-[#1ED760] text-black font-semibold' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Download aria-hidden="true" className="w-3.5 h-3.5" />
          <span>Downloads ({downloadedRecords.length})</span>
        </button>
        <button
          id="library-tab-playlists"
          type="button"
          role="tab"
          aria-selected={tab === 'playlists'}
          aria-controls="library-panel-playlists"
          onClick={() => onSelectTab('playlists')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'playlists' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <ListMusic aria-hidden="true" className="w-3.5 h-3.5" />
          <span>Playlists ({userPlaylists.length})</span>
        </button>
        <button
          id="library-tab-recent"
          type="button"
          role="tab"
          aria-selected={tab === 'recent'}
          aria-controls="library-panel-recent"
          onClick={() => onSelectTab('recent')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'recent' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <History aria-hidden="true" className="w-3.5 h-3.5" />
          <span>Recently Played ({recentTracks.length})</span>
        </button>
      </div>

      {tab === 'liked' && (
        <section
          id="library-panel-liked"
          role="tabpanel"
          aria-labelledby="library-tab-liked"
          className="space-y-4"
        >
          {likedTracks.length === 0 ? (
            <div className="py-16 text-center space-y-2 border border-dashed border-white/[0.08] rounded-2xl">
              <p className="text-sm font-medium text-zinc-300">No liked songs yet</p>
              <p className="text-xs text-zinc-400">
                Click the heart icon on any song to save it to your Liked Songs.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onPlayTrack(likedTracks[0], likedTracks)}
                  className="h-9 px-4 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play aria-hidden="true" className="w-3.5 h-3.5 fill-white" />
                  <span>Play Liked</span>
                </button>
                <button
                  type="button"
                  onClick={() => void downloadTracksBatch(likedTracks)}
                  className="h-9 px-4 rounded-lg bg-[#141418] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download aria-hidden="true" className="w-3.5 h-3.5 text-[#1ED760]" />
                  <span>Download All Liked</span>
                </button>
              </div>
              <div className="space-y-1">
                {likedTracks.map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    index={idx}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isLiked={true}
                    userPlaylists={userPlaylists}
                    onPlay={(t) => onPlayTrack(t, likedTracks)}
                    onToggleLike={onToggleLike}
                    onAddToQueue={onAddToQueue}
                    onAddToPlaylist={onAddToPlaylist}
                    onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {tab === 'downloads' && (
        <section
          id="library-panel-downloads"
          role="tabpanel"
          aria-labelledby="library-tab-downloads"
          className="space-y-5"
        >
          <div className="rounded-xl bg-[#141418] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#1ED760]/15 border border-[#1ED760]/30 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-[#1ED760]" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Offline Downloads Library
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {downloadedRecords.length}{' '}
                  {downloadedRecords.length === 1 ? 'track saved' : 'tracks saved'} on this device ·{' '}
                  {formatBytes(totalBytes)} used · Plays even offline.
                </p>
              </div>
            </div>

            {downloadedTracks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onPlayTrack(downloadedTracks[0], downloadedTracks)}
                  className="h-9 px-4 rounded-lg bg-[#1ED760] hover:bg-[#1FDF64] text-black text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play aria-hidden="true" className="w-3.5 h-3.5 fill-black" />
                  <span>Play Offline</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const s = [...downloadedTracks].sort(() => Math.random() - 0.5);
                    onPlayTrack(s[0], s);
                  }}
                  className="h-9 px-3.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Shuffle aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>Shuffle</span>
                </button>
                <button
                  type="button"
                  onClick={() => void clearDownloads()}
                  className="h-9 px-3.5 rounded-lg bg-white/[0.05] hover:bg-red-500/20 text-zinc-300 hover:text-red-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>
              </div>
            )}
          </div>

          {downloadedRecords.length === 0 ? (
            <div className="py-16 px-4 text-center space-y-3 border border-dashed border-white/[0.08] rounded-2xl">
              <Download className="w-8 h-8 text-zinc-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-zinc-200">No downloaded music yet</p>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">
                Tap the Download icon on any song, Phonk mix, album, or playlist to save the audio file to your phone or computer and keep it here for offline playback.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'home' })}
                  className="px-4 py-2 rounded-full bg-[#1ED760] hover:bg-[#1FDF64] text-black text-xs font-bold cursor-pointer"
                >
                  Browse Home Music
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'phonk' })}
                  className="px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-semibold cursor-pointer"
                >
                  Open Phonk Hub
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {downloadedRecords.map((record, idx) => (
                <div
                  key={record.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl bg-[#111115] border border-white/[0.05] p-1.5"
                >
                  <div className="flex-1 min-w-0">
                    <TrackRow
                      track={record.track}
                      index={idx}
                      isCurrent={currentTrack?.id === record.track.id}
                      isPlaying={isPlaying}
                      isLiked={likedIds.has(record.track.id)}
                      userPlaylists={userPlaylists}
                      onPlay={(t) => onPlayTrack(t, downloadedTracks)}
                      onToggleLike={onToggleLike}
                      onAddToQueue={onAddToQueue}
                      onAddToPlaylist={onAddToPlaylist}
                      onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
                      onNavigate={onNavigate}
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 px-3 pb-2 sm:pb-0 shrink-0">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/[0.05] text-[11px] font-mono text-zinc-300 tabular-nums">
                      <FileAudio className="w-3 h-3 text-[#1ED760]" aria-hidden="true" />
                      <span>{formatBytes(record.sizeBytes)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void exportToDevice(record.id)}
                      title={`Save ${record.fileName} to device`}
                      className="h-8 px-2.5 rounded-lg bg-[#1ED760]/15 hover:bg-[#1ED760]/25 text-[#1ED760] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Save File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeDownload(record.id)}
                      aria-label={`Remove ${record.track.title} from Downloads`}
                      title="Remove from Downloads"
                      className="p-2 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'playlists' && (
        <section
          id="library-panel-playlists"
          role="tabpanel"
          aria-labelledby="library-tab-playlists"
        >
          {userPlaylists.length === 0 ? (
            <div className="py-16 text-center space-y-4 border border-dashed border-white/[0.08] rounded-2xl">
              <p className="text-sm font-medium text-zinc-300">No playlists created yet</p>
              <button
                type="button"
                onClick={onOpenCreatePlaylist}
                className="px-4 py-2 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] text-white text-xs font-semibold transition-colors"
              >
                Create First Playlist
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {userPlaylists.map((pl, idx) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => onSelectTab('playlists', pl.id)}
                  className="group text-left p-3 rounded-xl bg-[#141418] border border-white/[0.06] hover:bg-[#1B1B21] transition-colors"
                >
                  <Artwork
                    src={pl.tracks[0]?.thumbnail || pl.coverUrl}
                    alt={`${pl.name} playlist cover`}
                    width={220}
                    height={220}
                    sizes="(max-width: 640px) 44vw, (max-width: 1024px) 24vw, 220px"
                    priority={idx < 4}
                    className="w-full aspect-square mb-3"
                    rounded="lg"
                  />
                  <div className="text-sm font-semibold text-white truncate">{pl.name}</div>
                  <div className="text-xs text-zinc-400 mt-1 font-mono tabular-nums">
                    {pl.tracks.length} tracks
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'recent' && (
        <section
          id="library-panel-recent"
          role="tabpanel"
          aria-labelledby="library-tab-recent"
        >
          {recentTracks.length === 0 ? (
            <div className="py-16 text-center space-y-2 border border-dashed border-white/[0.08] rounded-2xl">
              <p className="text-sm font-medium text-zinc-300">No listening history yet</p>
              <p className="text-xs text-zinc-400">Songs you play will appear here automatically.</p>
            </div>
          ) : (
            <div className="space-y-1">
              {recentTracks.map((track, idx) => (
                <TrackRow
                  key={`${track.id}-${idx}`}
                  track={track}
                  index={idx}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.has(track.id)}
                  userPlaylists={userPlaylists}
                  onPlay={(t) => onPlayTrack(t, recentTracks)}
                  onToggleLike={onToggleLike}
                  onAddToQueue={onAddToQueue}
                  onAddToPlaylist={onAddToPlaylist}
                  onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
