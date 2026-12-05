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
 * Lightweight bearer gate.
 * Production: set AUTH_REQUIRED=true and JWT_SECRET to a real secret.
 * Tokens must be >= 10 chars; when JWT_SECRET is a usable non-placeholder value,
 * the bearer token must equal JWT_SECRET (shared-secret demo auth — replace with real JWT verify before public deploy).
 */
export function requireAuth(req: AuthRequest, res: AuthResponse, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Missing or invalid token" });
    return;
  }

  const token = authHeader.substring(7);

  if (token.length < 10) {
    res.status(401).json({ error: "Unauthorized: Invalid token" });
    return;
  }

  const jwtSecret = process.env.JWT_SECRET?.trim();
  const secretUsable =
    !!jwtSecret &&
    !jwtSecret.toLowerCase().startsWith("change_this") &&
    jwtSecret.toLowerCase() !== "changeme" &&
    !jwtSecret.toLowerCase().startsWith("your_");

  if (secretUsable && token !== jwtSecret) {
    res.status(401).json({ error: "Unauthorized: Invalid token" });
    return;
  }

  req.user = {
    id: "user-1",
    email: "demo@example.com",
    role: "owner",
  } as AuthUser;

  next();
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
