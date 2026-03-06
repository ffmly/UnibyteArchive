"use client";

import Link from 'next/link';
import Image from 'next/image';
import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// Utility to wrap words/chars for animation similar to SplitText
const SplitTextReplica = ({ text, className = "", splitBy = "char" }: { text: string, className?: string, splitBy?: "char" | "word" }) => {
  if (splitBy === "char") {
    return (
      <span className={className} style={{ display: "inline-block" }}>
        {text.split(' ').map((word, wordIndex) => (
          <span key={wordIndex} style={{ display: "inline-block", whiteSpace: "nowrap" }} className="mr-3 lg:mr-4">
            {word.split('').map((char, charIndex) => (
              <span key={charIndex} className="split-char inline-block text-gradient">
                {char === 'A' ? 'Λ' : char}
              </span>
            ))}
          </span>
        ))}
      </span>
    );
  }

  // Word split
  return (
    <span className={className} style={{ display: "inline-block" }}>
      {text.split(' ').map((word, index) => (
        <span key={index} className="split-word inline-block mr-2 lg:mr-3">
          {word}
        </span>
      ))}
    </span>
  );
};

export default function Home() {
  const container = useRef(null);

  useGSAP(() => {
    // 1. Title chars drop in
    gsap.from(".split-char", {
      y: 130,
      duration: 1.5,
      ease: "expo.out",
      stagger: 0.05,
    });

    // 2. Yellow subtitle words drop in
    gsap.from(".split-word", {
      y: 100,
      opacity: 0,
      duration: 1.5,
      ease: "expo.out",
      stagger: 0.05,
      delay: 0.8,
    });

    // 3. Second subtitle drop in (we didn't split this by lines, just a full fade up is fine or we can fade up the whole block)
    gsap.from(".subtitle-line", {
      y: 100,
      opacity: 0,
      duration: 1.5,
      ease: "expo.out",
      delay: 1,
    });

    // 4. Images fade in
    gsap.from(".left-image, .lamp-hero", {
      y: 100,
      opacity: 0,
      duration: 1.5,
      ease: "expo.out",
      delay: 1.5,
    });

    // 5. Buttons fade in
    gsap.from(".hero-buttons", {
      y: 50,
      opacity: 0,
      duration: 1.2,
      ease: "expo.out",
      delay: 1.8,
    });

    // 6. Button hover pulse (yoyo)
    gsap.to(".hero-button", {
      duration: 2,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut",
      stagger: 0.2,
    });

    // 7. Parallax Scroll Trigger
    gsap.timeline({
      scrollTrigger: {
        trigger: "#hero",
        start: "top top",
        end: "bottom top",
        scrub: true,
      },
    })
      .to(".lamp-hero", { y: 200 }, 0)
      .to(".left-image", { y: -200 }, 0);

  }, { scope: container });

  return (
    <section id="hero" ref={container} className="relative w-full flex flex-col items-center justify-center min-h-[calc(100vh-100px)]">

      <Image
        src={`/images/hand-hero-2.png`}
        alt="hand-hero"
        width={300}
        height={300}
        priority
        className={`left-image filter drop-shadow-lg select-none absolute -left-18 hidden md:block lg:bottom-0 lg:-translate-x-[5%] md:h-[400px] lg:h-[400px] xl:h-auto z-0 opacity-80`}
      />
      <Image
        src={`/images/lamp-hero.png`}
        alt="lamp-hero"
        width={80}
        height={80}
        priority
        className={`lamp-hero filter drop-shadow-md select-none absolute right-0 md:right-1 lg:right-8 top-20 lg:top-[15%] z-0`}
      />

      <div className="flex flex-col items-center gap-4 z-10 relative px-4 text-center max-w-4xl mx-auto w-full mb-32 overflow-hidden py-4">
        {/* Overflow hidden added to parent to cut off the 'y: 130' drop-in effect before it animates up */}
        <h1 className="title text-primary-500 text-6xl md:text-[10vw] lg:text-[8vw] font-bold tracking-tight font-spacegrotest">
          <SplitTextReplica text="Unibyte Archive" splitBy="char" />
        </h1>

        <div className="flex flex-col items-center gap-2 mt-2">
          <p className="max-w-sm sm:max-w-md md:max-w-lg lg:max-w-4xl font-inter text-lg sm:text-xl md:text-2xl lg:text-3xl text-primary-600 font-semibold tracking-tight uppercase">
            <SplitTextReplica text="EXAM ARCHIVE FOR LMD & ING" splitBy="word" />
          </p>
          <p className="subtitle-line max-w-sm md:max-w-md lg:max-w-3xl text-[var(--color-yellow)] font-inter text-base md:text-lg lg:text-xl font-medium text-center mt-2 tracking-wide uppercase">
            made with love by unibyte team
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 justify-center items-center w-full max-w-md mx-auto mt-12 hero-buttons">
          <Link
            href="/LMD"
            className="hero-button w-full sm:w-auto flex-1 bg-white border-2 border-[hsl(314,92%,30%)] text-[hsl(314,92%,30%)] hover:bg-primary-50 font-semibold py-4 px-8 rounded-xl shadow-[0_4px_14px_0_rgba(127,6,121,0.05)] hover:shadow-md transition-all duration-300 text-lg hover:-translate-y-1 block"
          >
            Browse LMD
          </Link>
          <Link
            href="/ING"
            className="hero-button w-full sm:w-auto flex-1 bg-[hsl(314,92%,30%)] hover:bg-[hsl(314,92%,25%)] text-white font-semibold py-4 px-8 rounded-xl shadow-[0_4px_14px_0_rgba(127,6,121,0.39)] hover:shadow-lg transition-all duration-300 text-lg hover:-translate-y-1 block"
          >
            Browse ING
          </Link>
        </div>
      </div>

      {/* Bottom Accent */}
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-primary-200 via-[var(--color-yellow)] to-primary-400 opacity-60"></div>
    </section>
  );
}
