/** Demo mode shows ONLY sample data, with a banner. Production shows only real data. */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

export const PASSWORD_MIN_LENGTH = 12;
export const INVITE_TTL_DAYS = 7;
