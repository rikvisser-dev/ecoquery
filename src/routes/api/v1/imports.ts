import { createFileRoute } from "@tanstack/react-router";

import {
	describeImport,
	describeImports,
	describeRemoved,
	providerSchema,
} from "#/lib/chat-import";
import {
	authenticate,
	errorResponse,
	listChatImports,
	removeChatImport,
	saveChatImport,
	userGridIntensity,
} from "#/server/agent";
import { capturePersonEvent } from "#/server/person-analytics";

/**
 * Chat imports for the token's owner. The ecoquery CLI reads a ChatGPT or
 * Claude export on the user's computer and posts only counts per day and
 * model (chatImportSchema in src/lib/chat-import.ts).
 *
 * GET lists the imports, POST saves one (replacing the earlier import from
 * the same app) and DELETE ?provider=chatgpt removes one.
 */
export const Route = createFileRoute("/api/v1/imports")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				try {
					const imports = await listChatImports(await authenticate(request));
					return Response.json({ imports, message: describeImports(imports) });
				} catch (error) {
					return errorResponse(error);
				}
			},
			POST: async ({ request }) => {
				try {
					const agentUser = await authenticate(request);
					const body: unknown = await request.json().catch(() => null);
					if (body === null) {
						return Response.json(
							{
								error:
									"Send the counts as JSON. `ecoquery import <file>` makes them from a ChatGPT or Claude export.",
							},
							{ status: 400 }
						);
					}
					const [saved, gPerKwh] = await Promise.all([
						saveChatImport(agentUser, body),
						userGridIntensity(agentUser),
					]);
					const { rows: _rows, ...summary } = saved;
					capturePersonEvent(request, agentUser, "chat_imported", {
						provider: saved.provider,
						conversations: saved.conversations,
						responses: saved.responses,
						replaced: saved.replaced,
					});
					return Response.json(
						{ import: summary, message: describeImport(saved, gPerKwh) },
						{ status: 201 }
					);
				} catch (error) {
					return errorResponse(error);
				}
			},
			DELETE: async ({ request }) => {
				try {
					const agentUser = await authenticate(request);
					const provider = providerSchema.safeParse(
						new URL(request.url).searchParams.get("provider")
					);
					if (!provider.success) {
						return Response.json(
							{
								error:
									"Say which import to remove: ?provider=chatgpt or ?provider=claude.",
							},
							{ status: 400 }
						);
					}
					const removed = await removeChatImport(agentUser, provider.data);
					capturePersonEvent(request, agentUser, "chat_import_removed", {
						provider: provider.data,
					});
					return Response.json({ removed, message: describeRemoved(removed) });
				} catch (error) {
					return errorResponse(error);
				}
			},
		},
	},
});
