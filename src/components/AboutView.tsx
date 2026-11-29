import React from 'react';
import { ExternalLink, Radio, ShieldCheck, Users } from 'lucide-react';
import type { AppPage, LiveStatusResponse } from '../types/app';
import { BRAND_LOGO_URL as LOGO_URL } from '../lib/brandAssets';

interface AboutViewProps {
  liveStatus: LiveStatusResponse | null;
  onNavigate: (page: AppPage) => void;
}

export function AboutView({ liveStatus, onNavigate }: AboutViewProps) {
  const channelUrl = liveStatus?.channelInfo.channelUrl || 'https://www.youtube.com/@SodaCraftTamil';
  const channelName = liveStatus?.channelInfo.channelName || 'SodaCraftTamil';
  const channelHandle = liveStatus?.channelInfo.channelHandle || '@SodaCraftTamil';
  const channelLogo = liveStatus?.channelInfo.channelLogo || LOGO_URL;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8 text-[#2B0B10]">
      <div className="crimson-card rounded-[30px] overflow-hidden">
        <div className="crimson-panel p-8 sm:p-10 text-white flex flex-col sm:flex-row sm:items-center gap-5 border-b border-white/15">
          <img
            src={channelLogo}
            alt={`${channelName} YouTube logo`}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover border-2 border-white/30 shrink-0"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#FFB3BD]">
              YouTube Gaming Community Portal
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-white mt-1">
              About {channelName} Live Attendance
            </h1>
          </div>
        </div>

        <div className="p-8 sm:p-10 space-y-7">
          <p className="text-base text-[#2B0B10]/85 leading-relaxed">
            {channelName} Live Attendance is built exclusively for viewers and supporters of the{' '}
            <strong className="text-[#7C1826]">{channelHandle}</strong> YouTube gaming channel. During
            livestreams, members sign in with Google, enter the live attendance code active for that stream,
            and build their verified participation history and community leaderboard rank.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-5 rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 space-y-2">
              <Radio className="w-5 h-5 text-[#7C1826]" />
              <h2 className="font-display font-bold text-base uppercase text-[#6E1420]">
                Live Stream Sync
              </h2>
              <p className="text-xs text-[#2B0B10]/80 leading-relaxed">
                Displays active {channelHandle} YouTube livestreams in real time straight from Firebase Firestore.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 space-y-2">
              <ShieldCheck className="w-5 h-5 text-[#7C1826]" />
              <h2 className="font-display font-bold text-base uppercase text-[#6E1420]">
                Verified Live Code
              </h2>
              <p className="text-xs text-[#2B0B10]/80 leading-relaxed">
                Attendance codes are SHA-256 hashed and verified directly in Firebase Security Rules, allowing one verified check-in per stream.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 space-y-2">
              <Users className="w-5 h-5 text-[#7C1826]" />
              <h2 className="font-display font-bold text-base uppercase text-[#6E1420]">
                100% Firebase Powered
              </h2>
              <p className="text-xs text-[#2B0B10]/80 leading-relaxed">
                Member profiles, auto-assigned Roll &amp; Register numbers, badges, custom pages, and leaderboards all persist securely in Firebase.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <a
              href={channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-smooth inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] transition-colors"
            >
              <span>Visit {channelHandle} on YouTube</span>
              <ExternalLink className="w-4 h-4 text-white" />
            </a>
            <button
              type="button"
              onClick={() => onNavigate('live')}
              className="btn-smooth px-5 py-3 rounded-xl border border-[#7C1826]/25 bg-[#FDF4F4] text-xs font-bold uppercase tracking-wider text-[#6E1420] hover:bg-[#FDE4E6] transition-colors cursor-pointer"
            >
              Check Live Attendance
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
