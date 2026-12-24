import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { Db } from './db.js';

const email = z.string().trim().toLowerCase().email();
const signup = z.object({ email, password: z.string().min(8).max(72), name: z.string().trim().min(1).max(50) });
const login = z.object({ email, password: z.string().max(72) });

export function authRouter(db: Db, secret: string) {
  const router = Router();
  const session = (u: any) => ({
    token: jwt.sign({ sub: String(u.id) }, secret, { expiresIn: '7d' }),
    user: { id: u.id, email: u.email, name: u.name, role: u.role },
  });

  router.post('/signup', async (req, res) => {
    const body = signup.safeParse(req.body);
    if (!body.success) return void res.status(400).json({ error: 'Valid email, name and 8+ character password required' });
    const { email, password, name } = body.data;
    // role is never read from the request
    const { rows } = await db.query(
      'INSERT INTO users (email, name, password_hash) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING RETURNING *',
      [email, name, await bcrypt.hash(password, 10)],
    );
    if (!rows[0]) return void res.status(409).json({ error: 'Email already registered' });
    res.status(201).json(session(rows[0]));
  });

  router.post('/login', async (req, res) => {
    const body = login.safeParse(req.body);
    if (!body.success) return void res.status(400).json({ error: 'Email and password required' });
    const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [body.data.email]);
    if (!rows[0] || !(await bcrypt.compare(body.data.password, rows[0].password_hash)))
      return void res.status(401).json({ error: 'Wrong email or password' });
    res.json(session(rows[0]));
  });
  return router;
}

/** Checks the Bearer token, then reads the role from the database. */
export function requireRole(db: Db, secret: string, ...roles: string[]): RequestHandler {
  return async (req, res, next) => {
    let id: number;
    try {
      const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
      id = Number((jwt.verify(token, secret) as jwt.JwtPayload).sub);
    } catch {
      return void res.status(401).json({ error: 'Login required' });
    }
    const { rows } = await db.query('SELECT id, role FROM users WHERE id = $1', [id]);
    if (!rows[0]) return void res.status(401).json({ error: 'Login required' });
    if (!roles.includes(rows[0].role)) return void res.status(403).json({ error: 'Not allowed' });
    res.locals.user = rows[0];
    next();
  };
}
