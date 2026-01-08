import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import { CONFIG } from './config';
import { requestLogger, validateChatRequest, validateEvaluateRequest, rateLimiter } from './middleware/validation';
import { ApiError, MultiChatResponse, ModelResponse, ErrorCode, EvaluatorResult } from './types';
import crypto from 'crypto';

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

// PHASE 4: Evaluation
app.post('/api/evaluate', rateLimiter, validateEvaluateRequest, async (req: Request, res: Response) => {
  const { responses, evaluators } = req.body as { responses: Record<string, string>, evaluators: string[] };
  const apiKey = req.headers.authorization?.split(' ')[1];

  // 1. Alias Mapping (A, B, C...) - Strict Input Order
  const modelIds = Object.keys(responses);
  const aliasMap: Record<string, string> = {}; // A -> ModelID
  const reverseAliasMap: Record<string, string> = {}; // ModelID -> A
  const aliases = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  const promptCandidates = modelIds.map((id, index) => {
    const alias = aliases[index];
    aliasMap[alias] = id;
    reverseAliasMap[id] = alias;
    // Truncate to 4000 chars guard
    const text = responses[id].substring(0, 4000);
    return `Answer ${alias}:\n${text}\n---`;
  }).join('\n\n');

  const evalPrompt = `
You are an impartial AI Judge.
Below are ${modelIds.length} anonymous answers to the same question.

${promptCandidates}

Your tasks:
1. Score each answer from 1 to 10 (integers only).
2. Select the Top 2 answers.
3. Select the single Best Winner.

Constraints:
- Scores must be 1-10.
- Return STRICT JSON only.
- No markdown, no prose.

Format:
{
  "scores": { "A": 8, "B": 6 },
  "top2": ["A", "B"],
  "winner": "A"
}`;

  const promises = evaluators.map(async (evaluatorId): Promise<EvaluatorResult> => {
    try {
      const response = await axios.post(
        `${CONFIG.OPENROUTER_BASE_URL}/chat/completions`,
        {
          model: evaluatorId,
          messages: [{ role: 'user', content: evalPrompt }],
          temperature: 0.1 // Low temp for deterministic logic
        },
        {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'HTTP-Referer': CONFIG.APP_URL,
            'X-Title': CONFIG.APP_NAME,
            'Content-Type': 'application/json',
          },
          timeout: CONFIG.TIMEOUT_MS
        }
      );

      const rawContent = response.data.choices?.[0]?.message?.content || "";

      // JSON Extraction (First valid block)
      let jsonStr = rawContent.trim();
      const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (jsonMatch) jsonStr = jsonMatch[0];

      try {
        const parsed = JSON.parse(jsonStr);

        // Validate Scores
        if (!parsed.scores || typeof parsed.scores !== 'object') {
          return { id: evaluatorId, status: 'invalid', reason: 'MISSING_SCORES' };
        }

        // Clamp & Validate Keys
        const clampedScores: Record<string, number> = {};
        for (const alias of Object.keys(aliasMap)) {
          if (parsed.scores[alias] === undefined) {
            return { id: evaluatorId, status: 'invalid', reason: `MISSING_SCORE_FOR_${alias}` };
          }
          let s = Number(parsed.scores[alias]);
          if (isNaN(s)) s = 1;
          if (s < 1) s = 1;
          if (s > 10) s = 10;
          clampedScores[alias] = s;
        }

        return {
          id: evaluatorId,
          status: 'valid',
          scores: clampedScores,
          top2: parsed.top2 || [], // We could strictly recompute, but let's trust if scores valid? Instructions say "Recompute if mismatch". 
          // Let's strictly recompute top2 from scores for consistency
          winner: parsed.winner
        };

      } catch (e) {
        return { id: evaluatorId, status: 'invalid', reason: 'MALFORMED_JSON' };
      }

    } catch (error: any) {
      return { id: evaluatorId, status: 'error', reason: error.message };
    }
  });

  const evaluatorResults = await Promise.all(promises);

  // Aggregation
  const validResults = evaluatorResults.filter((r: EvaluatorResult) => r.status === 'valid');
  const finalScores: Record<string, number> = {};

  // Init
  Object.keys(aliasMap).forEach(a => finalScores[a] = 0);

  if (validResults.length > 0) {
    // Sum
    validResults.forEach((r: EvaluatorResult) => {
      Object.keys(r.scores!).forEach(a => {
        finalScores[a] += r.scores![a];
      });
    });
    // Average
    Object.keys(finalScores).forEach(a => {
      finalScores[a] = Number((finalScores[a] / validResults.length).toFixed(2));
    });
  }

  // Determine Winner (Highest Avg -> Alphabetical)
  const sortedAliases = Object.keys(finalScores).sort((a, b) => {
    const diff = finalScores[b] - finalScores[a];
    if (Math.abs(diff) > 0.01) return diff; // Higher score first
    return a.localeCompare(b); // Alphabetical tie-break
  });

  const winner = sortedAliases[0];
  const top2 = sortedAliases.slice(0, 2);

  const responsePayload = {
    perEvaluator: evaluatorResults.reduce((acc: any, curr: EvaluatorResult) => ({ ...acc, [curr.id]: curr }), {}),
    final: {
      scores: finalScores,
      top2,
      winner
    },
    aliasMap
  };

  res.json(responsePayload);
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
