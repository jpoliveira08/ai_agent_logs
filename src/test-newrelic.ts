import dotenv from "dotenv";
import { newRelicQueryErrorsTool, newRelicQueryNRQLTool } from "./tools";

dotenv.config();

async function testNewRelicIntegration() {
  console.log("🔍 Testing New Relic REST API Integration\n");

  // Check if credentials are configured
  const apiKey = process.env.NEW_RELIC_API_KEY;
  const accountId = process.env.NEW_RELIC_ACCOUNT_ID;

  if (!apiKey || !accountId) {
    console.error("❌ New Relic credentials not configured!");
    console.log("\n📝 Please add to your .env file:");
    console.log("   NEW_RELIC_API_KEY=your_api_key");
    console.log("   NEW_RELIC_ACCOUNT_ID=your_account_id");
    console.log("\n💡 Get your API key from: New Relic → API Keys");
    return;
  }

  console.log("✅ New Relic credentials found");
  console.log(`   Account ID: ${accountId}`);
  console.log(`   API Key: ${apiKey.substring(0, 10)}...\n`);

  // Test 1: Query Errors Tool
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 1: Query Errors Tool");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  try {
    const testService = process.env.TEST_SERVICE || "payments-service";
    const timeWindow = 10;

    console.log(`Querying errors for service: "${testService}"`);
    console.log(`Time window: ${timeWindow} minutes\n`);

    const result = await newRelicQueryErrorsTool.invoke({
      service: testService,
      timeWindowMinutes: timeWindow,
      environment: "prod",
    });

    const parsedResult = JSON.parse(result);
    
    if (parsedResult.error) {
      console.error("❌ Error:", parsedResult.error);
      if (parsedResult.message) {
        console.log("   Message:", parsedResult.message);
      }
      if (parsedResult.availableApplications) {
        console.log("\n💡 Available applications:", parsedResult.availableApplications.join(", "));
      }
    } else {
      console.log("✅ Success!");
      console.log("\n📊 Results:");
      console.log(`   Service: ${parsedResult.service}`);
      console.log(`   App ID: ${parsedResult.appId}`);
      console.log(`   Error Count: ${parsedResult.errorCount}`);
      console.log(`   Environment: ${parsedResult.environment}`);
      console.log(`   Query Time: ${parsedResult.queryTime}`);
      
      if (parsedResult.errorCount > 0) {
        console.log("\n⚠️  Errors detected! Check New Relic dashboard for details.");
      } else {
        console.log("\n✅ No errors found in the specified time window.");
      }
    }
  } catch (error) {
    console.error("❌ Test failed:", error);
  }

  // Test 2: NRQL Query Tool
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 2: NRQL Query Tool");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  try {
    const nrqlQuery = "SELECT count(*) FROM TransactionError SINCE 10 minutes ago";
    
    console.log(`Executing NRQL query: "${nrqlQuery}"\n`);

    const result = await newRelicQueryNRQLTool.invoke({
      query: nrqlQuery,
      timeWindowMinutes: 10,
    });

    const parsedResult = JSON.parse(result);
    
    if (parsedResult.error) {
      console.error("❌ Error:", parsedResult.error);
    } else {
      console.log("✅ Success!");
      console.log("\n📊 Results:");
      console.log(`   Query: ${parsedResult.query}`);
      console.log(`   Results:`, JSON.stringify(parsedResult.results, null, 2));
      
      if (parsedResult.results && parsedResult.results.length > 0) {
        console.log("\n✅ Query executed successfully!");
      } else {
        console.log("\n⚠️  Query returned no results (this might be normal if there are no errors).");
      }
    }
  } catch (error) {
    console.error("❌ Test failed:", error);
  }

  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("✅ Testing Complete!");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
}

// Run the test
testNewRelicIntegration().catch(console.error);

