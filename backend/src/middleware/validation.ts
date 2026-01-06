import { Request, Response, NextFunction } from 'express';
import { CONFIG } from '../config';

// In-memory rate limit store (IP -> { count, startTime })
const rateLimitStore: Record<string, { count: number; startTime: number }> = {};

export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
    // Redact API Key from logs
    const headers = { ...req.headers };
    if (headers.authorization) {
        headers.authorization = 'Bearer [REDACTED]';
    }
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`, {
        headers: headers,
        body: req.body // Body logging might need redaction if it containedsensitive info, but prompt is okay for now
    });
    next();
};

export const validateChatRequest = (req: Request, res: Response, next: NextFunction) => {
    // 1. Content-Type Check
    if (req.method === 'POST' && !req.is('application/json')) {
        res.status(400).json({ error: { code: 'INVALID_CONTENT_TYPE', message: 'Content-Type must be application/json' } });
        return;
    }

    // 2. Auth Header Check
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: { code: 'MISSING_API_KEY', message: 'Authorization header with Bearer token is required' } });
        return;
    }

    // 3. Body Validation
    const { model, prompt, history } = req.body;

    if (history) {
        res.status(400).json({ error: { code: 'PHASE_BOUNDARY_VIOLATION', message: 'Multi-turn chat history is not allowed in this phase.' } });
        return;
    }

    if (!model || typeof model !== 'string') {
        res.status(400).json({ error: { code: 'INVALID_MODEL', message: 'Model ID is required and must be a string' } });
        return;
    }

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
        res.status(400).json({ error: { code: 'INVALID_PROMPT', message: 'Prompt is required and must be a non-empty string' } });
        return;
    }

    next();
};

export const rateLimiter = (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();

    if (!rateLimitStore[ip]) {
        rateLimitStore[ip] = { count: 1, startTime: now };
    } else {
        const data = rateLimitStore[ip];
        if (now - data.startTime > CONFIG.RATE_LIMIT_WINDOW_MS) {
            // Reset window
            data.count = 1;
            data.startTime = now;
        } else {
            data.count++;
            if (data.count > CONFIG.RATE_LIMIT_MAX_REQUESTS) {
                res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } });
                return;
            }
        }
    }
    next();
};
