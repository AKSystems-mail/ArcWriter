import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  Cpu,
  PlayCircle,
  Layers,
  Fingerprint,
  Compass,
  ArrowRight,
  Zap,
  Twitter,
  Linkedin,
  Facebook,
} from "lucide-react";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import ContextualHelp from "../components/ContextualHelp";
import { IS_DEMO } from "../demo/demo";

const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    if (IS_DEMO) return;
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsubscribe();
  }, []);

  const handleDownloadManual = async () => {
    try {
      const response = await fetch("/api/manual/download");
      if (!response.ok) throw new Error("Download failed");

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ArcWriter_Screenwriters_Guide.pdf";
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Manual Download Error:", error);
      alert("Failed to download the Screenwriter's Guide.");
    }
  };

  return (
    <div className="min-h-screen bg-black text-white selection:bg-arc-teal/30 selection:text-arc-teal">
      {/* Professional Navigation */}
      <nav className="fixed top-0 w-full z-[100] px-4 md:px-8 py-3 md:py-6 flex justify-between items-center gap-2 transition-all duration-500 bg-black/50 backdrop-blur-md border-b border-white/5">
        <div
          className="flex items-center gap-2 md:gap-4 group cursor-pointer shrink-0"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <img
            src="/ArcWriter_logo.png"
            alt="ArcWriter"
            className="h-7 md:h-8 group-hover:scale-105 transition-transform"
          />
          <div className="hidden sm:block h-4 w-px bg-gray-800"></div>
          <span className="hidden sm:inline text-[10px] font-black tracking-[0.4em] uppercase text-gray-400 group-hover:text-arc-teal transition-colors">
            Architecture
          </span>
        </div>

        <div className="flex items-center gap-2 md:gap-12 shrink-0">
          <div className="hidden md:flex gap-10 text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">
            <a href="#logic" className="hover:text-white transition-colors">
              The Insurance Policy
            </a>
            <a
              href="#visualization"
              className="hover:text-white transition-colors"
            >
              Diagnostic Lens
            </a>
            <a href="#pitch" className="hover:text-white transition-colors">
              The Pitch
            </a>
          </div>
          <a
            href="/demo"
            className="px-3 md:px-8 py-2 rounded-sm border border-arc-teal text-arc-teal text-[9px] md:text-[10px] font-black uppercase tracking-[0.15em] md:tracking-widest whitespace-nowrap hover:bg-arc-teal hover:text-white transition-all duration-300"
          >
            Try the Demo
          </a>
          <button
            onClick={() => navigate("/app")}
            className="px-3 md:px-8 py-2 bg-white text-black rounded-full text-[9px] md:text-[10px] font-black uppercase tracking-[0.15em] md:tracking-widest whitespace-nowrap hover:bg-arc-teal hover:text-white transition-all duration-300 shadow-xl shadow-white/5"
          >
            {user ? "Enter Studio" : "Get Started"}
          </button>
        </div>
      </nav>

      {/* Hero: The Showrunner */}
      <section className="relative min-h-[100dvh] md:h-screen flex items-center justify-start px-5 md:px-24 overflow-hidden pt-24 md:pt-20">
        {/* Atmospheric Background */}
        <div className="absolute top-1/4 -left-20 w-[800px] h-[800px] bg-arc-teal/5 rounded-full blur-[150px] pointer-events-none animate-pulse"></div>
        <div className="absolute -bottom-40 -right-20 w-[600px] h-[600px] bg-arc-orange/5 rounded-full blur-[120px] pointer-events-none"></div>

        <div className="relative z-20 max-w-6xl w-full pr-2 md:pr-12">
          <div className="inline-flex items-center gap-2 md:gap-3 px-3 md:px-4 py-1.5 rounded-full border border-white/10 bg-white/5 mb-6 md:mb-12 animate-fade-in relative group/help">
            <div className="w-1.5 h-1.5 rounded-full bg-arc-teal"></div>
            <span className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-400">
              Professional Studio Access
            </span>
            <ContextualHelp
              sectionId="LANDING"
              className="ml-2 opacity-0 group-hover/help:opacity-100 transition-opacity"
            />
          </div>

          <h1 className="text-[2.6rem] leading-[0.95] sm:text-5xl md:text-8xl font-black mb-8 md:mb-12 tracking-tight md:leading-[0.8] animate-fade-in uppercase pb-4">
            Stop Pitching <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-white to-gray-600">
              A Script.
            </span>{" "}
            <br />
            <span className="italic font-light tracking-normal">
              {" "}
              Pitch a movie.
            </span>
          </h1>

          <div className="flex flex-col md:flex-row items-start gap-6 md:gap-12 animate-fade-in-delayed">
            <div className="max-w-xl border-l-2 border-arc-teal/20 pl-4 md:pl-8 py-2">
              <p className="text-lg md:text-2xl text-gray-400 font-light leading-relaxed">
                Turn your text file into a studio-ready package in minutes. In a
                stack of 500 PDFs, be the one that{" "}
                <span className="text-white font-medium text-transparent bg-clip-text bg-gradient-to-r from-arc-teal to-white">
                  looks like a franchise.
                </span>
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <button
                onClick={() => navigate("/app")}
                className="group relative px-6 py-4 md:px-16 md:py-8 bg-white text-black font-black text-xs uppercase tracking-[0.3em] md:tracking-[0.4em] rounded-sm transition-all hover:bg-arc-teal hover:text-white"
              >
                {user ? "ENTER THE STUDIO" : "START YOUR PROJECT"}
                <ArrowRight className="hidden md:block absolute right-6 opacity-0 group-hover:opacity-100 transition-all w-5 h-5 -translate-x-4 group-hover:translate-x-0" />
              </button>
              <a
                href="/demo"
                className="px-6 py-3 text-center rounded-sm bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-black text-xs uppercase tracking-[0.3em] md:tracking-[0.4em] shadow-[0_0_30px_rgba(34,211,238,0.35)] hover:shadow-[0_0_50px_rgba(34,211,238,0.65)] transition-all"
              >
                TRY THE DEMO
              </a>
              <button
                onClick={() => navigate("/billing")}
                className="px-6 py-4 md:px-16 md:py-8 bg-black border border-white/5 text-gray-500 font-black text-xs uppercase tracking-[0.3em] md:tracking-[0.4em] rounded-sm transition-all hover:bg-white/10 hover:text-white"
              >
                {user ? "VIEW PLANS" : "UPGRADE TO SHOWRUNNER"}
              </button>
              <button
                onClick={handleDownloadManual}
                className="text-[9px] font-black text-gray-500 uppercase tracking-widest hover:text-arc-teal transition-colors"
              >
                DOWNLOAD THE SCREENWRITER'S GUIDE (PDF)
              </button>
            </div>
          </div>
        </div>

        {/* Vertical Detail */}
        <div className="absolute right-10 bottom-24 hidden md:flex flex-col items-center">
          <span className="text-[10px] font-black uppercase tracking-[1em] text-gray-700 [writing-mode:vertical-rl] rotate-180 mb-4">
            Production Ready
          </span>
          <div className="h-32 w-px bg-gradient-to-b from-arc-teal to-transparent"></div>
        </div>
      </section>

      {/* The Insurance Policy Section */}
      <section id="logic" className="py-40 px-8 md:px-24 bg-[#050505] relative border-t border-white/5 scroll-mt-32">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-24 items-center mb-40">
            <div>
              <span className="text-arc-teal text-[10px] font-black uppercase tracking-[0.5em] mb-6 block italic">
                The Insurance Policy
              </span>
              <h2 className="text-5xl md:text-8xl font-black uppercase tracking-tighter mb-10 leading-none">
                Find the plot hole <br />
                <span className="text-arc-orange italic font-light lowercase">
                  before the producer does.
                </span>
              </h2>
              <p className="text-xl text-gray-500 leading-relaxed max-w-lg mb-12">
                You’ve spent months on your draft. Don’t let a structural flaw
                kill your chances in the room. ArcWriter acts as your ruthless
                structural editor, scanning your script for logic gaps,
                unresolved character arcs, and weak motivations.
              </p>
              <div className="flex gap-8">
                <div className="flex flex-col gap-2">
                  <span className="text-2xl font-black text-white">
                    Confidence
                  </span>
                  <span className="text-[9px] font-black uppercase tracking-widest text-gray-600">
                    Risk Mitigation
                  </span>
                </div>
                <div className="w-px h-12 bg-gray-800"></div>
                <div className="flex flex-col gap-2">
                  <span className="text-2xl font-black text-white">100%</span>
                  <span className="text-[9px] font-black uppercase tracking-widest text-gray-600">
                    Structural Safety Net
                  </span>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="aspect-video bg-gray-900 rounded-lg overflow-hidden border border-white/10 shadow-2xl">
                <img
                  src="https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1000&q=80"
                  className="w-full h-full object-cover grayscale opacity-20"
                  alt="Production Vision"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent"></div>
                <div className="absolute bottom-8 left-8 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-arc-orange/20 flex items-center justify-center border border-arc-orange/50">
                    <ShieldCheck className="w-6 h-6 text-arc-orange" />
                  </div>
                  <span className="text-xs font-black uppercase tracking-widest text-white">
                    Logic Integrity Scanner Active
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div id="visualization" className="grid grid-cols-1 md:grid-cols-3 gap-px bg-white/5 border border-white/5 scroll-mt-32">
            <FeatureCard
              icon={<ShieldCheck className="w-6 h-6" />}
              title="The Fortress Protocol"
              desc="Every script export is protected by dynamic diagonal watermarking and professional industry-standard title pages. Share your vision with confidence, knowing your IP is secure."
            />
            <FeatureCard
              icon={<Zap className="w-6 h-6" />}
              title="Cure the Sagging Middle"
              desc="Diagnose pacing issues and inject tension where it matters most. Identify static scenes and low stakes instantly without tearing the whole script apart."
            />
            <FeatureCard
              icon={<Compass className="w-6 h-6" />}
              title="Engineering, not guessing"
              desc="Great storytelling is architecture. Track your narrative threads to ensure every setup has a payoff and every Chekhov’s Gun is fired."
            />
          </div>
        </div>
      </section>

      {/* NEW: Script Coverage Lead Magnet Section */}
      <section className="py-40 px-8 md:px-24 bg-black relative overflow-hidden">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center gap-24">
            <div className="flex-1 order-2 lg:order-1">
                <div className="aspect-[4/5] bg-[#080808] border border-white/5 rounded-sm p-12 shadow-2xl relative group">
                    <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-arc-teal to-transparent opacity-50"></div>
                    
                    <div className="flex justify-between items-start mb-12">
                        <span className="text-arc-teal text-[10px] font-black uppercase tracking-[0.4em] italic border-b border-arc-teal/20 pb-2">Internal Studio Report</span>
                        <div className="bg-green-500/10 border border-green-500/20 px-4 py-1.5 rounded-full text-green-500 text-[9px] font-black uppercase tracking-widest">Recommended</div>
                    </div>

                    <div className="space-y-8 mb-12 opacity-40">
                        <div className="h-4 w-3/4 bg-white/10 rounded-full" />
                        <div className="h-4 w-full bg-white/10 rounded-full" />
                        <div className="h-4 w-1/2 bg-white/10 rounded-full" />
                        <div className="grid grid-cols-2 gap-4 mt-12">
                            <div className="h-20 bg-white/5 rounded-sm" />
                            <div className="h-20 bg-white/5 rounded-sm" />
                        </div>
                    </div>

                    <div className="text-center bg-black/60 backdrop-blur-sm border border-white/10 p-10 rounded-sm shadow-glow group-hover:scale-105 transition-transform duration-700">
                        <Cpu className="w-10 h-10 text-arc-teal mx-auto mb-6 animate-pulse" />
                        <h3 className="text-2xl font-black uppercase tracking-tighter italic mb-4 text-white">Logic Analysis Complete.</h3>
                        <p className="text-[10px] text-gray-500 uppercase tracking-widest leading-relaxed">Studio-grade coverage in 60 seconds.</p>
                    </div>
                </div>
            </div>

            <div className="flex-1 order-1 lg:order-2">
                <span className="bg-arc-orange text-white text-[10px] font-black px-4 py-1.5 rounded-full uppercase tracking-[0.2em] mb-8 inline-block animate-bounce shadow-glow">Limited Launch Special</span>
                <h2 className="text-5xl md:text-8xl font-black uppercase tracking-tighter mb-10 leading-none">
                    Professional <br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-white to-gray-600 pr-4">Script Coverage.</span>
                </h2>
                <p className="text-xl text-gray-500 leading-relaxed max-w-lg mb-12 font-light italic">
                    Stop guessing. Get an objective, ruthless, and professional 5-page coverage report on your script. We identify the logic gaps that kill pitches.
                </p>
                
                <div className="flex flex-col gap-6">
                    <button 
                        onClick={() => navigate('/coverage')}
                        className="group bg-white hover:bg-arc-teal text-black hover:text-white font-black py-8 px-12 rounded-sm transition-all shadow-2xl flex items-center justify-between"
                    >
                        <span className="text-sm uppercase tracking-[0.4em]">Get Instant Coverage</span>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] line-through text-gray-400 mr-2">$29.00</span>
                            <span className="text-[10px] font-black uppercase tracking-widest text-arc-orange">Free</span>
                            <ArrowRight className="w-5 h-5 ml-4 group-hover:translate-x-2 transition-transform" />
                        </div>
                    </button>
                    <p className="text-[9px] font-black uppercase tracking-[0.3em] text-white/20 text-center">1 Free Report Per Account | Limited Offer</p>
                </div>
            </div>
        </div>
      </section>

      {/* The Closer */}
      <section id="pitch" className="py-60 px-8 text-center bg-black relative overflow-hidden scroll-mt-32">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-arc-teal/10 via-transparent to-transparent"></div>

        <div className="relative z-10 max-w-4xl mx-auto">
          <span className="text-gray-600 text-[10px] font-black uppercase tracking-[1em] mb-12 block">
            Accelerate Your Career
          </span>
          <h2 className="text-6xl md:text-[10rem] font-black uppercase tracking-tighter mb-12 leading-none">
            Hit <br /> <span className="text-arc-teal">Send.</span>
          </h2>
          <p className="text-2xl text-gray-400 font-light mb-16 max-w-2xl mx-auto leading-relaxed">
            Walk into your next pitch meeting not just as a writer, but as a
            showrunner with a vision. Export structurally sound scripts and
            cinematic visual packages.
          </p>
          <button
            onClick={() => navigate("/app")}
            className="px-24 py-10 bg-white text-black font-black uppercase tracking-[0.5em] text-xs hover:bg-arc-teal hover:text-white transition-all duration-500 shadow-2xl"
          >
            {user ? "RETURN TO PROJECT" : "Initialize Your Masterpiece"}
          </button>
        </div>
      </section>

      {/* Spread the Word Section */}
      <section className="py-20 bg-[#050505] border-t border-white/5 relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-8 text-center relative z-10">
          <span className="text-arc-teal text-[10px] font-black uppercase tracking-[0.5em] mb-8 block italic">Community & Growth</span>
          <h3 className="text-2xl md:text-4xl font-black uppercase tracking-tighter mb-10 italic">Spread the Word</h3>
          
          <div className="flex flex-wrap justify-center gap-6">
            <a 
              href="https://twitter.com/intent/tweet?text=I'm%20writing%20my%20next%20script%20on%20ArcWriter.%20It's%20a%20Studio-in-a-Box%20that%20uses%20Game%20Theory%20to%20stress-test%20plot%20holes.%20Check%20it%20out!%20%F0%9F%8E%AC%E2%9C%8D%EF%B8%8F&url=https://arcwriter.us"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 px-8 py-4 bg-black border border-white/10 rounded-full hover:border-arc-teal/50 hover:bg-arc-teal/5 transition-all duration-500"
            >
              <Twitter className="w-4 h-4 text-white group-hover:text-arc-teal transition-colors" />
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 group-hover:text-white transition-colors">Share on X</span>
            </a>

            <a 
              href="https://www.linkedin.com/shareArticle?mini=true&url=https://arcwriter.us&title=ArcWriter%20-%20The%20Studio%20in%20a%20Box&summary=I'm%20using%20ArcWriter%20to%20structure%20and%20pitch%20my%20screenplays.%20Highly%20recommend%20checking%20it%20out."
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 px-8 py-4 bg-black border border-white/10 rounded-full hover:border-arc-teal/50 hover:bg-arc-teal/5 transition-all duration-500"
            >
              <Linkedin className="w-4 h-4 text-white group-hover:text-arc-teal transition-colors" />
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 group-hover:text-white transition-colors">LinkedIn</span>
            </a>

            <a 
              href="https://www.facebook.com/sharer/sharer.php?u=https://arcwriter.us"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 px-8 py-4 bg-black border border-white/10 rounded-full hover:border-arc-teal/50 hover:bg-arc-teal/5 transition-all duration-500"
            >
              <Facebook className="w-4 h-4 text-white group-hover:text-arc-teal transition-colors" />
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 group-hover:text-white transition-colors">Facebook</span>
            </a>
          </div>
        </div>
        {/* Subtle background element */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-arc-teal/5 rounded-full blur-[120px] pointer-events-none" />
      </section>

      {/* Minimal Footer */}
      <footer className="py-12 px-5 md:py-20 md:px-8 border-t border-white/5 bg-black flex flex-col md:flex-row justify-between items-center gap-6 md:gap-10 text-center">
        <div className="flex items-center gap-4">
          <img
            src="/ArcWriter_logo.png"
            alt="ArcWriter"
            className="h-6 opacity-50 grayscale hover:grayscale-0 transition-all"
          />
          <span className="text-[10px] font-black tracking-widest uppercase text-gray-600">
            © 2026 Architectural Storytelling
          </span>
        </div>

        <div className="flex flex-wrap justify-center gap-x-6 gap-y-3 md:gap-12 text-[9px] font-bold uppercase tracking-[0.2em] md:tracking-[0.3em] text-gray-600">
          <button
            onClick={handleDownloadManual}
            className="hover:text-arc-teal transition-colors"
          >
            Screenwriter's Guide
          </button>
          <a href="#" className="hover:text-white transition-colors">
            Privacy Protocol
          </a>
          <a href="#" className="hover:text-white transition-colors">
            Terms of Service
          </a>
          <a href="#" className="hover:text-arc-teal transition-colors">
            API Docs
          </a>
        </div>
      </footer>
    </div>
  );
};

const FeatureCard = ({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) => (
  <div className="bg-black p-16 hover:bg-[#080808] transition-all duration-500 group relative overflow-hidden">
    <div className="absolute top-0 left-0 w-1 h-0 bg-arc-teal group-hover:h-full transition-all duration-500"></div>
    <div className="text-arc-teal mb-10 group-hover:scale-110 transition-transform duration-500 inline-block">
      {icon}
    </div>
    <h3 className="text-2xl font-black uppercase tracking-tight mb-6 group-hover:text-arc-teal transition-colors">
      {title}
    </h3>
    <p className="text-gray-500 text-lg leading-relaxed font-light">{desc}</p>
  </div>
);

export default LandingPage;
