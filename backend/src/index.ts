import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import { CONFIG } from './config';
import { requestLogger, validateChatRequest, rateLimiter } from './middleware/validation';
import { ApiError } from './types';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(requestLogger);

// In-memory model cache
let modelCache: any[] | null = null;
let modelCacheTimestamp = 0;

// Helper to get models
const fetchModels = async (apiKey: string) => {
  const now = Date.now();
  if (modelCache && (now - modelCacheTimestamp < CONFIG.MODEL_CACHE_TTL_MS)) {
    return modelCache;
  }

  try {
    const response = await axios.get(`${CONFIG.OPENROUTER_BASE_URL}/models`, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'HTTP-Referer': CONFIG.APP_URL,
        'X-Title': CONFIG.APP_NAME,
      }
    });

    // Filter logic: This is a simplification. OpenRouter returns 'pricing' object.
    // We pass raw data to frontend for now, or simplistic filtering.
    // Let's pass the raw list and let frontend or this layer filter. 
    // Optimization: Filter here to save bandwidth if list is huge.

    modelCache = response.data.data;
    modelCacheTimestamp = now;
    return modelCache;
  } catch (error) {
    console.error('Failed to fetch models:', error);
    throw new Error('Failed to fetch models from OpenRouter');
  }
};

// GET /api/models
app.get('/api/models', rateLimiter, async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: { code: 'MISSING_API_KEY', message: 'Authorization header required' } });
    return;
  }
  const apiKey = authHeader.split(' ')[1];

  try {
    const models = await fetchModels(apiKey);
    res.json({ data: models });
  } catch (error) {
    res.status(502).json({ error: { code: 'OPENROUTER_ERROR', message: 'Failed to fetch models' } });
  }
});

// POST /api/chat
app.post('/api/chat', rateLimiter, validateChatRequest, async (req: Request, res: Response) => {
  const { model, prompt } = req.body;
  const apiKey = req.headers.authorization?.split(' ')[1];

  try {
    const response = await axios.post(
      `${CONFIG.OPENROUTER_BASE_URL}/chat/completions`,
      {
        model: model,
        messages: [{ role: 'user', content: prompt }], // Phase 2: Single-turn only
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': CONFIG.APP_URL,
          'X-Title': CONFIG.APP_NAME,
          'Content-Type': 'application/json',
        },
        timeout: CONFIG.TIMEOUT_MS, // 30s timeout
      }
    );

    // Return raw response as requested
    res.json(response.data);

  } catch (error: any) {
    if (axios.isAxiosError(error)) {
      if (error.code === 'ECONNABORTED') {
        res.status(504).json({ error: { code: 'TIMEOUT', message: 'Request to OpenRouter timed out' } });
        return;
      }
      if (error.response) {
        res.status(error.response.status).json({
          error: { code: 'UPSTREAM_ERROR', message: JSON.stringify(error.response.data) }
        });
        return;
      }
    }
    console.error('Chat error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
