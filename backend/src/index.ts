import express, { Request, Response } from 'express'; // Force Restart

import cors from 'cors';
import dotenv from 'dotenv';
import { CONFIG } from './config';
import { requestLogger, validateChatRequest, validateEvaluateRequest, rateLimiter } from './middleware/validation';
import { ApiError, MultiChatResponse, ModelResponse, ErrorCode, EvaluatorResult } from './types';
import crypto from 'crypto';
import { getProvider } from './providers';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(requestLogger);

// Helper to extract Auth
const getApiKey = (req: Request): string | undefined => {
  return req.headers.authorization?.split(' ')[1];
};

// ENDPOINT: Get Models
app.post('/api/models', rateLimiter, async (req: Request, res: Response) => {
  const { provider } = req.body;
  const apiKey = getApiKey(req);

  if (!provider || typeof provider !== 'string') {
    res.status(400).json({ error: { code: 'INVALID_PROVIDER', message: 'Provider ID required' } });
    return;
  }

  try {
    const adapter = getProvider(provider);

    // Auth Check
    if (adapter.requiresKey && !apiKey) {
      res.status(401).json({ error: { code: 'MISSING_API_KEY', message: 'Authorization header required' } });
      return;
    }

    const models = await adapter.getModels(apiKey);

    // Map to frontend expected format
    const formattedModels = models.map(m => ({
      id: m.id,
      name: m.label,
      pricing: { prompt: '0', completion: '0' }
    }));

    res.json({ data: formattedModels });
  } catch (error: any) {
    res.status(400).json({ error: { code: error.code || 'PROVIDER_ERROR', message: error.message } });
  }
});

// ENDPOINT: Multi-Chat
app.post('/api/chat/multi', rateLimiter, validateChatRequest, async (req: Request, res: Response) => {
  const { models, prompt, keyring } = req.body as {
    models: { id: string, provider: string }[],
    prompt: string,
    keyring: Record<string, string>
  };

  const requestId = crypto.randomUUID();

  // Validate Keyring Presence
  if (!keyring || typeof keyring !== 'object') {
    res.status(400).json({ error: { code: 'MISSING_KEYRING', message: 'Keyring object required in body.' } });
    return;
  }

  const promises = models.map(async (model): Promise<{ id: string, result: ModelResponse }> => {
    try {
      const adapter = getProvider(model.provider);
      let apiKey = keyring[model.provider];

      // Auth Check per Provider
      if (adapter.requiresKey) {
        if (!apiKey) {
          throw new Error(`Missing API Key for provider '${model.provider}'`);
        }
        if (apiKey.startsWith('sk-')) {
          // Standard check, but some like openrouter also start with sk- or similar. 
          // Trust the keyring value for now. 
        }
      }

      const text = await adapter.chat({
        apiKey,
        model: model.id,
        prompt,
        temperature: 0.7,
        mode: 'reasoning'
      });

      return {
        id: model.id,
        result: { status: 'success', text }
      };
    } catch (error: any) {
      return {
        id: model.id,
        result: { status: 'error', error: { code: error.code || ErrorCode.PROVIDER_ERROR, message: error.message } }
      };
    }
  });

  const results = await Promise.all(promises);

  const responseMap: Record<string, ModelResponse> = {};
  results.forEach(r => { responseMap[r.id] = r.result; });

  const finalResponse: MultiChatResponse = {
    requestId,
    order: models.map(m => m.id),
    responses: responseMap
  };

  res.json(finalResponse);
});

// ENDPOINT: Evaluation
app.post('/api/evaluate', rateLimiter, validateEvaluateRequest, async (req: Request, res: Response) => {
  const { responses, evaluators, keyring } = req.body as {
    responses: Record<string, string>,
    evaluators: { id: string, provider: string }[],
    keyring: Record<string, string>
  };

  // Note: We ignore the Authorization header in favor of the keyring for multi-provider support.

  try {
    // 1. Alias Mapping
    const modelIds = Object.keys(responses);
    const aliasMap: Record<string, string> = {};
    const aliases = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

    const promptCandidates = modelIds.map((id, index) => {
      const alias = aliases[index];
      aliasMap[alias] = id;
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
- Format: { "scores": { "A": 8 }, "top2": ["A"], "winner": "A" }
`;

    const promises = evaluators.map(async (evaluator): Promise<EvaluatorResult> => {
      try {
        const adapter = getProvider(evaluator.provider);
        const token = keyring[evaluator.provider];

        // 1. MOCK SHORT-CIRCUIT
        if (adapter.id === 'mock') {
          // Proceed
        } else {
          // 2. STRICT AUTH
          if (adapter.requiresKey) {
            if (!token) {
              throw new Error(`Missing API Key for provider '${evaluator.provider}'`);
            }
          }
        }

        const rawContent = await adapter.chat({
          apiKey: token,
          model: evaluator.id,
          prompt: evalPrompt,
          temperature: 0.1,
          mode: 'evaluation' // Explicit Mode
        });

        // JSON Extraction
        let jsonStr = rawContent.trim();
        const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
        if (jsonMatch) jsonStr = jsonMatch[0];

        try {
          const parsed = JSON.parse(jsonStr);
          // Simple validation
          if (!parsed.scores) throw new Error('Missing scores');

          const clampedScores: Record<string, number> = {};
          for (const alias of Object.keys(aliasMap)) {
            let s = Number(parsed.scores[alias] || 1);
            if (s < 1) s = 1; if (s > 10) s = 10;
            clampedScores[alias] = s;
          }

          return {
            id: evaluator.id,
            status: 'valid',
            scores: clampedScores,
            top2: parsed.top2 || [],
            winner: parsed.winner
          };
        } catch (e) {
          return { id: evaluator.id, status: 'invalid', reason: 'MALFORMED_JSON' };
        }
      } catch (error: any) {
        return { id: evaluator.id, status: 'error', reason: error.message };
      }
    });

    const evaluatorResults = await Promise.all(promises);

    // Aggregation Logic (Same as before)
    const validResults = evaluatorResults.filter((r: EvaluatorResult) => r.status === 'valid');
    const finalScores: Record<string, number> = {};
    Object.keys(aliasMap).forEach(a => finalScores[a] = 0);

    if (validResults.length > 0) {
      validResults.forEach(r => {
        Object.keys(r.scores!).forEach(a => finalScores[a] += r.scores![a]);
      });
      Object.keys(finalScores).forEach(a => {
        finalScores[a] = Number((finalScores[a] / validResults.length).toFixed(2));
      });
    }

    const sortedAliases = Object.keys(finalScores).sort((a, b) => {
      const diff = finalScores[b] - finalScores[a];
      if (Math.abs(diff) > 0.01) return diff;
      return a.localeCompare(b);
    });

    res.json({
      perEvaluator: evaluatorResults.reduce((acc: any, curr) => ({ ...acc, [curr.id]: curr }), {}),
      final: { scores: finalScores, top2: sortedAliases.slice(0, 2), winner: sortedAliases[0] },
      aliasMap
    });

  } catch (error: any) {
    res.status(400).json({ error: { code: error.code || 'INTERNAL_ERROR', message: error.message } });
  }
});

// Global 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `Endpoint '${req.path}' not found` } });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
