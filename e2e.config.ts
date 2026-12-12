import type { E2EConfig } from 'e2e';
import { chatgpt } from 'e2e/oauth/chatgpt';

export default {
  // The current Pi RPC tests use only the pi fixture. They never invoke this agent.
  agents: {
    default: {
      model: chatgpt('gpt-6-luna'),
      system: 'You are a thorough QA agent. Verify every outcome.',
    },
  },
  // tests/e2e/pi-rpc.ts starts an isolated Pi process for each test.
  targets: [{ name: 'default', platform: 'custom' }],
} satisfies E2EConfig;
