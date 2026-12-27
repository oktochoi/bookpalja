import type { Instrumentation } from "next";

/**
 * One line per server error, to find by the number that the error page shows. Next.js
 * prints the error itself. The address is left out, since it can hold an invitation,
 * and so are the message and headers.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const { digest, name } = (typeof error === "object" && error !== null ? error : {}) as { digest?: unknown; name?: unknown };
  console.error(JSON.stringify({ event: "request-error", number: digest ?? null, name: name ?? null, method: request.method, route: context.routePath, type: context.routeType, release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null }));
};
