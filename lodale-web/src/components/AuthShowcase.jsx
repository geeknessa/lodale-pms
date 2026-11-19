import { useEffect, useState } from "react";
import { ShieldCheck, Wallet, Wrench } from "lucide-react";
import { Logo } from "./Logo";

const SLIDES = [
  { src: "/auth/house-1.jpg", caption: "Katampe, Abuja", alt: "Contemporary detached residence with warm architectural lighting" },
  { src: "/auth/house-2.jpg", caption: "Maitama, Abuja", alt: "Modern residential home with clean glass facade and landscaped garden" },
  { src: "/auth/house-3.jpg", caption: "Lekki Phase 1, Lagos", alt: "Bright contemporary home exterior with courtyard" },
  { src: "/auth/house-4.jpg", caption: "Wuse II, Abuja", alt: "Modern architectural villa with terrace and pool" },
  { src: "/auth/house-5.jpg", caption: "Ikoyi, Lagos", alt: "Evening view of a contemporary residential home" },
];

const BENEFITS = [
  { icon: ShieldCheck, label: "Verified people" },
  { icon: Wallet, label: "Rent tracked" },
  { icon: Wrench, label: "Repairs handled" },
];

export default function AuthShowcase({
  headline = "Quality homes. Clear records.",
  subtitle = "Verified landlords, managers, and tenants managing Nigerian rentals in one place.",
}) {
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(Boolean(mq?.matches));
    update();
    mq?.addEventListener?.("change", update);
    return () => mq?.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    const intervalMs = reducedMotion ? 12000 : 6000;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % SLIDES.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  useEffect(() => {
    const nextSlide = SLIDES[(index + 1) % SLIDES.length];
    const img = new window.Image();
    img.src = nextSlide.src;
  }, [index]);

  const current = SLIDES[index];

  return (
    <>
      {/* Mobile slim 160px showcase */}
      <div className="lg:hidden relative h-40 w-full overflow-hidden bg-[var(--lodale-sidebar-bg)]">
        <img
          key={current.src}
          src={current.src}
          alt={current.alt}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1912]/90 via-[#0B1912]/40 to-black/25" />
        <div className="absolute inset-0 z-10 flex flex-col justify-between p-4 text-white">
          <Logo variant="white" />
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="font-display text-lg font-bold leading-snug truncate">{headline}</p>
              <p className="text-[11px] text-white/80">{current.caption}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.src}
                  type="button"
                  aria-label={`Show photo ${idx + 1}`}
                  onClick={() => setIndex(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === index ? "w-4 bg-[var(--lodale-accent)]" : "w-1.5 bg-white/45"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop left half: clean photo upper frame + crisp writeup below */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col bg-[var(--lodale-sidebar-bg)] text-white min-h-screen overflow-hidden">
        {/* Clean single-image photo frame */}
        <div className="relative flex-1 min-h-[340px] w-full overflow-hidden">
          <img
            key={current.src}
            src={current.src}
            alt={current.alt}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-[var(--lodale-sidebar-bg)]" />
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between p-8">
            <Logo variant="white" />
            <span className="rounded-full bg-black/45 backdrop-blur px-3 py-1 text-xs font-medium text-white/95">
              {current.caption}
            </span>
          </div>
        </div>

        {/* Clean Lodale writeup below the photo */}
        <div className="relative z-10 bg-[var(--lodale-sidebar-bg)] px-10 pb-10 pt-4 space-y-5">
          <div className="space-y-2.5 max-w-md">
            <h2 className="font-display text-3xl font-bold leading-tight text-white">
              {headline}
            </h2>
            <p className="text-sm text-white/80 leading-relaxed">{subtitle}</p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {BENEFITS.map((b) => {
              const Icon = b.icon;
              return (
                <div
                  key={b.label}
                  className="flex items-center gap-1.5 rounded-[12px] bg-white/10 px-2.5 py-2 text-xs font-medium text-white"
                >
                  <Icon className="h-3.5 w-3.5 text-[var(--lodale-accent)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{b.label}</span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <div className="flex items-center gap-1.5">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.src}
                  type="button"
                  aria-label={`Show ${s.caption}`}
                  onClick={() => setIndex(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === index ? "w-6 bg-[var(--lodale-accent)]" : "w-1.5 bg-white/40 hover:bg-white/70"
                  }`}
                />
              ))}
            </div>
            <span className="text-xs text-white/60">© {new Date().getFullYear()} Lodale Nigeria</span>
          </div>
        </div>
      </aside>
    </>
  );
}
