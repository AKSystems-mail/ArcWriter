import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface MobilePitchDeckProps {
    projectId?: string;
    projectTitle?: string;
    tagline?: string;
    synopsis?: string;
    posterUrl?: string;
    teaserUrl?: string | null;
    characters?: any[];
    onClose?: () => void;
}

const MobilePitchDeck: React.FC<MobilePitchDeckProps> = ({
    projectId,
    projectTitle = 'ArcWriter',
    tagline = 'A new beginning for humanity.',
    synopsis = 'Loading project details...',
    posterUrl = 'https://via.placeholder.com/600x900?text=Movie+Poster',
    teaserUrl = null,
    characters = [],
    onClose,
}) => {
    const navigate = useNavigate();
    const [currentSlide, setCurrentSlide] = useState(0);
    const [touchStart, setTouchStart] = useState<number | null>(null);
    const [touchEnd, setTouchEnd] = useState<number | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Helper to extract clean synopsis from Project Master Blueprint (Markdown)
    const cleanSynopsis = (raw: string) => {
        if (!raw) return "No story summary available.";
        if (!raw.includes('## Synopsis')) return raw.slice(0, 500) + (raw.length > 500 ? '...' : '');
        
        try {
            const parts = raw.split('## Synopsis');
            if (parts.length < 2) return raw;
            const content = parts[1].split('##')[0].trim();
            return content || "Summary in production...";
        } catch (e) {
            return raw.slice(0, 500);
        }
    };

    const slides = [
        { id: 'poster', title: 'Poster' },
        { id: 'logline', title: 'Logline' },
        { id: 'teaser', title: 'Teaser' },
        { id: 'characters', title: 'Characters' },
    ];

    // Minimum swipe distance (in px)
    const minSwipeDistance = 50;

    const onTouchStart = (e: React.TouchEvent) => {
        setTouchEnd(null);
        setTouchStart(e.targetTouches[0].clientX);
    };

    const onTouchMove = (e: React.TouchEvent) => {
        setTouchEnd(e.targetTouches[0].clientX);
    };

    const onTouchEnd = () => {
        if (!touchStart || !touchEnd) return;

        const distance = touchStart - touchEnd;
        const isLeftSwipe = distance > minSwipeDistance;
        const isRightSwipe = distance < -minSwipeDistance;

        if (isLeftSwipe && currentSlide < slides.length - 1) {
            setCurrentSlide(currentSlide + 1);
        }
        if (isRightSwipe && currentSlide > 0) {
            setCurrentSlide(currentSlide - 1);
        }
    };

    return (
        <div className="fixed inset-0 bg-obsidian-black overflow-hidden select-none" style={{ top: 'var(--aw-top, 0px)' }}>
            {/* Top bar: the deck is no longer a dead end on a phone */}
            <div className="absolute top-0 left-0 right-0 z-30 flex items-center justify-between p-4">
                <button
                    onClick={() => (onClose ? onClose() : navigate('/dashboard'))}
                    className="px-3 py-2 rounded-sm border border-white/15 bg-black/60 backdrop-blur text-[9px] font-black uppercase tracking-[0.2em] text-white/70 hover:text-arc-teal hover:border-arc-teal/40"
                >
                    {onClose ? '← Blueprint' : '← Dashboard'}
                </button>
                {projectId && (
                    <button
                        onClick={() => navigate(`/project/${projectId}/editor`, { state: { project_id: projectId } })}
                        className="px-3 py-2 rounded-sm bg-white text-black text-[9px] font-black uppercase tracking-[0.2em] hover:bg-arc-teal hover:text-white"
                    >
                        Script →
                    </button>
                )}
            </div>

            {/* Slide Container */}
            <div
                ref={containerRef}
                className="h-full w-full relative"
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
            >
                {/* Slides */}
                <div
                    className="flex h-full transition-transform duration-500 ease-out"
                    style={{ transform: `translateX(-${currentSlide * 100}%)` }}
                >
                    {/* Slide 1: Poster */}
                    <div className="min-w-full h-full flex flex-col items-center justify-center px-6 pt-16 pb-24 bg-gradient-to-b from-obsidian-black via-gray-900 to-obsidian-black">
                        <div className="w-full max-w-sm animate-fade-in">
                            <div className="relative group rounded-none overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.5)] border border-gray-800">
                                <img
                                    src={posterUrl}
                                    alt="Movie Poster"
                                    className="w-full h-auto object-cover"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-obsidian-black via-transparent to-transparent opacity-60"></div>
                            </div>
                            <h1 className="text-3xl md:text-4xl font-black text-white text-center mt-5 md:mt-8 tracking-tighter">
                                {projectTitle.toUpperCase()}
                            </h1>
                            <div className="h-1 w-12 bg-arc-orange mx-auto mt-4 rounded-full"></div>
                        </div>
                    </div>

                    {/* Slide 2: Logline & Synopsis */}
                    <div className="min-w-full h-full flex flex-col items-center justify-center px-6 pt-16 pb-24 bg-gradient-to-b from-obsidian-black via-gray-900 to-obsidian-black">
                        <div className="w-full max-w-2xl animate-fade-in">
                            <h2 className="text-sm font-black text-arc-orange uppercase tracking-[0.3em] mb-4 text-center">
                                The Story
                            </h2>
                            <h3 className="text-xl md:text-2xl font-bold text-white mb-5 md:mb-8 text-center leading-tight">
                                {tagline}
                            </h3>
                            <div className="bg-gray-900/40 backdrop-blur-md rounded-3xl p-5 md:p-8 border border-white/5 shadow-2xl overflow-y-auto max-h-[38vh] md:max-h-[50vh]">
                                <p className="text-base md:text-lg text-gray-300 leading-relaxed font-light italic text-center">
                                    {cleanSynopsis(synopsis)}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Slide 3: Teaser */}
                    <div className="min-w-full h-full flex flex-col items-center justify-center px-6 pt-16 pb-24 bg-gradient-to-b from-obsidian-black via-gray-900 to-obsidian-black">
                        <div className="w-full max-w-2xl animate-fade-in">
                            <h2 className="text-sm font-black text-arc-teal uppercase tracking-[0.3em] mb-8 text-center">
                                Motion Teaser
                            </h2>
                            {teaserUrl ? (
                                <div className="rounded-3xl overflow-hidden shadow-[0_0_60px_rgba(0,128,128,0.2)] border border-gray-800">
                                    <video
                                        controls
                                        src={teaserUrl}
                                        className="w-full h-auto"
                                        playsInline
                                    />
                                </div>
                            ) : (
                                <div className="bg-gray-900/40 backdrop-blur-md rounded-3xl p-10 md:p-16 border border-gray-800 flex flex-col items-center justify-center min-h-[240px] md:min-h-[400px]">
                                    <div className="w-20 h-20 bg-gray-800 rounded-full flex items-center justify-center mb-6">
                                        <span className="text-gray-600 text-3xl">▷</span>
                                    </div>
                                    <p className="text-gray-400 text-center text-xl font-medium">
                                        Teaser In Production
                                    </p>
                                    <p className="text-gray-600 text-center text-sm mt-4 uppercase tracking-widest font-black">
                                        Ready for Pitch
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Slide 4: Character Gallery */}
                    <div className="min-w-full h-full flex flex-col items-center justify-start px-6 pt-20 pb-24 bg-gradient-to-b from-obsidian-black via-gray-900 to-obsidian-black overflow-y-auto">
                        <div className="w-full max-w-2xl animate-fade-in">
                            <h2 className="text-sm font-black text-arc-orange uppercase tracking-[0.3em] mb-12 text-center">
                                Principal Cast
                            </h2>
                            <div className="grid grid-cols-1 gap-8 md:gap-12 px-2 md:px-4 pb-8">
                                {characters && characters.length > 0 ? (
                                    characters.map((char, idx) => (
                                        <div key={idx} className="relative group rounded-none overflow-hidden border border-white/5 shadow-2xl bg-black">
                                            <img
                                                src={char.anchor_url || 'https://via.placeholder.com/400?text=Awaiting+Render'}
                                                alt={char.name}
                                                className="w-full h-80 object-cover grayscale transition-all duration-700"
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent p-8 flex flex-col justify-end">
                                                <p className="text-arc-teal text-[10px] font-black uppercase tracking-[0.3em] mb-1 italic">{char.role}</p>
                                                <p className="text-white font-black text-3xl uppercase tracking-tighter">{char.name}</p>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="text-center text-gray-600 italic py-20">No characters identified.</div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Prev / dots / Next - touch swipe is not available on every device */}
            <div className="absolute bottom-8 left-0 right-0 z-30 flex items-center justify-center gap-5 pb-[env(safe-area-inset-bottom)]">
                <button
                    onClick={() => setCurrentSlide(Math.max(0, currentSlide - 1))}
                    disabled={currentSlide === 0}
                    aria-label="Previous slide"
                    className="w-9 h-9 rounded-full bg-black/60 border border-white/15 flex items-center justify-center text-white/70 hover:text-arc-teal disabled:opacity-25"
                >
                    <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-3">
                    {slides.map((slide, index) => (
                        <button
                            key={slide.id}
                            onClick={() => setCurrentSlide(index)}
                            className={`transition-all duration-500 ${currentSlide === index
                                ? 'bg-arc-teal w-12 h-1.5'
                                : 'bg-gray-800 w-3 h-1.5'
                                } rounded-full`}
                            aria-label={`Go to ${slide.title} slide`}
                        />
                    ))}
                </div>
                <button
                    onClick={() => setCurrentSlide(Math.min(slides.length - 1, currentSlide + 1))}
                    disabled={currentSlide === slides.length - 1}
                    aria-label="Next slide"
                    className="w-9 h-9 rounded-full bg-black/60 border border-white/15 flex items-center justify-center text-white/70 hover:text-arc-teal disabled:opacity-25"
                >
                    <ChevronRight className="w-5 h-5" />
                </button>
            </div>

            {/* Swipe Hint (only on first slide) */}
            {currentSlide === 0 && (
                <div className="absolute bottom-24 left-0 right-0 flex items-center justify-center gap-2">
                    <div className="text-gray-500 uppercase tracking-[0.4em] text-[10px] font-black">
                        Swipe to Reveal
                    </div>
                    <ChevronRight className="w-4 h-4 text-arc-orange animate-horizontal-bounce" />
                </div>
            )}
        </div>
    );
};

export default MobilePitchDeck;
