import { Request, Response, NextFunction } from 'express';
import { CONFIG } from '../config';

// In-memory rate limit store
const rateLimitStore: Record<string, { count: number; startTime: number }> = {};

export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
    const headers = { ...req.headers };
    if (headers.authorization) {
        headers.authorization = 'Bearer [REDACTED]';
    }
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`, {
        headers: headers,
        // Avoid logging large bodies or prompts if sensitive, but structure is fine
        bodyKeys: Object.keys(req.body || {})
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
    const { model, models, prompt, history, scoring, ranking, evaluation } = req.body;

    // Phase Boundary Guards
    if (history || scoring || ranking || evaluation) {
        res.status(400).json({ error: { code: 'PHASE_BOUNDARY_VIOLATION', message: 'Advanced logic (history, scoring, ranking) is not allowed in this phase.' } });
        return;
    }

    // Common Prompt Check
    if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
        res.status(400).json({ error: { code: 'INVALID_PROMPT', message: 'Prompt is required and must be a non-empty string' } });
        return;
    }

    // Route-specific checks
    if (req.path === '/api/chat/multi') {
        if (!Array.isArray(models)) {
            res.status(400).json({ error: { code: 'INVALID_MODELS', message: 'Models must be an array for multi-chat endpoint.' } });
            return;
        }
        if (models.length === 0 || models.length > CONFIG.MAX_CONCURRENT_MODELS) {
            res.status(400).json({ error: { code: 'INVALID_MODEL_COUNT', message: `Models array must have between 1 and ${CONFIG.MAX_CONCURRENT_MODELS} items.` } });
            return;
        }
        // Check entries: Support { id: string, provider: string }
        const isValidStructure = models.every(m =>
            typeof m === 'object' && m !== null &&
            typeof m.id === 'string' &&
            typeof m.provider === 'string'
        );

        if (!isValidStructure) {
            res.status(400).json({ error: { code: 'INVALID_MODEL_STRUCTURE', message: 'Models must be objects with {id, provider}.' } });
            return;
        }
    } else {
        // Single chat
        if (!model || typeof model !== 'string') {
            res.status(400).json({ error: { code: 'INVALID_MODEL', message: 'Model ID is required and must be a string' } });
            return;
        }
    }

    next();
};

export const validateEvaluateRequest = (req: Request, res: Response, next: NextFunction) => {
    const { responses, evaluators, keyring } = req.body;

    // 0. Validate Keyring
    if (!keyring || typeof keyring !== 'object') {
        res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Keyring object required' } });
        return;
    }

    // 1. Validate Responses (Min 2, Max 5)
    if (!responses || typeof responses !== 'object' || Array.isArray(responses)) {
        res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Responses must be an object' } });
        return;
    }
    const keys = Object.keys(responses);
    if (keys.length < 2 || keys.length > 5) {
        res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Must evaluate between 2 and 5 models' } });
        return;
    }

    // 2. Validate Evaluators (Min 1, Max 2)
    if (!evaluators || !Array.isArray(evaluators) || evaluators.length < 1 || evaluators.length > 2) {
        res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Must select 1 or 2 evaluators' } });
        return;
    }

    // Check evaluator structure
    const isValidEvaluators = evaluators.every((e: any) =>
        typeof e === 'object' && e !== null &&
        typeof e.id === 'string' &&
        typeof e.provider === 'string'
    );
    if (!isValidEvaluators) {
        res.status(400).json({ error: { code: 'INVALID_EVALUATOR_STRUCTURE', message: 'Evaluators must be objects with {id, provider}' } });
        return;
    }

    // 3. Phase Boundary Guards (Strict)
    const forbiddenKeys = ['synthesis', 'aggregation', 'finalText'];
    const hasForbidden = Object.keys(req.body).some(k => forbiddenKeys.includes(k));
    if (hasForbidden) {
        res.status(400).json({ error: { code: 'PHASE_BOUNDARY_VIOLATION', message: 'Evaluation only. Synthesis forbidden.' } });
        return;
    }

    next();
};

// Phase 6: Synthesis Validation
export const validateSynthesizeRequest = (req: Request, res: Response, next: NextFunction) => {
    const { primary, secondary, synthModel, keyring } = req.body;

    // 0. Base Validation
    if (!keyring || typeof keyring !== 'object') {
        res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Keyring object required' } });
        return;
    }

    if (!primary || typeof primary !== 'string') {
        res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Primary text required' } });
        return;
    }
    if (!secondary || typeof secondary !== 'string') {
        res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Secondary text required' } });
        return;
    }

    if (!synthModel || typeof synthModel !== 'object') {
        res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Synthesis Model required' } });
        return;
    }

    if (!synthModel.id || !synthModel.provider) {
        res.status(400).json({ error: { code: 'INVALID_MODEL_STRUCTURE', message: 'Models must be objects with {id, provider}.' } });
        return;
    }

    // Phase Boundary Guards (Strict)
    const forbiddenKeys = ['scores', 'votes', 'ranking', 'evaluators', 'history', 'messages'];
    const hasForbidden = Object.keys(req.body).some(k => forbiddenKeys.includes(k));
    if (hasForbidden) {
        res.status(400).json({ error: { code: 'PHASE_BOUNDARY_VIOLATION', message: 'Synthesis inputs only. Scores/History forbidden.' } });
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
