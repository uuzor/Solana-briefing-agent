"use client";

import { motion, useReducedMotion } from "motion/react";

export default function BlurText({
  text,
  className,
  delay = 0,
}: {
  readonly text: string;
  readonly className?: string;
  readonly delay?: number;
}) {
  const reduced = useReducedMotion();
  const words = text.split(" ");
  return (
    <span className={className}>
      {words.map((word, index) => (
        <motion.span
          key={`${word}-${index}`}
          className="inline-block"
          initial={{ opacity: 0, filter: reduced ? "blur(0px)" : "blur(6px)", y: reduced ? 0 : 4 }}
          animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
          transition={{ duration: reduced ? 0 : 0.28, delay: reduced ? 0 : delay + index * 0.025 }}
        >
          {word}
          {index < words.length - 1 ? "\u00a0" : ""}
        </motion.span>
      ))}
    </span>
  );
}
