
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing");
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 60000,
    },
  });

  const model = "gemini-3.5-flash-lite";

  console.log("Connecting to Gemini...");
  console.log(`Model: ${model}`);

  const response = await ai.models.generateContent({
    model,
    contents: "Reply with exactly: Genie is ready!",
  });

  console.log("\nGemini response:");
  console.log(response.text);

  console.log("\nGemini API connection successful!");
}

main().catch((error) => {
  console.error("\nGemini API test failed.");
  console.error("Error:", error.message || error);
  console.error("Status:", error.status || "Unknown");
  process.exitCode = 1;
});
