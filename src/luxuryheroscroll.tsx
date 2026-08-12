/**
 * LuxuryHeroScroll.tsx
 * ---------------------------------------------------------------------------
 */

import React, { useEffect, useRef, useState } from "react";
import {
  useScroll,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  motion,
  type MotionValue,
} from "framer-motion";

/* -------------------------------------------------------------------------- */
/*  Content                                                                   */
/* -------------------------------------------------------------------------- */

/** Full 50-frame sequence, matching the original HTML's embedded film strip. */
const FRAMES: string[] = Array.from(
  { length: 50 },
  (_, i) => `/frames/f_${String(i + 1).padStart(3, "0")}.jpg`
);

interface Caption {
  eyebrow: string;
  title: React.ReactNode;
  sub: string;
}

const CAPTIONS: Caption[] = [
  {
    eyebrow: "Private Listing  /  No. 04",
    title: (
      <>
        A home that reveals
        <br />
        <em>itself</em>
      </>
    ),
    sub: "Begin at the facade.",
  },
  {
    eyebrow: "Arriving",
    title: (
      <>
        Cross the <em>threshold</em>
      </>
    ),
    sub: "Solid walnut, concealed hardware.",
  },
  {
    eyebrow: "Inside",
    title: (
      <>
        Arrive in the <em>great room</em>
      </>
    ),
    sub: "Double-height ceiling, linear fireplace.",
  },
];

const RAIL_LABELS = ["Arrival", "Threshold", "Within"] as const;

/** Progress thirds, matching the original's `stageRanges`. */
const STAGE_RANGES: [number, number][] = [
  [0, 0.33],
  [0.33, 0.66],
  [0.66, 1.0],
];

const SPECS = [
  { num: "5", label: "Bedrooms" },
  { num: "6.5", label: "Bathrooms" },
  { num: "7,240", label: "Square Feet" },
  { num: "0.62", label: "Acre Lot" },
];

/* -------------------------------------------------------------------------- */
/*  Frame preloading                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Preloads every frame once, mirroring the HTML's `FRAMES.map(...)` loader.
 * Exposes an imperative image array (for canvas drawing) plus a `ready`
 * flag that flips true once every frame has finished loading — this is
 * what drives the loader overlay's fade-out, same as
 * `if (loadedCount === total) loader.classList.add('hidden')`.
 */
function useFramePreloader(frames: string[]) {
  const imagesRef = useRef<HTMLImageElement[]>([]);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let loadedCount = 0;
    const total = frames.length;
    const imgs: HTMLImageElement[] = new Array(total);

    frames.forEach((src, i) => {
      const img = new Image();
      img.onload = () => {
        loadedCount += 1;
        if (i === 0) setFirstFrameReady(true);
        if (loadedCount === total) setReady(true);
      };
      img.src = src;
      imgs[i] = img;
    });

    imagesRef.current = imgs;
  }, [frames]);

  return { imagesRef, firstFrameReady, ready };
}

/* -------------------------------------------------------------------------- */
/*  Loader overlay                                                           */
/* -------------------------------------------------------------------------- */

function Loader({ hidden }: { hidden: boolean }) {
  return (
    <div
      className="fixed inset-0 z-[999] flex flex-col items-center justify-center gap-[18px] bg-ink"
      style={{
        opacity: hidden ? 0 : 1,
        pointerEvents: hidden ? "none" : "auto",
        transition: "opacity 0.8s ease",
      }}
    >
      <div className="relative h-[34px] w-[34px] rotate-45 border border-brass">
        <div className="absolute inset-2 border border-brass-bright opacity-60" />
      </div>
      <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-stone-dim">
        Preparing walkthrough
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Canvas frame-scrubber — cover-fit, DPR-aware, imperative draw (no CSS    */
/*  crossfade), matching the original's draw/scale algorithm exactly        */
/* -------------------------------------------------------------------------- */

function FrameCanvas({
  progress,
  imagesRef,
  ready,
  reducedMotion,
}: {
  progress: MotionValue<number>;
  imagesRef: React.MutableRefObject<HTMLImageElement[]>;
  ready: boolean;
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const currentFrameRef = useRef(0);

  const sizeCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
  };

  const drawCover = (img: HTMLImageElement | undefined) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !img || !img.complete || !img.naturalWidth) return;
    const cw = canvas.width;
    const ch = canvas.height;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = Math.max(cw / iw, ch / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(img, dx, dy, dw, dh);
  };

  const render = () => drawCover(imagesRef.current[currentFrameRef.current]);

  // Initial size + resize handling.
  useEffect(() => {
    sizeCanvas();
    const handleResize = () => {
      sizeCanvas();
      render();
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Paint frame 0 as soon as it's available, and once everything is ready,
  // sync to whatever the current scroll position already implies (matching
  // the HTML's `onScroll()` call right after the loader hides).
  useEffect(() => {
    if (!ready) {
      render();
      return;
    }
    if (reducedMotion) {
      currentFrameRef.current = imagesRef.current.length - 1;
      render();
      return;
    }
    const total = imagesRef.current.length;
    const i = Math.min(total - 1, Math.floor(progress.get() * (total - 1)));
    currentFrameRef.current = i;
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, reducedMotion]);

  useMotionValueEvent(progress, "change", (v) => {
    if (!ready || reducedMotion) return;
    const total = imagesRef.current.length;
    const i = Math.min(total - 1, Math.floor(v * (total - 1)));
    currentFrameRef.current = i;
    render();
  });

  return (
    <canvas
      ref={canvasRef}
      id="scrub-canvas"
      className="absolute inset-0 block h-full w-full"
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Captions — cross-fade based on which progress third is active            */
/* -------------------------------------------------------------------------- */

function stageForProgress(p: number): number {
  if (p < STAGE_RANGES[0][1]) return 0;
  if (p < STAGE_RANGES[1][1]) return 1;
  return 2;
}

function useCurrentStage(progress: MotionValue<number>, reducedMotion: boolean) {
  const [stage, setStage] = useState(0);

  useMotionValueEvent(progress, "change", (v) => {
    if (reducedMotion) return;
    const next = stageForProgress(v);
    setStage((prev) => (prev === next ? prev : next));
  });

  useEffect(() => {
    if (reducedMotion) setStage(2);
  }, [reducedMotion]);

  return stage;
}

function HeroCaptions({
  progress,
  reducedMotion,
}: {
  progress: MotionValue<number>;
  reducedMotion: boolean;
}) {
  const activeStage = useCurrentStage(progress, reducedMotion);

  return (
    <div
      className="absolute left-[clamp(24px,7vw,88px)] top-1/2 z-[3] h-[200px] w-[min(88%,560px)] -translate-y-1/2 text-left text-stone
                 max-[720px]:top-auto max-[720px]:bottom-[120px] max-[720px]:translate-y-0"
    >
      {CAPTIONS.map((c, i) => (
        <div
          key={i}
          className="pointer-events-none absolute inset-0 flex flex-col items-start justify-center"
          style={{
            opacity: i === activeStage ? 1 : 0,
            transform: i === activeStage ? "translateY(0)" : "translateY(14px)",
            transition: "opacity 0.6s ease, transform 0.6s ease",
          }}
        >
          <div className="mb-5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-brass-bright">
            {c.eyebrow}
          </div>
          <h1 className="font-serif text-[clamp(2.1rem,5vw,4.1rem)] font-[340] leading-[1.05] [&_em]:font-light [&_em]:italic [&_em]:text-brass-bright">
            {c.title}
          </h1>
          <p className="mt-[18px] text-[0.92rem] font-light text-stone-dim">
            {c.sub}
          </p>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Scroll cue — "Scroll to enter", fades once progress > 0.04               */
/* -------------------------------------------------------------------------- */

function ScrollCue({
  progress,
  reducedMotion,
}: {
  progress: MotionValue<number>;
  reducedMotion: boolean;
}) {
  const [visible, setVisible] = useState(true);

  useMotionValueEvent(progress, "change", (v) => {
    if (reducedMotion) return;
    setVisible(!(v > 0.04));
  });

  useEffect(() => {
    if (reducedMotion) setVisible(false);
  }, [reducedMotion]);

  return (
    <div
      className="absolute bottom-10 left-10 z-[3] flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.14em] text-stone-dim"
      style={{ opacity: visible ? 1 : 0, transition: "opacity 0.5s ease" }}
    >
      <span>Scroll to enter</span>
      <span
        className="h-10 w-px bg-gradient-to-b from-brass-bright to-transparent"
        style={{
          animation: reducedMotion ? "none" : "pulse-line 2.4s ease-in-out infinite",
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Threshold rail — right-side progress line + 3 stage nodes.               */
/*  Fill height is a MotionValue transform (no re-render per scroll tick).   */
/*  Per-stage "active" is cumulative — `progress >= start - 0.001` — same    */
/*  as the source, so it isn't mutually exclusive with the caption stage.    */
/* -------------------------------------------------------------------------- */

function useRailActive(progress: MotionValue<number>, index: number, reducedMotion: boolean) {
  const [active, setActive] = useState(index === 0);

  useMotionValueEvent(progress, "change", (v) => {
    if (reducedMotion) return;
    const isActive = v >= STAGE_RANGES[index][0] - 0.001;
    setActive((prev) => (prev === isActive ? prev : isActive));
  });

  useEffect(() => {
    if (reducedMotion) setActive(true);
  }, [reducedMotion]);

  return active;
}

function RailStage({
  progress,
  index,
  reducedMotion,
}: {
  progress: MotionValue<number>;
  index: number;
  reducedMotion: boolean;
}) {
  const active = useRailActive(progress, index, reducedMotion);

  return (
    <div className="relative flex items-center gap-3.5 py-4">
      <span
        className="whitespace-nowrap font-mono text-[10px]"
        style={{
          color: active ? "#ede9e2" /* stone */ : "#767d82" /* slate */,
          transition: "color 0.5s ease, letter-spacing 0.5s ease",
        }}
      >
        {RAIL_LABELS[index]}
      </span>
      <span
        className="h-[7px] w-[7px] flex-none rounded-full border"
        style={{
          background: active ? "#cba86a" : "transparent",
          borderColor: active ? "#cba86a" : "#767d82",
          boxShadow: active ? "0 0 0 4px rgba(203,168,106,0.16)" : "none",
          transition: "all 0.5s ease",
        }}
      />
    </div>
  );
}

function ThresholdRail({
  progress,
  reducedMotion,
}: {
  progress: MotionValue<number>;
  reducedMotion: boolean;
}) {
  const fillHeight = useTransform(progress, (v) =>
    reducedMotion ? "100%" : `${Math.min(1, Math.max(0, v)) * 100}%`
  );

  return (
    <div className="absolute right-[clamp(20px,4vw,64px)] top-1/2 z-[4] flex -translate-y-1/2 flex-col items-end max-[720px]:hidden">
      <div className="absolute bottom-4 right-[3px] top-4 w-px bg-[rgba(118,125,130,0.35)]" />
      <motion.div
        className="absolute right-[3px] top-4 w-px bg-brass-bright"
        style={{ height: fillHeight, transition: "height 0.1s linear" }}
      />
      {RAIL_LABELS.map((_, i) => (
        <RailStage key={i} progress={progress} index={i} reducedMotion={reducedMotion} />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Static overlays (veil + side-fade gradients, ported from the CSS)        */
/* -------------------------------------------------------------------------- */

function HeroVeil() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-[1]"
      style={{
        background:
          "linear-gradient(180deg, rgba(20,24,28,0.55) 0%, rgba(20,24,28,0.05) 30%, rgba(20,24,28,0.05) 70%, rgba(20,24,28,0.7) 100%)",
      }}
    />
  );
}

function HeroSideFade() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-[2]
                 max-[720px]:[background:linear-gradient(180deg,rgba(20,24,28,0.15)_0%,rgba(20,24,28,0.2)_40%,rgba(20,24,28,0.88)_100%)]"
      style={{
        background:
          "linear-gradient(90deg, rgba(20,24,28,0.86) 0%, rgba(20,24,28,0.58) 30%, rgba(20,24,28,0.18) 56%, transparent 74%)",
      }}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  The pinned scroll-driven hero                                            */
/* -------------------------------------------------------------------------- */

function ScrubbingHero({
  progress,
  imagesRef,
  ready,
  reducedMotion,
}: {
  progress: MotionValue<number>;
  imagesRef: React.MutableRefObject<HTMLImageElement[]>;
  ready: boolean;
  reducedMotion: boolean;
}) {
  return (
    <div className="sticky top-0 h-screen w-full overflow-hidden bg-ink">
      <FrameCanvas
        progress={progress}
        imagesRef={imagesRef}
        ready={ready}
        reducedMotion={reducedMotion}
      />
      <HeroVeil />
      <HeroSideFade />
      <HeroCaptions progress={progress} reducedMotion={reducedMotion} />
      <ScrollCue progress={progress} reducedMotion={reducedMotion} />
      <ThresholdRail progress={progress} reducedMotion={reducedMotion} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Intro / specs section                                                    */
/* -------------------------------------------------------------------------- */

function IntroSection() {
  return (
    <section className="mx-auto grid max-w-[1180px] grid-cols-1 gap-[60px] bg-stone px-[8vw] pb-[100px] pt-[min(14vw,140px)] text-ink">
      <div>
        <div className="mb-[26px] flex items-center gap-3.5 font-mono text-[11px] text-brass before:h-px before:w-[34px] before:bg-brass before:content-['']">
          The Meridian House
        </div>
        <h2 className="max-w-[14ch] font-serif text-[clamp(2rem,4vw,3.4rem)] font-normal leading-[1.08]">
          Considered from the driveway to the hearth
        </h2>
        <p className="mt-[26px] max-w-[52ch] text-[1.02rem] font-light leading-[1.75] text-[#3c4247]">
          Set behind a stone and cedar facade, the house unfolds in a single
          deliberate sequence — motor court, entry hall, and a double-height
          living room anchored by a linear fireplace. Every room was planned
          around how it is first seen.
        </p>
      </div>

      <div className="grid grid-cols-4 border-t border-stone-dim max-[760px]:grid-cols-2">
        {SPECS.map((spec, i) => (
          <div
            key={spec.label}
            className={`border-l border-stone-dim px-[22px] pt-7 first:border-l-0
                        max-[760px]:pt-[22px] max-[760px]:odd:border-l-0
                        max-[760px]:border-l-0 max-[760px]:border-t`}
          >
            <div className="font-serif text-[clamp(1.6rem,2.6vw,2.3rem)] font-normal">
              {spec.num}
            </div>
            <div className="mt-2.5 font-mono text-[10px] text-slate">
              {spec.label}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  CTA section + footer                                                     */
/* -------------------------------------------------------------------------- */

function CtaSection() {
  return (
    <section className="bg-ink px-[8vw] py-[min(12vw,120px)] text-center text-stone">
      <h2 className="mx-auto max-w-[16ch] font-serif text-[clamp(1.8rem,3.6vw,3rem)] font-[340]">
        Step inside <em className="font-light italic text-brass-bright">in person</em>
      </h2>
      <p className="mt-5 font-mono text-[0.98rem] font-light text-stone-dim">
        Private viewings by appointment
      </p>
      <a
        href="#"
        className="mt-11 inline-block border border-brass-bright px-10 py-[17px] font-mono text-[11px] uppercase tracking-[0.18em] text-stone no-underline transition-colors duration-[350ms] hover:bg-brass-bright hover:text-ink"
      >
        Schedule a viewing
      </a>
      <footer className="mx-auto mt-20 flex max-w-[900px] flex-wrap justify-between gap-3.5 border-t border-[rgba(237,233,226,0.14)] pt-[26px] font-mono text-[10px] text-slate">
        <span>The Meridian House</span>
        <span>Offered by inquiry — Principal Agent</span>
        <span>Sales gallery by appointment</span>
      </footer>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Root export                                                              */
/* -------------------------------------------------------------------------- */

export default function LuxuryHeroScroll() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = !!prefersReducedMotion;

  const { imagesRef, ready } = useFramePreloader(FRAMES);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  return (
    <main className="bg-stone font-sans text-ink selection:bg-brass selection:text-ink">
      <Loader hidden={ready} />

      <section ref={sectionRef} className="relative h-[420vh]">
        <ScrubbingHero
          progress={scrollYProgress}
          imagesRef={imagesRef}
          ready={ready}
          reducedMotion={reducedMotion}
        />
      </section>

      <IntroSection />
      <CtaSection />
    </main>
  );
}

