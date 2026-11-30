import { Router } from 'express';
import { geminiTest, groqTest } from '../controllers/ai.controller.js';

const router = Router();

router.post('/gemini-test', geminiTest);
router.post('/groq-test', groqTest);

export default router;
