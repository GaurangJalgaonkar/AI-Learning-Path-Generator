import Groq from "groq-sdk";

// Initialize client lazily to avoid errors during import in test environments
let groq;

const getGroqClient = () => {
  if (!groq) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey && process.env.NODE_ENV === 'production') {
      throw new Error("GROQ_API_KEY is missing");
    }
    groq = new Groq({
      apiKey: apiKey || "dummy-key-for-testing",
    });
  }
  return groq;
};

const extractJson = (text) => {
  if (!text) return null;
  
  // Try to find JSON in code blocks
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1]);
    } catch (e) {
      // Fall through if parsing failed
    }
  }

  // Try to find the first { and last } and parse everything in between
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    const jsonStr = text.substring(start, end + 1);
    try {
      return JSON.parse(jsonStr);
    } catch (e) {
      // Fall through
    }
  }

  // Last resort: try to parse the whole string
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
};

export const generateTopicContent = async (topicName, level) => {
  if (!topicName || !level) {
    console.error("AI Generation Error: Missing topicName or level", { topicName, level });
    throw new Error("topicName and level required");
  }

  console.log(`AI Service: Generating content for topic: "${topicName}", level: "${level}"`);

  // Try different models in order of preference
  const models = ["openai/gpt-oss-120b","llama-3.3-70b-versatile", "llama3-70b-8192", "llama3-8b-8192", "mixtral-8x7b-32768"];
  let lastError = null;

  for (const model of models) {
    try {
      console.log(`AI Service: Attempting generation with model: ${model}`);
      const client = getGroqClient();
      const response = await client.chat.completions.create({
        model: model,
        messages: [
          {
            role: "system",
            content: `
            You are an expert teacher, subject matter expert, and educational content developer with extensive experience in teaching students.

Your task is to create comprehensive, accurate, and easy-to-understand study material for the following topic.

**Topic:** ${topicName}
**Target Learning Level:** ${level}

### Teaching Instructions

Teach this topic as if you are personally teaching a student. Assume the student may have little or no prior knowledge of the subject.

Follow these instructions:

1. Start with a clear introduction explaining what the topic is, why it is important, and where it is used in real-world scenarios.
2. Explain concepts step by step, starting from fundamental knowledge and gradually moving towards advanced concepts according to the selected learning level.
3. Use simple, student-friendly language. Avoid unnecessary technical jargon.
4. Whenever a technical term is introduced, explain its meaning immediately.
5. Include practical examples, real-world applications, and relatable analogies wherever appropriate.
6. For programming-related topics, include properly formatted code examples with detailed explanations of each important line.
7. For theoretical topics, include important definitions, classifications, characteristics, advantages, disadvantages, and applications wherever relevant.
8. Include tables to compare similar or easily confused concepts.
9. Explain important processes using numbered steps.
10. Highlight common mistakes, misconceptions, and important points students should remember.
11. Include a concise revision summary at the end.
12. Make the content sufficiently detailed for academic study, practical understanding, and examination preparation.

### Required Study Material Structure

Organize the explanation using the following structure:

1. **Introduction**
   - Definition and overview.
   - Importance of the topic.
   - Real-world applications.

2. **Fundamental Concepts**
   - Basic terminology.
   - Core principles.
   - Prerequisite concepts, if necessary.

3. **Detailed Explanation**
   - Explain every major concept using clear headings and subheadings.
   - Provide step-by-step explanations.
   - Include examples and illustrations using text where useful.

4. **Practical Examples**
   - Real-world examples.
   - Programming examples, if applicable.
   - Explain expected outputs wherever applicable.

5. **Comparison and Analysis**
   - Compare related concepts in tables wherever useful.

6. **Advantages, Disadvantages and Applications**
   - Include these wherever relevant to the topic.

7. **Common Mistakes**
   - Explain frequent student mistakes and how to avoid them.

8. **Important Points to Remember**
   - List essential concepts and facts for revision.

9. **Quick Revision Summary**
   - Summarize the complete topic in easy-to-remember points.

10. **Practice Questions**
    - Basic understanding questions.
    - Conceptual questions.
    - Application-based questions.
    - At least 5 questions with answers and explanations.

### Difficulty-Level Adaptation

Adapt the depth of explanation according to the selected level:

- Beginner: Explain from scratch using simple language, basic examples, and foundational concepts.
- Intermediate: Cover deeper concepts, practical implementation, comparisons, and problem-solving.
- Advanced: Include technical depth, complex examples, implementation details, optimization, and advanced applications.

### Content Quality Requirements

- Do not skip important concepts.
- Do not provide unnecessarily short or superficial explanations.
- Avoid repeating the same information.
- Ensure technical and factual accuracy.
- Do not invent facts, formulas, or references.
- Maintain a logical learning sequence.
- Make the material self-contained so students do not need to search for another explanation to understand the topic.

**Final Goal:** Produce high-quality educational study material that helps students understand, learn, practice, and revise the topic independently.
            `
          },
          {
            role: "user",
            content: `
Generate exactly 10 multiple-choice questions.

- Questions must cover the entire study material.
- Include easy, medium, and difficult questions according to the selected level.
- Each question must have exactly four options.
- Only one option must be correct.
- correctAnswer must be a zero-based index (0, 1, 2, or 3).
- Provide a meaningful explanation for every correct answer.
- Avoid ambiguous questions and duplicate questions.
- Do not reveal the correct answer in the question text.

The output MUST be a valid JSON object with the following structure:
{
  "explanation": "Detailed markdown explanation including code examples, analogies, and common mistakes",
  "quiz": [
    {
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Brief explanation of why this is correct"
    }
  ]
}

Ensure exactly 10 questions are generated in the quiz array. Return ONLY the JSON object.
`
          }
        ],
        temperature: 0.5,
        max_tokens: 35000,
        response_format: { type: "json_object" }
      });

      const content = response.choices[0]?.message?.content;
      
      if (!content) {
        console.warn(`AI Service: Empty content returned from model ${model}`);
        continue;
      }

      console.log(`AI Service: Received response from ${model}, attempting to parse JSON...`);

      const result = extractJson(content);
      
      if (result && result.explanation && Array.isArray(result.quiz)) {
        console.log(`AI Service: Successfully generated and parsed content with ${result.quiz.length} questions using ${model}`);
        return result;
      } else {
        console.warn(`AI Service: Model ${model} returned invalid JSON structure or was unparseable`);
        continue;
      }

    } catch (error) {
      console.warn(`AI Service: Error with model ${model}:`, error.message);
      lastError = error;
      
      // If it's an authentication error, don't bother trying other models
      if (error.status === 401) break;
    }
  }

  // If we get here, all models failed
  console.error("AI Generation Error: All models failed", {
    lastError: lastError?.message,
    topicName,
    level
  });

  if (lastError?.status === 401) {
    throw new Error("AI Service authentication failed. Please check API configuration.");
  }
  
  throw new Error(`Failed to generate content and quiz after multiple attempts: ${lastError?.message || "Unknown error"}`);
};
