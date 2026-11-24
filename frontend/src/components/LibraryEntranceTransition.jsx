import { useEffect, useState, useRef } from "react";
import { BookOpen, Sparkles, Library, ArrowRight, X } from "lucide-react";

/**
 * LibraryEntranceTransition
 * Creates an immersive entrance animation with emerald & amber glow effects,
 * floating magical book icons, and an opening portal when non-librarian users
 * (Students, Teachers, Management) visit the Library.
 */
export default function LibraryEntranceTransition({ onComplete, title = "Entering Drishya Central Library" }) {
  const [stage, setStage] = useState(0); // 0: start/closed, 1: opening/glow, 2: fadeout
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    // Stage 1: Book opens and glowing portal activates after 150ms
    const timer1 = setTimeout(() => setStage(1), 150);
    // Stage 2: Portal fadeout after 900ms
    const timer2 = setTimeout(() => setStage(2), 900);
    // Complete and unmount after 1200ms
    const timer3 = setTimeout(() => {
      onCompleteRef.current?.();
    }, 1200);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, []); // Run ONCE on mount so parent re-renders never get it stuck!

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-slate-950 transition-opacity duration-500 ${
        stage === 2 ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Dynamic Ambient Background Glows - Green & Orange */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className={`absolute top-1/4 left-1/3 size-[500px] -translate-x-1/2 rounded-full bg-emerald-500/20 blur-[130px] transition-all duration-1000 ${
            stage >= 1 ? "scale-150 opacity-100" : "scale-75 opacity-40"
          }`}
        />
        <div
          className={`absolute bottom-1/4 right-1/3 size-[500px] translate-x-1/2 rounded-full bg-amber-500/20 blur-[140px] transition-all duration-1000 ${
            stage >= 1 ? "scale-150 opacity-100" : "scale-75 opacity-40"
          }`}
        />
        <div className="absolute inset-0 bg-[radial-gradient(#10b98115_1px,transparent_1px)] [background-size:24px_24px]" />
      </div>

      {/* Center 3D Book Portal Animation */}
      <div className="relative z-10 flex flex-col items-center px-4 text-center">
        {/* Animated Icon Container */}
        <div className="relative mb-6">
          <div
            className={`absolute -inset-4 rounded-full bg-linear-to-r from-emerald-500/30 to-amber-500/30 blur-xl transition-all duration-700 ${
              stage >= 1 ? "scale-125 opacity-100 animate-pulse" : "scale-90 opacity-20"
            }`}
          />
          <div
            className={`relative flex size-24 sm:size-28 items-center justify-center rounded-3xl border border-emerald-500/40 bg-slate-900/90 shadow-2xl shadow-emerald-500/20 backdrop-blur-xl transition-all duration-700 ${
              stage >= 1 ? "scale-110 rotate-0" : "scale-90 -rotate-6"
            }`}
          >
            <Library
              className={`size-12 sm:size-14 text-emerald-400 transition-all duration-500 ${
                stage >= 1 ? "text-amber-400 scale-105" : "text-emerald-400"
              }`}
            />
            {/* Sparkle badge */}
            <span className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-linear-to-br from-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/40 animate-bounce">
              <Sparkles size={14} />
            </span>
          </div>
        </div>

        {/* Title and Subtitle with glowing gradient text */}
        <div className="max-w-md space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
            <span className="size-2 rounded-full bg-emerald-400 animate-ping" />
            Digital Knowledge Center
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            <span className="bg-linear-to-r from-emerald-300 via-teal-200 to-amber-300 bg-clip-text text-transparent">
              {title}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Connecting students & faculty to boundless learning resources
          </p>
        </div>

        {/* Progress Bar / Door Loading Indicator */}
        <div className="mt-8 w-56 sm:w-64">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800 border border-slate-700/50">
            <div
              className={`h-full bg-linear-to-r from-emerald-500 via-teal-400 to-amber-500 transition-all duration-1000 ease-out rounded-full ${
                stage === 0 ? "w-1/6" : stage === 1 ? "w-5/6" : "w-full"
              }`}
            />
          </div>
        </div>

        {/* Close and Skip button for quick dismiss */}
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => onCompleteRef.current?.()}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/80 px-4 py-1.5 text-xs font-semibold text-slate-300 hover:border-emerald-500/50 hover:bg-slate-800 hover:text-white transition-all shadow-xs cursor-pointer"
          >
            <span>Skip transition</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* Top right direct dismiss */}
      <button
        type="button"
        onClick={() => onCompleteRef.current?.()}
        aria-label="Close transition"
        className="absolute top-5 right-5 z-20 rounded-full border border-slate-800 bg-slate-900/80 p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
      >
        <X size={18} />
      </button>
    </div>
  );
}
