"use client";

import { useEffect, useRef, useState } from "react";

type UnifiedBackdropProps = {
  theme?: "dark" | "light";
  darkImageUrl?: string;
  darkVideoUrl?: string;
  lightImageUrl?: string;
  lightVideoUrl?: string;
};

export default function UnifiedBackdrop({
  theme = "dark",
  darkImageUrl = "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/0bf7409c-9fa2-4bef-a49d-34903dcc91ad.png",
  darkVideoUrl = "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/4b73c700-3112-4c07-bd48-0af2893dff7c.mp4",
  lightImageUrl = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261021_093215_b7826239-e451-4e15-b42b-d6bcf9497a32.png",
  lightVideoUrl = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260331_045634_e1c98c76-1265-4f5c-882a-4276f2080894.mp4",
}: UnifiedBackdropProps) {
  const darkVideoRef = useRef<HTMLVideoElement | null>(null);
  const lightVideoRef = useRef<HTMLVideoElement | null>(null);
  const [darkReady, setDarkReady] = useState(false);
  const [lightReady, setLightReady] = useState(false);

  // Dark video loop control
  useEffect(() => {
    const v = darkVideoRef.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    v.loop = true;

    if (theme === "dark") {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [theme]);

  // Light video seamless native loop control
  useEffect(() => {
    const v = lightVideoRef.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    v.loop = true;

    if (theme === "light") {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [theme]);

  const isLight = theme === "light";

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden pointer-events-none z-0">
      {/* Dark Backdrop */}
      <div
        className={`absolute inset-0 w-full h-full bg-[#05070d] transition-opacity duration-300 ${
          isLight ? "opacity-0" : "opacity-100"
        }`}
      >
        <div
          aria-hidden="true"
          className="ultra-sharp-bg absolute inset-0 w-full h-full bg-cover bg-center bg-no-repeat pointer-events-none"
          style={{ backgroundImage: `url(${darkImageUrl})` }}
        />
        <video
          ref={darkVideoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onLoadedData={() => setDarkReady(true)}
          onCanPlay={() => setDarkReady(true)}
          className={`ultra-sharp-bg absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300 ${
            darkReady ? "opacity-95" : "opacity-0"
          }`}
          src={darkVideoUrl}
        />
        <div
          aria-hidden="true"
          className="backdrop-overlay absolute inset-0 w-full h-full pointer-events-none"
        />
      </div>

      {/* Light Backdrop (Petalyx Anime-Watercolor Seamless 1080p Video) */}
      <div
        className={`absolute inset-0 w-full h-full bg-[#f4f7f2] transition-opacity duration-300 ${
          isLight ? "opacity-100" : "opacity-0"
        }`}
      >
        <div
          aria-hidden="true"
          className="light-sharp-bg absolute inset-0 w-full h-full bg-cover bg-center bg-no-repeat pointer-events-none"
          style={{ backgroundImage: `url(${lightImageUrl})` }}
        />
        <video
          ref={lightVideoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onLoadedData={() => setLightReady(true)}
          onCanPlay={() => setLightReady(true)}
          poster={lightImageUrl}
          className={`light-sharp-bg absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300 ${
            lightReady ? "opacity-100" : "opacity-0"
          }`}
          src={lightVideoUrl}
        />
      </div>
    </div>
  );
}