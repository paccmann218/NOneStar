import { handle } from "../server/app.ts";

/** Vercel entry point. Local development uses the same handler through vite.config.ts. */
export const maxDuration = 90;
export const GET = handle;
export const POST = handle;
