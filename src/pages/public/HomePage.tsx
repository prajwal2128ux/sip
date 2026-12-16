import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  ArrowRight,
  BookOpen,
  Check,
  Database,
  FileCheck,
  FileSearch,
  Globe,
  GraduationCap,
  Lock,
  ShieldCheck
} from 'lucide-react';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { MagneticButton, ScrollProgressBar, WordReveal } from '../../components/ui/MotionPrimitives';
import { useAuth } from '../../context/AuthContext';
import { PageRoute } from '../../types';

gsap.registerPlugin(ScrollTrigger);

interface HomePageProps {
  onNavigate: (page: PageRoute) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const { isAuthenticated } = useAuth();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const primaryAction = () => onNavigate(isAuthenticated ? 'checker' : 'register');

  useEffect(() => {
    if (!rootRef.current) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let lenis: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;

    if (!prefersReduced) {
      lenis = new Lenis({
        duration: 1.1,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true
      });
      lenis.on('scroll', ScrollTrigger.update);
      tick = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    const mm = gsap.matchMedia(rootRef);

    mm.add(
      {
        isTablet: '(min-width: 768px)',
        isDesktop: '(min-width: 1024px)'
      },
      (context) => {
        const { isTablet, isDesktop } = context.conditions ?? {};

        // 1. Cinematic Hero Transformation (scrubbed directly to scroll)
        const heroTl = gsap.timeline({
          scrollTrigger: {
            trigger: '.hero-section',
            start: 'top top',
            end: 'bottom top',
            scrub: 0.65
          }
        });

        heroTl
          .to('.hero-title', { scale: 0.86, y: -64, opacity: 0.2, ease: 'none' }, 0)
          .to('.hero-copy', { y: -44, opacity: 0.15, ease: 'none' }, 0)
          .to(
            '.hero-preview-card',
            { y: 54, scale: 0.84, rotateX: 8, rotateY: -6, opacity: 0.35, ease: 'none' },
            0
          )
          .to('.hero-bg-layer-1', { yPercent: -22, xPercent: 4, ease: 'none' }, 0)
          .to('.hero-bg-layer-2', { yPercent: 24, xPercent: -4, ease: 'none' }, 0);

        // 2. Pinned 3D Overlapping Document Spread (Desktop & Tablet via CSS sticky wrapper)
        if (isTablet) {
          const pinTl = gsap.timeline({
            scrollTrigger: {
              trigger: '.pinned-wrapper',
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.85
            }
          });

          // Overlapping stack -> 3D separation & spread within the right stage
          pinTl
            .fromTo(
              '.pin-card-1',
              { xPercent: 0, yPercent: 0, rotateX: 6, rotateY: -8, rotateZ: -3, scale: 0.96 },
              { xPercent: -6, yPercent: -10, rotateX: 2, rotateY: 7, rotateZ: -2, scale: 1, ease: 'none' },
              0
            )
            .fromTo(
              '.pin-card-2',
              { xPercent: 3, yPercent: 3, rotateX: -4, rotateY: 6, rotateZ: 2, scale: 0.92, opacity: 0.72 },
              { xPercent: 10, yPercent: -12, rotateX: 0, rotateY: -7, rotateZ: 2, scale: 1, opacity: 1, ease: 'none' },
              0.08
            )
            .fromTo(
              '.pin-card-3',
              { xPercent: -3, yPercent: 6, rotateX: 4, rotateY: 5, rotateZ: 4, scale: 0.88, opacity: 0.55 },
              { xPercent: -5, yPercent: 14, rotateX: -2, rotateY: 5, rotateZ: -1, scale: 1, opacity: 1, ease: 'none' },
              0.16
            )
            .fromTo(
              '.pin-card-4',
              { xPercent: 2, yPercent: 8, rotateX: -6, rotateY: -5, rotateZ: -4, scale: 0.84, opacity: 0.4 },
              { xPercent: 10, yPercent: 12, rotateX: 0, rotateY: -4, rotateZ: 1, scale: 1, opacity: 1, ease: 'none' },
              0.24
            )
            // Highlight sweep & similarity bars
            .fromTo('.pin-highlight-1', { scaleX: 0 }, { scaleX: 1, transformOrigin: 'left center', ease: 'none' }, 0.3)
            .fromTo('.pin-bar-fill-1', { scaleX: 0 }, { scaleX: 1, transformOrigin: 'left center', ease: 'none' }, 0.42)
            .fromTo('.pin-bar-fill-2', { scaleX: 0 }, { scaleX: 1, transformOrigin: 'left center', ease: 'none' }, 0.52)
            // Step indicators progression
            .to('.pin-step-1', { opacity: 0.45, x: 0, ease: 'none' }, 0.25)
            .fromTo('.pin-step-2', { opacity: 0.4, x: -8 }, { opacity: 1, x: 0, ease: 'none' }, 0.25)
            .to('.pin-step-2', { opacity: 0.45, ease: 'none' }, 0.55)
            .fromTo('.pin-step-3', { opacity: 0.4, x: -8 }, { opacity: 1, x: 0, ease: 'none' }, 0.55)
            .to('.pin-step-3', { opacity: 0.45, ease: 'none' }, 0.78)
            .fromTo('.pin-step-4', { opacity: 0.4, x: -8 }, { opacity: 1, x: 0, ease: 'none' }, 0.78);
        }

        // 3. Horizontal Scroll Storytelling (Desktop >= 1024px via CSS sticky wrapper)
        if (isDesktop) {
          const horizTl = gsap.timeline({
            scrollTrigger: {
              trigger: '.horizontal-wrapper',
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.85
            }
          });

          horizTl
            .to('.horizontal-track', { xPercent: -75, ease: 'none' }, 0)
            .fromTo('.h-big-num', { scale: 0.82, opacity: 0.55 }, { scale: 1.08, opacity: 1, stagger: 0.12, ease: 'none' }, 0);
        }

        // 4. Typography Transformation Section
        const typoTl = gsap.timeline({
          scrollTrigger: {
            trigger: '.typo-scrub-section',
            start: 'top 90%',
            end: 'bottom 20%',
            scrub: 0.7
          }
        });

        typoTl
          .fromTo('.typo-line-1', { xPercent: -10, scale: 0.92, opacity: 0.4 }, { xPercent: 4, scale: 1.04, opacity: 1, ease: 'none' }, 0)
          .fromTo('.typo-line-2', { xPercent: 10, scale: 1.06, opacity: 0.4 }, { xPercent: -4, scale: 0.98, opacity: 1, ease: 'none' }, 0);

        // 5. Final Cinematic Layered Reveal
        const finalTl = gsap.timeline({
          scrollTrigger: {
            trigger: '.final-cta-section',
            start: 'top 85%',
            end: 'center center',
            scrub: 0.75
          }
        });

        finalTl
          .fromTo('.final-layer-back', { y: 60, rotateZ: -3, scale: 0.92, opacity: 0.3 }, { y: 0, rotateZ: -1.5, scale: 1, opacity: 1, ease: 'none' }, 0)
          .fromTo(
            '.final-cta-card',
            { clipPath: 'inset(10% 6% 10% 6% round 24px)', scale: 0.94, y: 30 },
            { clipPath: 'inset(0% 0% 0% 0% round 24px)', scale: 1, y: 0, ease: 'none' },
            0
          )
          .fromTo('.final-layer-badge', { y: 40, x: 20, opacity: 0 }, { y: -8, x: 0, opacity: 1, ease: 'none' }, 0.25);
      }
    );

    const rafId = requestAnimationFrame(() => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh(true);
    });

    return () => {
      cancelAnimationFrame(rafId);
      mm.revert();
      if (tick) gsap.ticker.remove(tick);
      lenis?.destroy();
    };
  }, []);

  return (
    <div ref={rootRef} className="min-h-screen flex flex-col bg-[#F7F8F5] text-[#18201B]">
      <ScrollProgressBar colorClassName="bg-[#4A6B57]" />
      <PublicNavbar currentPage="home" onNavigate={onNavigate} />

      <main className="flex-1">
        {/* 1. CINEMATIC HERO TRANSFORMATION */}
        <section className="hero-section relative bg-[#F7F8F5] border-b border-[#DCE4DD] overflow-hidden">
          <div
            aria-hidden="true"
            className="hero-bg-layer-1 pointer-events-none absolute -top-28 -right-24 w-[540px] h-[540px] rounded-full bg-[#DCE7DE]/80 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="hero-bg-layer-2 pointer-events-none absolute -bottom-32 -left-24 w-[460px] h-[460px] rounded-full bg-[#E6ECE5]/90 blur-3xl"
          />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-28">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="hero-copy lg:col-span-6 space-y-7 will-change-transform">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EBF1EC] border border-[#D4E0D6] text-xs font-semibold text-[#385343]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#4A6B57]" />
                  <span>Editorial Academic Integrity Engine</span>
                </div>

                <div className="hero-title origin-left will-change-transform">
                  <WordReveal
                    text="Verify originality against published research, not guesswork."
                    className="text-4xl sm:text-5xl lg:text-[3.35rem] font-bold tracking-tight text-[#18201B] leading-[1.08]"
                  />
                </div>

                <p className="text-base sm:text-lg text-[#4B5850] leading-relaxed max-w-xl">
                  PlagiCheck inspects manuscripts across OpenAlex, Crossref, Semantic Scholar, Europe PMC, and arXiv—separating verified source overlap from independent AI writing signals.
                </p>

                <div className="flex flex-wrap items-center gap-3.5">
                  <MagneticButton
                    onClick={primaryAction}
                    className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-xl shadow-sm transition-colors"
                  >
                    <span>{isAuthenticated ? 'Check a Document' : 'Start Free Check'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </MagneticButton>
                  <button
                    type="button"
                    onClick={() => onNavigate('features')}
                    className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold text-[#2E3A33] bg-white hover:bg-[#EBF1EC] border border-[#CFDAD1] rounded-xl transition-colors cursor-pointer"
                  >
                    <span>Explore Detection Engine</span>
                  </button>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#5B6860]">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#4A6B57]" />
                    PDF &amp; DOCX full-text parsing
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#4A6B57]" />
                    Scroll down to inspect 3D paper matching
                  </span>
                </div>
              </div>

              {/* 3D Perspective Hero Document Preview */}
              <div className="lg:col-span-6" style={{ perspective: '1200px' }}>
                <div className="hero-preview-card bg-white border border-[#D4DFD6] rounded-2xl shadow-xl shadow-[#18201B]/5 overflow-hidden will-change-transform">
                  <div className="px-5 py-3.5 bg-[#F2F5F2] border-b border-[#DCE4DD] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#C7D3C9]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#B4C5B7]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#4A6B57]" />
                      <span className="ml-2 text-xs font-medium text-[#4B5850]">
                        Sample_Research_Audit.pdf
                      </span>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-[#385343] bg-[#EBF1EC] px-2.5 py-0.5 rounded border border-[#D4E0D6]">
                      6 Sources Checked
                    </span>
                  </div>

                  <div className="p-6 space-y-5">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-xl bg-[#FAF6F2] border border-[#E7DCD1]">
                        <span className="text-[10px] font-semibold uppercase text-[#7C5338] block">
                          Research Overlap
                        </span>
                        <span className="text-xl font-bold text-[#3D291C] tabular-nums">24.2%</span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#DCE4DD]">
                        <span className="text-[10px] font-semibold uppercase text-[#5B6860] block">
                          Web &amp; Repo
                        </span>
                        <span className="text-xl font-bold text-[#18201B] tabular-nums">8.5%</span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#EBF1EC] border border-[#CFE0D2]">
                        <span className="text-[10px] font-semibold uppercase text-[#385343] block">
                          Human Authored
                        </span>
                        <span className="text-xl font-bold text-[#253A2D] tabular-nums">94.0%</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl border border-[#DCE4DD] bg-[#FAFBF9] text-xs text-[#3C4941] leading-relaxed">
                      <mark className="bg-[#DCE9DF] text-[#18201B] px-1 rounded border-b border-[#4A6B57]">
                        The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder.
                      </mark>{' '}
                      <span>
                        In our experimental evaluation, we benchmarked latency across three institutional clusters.
                      </span>
                    </div>

                    <div className="p-4 rounded-xl border border-[#DCE4DD] bg-white flex items-start justify-between gap-3 text-xs">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#4A6B57]">
                          OpenAlex · Full Text &amp; Abstract
                        </span>
                        <p className="font-semibold text-[#18201B] mt-0.5">
                          Attention Is All You Need (2017)
                        </p>
                        <p className="text-[11px] font-mono text-[#5B6860] mt-0.5">
                          DOI: 10.48550/arxiv.1706.03762
                        </p>
                      </div>
                      <span className="text-[11px] font-bold text-[#385343] bg-[#EBF1EC] border border-[#CFE0D2] px-2.5 py-0.5 rounded shrink-0">
                        Exact Match
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. PINNED SCROLL STORYTELLING: 3D OVERLAPPING RESEARCH CARDS */}
        <div id="overview" className="pinned-wrapper relative md:h-[280vh] bg-[#FFFFFF] border-b border-[#DCE4DD]">
          <section className="pinned-sequence md:sticky md:top-0 md:min-h-screen flex flex-col justify-center overflow-hidden">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 w-full">
            <div className="max-w-2xl mb-10">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#4A6B57]">
                3D Scroll Inspection
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold text-[#18201B] mt-1.5 tracking-tight">
                Overlapping manuscripts separate into verified evidence
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              {/* Left: Scrubbed Storytelling Steps */}
              <div className="lg:col-span-4 space-y-5">
                {[
                  {
                    cls: 'pin-step-1',
                    num: '01',
                    title: '3D Document Separation',
                    desc: 'Uploaded PDF and DOCX manuscripts fan apart from retrieved reference papers in depth.'
                  },
                  {
                    cls: 'pin-step-2',
                    num: '02',
                    title: 'Passage Highlight Sweep',
                    desc: 'Exact copies and paraphrased sentence rearrangements are traced across paragraphs.'
                  },
                  {
                    cls: 'pin-step-3',
                    num: '03',
                    title: 'Academic Source Alignment',
                    desc: 'OpenAlex and Crossref DOIs align side-by-side with exact similarity percentages.'
                  },
                  {
                    cls: 'pin-step-4',
                    num: '04',
                    title: 'Signed Audit Certificate',
                    desc: 'Every accessible and inaccessible source is recorded in a downloadable PDF report.'
                  }
                ].map((step, i) => (
                  <div
                    key={step.num}
                    className={`${step.cls} pl-4 border-l-2 border-[#4A6B57] transition-colors ${
                      i === 0 ? 'opacity-100' : 'opacity-60'
                    }`}
                  >
                    <span className="text-[11px] font-mono font-bold text-[#4A6B57]">{step.num}</span>
                    <h3 className="text-sm font-bold text-[#18201B] mt-0.5">{step.title}</h3>
                    <p className="text-xs text-[#5B6860] mt-1 leading-relaxed">{step.desc}</p>
                  </div>
                ))}
              </div>

              {/* Right: 4 Overlapping 3D Research Cards */}
              <div className="lg:col-span-8">
                <div
                  className="relative min-h-[430px] grid grid-cols-1 md:grid-cols-2 gap-4 items-center"
                  style={{ perspective: '1400px', transformStyle: 'preserve-3d' }}
                >
                  {/* Card 1: Uploaded Manuscript */}
                  <div className="pin-card-1 bg-[#FAFBF9] border border-[#CFE0D2] rounded-2xl p-5 shadow-lg will-change-transform z-40">
                    <div className="flex items-center justify-between text-[11px] text-[#5B6860] mb-3 pb-2 border-b border-[#E3EBE4]">
                      <span className="font-mono font-semibold text-[#18201B]">manuscript_v3.docx</span>
                      <span className="px-2 py-0.5 rounded bg-[#EBF1EC] text-[#385343] font-semibold">
                        Uploaded Draft
                      </span>
                    </div>
                    <div className="relative p-3 rounded-lg bg-white border border-[#E3EBE4] text-xs leading-relaxed text-[#3C4941]">
                      <div className="pin-highlight-1 absolute inset-0 bg-[#DCE9DF]/65 rounded-lg pointer-events-none" />
                      <p className="relative z-10 font-medium text-[#18201B]">
                        &ldquo;Self-attention mechanisms relate different positions of a single sequence in order to compute a representation.&rdquo;
                      </p>
                    </div>
                  </div>

                  {/* Card 2: OpenAlex Match */}
                  <div className="pin-card-2 bg-white border border-[#DCE4DD] rounded-2xl p-5 shadow-lg will-change-transform z-30">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#EBF1EC] text-[#385343] border border-[#CFE0D2]">
                        OpenAlex · 96% Exact
                      </span>
                      <span className="text-[11px] font-mono text-[#5B6860]">2017</span>
                    </div>
                    <h4 className="text-sm font-bold text-[#18201B]">
                      Attention Is All You Need
                    </h4>
                    <p className="text-xs text-[#5B6860] mt-0.5">Vaswani et al. · NeurIPS</p>
                    <div className="mt-3 h-2 w-full bg-[#EDF2EE] rounded-full overflow-hidden">
                      <div className="pin-bar-fill-1 h-full w-[96%] bg-[#4A6B57] rounded-full" />
                    </div>
                  </div>

                  {/* Card 3: Crossref Paraphrase */}
                  <div className="pin-card-3 bg-white border border-[#DCE4DD] rounded-2xl p-5 shadow-lg will-change-transform z-20">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#F5EFE6] text-[#7A5934] border border-[#E7D8C3]">
                        Crossref · 72% Paraphrase
                      </span>
                      <span className="text-[11px] font-mono text-[#5B6860]">2015</span>
                    </div>
                    <h4 className="text-sm font-bold text-[#18201B]">
                      Neural Machine Translation by Jointly Learning to Align
                    </h4>
                    <p className="text-xs text-[#5B6860] mt-0.5">Bahdanau et al. · ICLR</p>
                    <div className="mt-3 h-2 w-full bg-[#F2EDE6] rounded-full overflow-hidden">
                      <div className="pin-bar-fill-2 h-full w-[72%] bg-[#8C6D46] rounded-full" />
                    </div>
                  </div>

                  {/* Card 4: Verified Audit Certificate */}
                  <div className="pin-card-4 bg-[#2E4437] text-white rounded-2xl p-5 shadow-xl will-change-transform z-10">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-[#B8D1BE] block">
                          Audit Certificate Ready
                        </span>
                        <span className="text-base font-bold tracking-tight">PC-2026-VERIFIED</span>
                      </div>
                      <ShieldCheck className="w-7 h-7 text-[#B8D1BE]" />
                    </div>
                    <p className="text-xs text-[#D6E4D9] mt-3 leading-relaxed">
                      Independent AI signal: 94% Human-Authored · 6 open-access academic sources verified.
                    </p>
                  </div>
                </div>
              </div>
            </div>
            </div>
          </section>
        </div>

        {/* 3. FULL-WIDTH HORIZONTAL SCROLL STORYTELLING */}
        <div className="horizontal-wrapper relative lg:h-[300vh] bg-[#F7F8F5] border-b border-[#DCE4DD]">
          <section className="horizontal-section lg:sticky lg:top-0 lg:min-h-screen lg:flex lg:flex-col lg:justify-center overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#4A6B57]">
              Detection Architecture
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold text-[#18201B] mt-1 tracking-tight">
              Four engines working in parallel
            </h2>
          </div>

          <div className="horizontal-track flex flex-col lg:flex-row lg:w-[400%] will-change-transform">
            {[
              {
                num: '01',
                icon: Globe,
                title: 'Web Plagiarism Detection',
                subtitle: 'Encyclopedia & Online Corpus',
                desc: 'Cross-checks every sentence against indexed web articles and public encyclopedias using normalized n-gram shingling and TF-IDF cosine distance.'
              },
              {
                num: '02',
                icon: GraduationCap,
                title: 'Research Paper Comparison',
                subtitle: 'OpenAlex · Crossref · Semantic Scholar · Europe PMC · arXiv',
                desc: 'Extracts DOIs, paper titles, and key passages to retrieve accessible open-access full text and compare paragraph by paragraph.'
              },
              {
                num: '03',
                icon: FileSearch,
                title: 'AI Content Analysis',
                subtitle: 'Independent Linguistic Signal Scoring',
                desc: 'Measures sentence length variance and formulaic discourse patterns separately so human-authored published papers are never mislabeled.'
              },
              {
                num: '04',
                icon: BookOpen,
                title: 'Detailed Plagiarism Reports',
                subtitle: 'Exportable University PDF Audit',
                desc: 'Generates structured PDF certificates with similarity breakdowns, matched vs. original passages, DOIs, and source accessibility status.'
              }
            ].map((panel) => {
              const Icon = panel.icon;
              return (
                <div
                  key={panel.num}
                  className="w-full lg:w-1/4 shrink-0 px-4 sm:px-6 lg:px-16 py-8 lg:py-16 flex items-center"
                >
                  <div className="w-full max-w-4xl mx-auto bg-white border border-[#D4DFD6] rounded-2xl p-8 sm:p-12 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    <div className="md:col-span-4 flex items-center gap-4">
                      <span className="h-big-num text-5xl sm:text-7xl font-bold font-mono text-[#4A6B57] will-change-transform">
                        {panel.num}
                      </span>
                      <div className="w-12 h-12 rounded-xl bg-[#4A6B57] text-white flex items-center justify-center shrink-0">
                        <Icon className="w-6 h-6" />
                      </div>
                    </div>
                    <div className="md:col-span-8 space-y-2.5">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#4A6B57] block">
                        {panel.subtitle}
                      </span>
                      <h3 className="text-xl sm:text-2xl font-bold text-[#18201B]">{panel.title}</h3>
                      <p className="text-sm text-[#4B5850] leading-relaxed">{panel.desc}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          </section>
        </div>

        {/* 4. SCROLL-DRIVEN TYPOGRAPHY TRANSFORMATION */}
        <section className="typo-scrub-section bg-white border-b border-[#DCE4DD] py-20 sm:py-28 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4 text-center">
            <p className="typo-line-1 text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#18201B] will-change-transform">
              Transparent academic evidence.
            </p>
            <p className="typo-line-2 text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#4A6B57] will-change-transform">
              Zero fabricated matches.
            </p>
          </div>
        </section>

        {/* 5. COMPARISON & PRIVACY SECTION */}
        <section className="py-20 bg-[#F7F8F5] border-b border-[#DCE4DD]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-7 bg-white border border-[#DCE4DD] rounded-2xl overflow-hidden shadow-xs">
              <div className="px-6 py-4 bg-[#F2F5F2] border-b border-[#DCE4DD]">
                <h2 className="text-base font-bold text-[#18201B]">
                  Academic Standards vs. Generic Checkers
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                <thead className="border-b border-[#DCE4DD] text-xs uppercase text-[#5B6860]">
                  <tr>
                    <th className="py-3 px-6">Capability</th>
                    <th className="py-3 px-6 text-[#385343]">PlagiCheck</th>
                    <th className="py-3 px-6">Generic Checkers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EE]">
                  {[
                    ['Open-access full-text comparison', 'Yes (verified text)', 'Abstract-only guessing'],
                    ['Separate AI & plagiarism scores', 'Independent scores', 'Often conflated'],
                    ['Source accessibility disclosure', 'Explicitly reported', 'Hidden behind 0%'],
                    ['PDF academic audit report', 'Included free', 'Paywalled']
                  ].map(([cap, ours, theirs]) => (
                    <tr key={cap}>
                      <td className="py-3.5 px-6 font-medium text-[#18201B]">{cap}</td>
                      <td className="py-3.5 px-6 font-semibold text-[#385343]">{ours}</td>
                      <td className="py-3.5 px-6 text-[#5B6860]">{theirs}</td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#2E4437] text-white rounded-2xl p-8 space-y-5 shadow-md">
              <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center">
                <Lock className="w-5 h-5 text-[#C8DFCD]" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight">
                Private manuscripts stay yours.
              </h2>
              <p className="text-sm text-[#DCE9DF] leading-relaxed">
                Uploaded drafts are processed strictly for your own audit. We never publish student submissions or expose account credentials.
              </p>
              <div className="pt-2 grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-white/10">
                  <Database className="w-4 h-4 text-[#C8DFCD] mb-1" />
                  <span className="font-semibold block">Scoped Storage</span>
                </div>
                <div className="p-3 rounded-lg bg-white/10">
                  <FileCheck className="w-4 h-4 text-[#C8DFCD] mb-1" />
                  <span className="font-semibold block">Email OTP Auth</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. FINAL CINEMATIC LAYERED SECTION */}
        <section className="final-cta-section relative py-20 sm:py-28 bg-white overflow-hidden">
          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div
              aria-hidden="true"
              className="final-layer-back absolute inset-x-8 -top-4 -bottom-4 rounded-3xl bg-[#EBF1EC] border border-[#D4E0D6] will-change-transform"
            />
            <div className="final-cta-card relative bg-[#2E4437] text-white rounded-3xl p-10 sm:p-16 text-center space-y-6 shadow-2xl will-change-transform">
              <span className="final-layer-badge inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 text-xs font-semibold text-[#D6E8DA] will-change-transform">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Ready for Academic Submission</span>
              </span>
              <h2 className="text-3xl sm:text-5xl font-bold tracking-tight">
                Verify your manuscript before you submit.
              </h2>
              <p className="text-base text-[#DCE9DF] max-w-2xl mx-auto">
                Upload a PDF or DOCX to run web, academic paper, database, and AI linguistic analysis in one unified workflow.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <MagneticButton
                  onClick={primaryAction}
                  className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-semibold text-[#18201B] bg-white hover:bg-[#EBF1EC] rounded-xl shadow-sm transition-colors"
                >
                  <span>{isAuthenticated ? 'Launch Plagiarism Checker' : 'Create Free Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </MagneticButton>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#F7F8F5] border-t border-[#DCE4DD]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5B6860]">
          <span>&copy; {new Date().getFullYear()} PlagiCheck Academic Integrity Platform.</span>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onNavigate('features')} className="hover:text-[#18201B] cursor-pointer">
              Capabilities
            </button>
            <button type="button" onClick={() => onNavigate('pricing')} className="hover:text-[#18201B] cursor-pointer">
              Academic Plans
            </button>
            <button type="button" onClick={() => onNavigate('about')} className="hover:text-[#18201B] cursor-pointer">
              About
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
