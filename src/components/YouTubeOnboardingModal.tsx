import React, { useState } from 'react';
import { CheckCircle2, X, Youtube } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function YouTubeOnboardingModal() {
  const { user, needsYouTubePrompt, dismissYouTubePrompt, linkYouTubeChannel, authBusy } = useAuth();
  const [channelInput, setChannelInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!needsYouTubePrompt || !user || user.youtubeChannelId) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelInput.trim()) return;
    setError(null);
    const res = await linkYouTubeChannel(channelInput.trim());
    if (res.connected) {
      setSuccessMsg(res.message || 'YouTube channel profile linked!');
      setTimeout(() => {
        dismissYouTubePrompt();
      }, 900);
    } else {
      setError(res.message || 'Could not find that YouTube channel. Try your @handle or channel URL.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="yt-onboard-title"
      className="fixed inset-0 z-50 bg-[#2B0B10]/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="max-w-md w-full bg-[#FFFDFD] text-[#2B0B10] rounded-3xl border border-[#7C1826]/25 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 crimson-bar text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Youtube className="w-5 h-5 text-[#FFB3BD]" />
            <h2 id="yt-onboard-title" className="font-display text-lg font-bold uppercase tracking-wide">
              Link Your YouTube Profile
            </h2>
          </div>
          <button
            type="button"
            onClick={dismissYouTubePrompt}
            aria-label="Skip for now"
            className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15">
            {user.photoUrl ? (
              <img
                src={user.photoUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover shrink-0"
              />
            ) : (
              <span className="w-10 h-10 rounded-xl bg-[#7C1826] text-white font-display font-bold flex items-center justify-center shrink-0">
                {user.fullName.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#2B0B10] truncate">Signed in as {user.fullName}</p>
              <p className="text-[11px] text-[#6E1420]/75 truncate">
                {user.rollNumber ? `Roll No: ${user.rollNumber}` : user.email}
              </p>
            </div>
          </div>

          <p className="text-xs text-[#6E1420]/85 leading-relaxed">
            Enter your YouTube <strong className="text-[#2B0B10]">@handle</strong> or channel link once to automatically sync your YouTube profile photo, channel name, and unlock the <strong className="text-[#7C1826]">Channel Verified</strong> badge. Once linked, the channel handle option is locked.
          </p>

          <div>
            <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
              YouTube @Handle or Channel URL
            </label>
            <input
              type="text"
              autoFocus
              placeholder="e.g. @YourChannel or https://youtube.com/@YourChannel"
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#7C1826]/25 bg-white text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
            />
          </div>

          {error && (
            <p className="text-xs font-semibold text-[#7C1826] bg-[#FDF4F4] border border-[#7C1826]/25 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          {successMsg && (
            <p className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{successMsg}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={dismissYouTubePrompt}
              className="px-4 py-2.5 rounded-xl border border-[#7C1826]/20 text-[#6E1420] hover:bg-[#FDF4F4] text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Skip for Now
            </button>
            <button
              type="submit"
              disabled={authBusy || !channelInput.trim()}
              className="btn-smooth inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#7C1826] text-white hover:bg-[#6E1420] disabled:opacity-50 text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              <Youtube className="w-4 h-4" />
              <span>{authBusy ? 'Syncing...' : 'Sync Profile from YouTube'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
