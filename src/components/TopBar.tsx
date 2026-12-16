import { memo, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ListVideo, LogIn, LogOut, Menu, Search, User, X } from 'lucide-react';
import type { AuthUser } from '../lib/firebase';
import { ytMusicApi } from '../lib/api';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  pageTitle: string;
  canGoBack: boolean;
  onGoBack: () => void;
  searchQuery: string;
  onSearchSubmit: (query: string) => void;
  mobileNavOpen?: boolean;
  onOpenMobileNav: () => void;
  queueOpen: boolean;
  onToggleQueue: () => void;
  queueCount: number;
  authUser: AuthUser | null;
  authReady: boolean;
  authBusy: boolean;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
  onSignOut: () => void;
}

export const TopBar = memo(function TopBar({
  pageTitle,
  canGoBack,
  onGoBack,
  searchQuery,
  onSearchSubmit,
  mobileNavOpen = false,
  onOpenMobileNav,
  queueOpen,
  onToggleQueue,
  queueCount,
  authUser,
  authReady,
  authBusy,
  onOpenAuth,
  onOpenAccount,
  onSignOut,
}: TopBarProps) {
  const [input, setInput] = useState(searchQuery);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInput(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const trimmed = input.trim();
    if (!trimmed || trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = window.setTimeout(() => {
      ytMusicApi
        .getSuggestions(trimmed)
        .then((res) => setSuggestions(res.suggestions || []))
        .catch(() => setSuggestions([]));
    }, 220);

    return () => window.clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current && !containerRef.current.contains(target)) {
        setShowDropdown(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const submitQuery = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setShowDropdown(false);
    onSearchSubmit(trimmed);
  };

  const suggestionsOpen = showDropdown && suggestions.length > 0;
  const userInitial =
    (authUser?.displayName || authUser?.email || 'M').trim().charAt(0).toUpperCase();
  const firstName = authUser?.displayName?.split(/\s+/)[0] || 'Account';

  return (
    <header
      aria-label="Top search and navigation bar"
      className="h-14 md:h-16 px-4 md:px-8 border-b border-white/[0.06] bg-black/95 md:bg-[#0B0B0E]/90 backdrop-blur-md flex items-center justify-between gap-2.5 md:gap-6 shrink-0 z-30"
    >
      {/* Zone 1: Menu / Back + View Context */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          aria-expanded={mobileNavOpen}
          className="lg:hidden p-2 -ml-2 text-zinc-400 hover:text-white rounded-lg hover:bg-white/[0.06]"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <img
          src="/assets/aistudio/IMG-20261215-WA0003_a17a709e.jpg"
          alt="Meloori logo"
          width={44}
          height={30}
          className="lg:hidden w-11 h-[30px] rounded-lg object-cover shrink-0 bg-[#141418] ring-1 ring-white/10"
        />

        {canGoBack && (
          <button
            type="button"
            onClick={onGoBack}
            aria-label="Go back"
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg bg-white/[0.05] hover:bg-white/[0.1] transition-colors shrink-0"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        <span className="hidden sm:block text-sm font-medium text-zinc-300 truncate max-w-[160px]">
          {pageTitle}
        </span>
      </div>

      {/* Zone 2: Live Meloori Search (with Declarative WebMCP tool annotations) */}
      <div ref={containerRef} className="relative flex-1 max-w-xl">
        <form
          role="search"
          aria-label="Search Meloori music catalog"
          toolname="search_music"
          tooldescription="Search Meloori for songs, music videos, albums, artists, and playlists."
          onSubmit={(e) => {
            e.preventDefault();
            submitQuery(input);
          }}
          className="relative flex items-center"
        >
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" aria-hidden="true" />
          <label htmlFor="sonora-global-search" className="sr-only">
            Search songs, albums, artists, and playlists
          </label>
          <input
            id="sonora-global-search"
            name="query"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={suggestionsOpen}
            aria-controls="sonora-search-suggestions"
            aria-label="Search songs, albums, artists, playlists on Meloori"
            toolparamdescription="Search query such as a song title, artist name, album, or genre."
            value={input}
            onFocus={() => setShowDropdown(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setShowDropdown(false);
              }
            }}
            onChange={(e) => {
              setInput(e.target.value);
              setShowDropdown(true);
            }}
            placeholder="Search songs, albums, artists, playlists on Meloori..."
            className="w-full h-10 pl-10 pr-9 rounded-lg bg-[#141418] border border-white/[0.09] text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#FF4D6D] transition-colors"
          />
          {input && (
            <button
              type="button"
              onClick={() => {
                setInput('');
                setSuggestions([]);
              }}
              aria-label="Clear search"
              className="absolute right-2.5 p-1 text-zinc-400 hover:text-white"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </form>

        {suggestionsOpen && (
          <div
            id="sonora-search-suggestions"
            role="listbox"
            aria-label="Search suggestions"
            className="absolute left-0 right-0 mt-1.5 bg-[#16161C] border border-white/[0.1] rounded-xl shadow-2xl overflow-hidden z-50 py-1.5"
          >
            {suggestions.map((item) => (
              <button
                key={item}
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  setInput(item);
                  submitQuery(item);
                }}
                className="w-full px-4 py-2 text-left text-sm text-zinc-200 hover:bg-white/[0.06] flex items-center gap-3 transition-colors"
              >
                <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{item}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Zone 3: Install App + Up Next Queue + Account Menu */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden sm:block">
          <PWAInstallButton variant="topbar" />
        </div>
        <button
          type="button"
          onClick={onToggleQueue}
          aria-expanded={queueOpen}
          aria-label={queueCount > 0 ? `Up Next queue, ${queueCount} upcoming tracks` : 'Up Next queue'}
          className={`h-9 px-3 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
            queueOpen
              ? 'bg-[#D81B43] text-white border-[#D81B43]'
              : 'bg-[#141418] text-zinc-200 border-white/[0.09] hover:bg-white/[0.06]'
          }`}
        >
          <ListVideo className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline">Up Next</span>
          {queueCount > 0 && (
            <span className="font-mono tabular-nums opacity-80">{queueCount}</span>
          )}
        </button>

        {authReady && (
          <div ref={accountMenuRef} className="relative">
            {authUser ? (
              <>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  aria-expanded={accountMenuOpen}
                  aria-label="Account menu"
                  className="h-9 pl-1.5 pr-2.5 rounded-lg bg-[#141418] hover:bg-white/[0.07] border border-white/[0.09] flex items-center gap-2 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
                >
                  {authUser.photoURL ? (
                    <img
                      src={authUser.photoURL}
                      alt={authUser.displayName || 'Account avatar'}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#D81B43]/25 text-[#FF4D6D] text-[11px] font-semibold flex items-center justify-center shrink-0">
                      {userInitial}
                    </span>
                  )}
                  <span className="hidden sm:inline max-w-[100px] truncate">{firstName}</span>
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 rounded-xl bg-[#16161C] border border-white/[0.1] shadow-2xl p-2 z-50 space-y-1"
                  >
                    <div className="px-2.5 py-2 border-b border-white/[0.07]">
                      <div className="text-xs font-semibold text-white truncate">
                        {authUser.displayName || 'Meloori Member'}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {authUser.email}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onOpenAccount();
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-zinc-200 hover:text-white hover:bg-white/[0.06] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                      <span>{authUser.emailVerified ? 'Account & Profile' : 'Verify Email'}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={authBusy}
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-zinc-200 hover:text-white hover:bg-white/[0.06] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                      <span>Sign out</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                disabled={authBusy}
                aria-label="Sign in to Meloori"
                className="h-9 px-3 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
});
