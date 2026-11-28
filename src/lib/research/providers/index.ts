import type { SearchProvider } from "../types";
import { tavily } from "./tavily";
import { brave } from "./brave";

const registry: Record<string, SearchProvider> = { tavily, brave };

export function registerProvider(p: SearchProvider) {
  registry[p.name] = p;
}

export function getProviders(): SearchProvider[] {
  const names: string[] = String(process.env.RESEARCH_PROVIDERS ?? "tavily").split(",").map((s: string) => s.trim()).filter(Boolean);
  return names.map((n: string) => registry[n]).filter((p): p is SearchProvider => !!p);
}
