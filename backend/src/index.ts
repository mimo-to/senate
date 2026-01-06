import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import { CONFIG } from './config';
import { requestLogger, validateChatRequest, rateLimiter } from './middleware/validation';
import { ApiError, MultiChatResponse, ModelResponse, ErrorCode } from './types';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(requestLogger);

let modelCache: any[] | null = null;
let modelCacheTimestamp = 0;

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
    modelCache = response.data.data;
    modelCacheTimestamp = now;
    return modelCache;
  } catch (error) {
    console.error('Failed to fetch models:', error);
    throw new Error('Failed to fetch models from OpenRouter');
  }
};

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

app.post('/api/chat', rateLimiter, validateChatRequest, async (req: Request, res: Response) => {
  const { model, prompt } = req.body;
  const apiKey = req.headers.authorization?.split(' ')[1];

  try {
    const response = await axios.post(
      `${CONFIG.OPENROUTER_BASE_URL}/chat/completions`,
      {
        model: model,
        messages: [{ role: 'user', content: prompt }],
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': CONFIG.APP_URL,
          'X-Title': CONFIG.APP_NAME,
          'Content-Type': 'application/json',
        },
        timeout: CONFIG.TIMEOUT_MS,
      }
    );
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
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } });
  }
});

// PHASE 3: Multi-Model Chat
app.post('/api/chat/multi', rateLimiter, validateChatRequest, async (req: Request, res: Response) => {
  const { models, prompt } = req.body as { models: string[], prompt: string };
  const apiKey = req.headers.authorization?.split(' ')[1];
  const requestId = crypto.randomUUID(); // Requires Node 19+ or polyfill. If <19, use legacy. Assuming modern Node per instructions.

  // Validation: Max 5 models (Reinforced)
  if (models.length > 5) {
    res.status(400).json({ error: { code: ErrorCode.INVALID_REQUEST, message: 'Max 5 models allowed' } });
    return;
  }

  // Phase Boundary: Reject multi-turn arrays (Payload already guarded by validateChatRequest type check primarily, but logic here ensures strict single-turn)
  // (req.body.prompt is string, so we are safe from array injection)

  const promises = models.map(async (modelId): Promise<{ id: string, result: ModelResponse }> => {
    try {
      const response = await axios.post(
        `${CONFIG.OPENROUTER_BASE_URL}/chat/completions`,
        {
          model: modelId,
          messages: [{ role: 'user', content: prompt }],
        },
        {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'HTTP-Referer': CONFIG.APP_URL,
            'X-Title': CONFIG.APP_NAME,
            'Content-Type': 'application/json',
          },
          timeout: CONFIG.TIMEOUT_MS, // Independent timeout per model
        }
      );

      const content = response.data.choices?.[0]?.message?.content || "";
      return {
        id: modelId,
        result: { status: 'success', text: content }
      };

    } catch (error: any) {
      let code = ErrorCode.UNKNOWN_ERROR;
      let message = 'Unknown error';

      if (axios.isAxiosError(error)) {
        if (error.code === 'ECONNABORTED') {
          code = ErrorCode.TIMEOUT;
          message = 'Model timed out';
        } else if (error.response) {
          // Normalize downstream error
          const status = error.response.status;
          const msg = error.response.data?.error?.message || JSON.stringify(error.response.data);
          code = ErrorCode.PROVIDER_ERROR;
          message = `[${status}] ${msg}`;
        } else {
          code = ErrorCode.OPENROUTER_ERROR;
          message = error.message;
        }
      }

      return {
        id: modelId,
        result: { status: 'error', error: { code, message } }
      };
    }
  });

  // Execute in parallel
  const results = await Promise.all(promises);

  // Construct response map
  const responseMap: Record<string, ModelResponse> = {};
  results.forEach(r => {
    responseMap[r.id] = r.result;
  });

  const finalResponse: MultiChatResponse = {
    requestId,
    order: models, // Preserve request order
    responses: responseMap
  };

  res.json(finalResponse);
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
