import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-crypto.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

const OWNER_ADMIN_EMAIL = 'faisolindra74@gmail.com';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  roleName: 'super_admin' | 'guru' | 'siswa';
  classId: number | null;
  nisnOrNip: string;
  avatarUrl: string;
  assignedSubjects: number[];
  isActive: boolean;
}

export interface AuthRequest extends Request {
  currentUser?: AuthenticatedUser;
}

async function resolveUserFromToken(token: string): Promise<AuthenticatedUser | null> {
  // 1. Check server-issued HMAC Bearer token first (email/password login)
  if (token.startsWith('mh.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    const found = await db
      .select()
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);
    const u = found[0];
    if (!u || !u.isActive) return null;
    return {
      id: u.id,
      uid: u.uid,
      email: u.email,
      fullName: u.fullName,
      roleName: u.roleName as 'super_admin' | 'guru' | 'siswa',
      classId: u.classId,
      nisnOrNip: u.nisnOrNip ?? '',
      avatarUrl: u.avatarUrl ?? '',
      assignedSubjects: u.assignedSubjects ?? [],
      isActive: u.isActive,
    };
  }

  // 2. Otherwise verify Firebase Auth ID Token (Google Sign-In)
  const decoded = await adminAuth.verifyIdToken(token);
  const email = (decoded.email ?? `${decoded.uid}@firebase.local`).toLowerCase();
  const displayName = decoded.name || email.split('@')[0];

  const existingByUid = await db
    .select()
    .from(users)
    .where(eq(users.uid, decoded.uid))
    .limit(1);

  if (existingByUid[0]) {
    const u = existingByUid[0];
    if (!u.isActive) return null;
    return {
      id: u.id,
      uid: u.uid,
      email: u.email,
      fullName: u.fullName,
      roleName: u.roleName as 'super_admin' | 'guru' | 'siswa',
      classId: u.classId,
      nisnOrNip: u.nisnOrNip ?? '',
      avatarUrl: u.avatarUrl ?? '',
      assignedSubjects: u.assignedSubjects ?? [],
      isActive: u.isActive,
    };
  }

  const existingByEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existingByEmail[0]) {
    const updated = await db
      .update(users)
      .set({ uid: decoded.uid, avatarUrl: decoded.picture ?? existingByEmail[0].avatarUrl, updatedAt: new Date() })
      .where(eq(users.id, existingByEmail[0].id))
      .returning();
    const u = updated[0];
    if (!u || !u.isActive) return null;
    return {
      id: u.id,
      uid: u.uid,
      email: u.email,
      fullName: u.fullName,
      roleName: u.roleName as 'super_admin' | 'guru' | 'siswa',
      classId: u.classId,
      nisnOrNip: u.nisnOrNip ?? '',
      avatarUrl: u.avatarUrl ?? '',
      assignedSubjects: u.assignedSubjects ?? [],
      isActive: u.isActive,
    };
  }

  const initialRole = email === OWNER_ADMIN_EMAIL ? 'super_admin' : 'siswa';
  const inserted = await db
    .insert(users)
    .values({
      uid: decoded.uid,
      email,
      fullName: displayName,
      roleName: initialRole,
      avatarUrl: decoded.picture ?? '',
      isActive: true,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email, updatedAt: new Date() },
    })
    .returning();

  const u = inserted[0];
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    fullName: u.fullName,
    roleName: u.roleName as 'super_admin' | 'guru' | 'siswa',
    classId: u.classId,
    nisnOrNip: u.nisnOrNip ?? '',
    avatarUrl: u.avatarUrl ?? '',
    assignedSubjects: u.assignedSubjects ?? [],
    isActive: u.isActive,
  };
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice(7).trim();
  try {
    const user = await resolveUserFromToken(token);
    if (user) req.currentUser = user;
  } catch {
    // Ignore invalid optional token
  }
  return next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Akses ditolak: silakan masuk terlebih dahulu.' });
  }
  const token = authHeader.slice(7).trim();
  try {
    const user = await resolveUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Sesi tidak valid atau akun dinonaktifkan.' });
    }
    req.currentUser = user;
    return next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    return res.status(401).json({ error: 'Token autentikasi tidak valid atau kedaluwarsa.' });
  }
};

export const requireRole = (allowedRoles: Array<'super_admin' | 'guru' | 'siswa'>) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.currentUser) {
      return res.status(401).json({ error: 'Autentikasi diperlukan.' });
    }
    if (!allowedRoles.includes(req.currentUser.roleName)) {
      return res.status(403).json({
        error: 'Anda tidak memiliki hak akses untuk tindakan ini.',
      });
    }
    return next();
  };
};
