import { askGemini } from './ai.js';

try {
  console.log('Gemini replied:', await askGemini('Reply with the single word OK.', 'test'));
} catch (err) {
  console.error('Gemini check failed:', (err as Error).message);
}
