import { useEffect, useState } from "react";
import { ShieldCheck, Wallet, Wrench } from "lucide-react";
import { Logo } from "./Logo";
import luxuryModernHouseImg from "../assets/luxury_modern_house.png";
import modernVillaImg from "../assets/modern_villa.png";
import skylineApartmentImg from "../assets/skyline_apartment.png";
import estateScapeImg from "../assets/estate_scape.png";
import darkModernVillaImg from "../assets/dark_modern_villa.png";
import darkModernVillaV2Img from "../assets/dark_modern_villa_v2.png";

const SLIDES = [
  { src: luxuryModernHouseImg, caption: "Katampe, Abuja", alt: "Contemporary detached home in Katampe, Abuja" },
  { src: modernVillaImg, caption: "Kuje, Abuja", alt: "Modern terrace residences at Palm City, Kuje" },
  { src: skylineApartmentImg, caption: "Lekki Phase 1, Lagos", alt: "Luxury duplex residence in Lekki Phase 1, Lagos" },
  { src: estateScapeImg, caption: "Gwagwalada, Abuja", alt: "Gated residential estate courtyard in Gwagwalada" },
  { src: darkModernVillaImg, caption: "Wuse II, Abuja", alt: "Executive terrace home in Wuse II, Abuja" },
  { src: darkModernVillaV2Img, caption: "Maitama, Abuja", alt: "Architectural villa in Maitama, Abuja" },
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

  return (
    <>
      {/* Mobile slim 160px showcase */}
      <div className="lg:hidden relative h-40 w-full overflow-hidden bg-[var(--lodale-sidebar-bg)]">
        {SLIDES.map((s, idx) => {
          const active = idx === index;
          const isNext = idx === (index + 1) % SLIDES.length;
          return (
            <img
              key={s.caption}
              src={s.src}
              alt={s.alt}
              loading={active || isNext ? "eager" : "lazy"}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                active ? "opacity-100" : "opacity-0"
              }`}
            />
          );
        })}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/20" />
        <div className="relative z-10 flex h-full flex-col justify-between p-4 text-white">
          <Logo variant="white" />
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="font-display text-lg font-bold leading-snug">{headline}</p>
              <p className="text-[11px] text-white/80">{SLIDES[index].caption}</p>
            </div>
            <div className="flex items-center gap-1">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.caption}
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

      {/* Desktop left half */}
      <aside className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-[var(--lodale-sidebar-bg)] text-white min-h-screen">
        {SLIDES.map((s, idx) => {
          const active = idx === index;
          const isNext = idx === (index + 1) % SLIDES.length;
          return (
            <img
              key={s.caption}
              src={s.src}
              alt={s.alt}
              loading={active || isNext ? "eager" : "lazy"}
              className={`absolute inset-0 h-full w-full object-cover transition-all duration-1000 ${
                active
                  ? reducedMotion
                    ? "opacity-100 scale-100"
                    : "opacity-100 scale-105"
                  : "opacity-0 scale-100"
              }`}
            />
          );
        })}
        <div className="absolute inset-0 bg-gradient-to-t from-[#07130D]/95 via-[#07130D]/55 to-[#07130D]/30" />

        <div className="relative z-10 flex flex-col justify-between p-10 w-full">
          <div className="flex items-center justify-between">
            <Logo variant="white" />
            <span className="rounded-full bg-black/40 backdrop-blur px-3 py-1 text-xs font-medium text-white/90">
              {SLIDES[index].caption}
            </span>
          </div>

          <div className="space-y-5 max-w-md">
            <h2 className="font-display text-3xl font-bold leading-tight text-white">
              {headline}
            </h2>
            <p className="text-sm text-white/80 leading-relaxed">{subtitle}</p>
            <div className="grid grid-cols-3 gap-2 pt-1">
              {BENEFITS.map((b) => {
                const Icon = b.icon;
                return (
                  <div
                    key={b.label}
                    className="flex items-center gap-1.5 rounded-[12px] bg-white/10 backdrop-blur px-2.5 py-2 text-xs font-medium text-white"
                  >
                    <Icon className="h-3.5 w-3.5 text-[var(--lodale-accent)] shrink-0" aria-hidden="true" />
                    <span className="truncate">{b.label}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-1.5">
                {SLIDES.map((s, idx) => (
                  <button
                    key={s.caption}
                    type="button"
                    aria-label={`Show ${s.caption}`}
                    onClick={() => setIndex(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === index ? "w-6 bg-[var(--lodale-accent)]" : "w-1.5 bg-white/45 hover:bg-white/70"
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs text-white/60">© {new Date().getFullYear()} Lodale Nigeria</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
