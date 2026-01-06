import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Dummy Chat Endpoint
app.post('/api/chat', (req: Request, res: Response) => {
  const { message, selectedModels, evaluationModels, synthesizerModel } = req.body;

  // Simulate processing
  setTimeout(() => {
    res.json({
      status: 'ok',
      reply: "This is a dummy response. AI logic will be added in Phase 2.",
      timestamp: new Date().toISOString(),
      modelsUsed: selectedModels
    });
  }, 1000); // 1 second delay to simulate network/processing
});

// Health Check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
