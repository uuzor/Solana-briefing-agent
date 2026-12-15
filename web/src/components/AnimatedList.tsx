"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

export default function AnimatedList({
  children,
  className,
  delay = 0.04,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly delay?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{ show: { transition: { staggerChildren: reduced ? 0 : delay } } }}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedItem({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: reduced ? 0 : 6 },
        show: { opacity: 1, y: 0, transition: { duration: reduced ? 0 : 0.24, ease: [0.23, 1, 0.32, 1] } },
      }}
    >
      {children}
    </motion.div>
  );
}
