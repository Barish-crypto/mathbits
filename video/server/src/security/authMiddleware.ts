import { isUsableJwtSecret, resolveJwtSecret, verifyJwt } from "./jwt.js";
import { isJwtTokenRevoked } from "../m610/securityGuards.js";

export interface AuthUser {
  id: string;
  email: string;
  role: "owner" | "admin" | "viewer";
}

export interface AuthRequest {
  headers: { authorization?: string };
  user?: AuthUser;
}

export interface AuthResponse {
  status: (code: number) => AuthResponse;
  json: (data: any) => void;
}

export type NextFunction = () => void;

/**
 * Bearer JWT (HS256) gate.
 * Production: AUTH_REQUIRED=true (default) + usable JWT_SECRET.
 * Tokens must be valid HS256 JWTs signed with JWT_SECRET.
 * Legacy shared-secret equality is disabled; use /api/auth/token to mint JWTs locally.
 */
export function requireAuth(req: AuthRequest, res: AuthResponse, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Missing or invalid token" });
    return;
  }

  const token = authHeader.substring(7).trim();
  if (token.length < 10) {
    res.status(401).json({ error: "Unauthorized: Invalid token" });
    return;
  }

  let secret: string;
  try {
    secret = resolveJwtSecret({ allowEphemeral: false });
  } catch {
    // Fail closed when AuthN is required but secret is not configured.
    if (!isUsableJwtSecret(process.env.JWT_SECRET)) {
      res.status(503).json({
        error: "Auth misconfigured: set a usable JWT_SECRET (≥16 chars, non-placeholder)",
      });
      return;
    }
    secret = process.env.JWT_SECRET!.trim();
  }

  try {
    if (isJwtTokenRevoked(token)) {
      res.status(401).json({ error: "Unauthorized: Token has been revoked" });
      return;
    }
    const payload = verifyJwt(token, secret);
    const role = (payload.role as AuthUser["role"]) || "owner";
    req.user = {
      id: String(payload.sub),
      email: typeof payload.email === "string" ? payload.email : "demo@example.com",
      role: role === "admin" || role === "viewer" || role === "owner" ? role : "owner",
    };
    next();
  } catch (e) {
    res.status(401).json({
      error: `Unauthorized: ${e instanceof Error ? e.message : "Invalid token"}`,
    });
  }
}

export function requireRole(role: "owner" | "admin" | "viewer") {
  return (req: AuthRequest, res: AuthResponse, next: NextFunction) => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const roleHierarchy = { viewer: 0, admin: 1, owner: 2 };
    if (roleHierarchy[user.role] < roleHierarchy[role]) {
      res.status(403).json({ error: "Forbidden: Insufficient permissions" });
      return;
    }
    next();
  };
}
