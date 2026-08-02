import { execSync } from 'child_process';

console.log('🤖 Running SanMap Studio Agent Verification Suite...\n');

try {
  execSync('npx vitest run scripts/agent/', {
    encoding: 'utf-8',
    stdio: 'inherit'
  });
  console.log('\n✅ All Agent Invariant & Verification Checks Passed!');
} catch {
  console.error('\n❌ Agent Verification Failed!');
  process.exit(1);
}
