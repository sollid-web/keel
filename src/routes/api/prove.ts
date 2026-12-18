import { createFileRoute } from "@tanstack/react-router";
import { proveBoundaries, proveHash } from "@/lib/pharos/prove";

const HASH = /^0x[a-fA-F0-9]{64}$/;

export const Route = createFileRoute("/api/prove")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const hash = new URL(request.url).searchParams.get("hash");
        try {
          if (hash) {
            if (!HASH.test(hash)) {
              return Response.json({ ok: false, error: "Hash must be 0x plus 64 hex characters." }, { status: 400 });
            }
            return Response.json(await proveHash(hash));
          }
          return Response.json(await proveBoundaries());
        } catch (error) {
          const message = error instanceof Error ? error.message : "Atlantic did not answer.";
          return Response.json({ ok: false, error: message }, { status: 503 });
        }
      },
    },
  },
});
