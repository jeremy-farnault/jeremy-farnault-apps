import type { IncomingMessage } from "node:http";
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  USER_HEADER,
  verifySignedRequest,
} from "@jf/aider-protocol/sign";

function header(req: IncomingMessage, name: string): string | undefined {
  const raw = req.headers[name];
  return Array.isArray(raw) ? raw[0] : raw;
}

/**
 * The user a chat request is for, when Aider signed it with the shared secret (see
 * @jf/aider-protocol/sign); null otherwise. The secret itself never travels.
 */
export function signedUserId(req: IncomingMessage, secret: string, body: string): string | null {
  return verifySignedRequest(
    secret,
    {
      userId: header(req, USER_HEADER)?.trim(),
      timestamp: header(req, TIMESTAMP_HEADER),
      signature: header(req, SIGNATURE_HEADER),
    },
    body
  );
}
