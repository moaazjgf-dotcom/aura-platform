"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";

interface TiltCard3DProps {
  children: ReactNode;
  className?: string;
  intensity?: number;
  disabled?: boolean;
  glowColor?: string;
  onClick?: () => void;
}

/** Hardware-accelerated 3D perspective tilt wrapper with a specular light sheen. */
export default function TiltCard3D({
  children,
  className = "",
  intensity = 12,
  disabled = false,
  glowColor = "rgba(139,92,246,0.35)",
  onClick,
}: TiltCard3DProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState("rotateX(0deg) rotateY(0deg) scale3d(1,1,1)");
  const [sheen, setSheen] = useState({ x: 50, y: 50, active: false });

  const handleMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (disabled) return;
      const node = ref.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const px = (event.clientX - rect.left) / rect.width;
      const py = (event.clientY - rect.top) / rect.height;
      const rotateY = (px - 0.5) * intensity * 2;
      const rotateX = (0.5 - py) * intensity * 2;
      setTransform(`rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(1.02,1.02,1.02)`);
      setSheen({ x: px * 100, y: py * 100, active: true });
    },
    [disabled, intensity],
  );

  const handleLeave = useCallback(() => {
    setTransform("rotateX(0deg) rotateY(0deg) scale3d(1,1,1)");
    setSheen((prev) => ({ ...prev, active: false }));
  }, []);

  return (
    <div
      style={{ perspective: "1200px" }}
      className={disabled ? "cursor-not-allowed" : "cursor-pointer"}
    >
      <div
        ref={ref}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        onClick={disabled ? undefined : onClick}
        style={{
          transform,
          transformStyle: "preserve-3d",
          transition: "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 320ms ease",
          boxShadow: sheen.active && !disabled ? `0 30px 80px -40px ${glowColor}` : undefined,
        }}
        className={`tilt-card aura-glass aura-border-glow relative overflow-hidden rounded-3xl ${
          disabled ? "opacity-60" : ""
        } ${className}`}
      >
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: sheen.active && !disabled ? 1 : 0,
            background: `radial-gradient(320px circle at ${sheen.x}% ${sheen.y}%, rgba(255,255,255,0.11), transparent 62%)`,
          }}
        />
        <span className="tilt-sheen" />
        <div style={{ transform: "translateZ(28px)" }} className="relative">
          {children}
        </div>
      </div>
    </div>
  );
}
