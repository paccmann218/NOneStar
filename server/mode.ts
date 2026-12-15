const KEYS = ["MONID_API_KEY", "NEBIUS_API_KEY", "LLM_API_KEY", "THESYS_API_KEY"];

/**
 * In mock mode the server answers its own Monid and Nebius requests with invented data, so the whole game runs
 * without keys. It is on when no key is set. MOCK=1 forces it on, and MOCK=0 turns it off.
 * Everything made this way is marked MOCK on screen.
 */
export const mocking = () => process.env.MOCK === "1" || (process.env.MOCK !== "0" && !KEYS.some((k) => process.env[k]?.trim()));
