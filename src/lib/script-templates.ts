export const SCRIPT_SECTIONS = [
  { key: "hook", label: "1. Hook", rows: 2, spoken: true },
  { key: "introduction", label: "2. Introduction", rows: 3, spoken: true },
  { key: "news_story", label: "3. News or story", rows: 5, spoken: true },
  { key: "vocabulary", label: "4. Three vocabulary words", rows: 5, spoken: true },
  { key: "practical_lesson", label: "5. Practical lesson", rows: 5, spoken: true },
  { key: "mini_lesson", label: "6. Mini English lesson", rows: 4, spoken: true },
  { key: "engagement_question", label: "7. Engagement question", rows: 2, spoken: true },
  { key: "outro", label: "8. Outro", rows: 3, spoken: true },
  { key: "shorts", label: "9. Five YouTube Shorts", rows: 8, spoken: false },
  { key: "social_posts", label: "10. Nine social posts", rows: 8, spoken: false },
  { key: "subtitle_keywords", label: "11. Subtitle keywords", rows: 2, spoken: false },
  { key: "sources", label: "12. Sources and fact-checking", rows: 4, spoken: false },
] as const;

export type ScriptField = typeof SCRIPT_SECTIONS[number]["key"];

export function getDefaultScript(departmentName: string) {
  return {
    hook: ``,
    introduction: `Hello everybody! Je suis Francis DABOU, your ${departmentName} English Coach from Xom.`,
    news_story: ``,
    vocabulary: ``,
    practical_lesson: ``,
    mini_lesson: ``,
    engagement_question: ``,
    outro: `Subscribe for the next video and share this video with your friends. And as always, I love you so much. Vivez l'anglais.`,
    shorts: ``,
    social_posts: ``,
    subtitle_keywords: ``,
    sources: ``,
  };
}
