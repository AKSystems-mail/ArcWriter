// Demo chrome: top banner + guided tour. Rendered only in demo mode (App.jsx).
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IS_DEMO, resetDemo, exitDemo } from './demo';
import { SNAPSHOT } from './fixtures';
import { TOUR_STEPS, UNIVERSE_ID, PROJECT_ID } from './tourSteps';

const TOUR_KEY = 'aw_demo_tour_done';
const BAR = 36; // banner height in px

function Banner({ onReplay }) {
    const date = new Date(SNAPSHOT.snapshot_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const btn = 'uppercase tracking-[0.15em] md:tracking-[0.2em] text-[9px] font-black px-2.5 md:px-3 py-1.5 md:py-1 rounded-sm border border-white/20 hover:border-arc-teal hover:text-arc-teal transition-colors whitespace-nowrap';
    return (
        <div style={{ height: BAR }} className="aw-demo-banner fixed top-0 left-0 right-0 z-[10000] bg-[#0a0a0a] border-b border-white/10 flex items-center justify-between gap-4 px-4 text-white/70 whitespace-nowrap overflow-hidden">
            <span className="text-[9px] font-black uppercase tracking-[0.2em] md:tracking-[0.3em] text-arc-teal truncate">
                <span className="md:hidden">Demo · not saved</span>
                <span className="hidden md:inline">Demo · {SNAPSHOT.project.title} · snapshot updated {date} · edits are not saved</span>
            </span>
            <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
                <button onClick={onReplay} className={`${btn} hidden md:inline-block`}>Replay tour</button>
                <button onClick={resetDemo} className={btn}>Reset<span className="hidden md:inline"> demo</span></button>
                <button onClick={exitDemo} className={btn}>Exit<span className="hidden md:inline"> demo</span></button>
            </div>
        </div>
    );
}

function TourCard({ step, onNext, onSkip }) {
    const isLast = step === TOUR_STEPS.length - 1;
    const [rect, setRect] = useState(null);
    const s = TOUR_STEPS[step];

    useEffect(() => {
        setRect(null);
        let scrolled = false;
        const tick = () => {
            if (!s.target) return setRect(null);
            const el = document.querySelector(s.target);
            if (!el) return setRect(null);
            if (!scrolled) {
                scrolled = true;
                el.scrollIntoView({ block: 'center', behavior: 'smooth' });
            }
            const r = el.getBoundingClientRect();
            setRect((prev) =>
                prev && Math.abs(prev.top - r.top) < 2 && Math.abs(prev.height - r.height) < 2 && Math.abs(prev.left - r.left) < 2 && Math.abs(prev.width - r.width) < 2
                    ? prev
                    : { top: r.top, left: r.left, width: r.width, height: r.height }
            );
        };
        tick();
        const t = setInterval(tick, 300);
        return () => clearInterval(t);
    }, [step]);

    return (
        <>
            {rect && (
                <div
                    style={{
                        position: 'fixed',
                        top: rect.top - 6,
                        left: rect.left - 6,
                        width: rect.width + 12,
                        height: rect.height + 12,
                        boxShadow: '0 0 0 9999px rgba(0,0,0,0.72)',
                        border: '1px solid #22d3ee',
                        borderRadius: 6,
                        pointerEvents: 'none',
                        zIndex: 9998,
                    }}
                />
            )}
            <div className={`fixed bottom-6 z-[9999] w-[min(560px,92vw)] bg-[#0b0b0b] border border-arc-teal/40 rounded-sm shadow-2xl p-6 ${
                !rect ? 'left-1/2 -translate-x-1/2'
                : rect.left + rect.width / 2 < window.innerWidth / 2 ? 'right-6' : 'left-6'
            }`}>
                <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-black uppercase tracking-[0.4em] text-arc-teal">{s.title}</span>
                    <span className="text-[9px] font-black uppercase tracking-widest text-white/30">{step + 1} / {TOUR_STEPS.length}</span>
                </div>
                <p className="text-sm text-white/80 leading-relaxed mb-5">{s.body}</p>
                <div className="flex items-center justify-between gap-3">
                    {isLast ? (
                        <a href="/signup" className="px-8 py-3 rounded-sm bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-[10px] font-black uppercase tracking-[0.25em]">
                            Start your own
                        </a>
                    ) : <span />}
                    <div className="flex items-center gap-3">
                        <button onClick={onSkip} className="text-[9px] font-black uppercase tracking-[0.25em] text-white/40 hover:text-white">Skip</button>
                        <button onClick={onNext} className="px-8 py-3 rounded-sm bg-white text-black hover:bg-arc-teal hover:text-white text-[10px] font-black uppercase tracking-[0.25em] transition-colors">
                            {isLast ? 'Finish' : 'Next'}
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}

export default function DemoTour() {
    const navigate = useNavigate();
    const [step, setStep] = useState(null);

    // Demo layout: push content below the banner; lift fixed navs; keep full-height pages inside.
    useEffect(() => {
        if (!IS_DEMO) return;
        const style = document.createElement('style');
        style.textContent = `
            body.aw-demo { --aw-top: ${BAR}px; padding-top: ${BAR}px; min-height: 0; }
            body.aw-demo .min-h-screen { min-height: calc(100dvh - ${BAR}px); }
            body.aw-demo .fixed.top-0:not(.aw-demo-banner) { top: ${BAR}px; max-height: calc(100dvh - ${BAR}px); }
            body.aw-demo .h-screen { height: calc(100dvh - ${BAR}px); }
            body.aw-demo [data-demo="editor"] { height: calc(100dvh - ${BAR}px); }
        `;
        document.head.appendChild(style);
        document.body.classList.add('aw-demo');
        return () => { style.remove(); document.body.classList.remove('aw-demo'); };
    }, []);

    // First visit: start the tour. Phones skip it - the spotlight steps target desktop-only panels.
    useEffect(() => {
        if (!IS_DEMO || localStorage.getItem(TOUR_KEY)) return;
        if (window.innerWidth < 768) return;
        const t = setTimeout(() => setStep(0), 500);
        return () => clearTimeout(t);
    }, []);

    // Navigate to the step's route when it changes.
    useEffect(() => {
        if (!IS_DEMO || step === null) return;
        const route = TOUR_STEPS[step].route;
        if (window.location.pathname !== route) {
            navigate(route, { state: { project_id: PROJECT_ID, universe_id: UNIVERSE_ID } });
        }
    }, [step, navigate]);

    const finish = () => {
        localStorage.setItem(TOUR_KEY, '1');
        setStep(null);
    };
    const replay = () => {
        localStorage.removeItem(TOUR_KEY);
        setStep(0);
    };

    if (!IS_DEMO) return null;
    return (
        <>
            <Banner onReplay={replay} />
            {step !== null && (
                <TourCard
                    step={step}
                    onNext={() => (step === TOUR_STEPS.length - 1 ? finish() : setStep(step + 1))}
                    onSkip={finish}
                />
            )}
        </>
    );
}
