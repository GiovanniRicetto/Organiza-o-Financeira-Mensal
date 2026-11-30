import { createApp } from './app.js';

try {
  process.loadEnvFile();
} catch {
  // .env opcional em desenvolvimento; na Vercel as variáveis vêm do ambiente
}

const port = Number(process.env.PORT) || 3000;
const app = createApp();

app.listen(port, () => {
  console.log(`Organização Financeira Mensal rodando em http://localhost:${port}`);
});
