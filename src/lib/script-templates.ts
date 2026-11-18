export const SCRIPT_SECTIONS = [
  { key: "introduction", label: "1. Introduction", rows: 3 },
  { key: "welcome", label: "2. Welcome message", rows: 2 },
  { key: "objectives", label: "3. Lesson objectives", rows: 3 },
  { key: "explanation", label: "4. Main explanation", rows: 5 },
  { key: "vocabulary", label: "5. Vocabulary", rows: 4 },
  { key: "french_explanations", label: "6. French explanations", rows: 3 },
  { key: "examples", label: "7. Practical examples", rows: 3 },
  { key: "dialogues", label: "8. Dialogues", rows: 4 },
  { key: "pronunciation", label: "9. Pronunciation guidance", rows: 3 },
  { key: "exercises", label: "10. Exercises", rows: 4 },
  { key: "recap", label: "11. Recap", rows: 3 },
  { key: "call_to_action", label: "12. Call to action", rows: 2 },
  { key: "outro", label: "13. Outro", rows: 3 },
] as const;

export type ScriptField = typeof SCRIPT_SECTIONS[number]["key"];

export function getDefaultScript(departmentName: string) {
  return {
    introduction: `Hello everybody! Je suis Francis DABOU, your ${departmentName} English Coach from Xom.`,
    welcome: `Welcome to today's lesson.`,
    objectives: `By the end of this lesson, you will be able to...`,
    explanation: ``,
    vocabulary: ``,
    french_explanations: ``,
    examples: ``,
    dialogues: ``,
    pronunciation: ``,
    exercises: ``,
    recap: `Let's quickly review what we learned today.`,
    call_to_action: `Practice these phrases in your daily life.`,
    outro: `Subscribe for the next video and share this video with your friends. And as always, I love you so much. Vivez l'anglais.`,
  };
}
