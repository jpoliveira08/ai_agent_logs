import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";

/**
 * New Relic REST API Tools
 */

export const newRelicQueryErrorsTool = new DynamicStructuredTool({
  name: "newrelic_query_errors",
  description: `Query error inbox from New Relic for a specific service and time window.
  Use this to check for errors, exceptions, or issues in your application during releases.
  Returns error traces, exceptions, and error rates.`,
  schema: z.object({
    service: z.string().describe("Service/application name to query errors for"),
    timeWindowMinutes: z.number().describe("Time window in minutes to look back (e.g., 10 for last 10 minutes)"),
    environment: z.string().optional().describe("Environment (prod, staging, etc.)"),
  }),
  func: async ({ service, timeWindowMinutes, environment }) => {
    const apiKey = process.env.NEW_RELIC_API_KEY;
    const accountId = process.env.NEW_RELIC_ACCOUNT_ID;

    if (!apiKey || !accountId) {
      return JSON.stringify({
        error: "New Relic API credentials not configured. Set NEW_RELIC_API_KEY and NEW_RELIC_ACCOUNT_ID",
        service,
        timeWindowMinutes,
      });
    }

    try {
      // First, get the application ID by name
      const appsResponse = await fetch(
        `https://api.newrelic.com/v2/applications.json?filter[name]=${encodeURIComponent(service)}`,
        {
          headers: {
            "X-Api-Key": apiKey,
          },
        }
      );

      if (!appsResponse.ok) {
        throw new Error(`New Relic API error: ${appsResponse.statusText}`);
      }

      const appsData = await appsResponse.json() as { applications?: Array<{ id: number; name: string }> };
      
      if (!appsData.applications || appsData.applications.length === 0) {
        return JSON.stringify({
          service,
          message: `No application found with name: ${service}`,
          availableApplications: appsData.applications?.map((app) => app.name) || [],
        });
      }

      const appId = appsData.applications[0].id;
      const appName = appsData.applications[0].name;

      // Query error traces using NRQL via GraphQL API
      const sinceTime = new Date(Date.now() - timeWindowMinutes * 60 * 1000).toISOString();
      
      const graphqlQuery = `
        {
          actor {
            account(id: ${accountId}) {
              nrql(query: "SELECT count(*) FROM TransactionError WHERE appId = ${appId} SINCE '${sinceTime}'") {
                results
              }
            }
          }
        }
      `;

      const graphqlResponse = await fetch("https://api.newrelic.com/graphql", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "API-Key": apiKey,
        },
        body: JSON.stringify({ query: graphqlQuery }),
      });

      if (!graphqlResponse.ok) {
        throw new Error(`GraphQL API error: ${graphqlResponse.statusText}`);
      }

      const graphqlData = await graphqlResponse.json() as {
        data?: {
          actor?: {
            account?: {
              nrql?: {
                results?: Array<{ [key: string]: number }>;
              };
            };
          };
        };
      };

      return JSON.stringify({
        service: appName,
        appId,
        timeWindowMinutes,
        environment: environment || "unknown",
        errorCount: graphqlData.data?.actor?.account?.nrql?.results?.[0]?.["count(*)"] || 0,
        queryTime: sinceTime,
        rawData: graphqlData,
      });
    } catch (error) {
      return JSON.stringify({
        error: `Failed to query New Relic: ${error}`,
        service,
        timeWindowMinutes,
      });
    }
  },
});

export const newRelicQueryNRQLTool = new DynamicStructuredTool({
  name: "newrelic_query_nrql",
  description: `Execute a custom NRQL (New Relic Query Language) query.
  Use this for advanced queries when you need specific metrics, traces, or logs.
  Example queries: "SELECT count(*) FROM TransactionError", "SELECT average(duration) FROM Transaction"`,
  schema: z.object({
    query: z.string().describe("NRQL query string to execute"),
    timeWindowMinutes: z.number().optional().describe("Time window in minutes (will be added to query if not present)"),
  }),
  func: async ({ query, timeWindowMinutes }) => {
    const apiKey = process.env.NEW_RELIC_API_KEY;
    const accountId = process.env.NEW_RELIC_ACCOUNT_ID;

    if (!apiKey || !accountId) {
      return JSON.stringify({
        error: "New Relic API credentials not configured",
        query,
      });
    }

    try {
      // Add SINCE clause if timeWindowMinutes is provided and not already in query
      let finalQuery = query;
      if (timeWindowMinutes && !query.toLowerCase().includes("since")) {
        const sinceTime = new Date(Date.now() - timeWindowMinutes * 60 * 1000).toISOString();
        finalQuery = `${query} SINCE '${sinceTime}'`;
      }

      const graphqlQuery = `
        {
          actor {
            account(id: ${accountId}) {
              nrql(query: "${finalQuery.replace(/"/g, '\\"')}") {
                results
              }
            }
          }
        }
      `;

      const response = await fetch("https://api.newrelic.com/graphql", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "API-Key": apiKey,
        },
        body: JSON.stringify({ query: graphqlQuery }),
      });

      if (!response.ok) {
        throw new Error(`GraphQL API error: ${response.statusText}`);
      }

      const data = await response.json() as {
        data?: {
          actor?: {
            account?: {
              nrql?: {
                results?: unknown[];
              };
            };
          };
        };
      };
      return JSON.stringify({
        query: finalQuery,
        results: data.data?.actor?.account?.nrql?.results || [],
        rawResponse: data,
      });
    } catch (error) {
      return JSON.stringify({
        error: `Failed to execute NRQL query: ${error}`,
        query,
      });
    }
  },
});

/**
 * GitHub REST API Tools
 */

export const githubSearchPRsTool = new DynamicStructuredTool({
  name: "github_search_prs",
  description: `Search for pull requests in a GitHub repository.
  Use this to find recent PRs that might be related to errors or issues during releases.
  Can search by author, state (open/closed/merged), or keywords in title/body.`,
  schema: z.object({
    owner: z.string().describe("Repository owner (username or organization)"),
    repo: z.string().describe("Repository name"),
    state: z.enum(["open", "closed", "all"]).optional().describe("PR state filter"),
    author: z.string().optional().describe("Filter by PR author username"),
    searchTerm: z.string().optional().describe("Search term to match in PR title or body"),
    limit: z.number().optional().default(10).describe("Maximum number of PRs to return"),
  }),
  func: async ({ owner, repo, state = "all", author, searchTerm, limit = 10 }) => {
    const token = process.env.GITHUB_TOKEN;

    if (!token) {
      return JSON.stringify({
        error: "GitHub token not configured. Set GITHUB_TOKEN environment variable",
        owner,
        repo,
      });
    }

    try {
      let url = `https://api.github.com/repos/${owner}/${repo}/pulls?state=${state}&per_page=${limit}&sort=updated&direction=desc`;
      
      const response = await fetch(url, {
        headers: {
          Authorization: `token ${token}`,
          Accept: "application/vnd.github.v3+json",
        },
      });

      if (!response.ok) {
        throw new Error(`GitHub API error: ${response.statusText}`);
      }

      let prs = await response.json() as Array<{
        number: number;
        title: string;
        state: string;
        user?: { login: string };
        created_at: string;
        updated_at: string;
        merged_at: string | null;
        html_url: string;
        changed_files: number;
        body?: string;
      }>;

      // Filter by author if provided
      if (author) {
        prs = prs.filter((pr) => pr.user?.login?.toLowerCase() === author.toLowerCase());
      }

      // Filter by search term if provided
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase();
        prs = prs.filter((pr) => 
          pr.title?.toLowerCase().includes(searchLower) ||
          pr.body?.toLowerCase().includes(searchLower)
        );
      }

      // Limit results
      prs = prs.slice(0, limit);

      return JSON.stringify({
        owner,
        repo,
        count: prs.length,
        pullRequests: prs.map((pr) => ({
          number: pr.number,
          title: pr.title,
          state: pr.state,
          author: pr.user?.login,
          createdAt: pr.created_at,
          updatedAt: pr.updated_at,
          mergedAt: pr.merged_at,
          url: pr.html_url,
          filesChanged: pr.changed_files,
        })),
      });
    } catch (error) {
      return JSON.stringify({
        error: `Failed to search GitHub PRs: ${error}`,
        owner,
        repo,
      });
    }
  },
});

export const githubGetPRFilesTool = new DynamicStructuredTool({
  name: "github_get_pr_files",
  description: `Get the list of files changed in a specific pull request.
  Use this to see which code files were modified in a PR, which helps correlate errors with code changes.`,
  schema: z.object({
    owner: z.string().describe("Repository owner"),
    repo: z.string().describe("Repository name"),
    prNumber: z.number().describe("Pull request number"),
  }),
  func: async ({ owner, repo, prNumber }) => {
    const token = process.env.GITHUB_TOKEN;

    if (!token) {
      return JSON.stringify({
        error: "GitHub token not configured",
        owner,
        repo,
        prNumber,
      });
    }

    try {
      const response = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}/files`,
        {
          headers: {
            Authorization: `token ${token}`,
            Accept: "application/vnd.github.v3+json",
          },
        }
      );

      if (!response.ok) {
        throw new Error(`GitHub API error: ${response.statusText}`);
      }

      const files = await response.json() as Array<{
        filename: string;
        status: string;
        additions: number;
        deletions: number;
        changes: number;
        patch?: string;
      }>;

      return JSON.stringify({
        owner,
        repo,
        prNumber,
        fileCount: files.length,
        files: files.map((file) => ({
          filename: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          changes: file.changes,
          patch: file.patch?.substring(0, 500), // Truncate large patches
        })),
      });
    } catch (error) {
      return JSON.stringify({
        error: `Failed to get PR files: ${error}`,
        owner,
        repo,
        prNumber,
      });
    }
  },
});

/**
 * Jira REST API Tools
 */

export const jiraSearchIssuesTool = new DynamicStructuredTool({
  name: "jira_search_issues",
  description: `Search for Jira issues/tickets.
  Use this to find related tickets, bugs, or stories that might be connected to errors or releases.
  Can search by project, status, assignee, or keywords.`,
  schema: z.object({
    project: z.string().optional().describe("Jira project key (e.g., 'PROJ')"),
    status: z.string().optional().describe("Issue status filter (e.g., 'Open', 'In Progress', 'Done')"),
    assignee: z.string().optional().describe("Filter by assignee username"),
    searchTerm: z.string().optional().describe("Search term to match in summary or description"),
    limit: z.number().optional().default(10).describe("Maximum number of issues to return"),
  }),
  func: async ({ project, status, assignee, searchTerm, limit = 10 }) => {
    const domain = process.env.JIRA_DOMAIN;
    const email = process.env.JIRA_EMAIL;
    const apiToken = process.env.JIRA_API_TOKEN;

    if (!domain || !email || !apiToken) {
      return JSON.stringify({
        error: "Jira credentials not configured. Set JIRA_DOMAIN, JIRA_EMAIL, and JIRA_API_TOKEN",
        project,
      });
    }

    try {
      // Build JQL query
      let jql = "ORDER BY updated DESC";
      const conditions: string[] = [];

      if (project) {
        conditions.push(`project = ${project}`);
      }
      if (status) {
        conditions.push(`status = "${status}"`);
      }
      if (assignee) {
        conditions.push(`assignee = ${assignee}`);
      }
      if (searchTerm) {
        conditions.push(`(summary ~ "${searchTerm}" OR description ~ "${searchTerm}")`);
      }

      if (conditions.length > 0) {
        jql = `${conditions.join(" AND ")} ${jql}`;
      }

      const url = `https://${domain}/rest/api/3/search?jql=${encodeURIComponent(jql)}&maxResults=${limit}`;
      
      const response = await fetch(url, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${email}:${apiToken}`).toString("base64")}`,
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(`Jira API error: ${response.statusText}`);
      }

      const data = await response.json() as {
        total: number;
        issues?: Array<{
          key: string;
          fields?: {
            summary?: string;
            status?: { name: string };
            assignee?: { displayName: string };
            created?: string;
            updated?: string;
          };
        }>;
      };

      return JSON.stringify({
        project,
        count: data.total,
        issues: data.issues?.slice(0, limit).map((issue) => ({
          key: issue.key,
          summary: issue.fields?.summary,
          status: issue.fields?.status?.name,
          assignee: issue.fields?.assignee?.displayName,
          created: issue.fields?.created,
          updated: issue.fields?.updated,
          url: `https://${domain}/browse/${issue.key}`,
        })) || [],
      });
    } catch (error) {
      return JSON.stringify({
        error: `Failed to search Jira issues: ${error}`,
        project,
      });
    }
  },
});

/**
 * Export all tools as an array for easy binding to agents
 */
export const releaseAssistantTools = [
  newRelicQueryErrorsTool,
  newRelicQueryNRQLTool,
  githubSearchPRsTool,
  githubGetPRFilesTool,
  jiraSearchIssuesTool,
];

