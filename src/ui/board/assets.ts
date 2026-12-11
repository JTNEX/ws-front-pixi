const base = `${process.env.PUBLIC_URL ?? ''}/images`;

export const IMAGES = {
  background: `${base}/background.png`,
  back: `${base}/back.png`,
  empty: `${base}/empty.png`,
} as const;
