import React, { useCallback, useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadAuthenticatedCsv } from '../lib/api';
import { subscribeToUserAttendanceRecords } from '../lib/firebaseBackend';
import type { AttendanceRecord } from '../types/app';

export function HistoryView() {
  const { user, firebaseUser, loading: authLoading, signInWithGoogle, authBusy } = useAuth();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [downloading, setDownloading] = useState(false);

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    params.set('sort', sort);
    return params.toString();
  }, [search, fromDate, toDate, sort]);

  const fetchHistory = useCallback(
    (silent = false) => {
      if (!user || !firebaseUser) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      apiRequest<{ records: AttendanceRecord[] }>(`/api/attendance/history?${buildQuery()}`, {
        requireAuth: true,
      })
        .then((res) => setRecords(res.records))
        .catch(() => {})
        .finally(() => {
          if (!silent) setLoading(false);
        });
    },
    [user, firebaseUser, buildQuery]
  );

  useEffect(() => {
    fetchHistory(false);
  }, [fetchHistory]);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const unsub = subscribeToUserAttendanceRecords(firebaseUser.uid, () => {
      fetchHistory(true);
    });
    return () => unsub();
  }, [firebaseUser?.uid, fetchHistory]);

  const handleDownloadReport = async () => {
    setDownloading(true);
    try {
      await downloadAuthenticatedCsv(
        `/api/attendance/history?${buildQuery()}&format=csv`,
        'sodacrafttamil-attendance-report.csv'
      );
    } finally {
      setDownloading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="crimson-card rounded-[28px] p-8 text-center text-[#2B0B10] space-y-3">
          <div className="w-10 h-10 rounded-full border-2 border-[#7C1826]/25 border-t-[#7C1826] animate-spin mx-auto" />
          <p className="text-sm font-semibold text-[#6E1420]">Restoring your session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="crimson-card rounded-[28px] p-8 text-center text-[#2B0B10] space-y-4">
          <h1 className="font-display text-2xl font-bold uppercase text-[#6E1420]">Sign In Required</h1>
          <p className="text-sm text-[#6E1420]/80">
            Sign in with your account to access your personal attendance history.
          </p>
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void signInWithGoogle()}
            className="btn-smooth inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-60 cursor-pointer"
          >
            <span>{authBusy ? 'Signing in...' : 'Sign in with YouTube'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6 text-[#2B0B10]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#7C1826]">
            Verified Member Log
          </p>
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight text-[#2B0B10] mt-1">
            Attendance History
          </h1>
        </div>

        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownloadReport()}
          className="btn-smooth inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-60 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 text-white" />
          <span>{downloading ? 'Preparing CSV...' : 'Download Personal Report'}</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="crimson-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[#2B0B10]">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6E1420]/55 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search livestream title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
          />
        </div>

        <input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-sm text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
        />

        <input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-sm text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
        />

        <select
          aria-label="Sort attendance history"
          value={sort}
          onChange={(e) => setSort(e.target.value as 'newest' | 'oldest' | 'title')}
          className="px-4 py-2.5 rounded-xl border border-[#7C1826]/20 text-sm text-[#2B0B10] bg-white focus:outline-none focus:border-[#7C1826]"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="title">Livestream Title (A–Z)</option>
        </select>
      </div>

      {/* History Table */}
      <div className="crimson-card rounded-[24px] overflow-hidden text-[#2B0B10]">
        {loading ? (
          <div className="p-8 text-sm text-[#6E1420]/75">Loading attendance records...</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6E1420]/75">
            No attendance records match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#7C1826]/12 text-xs font-bold uppercase text-[#6E1420]/70 bg-[#FDF4F4]/60">
                  <th className="py-3.5 px-6">S.No</th>
                  <th className="py-3.5 px-4">Livestream Title</th>
                  <th className="py-3.5 px-4">Livestream Date</th>
                  <th className="py-3.5 px-4">Attendance Timestamp</th>
                  <th className="py-3.5 px-6 text-right">Attendance Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#7C1826]/10 text-sm">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#FDF4F4]/70">
                    <td className="py-3.5 px-6 font-mono text-xs text-[#6E1420]/70 tabular-nums">
                      {rec.serialNumber}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#2B0B10]">{rec.title}</td>
                    <td className="py-3.5 px-4 text-xs text-[#6E1420]/80 tabular-nums whitespace-nowrap">
                      {new Date(rec.streamDate).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-[#6E1420]/80 tabular-nums whitespace-nowrap">
                      {new Date(rec.markedAt).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-6 text-right text-xs font-bold text-emerald-700 whitespace-nowrap">
                      {rec.status || 'Verified Present'} (+{rec.pointsAwarded} pts)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
