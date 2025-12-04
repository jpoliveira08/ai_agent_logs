# Release Assistant Agent - ReAct Pattern with REST API Tools

An AI agent built with LangGraph that helps engineers during release processes by monitoring errors, correlating with code changes, and checking related tickets.

## Architecture: ReAct Pattern

This agent uses the **ReAct (Reasoning and Acting) pattern**, where the AI:
1. **Reasons** about what information it needs
2. **Acts** by calling REST API tools (New Relic, GitHub, Jira)
3. **Observes** the results
4. **Iterates** until it has enough information to provide a helpful answer

The key difference from a deterministic flow: **The LLM dynamically decides which tools to call** based on the user's question and the context.

## Features

- 🔍 **New Relic Integration**: Query errors and execute NRQL queries
- 📝 **GitHub Integration**: Search PRs and see file changes
- 🎫 **Jira Integration**: Search for related tickets
- 🤖 **AI-Powered**: LLM decides which tools to use and when

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file:

```env
# Required: OpenAI API Key
OPENAI_API_KEY=your_openai_api_key

# New Relic (optional but recommended)
NEW_RELIC_API_KEY=your_new_relic_api_key
NEW_RELIC_ACCOUNT_ID=your_account_id

# GitHub (optional)
GITHUB_TOKEN=your_github_personal_access_token

# Jira (optional)
JIRA_DOMAIN=your-domain.atlassian.net
JIRA_EMAIL=your_email@example.com
JIRA_API_TOKEN=your_jira_api_token
```

### 3. Run the Agent

```bash
# Development mode
npm run dev

# Build and run
npm run build
npm start
```

## Usage Example

```typescript
import { HumanMessage } from "@langchain/core/messages";
import { runAgent } from "./agent";

const result = await runAgent({
  messages: [
    new HumanMessage("We deployed payments-service to prod. Check for errors in the last 10 minutes.")
  ],
  releaseContext: {
    service: "payments-service",
    environment: "prod",
    release: "1.3.0",
    windowMinutes: 10,
    githubOwner: "your-org",
    githubRepo: "payments-service",
  },
});
```

## Available Tools

The agent has access to these REST API tools:

### New Relic Tools

- **`newrelic_query_errors`**: Query error inbox for a service
  - Parameters: `service`, `timeWindowMinutes`, `environment`
  
- **`newrelic_query_nrql`**: Execute custom NRQL queries
  - Parameters: `query`, `timeWindowMinutes` (optional)

### GitHub Tools

- **`github_search_prs`**: Search for pull requests
  - Parameters: `owner`, `repo`, `state`, `author`, `searchTerm`, `limit`
  
- **`github_get_pr_files`**: Get files changed in a PR
  - Parameters: `owner`, `repo`, `prNumber`

### Jira Tools

- **`jira_search_issues`**: Search for Jira tickets
  - Parameters: `project`, `status`, `assignee`, `searchTerm`, `limit`

## How It Works

1. **User asks a question** (e.g., "Check for errors after deployment")
2. **Agent reasons** about what tools it needs
3. **Agent calls tools** (e.g., `newrelic_query_errors`)
4. **Agent observes results** and decides if more information is needed
5. **Agent may call more tools** (e.g., `github_search_prs` to correlate)
6. **Agent provides final answer** with insights and recommendations

## Example Conversation Flow

```
User: "We deployed payments-service. Check for issues."

Agent thinks: "I need to check for errors in New Relic"
→ Calls: newrelic_query_errors(service="payments-service", timeWindowMinutes=10)

Agent observes: "Found 5 errors related to payment authorization"

Agent thinks: "Let me check recent PRs to see if this is related to recent changes"
→ Calls: github_search_prs(owner="your-org", repo="payments-service", limit=5)

Agent observes: "PR #123 updated payment authorization code"

Agent provides answer: "Found 5 errors in payments-service. These appear related to PR #123 which modified payment authorization. Recommend reviewing the changes in that PR."
```

## Project Structure

```
src/
  ├── agent.ts          # ReAct agent with LangGraph
  ├── tools.ts          # REST API tools (New Relic, GitHub, Jira)
  ├── index.ts          # Entry point and example usage
  └── mcp-client.ts     # MCP client (kept for reference, not used)

dist/                   # Compiled JavaScript
```

## Key Differences: REST API vs MCP

### REST API Approach (Current)
- ✅ Direct API integration - you control everything
- ✅ Works with free tiers
- ✅ Good for learning API integration
- ✅ No external dependencies
- ❌ You maintain the integration code

### MCP Approach (Alternative)
- ✅ Standardized protocol
- ✅ Auto-discoverable tools
- ✅ Works across MCP-compatible services
- ❌ Requires MCP server setup
- ❌ May require paid plans for some services

**Both approaches work the same way in the ReAct pattern** - the LLM chooses which tools to call. The difference is in how the tools are implemented.

## Development

```bash
# Watch mode for development
npm run watch

# Run tests (when added)
npm test
```

## Troubleshooting

### "New Relic API credentials not configured"
- Set `NEW_RELIC_API_KEY` and `NEW_RELIC_ACCOUNT_ID` in `.env`
- Get your API key from: New Relic → API Keys

### "GitHub token not configured"
- Create a personal access token at: GitHub → Settings → Developer settings → Personal access tokens
- Set `GITHUB_TOKEN` in `.env`

### "Jira credentials not configured"
- Create an API token at: Atlassian Account → Security → API tokens
- Set `JIRA_DOMAIN`, `JIRA_EMAIL`, and `JIRA_API_TOKEN` in `.env`

## Next Steps

- [ ] Add more tools (Slack notifications, deployment status checks)
- [ ] Add error handling and retries
- [ ] Add streaming responses
- [ ] Add conversation memory/history
- [ ] Add web UI for easier interaction

## Resources

- [LangGraph Documentation](https://langchain-ai.github.io/langgraph/)
- [ReAct Pattern](https://arxiv.org/abs/2210.03629)
- [New Relic API Docs](https://docs.newrelic.com/docs/apis/)
- [GitHub API Docs](https://docs.github.com/en/rest)
- [Jira API Docs](https://developer.atlassian.com/cloud/jira/platform/rest/v3/)

