export function parseRep(text: string) {
  const match = text.match(/\.rep\s([\s\S]*?)(?:\s&(.+?)&)?$/);

  if (!match) return null;

  return {
    message: match[1]!.trim(),
    admin: match[2]?.trim() || "admin",
  };
}
