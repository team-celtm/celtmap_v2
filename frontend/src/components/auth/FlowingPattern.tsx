import React, { useEffect, useRef } from "react";

interface FlowingPatternProps {
  isDarkMode?: boolean;
}

export default function FlowingPattern({ isDarkMode = true }: FlowingPatternProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    let width = (canvas.width = canvas.offsetWidth);
    let height = (canvas.height = canvas.offsetHeight);

    interface Pill {
      x: number;
      y: number;
      width: number;
      length: number;
      speed: number;
      color: string;
      isLight: boolean;
    }

    let pills: Pill[] = [];
    const colWidth = 36;

    const getColors = () => {
      return {
        blue: "rgba(191, 219, 254, 0.6)",
        purple: "rgba(233, 213, 255, 0.6)",
        pink: "rgba(251, 207, 232, 0.6)",
        white: "rgba(255, 255, 255, 0.8)",
      };
    };

    const colors = getColors();

    const initPills = () => {
      pills = [];
      const columns = Math.ceil(width / colWidth);

      for (let column = 0; column < columns; column++) {
        const numPills = 3 + Math.random() * 5;
        for (let index = 0; index < numPills; index++) {
          const rand = Math.random();
          let color = colors.blue;
          if (rand > 0.7) color = colors.purple;
          else if (rand > 0.4) color = colors.pink;
          else if (rand > 0.2) color = colors.white;

          pills.push({
            x: column * colWidth + colWidth / 2,
            y: Math.random() * height,
            width: 14 + Math.random() * 8,
            length: 40 + Math.random() * 60,
            speed: 0.4 + Math.random() * 0.8,
            color,
            isLight: rand > 0.85,
          });
        }
      }
    };

    initPills();

    let animationId: number;

    const render = () => {
      context.clearRect(0, 0, width, height);

      pills.forEach((pill) => {
        pill.y -= pill.speed;
        if (pill.y + pill.length < 0) {
          pill.y = height + Math.random() * 40;
        }

        context.beginPath();
        const radius = pill.width / 2;
        context.roundRect(
          pill.x - radius,
          pill.y,
          pill.width,
          pill.length,
          radius
        );

        context.fillStyle = pill.color;
        context.fill();

        if (pill.isLight) {
          context.shadowBlur = 10;
          context.shadowColor = pill.color;
        } else {
          context.shadowBlur = 0;
        }
      });

      animationId = requestAnimationFrame(render);
    };

    render();

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth;
      height = canvas.height = canvas.offsetHeight;
      initPills();
    };

    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", handleResize);
    };
  }, [isDarkMode]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full pointer-events-none opacity-40 dark:opacity-20"
    />
  );
}

