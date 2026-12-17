import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, Compass, ShieldCheck } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50/60 via-white to-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link to="/" className="flex items-center gap-2.5 text-xl font-bold text-slate-900">
            <BrandLogo className="h-8 w-8" />
            <span>ShareSpace</span>
          </Link>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Go to Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16">
        <section className="mx-auto max-w-3xl text-center">
          <span className="inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            Community Resource Sharing Platform
          </span>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Borrow what you need. Share what you own.
          </h1>
          <p className="mt-4 text-base text-slate-600 sm:text-lg">
            ShareSpace connects college students, faculty, and residential communities to share
            calculators, textbooks, tools, sports gear, and electronics—with conflict-free date
            bookings and transparent return tracking.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-4">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                Open Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
                >
                  Get Started — Sign Up <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Login to Account
                </Link>
              </>
            )}
          </div>
        </section>

        <section className="mt-16 grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md">
            <div className="inline-flex rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
              <Compass className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">1. Discover Resources</h2>
            <p className="mt-2 text-sm text-slate-600">
              Search and filter community-listed items by category, condition, location, and live
              availability.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md">
            <div className="inline-flex rounded-lg bg-emerald-50 p-2.5 text-emerald-600">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">2. Conflict-Free Booking</h2>
            <p className="mt-2 text-sm text-slate-600">
              Request dates with automatic overlap protection and transactional owner approval so
              two people never double-book.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-200 hover:shadow-md">
            <div className="inline-flex rounded-lg bg-amber-50 p-2.5 text-amber-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">3. Tracked Returns</h2>
            <p className="mt-2 text-sm text-slate-600">
              Full borrowing lifecycle from approval to pickup, return initiation, and owner
              confirmation with instant notifications.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
