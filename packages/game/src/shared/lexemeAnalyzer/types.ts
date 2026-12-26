export interface Lexeme {
  normalized: string;
  isWord: boolean;
}

export interface LexemeAnalysis {
  lexemes: Lexeme[];
  indexesByWord: Map<string, number[]>;
  wordCount: number;
}
