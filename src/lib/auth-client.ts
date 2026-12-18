import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import type { auth } from "#/lib/auth";

/**
 * Better Auth in the browser. Only the sign-in pages and Settings import it
 * directly; the header loads it when someone signs out, so it stays out of the
 * code every page loads. The server's extra user fields are only typed here
 * (`import type`), so none of its code reaches the browser.
 */
export const authClient = createAuthClient({
	plugins: [inferAdditionalFields<typeof auth>()],
});
