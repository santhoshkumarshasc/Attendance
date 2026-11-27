import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { AppPage, AppUser } from '../types/app';

interface RegistrationViewProps {
  onNavigate: (page: AppPage) => void;
}

export function RegistrationView({ onNavigate }: RegistrationViewProps) {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="crimson-card rounded-[28px] p-8 text-center text-[#2B0B10]">
          <h1 className="font-display text-2xl font-bold uppercase text-[#6E1420]">
            Google Sign-In Required
          </h1>
          <p className="text-sm text-[#6E1420]/80 mt-2">
            Please sign in with Google first to generate your SodaCraftTamil community IDs.
          </p>
        </div>
      </div>
    );
  }

  if (user.status === 'approved') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="crimson-card rounded-[28px] p-8 space-y-5 text-[#2B0B10]">
          <div className="flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="w-6 h-6" />
            <h1 className="font-display text-2xl font-bold uppercase text-[#2B0B10]">
              Registration Verified
            </h1>
          </div>
          <p className="text-sm text-[#6E1420]/85 leading-relaxed">
            Your auto-generated Register Number (
            <span className="font-mono font-bold text-[#2B0B10]">{user.registerNumber}</span>) and Roll
            Number (<span className="font-mono font-bold text-[#2B0B10]">{user.rollNumber}</span>) are
            active. Only an administrator can edit these numbers.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('live')}
              className="btn-smooth px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
            >
              Enter Live Code
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="btn-smooth px-5 py-2.5 rounded-xl border border-[#7C1826]/25 bg-[#FDF4F4] text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FDE4E6] cursor-pointer"
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (user.status === 'pending') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="crimson-card rounded-[28px] p-8 space-y-4 text-[#2B0B10]">
          <div className="flex items-center gap-3 text-amber-700">
            <Clock className="w-6 h-6" />
            <h1 className="font-display text-2xl font-bold uppercase text-[#2B0B10]">
              Registration Pending Review
            </h1>
          </div>
          <p className="text-sm text-[#6E1420]/85 leading-relaxed">
            Your system-generated Register Number (
            <span className="font-mono font-bold text-[#2B0B10]">{user.registerNumber}</span>) and Roll
            Number (<span className="font-mono font-bold text-[#2B0B10]">{user.rollNumber}</span>) have
            been assigned and are awaiting administrator approval.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="btn-smooth px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
          >
            View My Dashboard
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setSubmitting(true);

    try {
      const res = await apiRequest<{ user: AppUser; message: string }>('/api/register', {
        method: 'POST',
        requireAuth: true,
        body: {
          fullName: fullName.trim(),
        },
      });
      setSuccessMessage(res.message);
      await refreshProfile();
      setTimeout(() => {
        onNavigate('live');
      }, 1100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
      <div className="crimson-card rounded-[28px] overflow-hidden text-[#2B0B10]">
        <div className="crimson-panel px-8 py-7 text-white border-b border-white/15">
          <p className="text-xs font-bold uppercase tracking-widest text-[#FFB3BD]">
            SodaCraftTamil Community Member Setup
          </p>
          <h1 className="font-display text-3xl font-bold uppercase mt-1 text-white">
            Complete Your Registration
          </h1>
          <p className="text-sm text-[#FFF5F5]/85 mt-1">
            Confirm your profile to automatically generate your unique community Register Number and Roll Number.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          {user.status === 'rejected' && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-700" />
              <span>Your previous registration was declined. You may resubmit below or contact an administrator.</span>
            </div>
          )}

          {/* Google Account Read-Only Identity */}
          <div className="flex items-center gap-4 p-4 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15">
            {user.photoUrl ? (
              <img
                src={user.photoUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-xl object-cover border border-[#7C1826]/20"
              />
            ) : (
              <div className="w-14 h-14 rounded-xl bg-[#7C1826] text-white font-display font-bold text-xl flex items-center justify-center">
                {user.fullName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-[#7C1826]">
                Verified Google Account
              </p>
              <p className="font-display text-lg font-bold uppercase text-[#2B0B10] truncate">
                {user.fullName}
              </p>
              <p className="text-xs text-[#6E1420]/75 truncate">{user.email}</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="reg-fullname" className="block text-xs font-bold uppercase text-[#6E1420] mb-1.5">
                Full Name
              </label>
              <input
                id="reg-fullname"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-[#7C1826]/20 bg-white text-sm text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-bold uppercase text-[#6E1420] mb-1.5">
                Gmail Address (Locked from Google)
              </label>
              <div className="relative">
                <input
                  id="reg-email"
                  type="email"
                  readOnly
                  value={user.email}
                  className="w-full px-4 py-3 rounded-xl border border-[#7C1826]/15 bg-[#FDF4F4] text-sm text-[#6E1420]/80 pr-10"
                />
                <Lock className="w-4 h-4 text-[#6E1420]/50 absolute right-3.5 top-3.5" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-number" className="block text-xs font-bold uppercase text-[#6E1420] mb-1.5">
                  Register Number (Auto-Generated)
                </label>
                <div className="relative">
                  <input
                    id="reg-number"
                    type="text"
                    readOnly
                    value={user.registerNumber || 'Auto-assigned on submit'}
                    className="w-full px-4 py-3 rounded-xl border border-[#7C1826]/15 bg-[#FDF4F4] text-xs font-mono text-[#6E1420]/80 pr-10"
                  />
                  <Lock className="w-4 h-4 text-[#6E1420]/50 absolute right-3.5 top-3.5" />
                </div>
              </div>

              <div>
                <label htmlFor="roll-number" className="block text-xs font-bold uppercase text-[#6E1420] mb-1.5">
                  Roll Number (Auto-Generated)
                </label>
                <div className="relative">
                  <input
                    id="roll-number"
                    type="text"
                    readOnly
                    value={user.rollNumber || 'Auto-assigned on submit'}
                    className="w-full px-4 py-3 rounded-xl border border-[#7C1826]/15 bg-[#FDF4F4] text-xs font-mono text-[#6E1420]/80 pr-10"
                  />
                  <Lock className="w-4 h-4 text-[#6E1420]/50 absolute right-3.5 top-3.5" />
                </div>
              </div>
            </div>

            <p className="text-xs text-[#6E1420]/75 leading-relaxed">
              Your Register Number and Roll Number are automatically generated by the server to guarantee uniqueness. Only an administrator can edit them after registration.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-700" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>{successMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-smooth w-full py-3.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Generating Community IDs...' : 'Complete Registration & Generate IDs'}
          </button>
        </form>
      </div>
    </div>
  );
}
