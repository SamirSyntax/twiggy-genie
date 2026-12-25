
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing");
  }

  const ai = new GoogleGenAI({ apiKey });

  console.log("Checking available Gemini models...\n");

  for await (const model of await ai.models.list()) {
    if (model.name) {
      console.log(model.name);
    }
  }
}

main().catch((error) => {
  console.error("Could not retrieve models:", error.message || error);
  process.exitCode = 1;
});
