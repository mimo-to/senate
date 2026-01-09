import express, { Request, Response } from 'express'; // Force Restart

import cors from 'cors';
import dotenv from 'dotenv';
import { CONFIG } from './config';
import { requestLogger, validateChatRequest, validateEvaluateRequest, validateSynthesizeRequest, rateLimiter } from './middleware/validation';
import { ApiError, MultiChatResponse, ModelResponse, ErrorCode, EvaluatorResult } from './types';
import crypto from 'crypto';
import { getProvider } from './providers';
import { aggregateVotes } from './council/voteAggregator';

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

    // Phase 5: Voting Aggregation
    const aggregation = aggregateVotes(evaluatorResults, aliasMap);

    res.json({
      perEvaluator: evaluatorResults.reduce((acc: any, curr) => ({ ...acc, [curr.id]: curr }), {}),
      final: aggregation,
      aliasMap
    });

  } catch (error: any) {
    res.status(400).json({ error: { code: error.code || 'INTERNAL_ERROR', message: error.message } });
  }
});

// ENDPOINT: Synthesis
app.post('/api/synthesize', rateLimiter, validateSynthesizeRequest, async (req: Request, res: Response) => {
  const { primary, secondary, synthModel, keyring } = req.body as {
    primary: string,
    secondary: string,
    synthModel: { id: string, provider: string },
    keyring: Record<string, string>
  };

  try {
    const adapter = getProvider(synthModel.provider);
    const apiKey = keyring[synthModel.provider];

    if (adapter.requiresKey && !apiKey) {
      res.status(401).json({ error: { code: 'MISSING_API_KEY', message: `Missing API Key for provider '${synthModel.provider}'` } });
      return;
    }

    // Helper: Smart Truncate (Start + End)
    const smartTruncate = (text: string, limit: number) => {
      if (text.length <= limit) return text;
      const keepStart = Math.floor(limit * 0.7);
      const keepEnd = limit - keepStart - 100; // Buffer for '...'
      return text.substring(0, keepStart) + '\n...[truncated]...\n' + text.substring(text.length - keepEnd);
    };

    const limit = CONFIG.MAX_SYNTHESIS_INPUT_CHARS;

    const synthesisPrompt = `
You are the Speaker of the Senate.
Your task is to synthesize a final, authoritative answer by merging the best insights from two top-ranked responses efficiently.

Primary Response:
${smartTruncate(primary, limit)}

Secondary Response:
${smartTruncate(secondary, limit)}

Instructions:
1. Merge the strengths of both responses.
2. If responses conflict, prefer the one with stronger logical justification (defaulting to Primary if ambiguous).
3. Maintain a neutral, professional, single-voice tone.
4. Do NOT use headings unless strictly necessary for structure.
5. Do NOT mention "Primary", "Secondary", "Model A", "votes", "rankings", or "judges".
6. Be concise but comprehensive.

Your Final Answer:
`;

    // Deterministic Call
    const finalAnswer = await adapter.chat({
      apiKey,
      model: synthModel.id,
      prompt: synthesisPrompt,
      temperature: 0, // Strict determinism
      top_p: 1,       // No nucleus sampling randomness
      mode: 'reasoning'
    });

    res.json({
      status: 'success',
      finalAnswer: finalAnswer.trim(),
      fallback: false
    });

  } catch (error: any) {
    console.error("Synthesis failed, falling back:", error);

    let reason = 'UNKNOWN_ERROR';
    if (error.code === 'TIMEOUT' || error.message?.includes('timeout')) reason = 'TIMEOUT';
    else if (error.code === 'UNAUTHORIZED') reason = 'AUTH_ERROR';
    else if (error.code === 'MODEL_NOT_FOUND') reason = 'INVALID_MODEL';
    else if (error.code === 'PROVIDER_ERROR') reason = 'PROVIDER_ERROR';

    // Fallback Principle: Primary -> Secondary -> Error
    const hasPrimary = primary && primary.trim().length > 0;
    const hasSecondary = secondary && secondary.trim().length > 0;

    const fallbackSource = hasPrimary ? 'primary' : (hasSecondary ? 'secondary' : 'none');
    const fallbackText = (hasPrimary ? primary : (hasSecondary ? secondary : "Error: No responses available for fallback."));

    res.json({
      status: 'success',
      finalAnswer: fallbackText,
      fallback: true,
      fallbackReason: reason,
      fallbackSource
    });
  }
});


// Global 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `Endpoint '${req.path}' not found` } });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
