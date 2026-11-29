import { type Variants } from 'framer-motion';

export const pageTransitionVariants: Variants = {
  initial: { opacity: 0, y: 15 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -15 },
};

export const modalOverlayVariants: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

export const modalContentVariants: Variants = {
  initial: { scale: 0.95, opacity: 0, y: 20 },
  animate: { scale: 1, opacity: 1, y: 0, transition: { type: 'spring', stiffness: 400, damping: 30 } },
  exit: { scale: 0.95, opacity: 0, y: 20, transition: { duration: 0.2 } },
};

export const slideInPanelVariants: Variants = {
    initial: { x: '100%' },
    animate: { x: '0%', transition: { type: 'spring', stiffness: 350, damping: 35 } },
    exit: { x: '100%', transition: { duration: 0.3, ease: 'easeInOut' } },
};

export const toastVariants: Variants = {
    initial: { opacity: 0, y: 50, scale: 0.3 },
    animate: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 400, damping: 25 } },
    exit: { opacity: 0, y: 20, scale: 0.7, transition: { duration: 0.2 } },
};

export const chatMessageVariants: Variants = {
    initial: { opacity: 0, y: 20, filter: 'blur(4px)' },
    animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
    exit: { opacity: 0, y: -10, filter: 'blur(4px)' },
};


// --- Diffing Utility ---

export type DiffResult = {
  value: string;
  added?: boolean;
  removed?: boolean;
}[];

// Basic word-level diff using LCS algorithm
export const diffWords = (oldStr: string, newStr: string): DiffResult => {
  const oldWords = oldStr.split(/(\s+)/);
  const newWords = newStr.split(/(\s+)/);
  const M = oldWords.length;
  const N = newWords.length;

  const dp = Array.from({ length: M + 1 }, () => Array(N + 1).fill(0));

  for (let i = 1; i <= M; i++) {
    for (let j = 1; j <= N; j++) {
      if (oldWords[i - 1] === newWords[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const result: DiffResult = [];
  let i = M, j = N;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldWords[i - 1] === newWords[j - 1]) {
      result.unshift({ value: oldWords[i - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      result.unshift({ value: newWords[j - 1], added: true });
      j--;
    } else if (i > 0 && (j === 0 || dp[i][j - 1] < dp[i - 1][j])) {
      result.unshift({ value: oldWords[i - 1], removed: true });
      i--;
    } else {
        break;
    }
  }

  return result;
};
