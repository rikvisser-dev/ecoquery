import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";

import { withReadReplicas } from "./replication.ts";
import * as schema from "./schema.ts";

/** Reads may come from a nearby replica; see ./replication.ts. */
export const db = drizzle(withReadReplicas(env.DB, "d1-bookmark"), { schema });
