# Workflow: Mandatory Agent Verification Before Handoff

Before handing off any code modifications to the user, every AI agent MUST execute the full 4-step verification sequence.

---

## Verification Commands

Run the following commands in sequence:

```powershell
npm run agent:check
npm test
npm run lint
npm run typecheck
npm run build
```

> [!IMPORTANT]
> If any command returns errors or lint failures, fix them before completing your turn!
