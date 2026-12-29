export const cloud = !!(process.env.RENDER || process.env.ZORI_CLOUD);
export const live = process.env.STORE_MODE === "live";
export const preview = !live && cloud;
export const site = (process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, "");
