export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  localGreeting?: boolean;
  pointTitle?: string;
}
