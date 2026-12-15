import { createAuthClient } from "better-auth/react";

/**
 * Better Auth in the browser. Only the sign-in pages and Settings import it
 * directly; the header loads it when someone signs out, so it stays out of the
 * code every page loads.
 */
export const authClient = createAuthClient();
