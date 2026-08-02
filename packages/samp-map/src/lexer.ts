export type TokenType = 'IDENTIFIER' | 'NUMBER' | 'STRING' | 'PUNCTUATOR' | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
}

/**
 * Tokenizes raw Pawn source code while stripping comments and tracking line numbers.
 */
export function tokenizePawnCode(input: string): Token[] {
  const tokens: Token[] = [];
  let line = 1;
  let column = 1;
  let i = 0;
  const len = input.length;

  while (i < len) {
    const char = input[i];

    // Handle Line Breaks
    if (char === '\n') {
      line++;
      column = 1;
      i++;
      continue;
    }

    if (char === '\r') {
      i++;
      continue;
    }

    // Handle Whitespace
    if (/\s/.test(char)) {
      column++;
      i++;
      continue;
    }

    // Handle Comments (// line comment or /* block comment */)
    if (char === '/' && i + 1 < len) {
      const nextChar = input[i + 1];
      if (nextChar === '/') {
        // Line comment
        i += 2;
        while (i < len && input[i] !== '\n') {
          i++;
        }
        continue;
      } else if (nextChar === '*') {
        // Block comment
        i += 2;
        column += 2;
        while (i + 1 < len && !(input[i] === '*' && input[i + 1] === '/')) {
          if (input[i] === '\n') {
            line++;
            column = 1;
          } else {
            column++;
          }
          i++;
        }
        i += 2;
        continue;
      }
    }

    // Handle Strings ("...")
    if (char === '"') {
      const startCol = column;
      let strVal = '';
      i++;
      column++;

      while (i < len && input[i] !== '"') {
        if (input[i] === '\\' && i + 1 < len) {
          const next = input[i + 1];
          if (next === '"') strVal += '"';
          else if (next === '\\') strVal += '\\';
          else if (next === 'n') strVal += '\n';
          else if (next === 'r') strVal += '\r';
          else if (next === 't') strVal += '\t';
          else strVal += next;
          i += 2;
          column += 2;
        } else {
          if (input[i] === '\n') {
            line++;
            column = 1;
          } else {
            column++;
          }
          strVal += input[i];
          i++;
        }
      }

      if (i < len && input[i] === '"') {
        i++;
        column++;
      }

      tokens.push({ type: 'STRING', value: strVal, line, column: startCol });
      continue;
    }

    // Handle Punctuators: ( ) , = [ ] ;
    if ('(),=[];'.includes(char)) {
      tokens.push({ type: 'PUNCTUATOR', value: char, line, column });
      i++;
      column++;
      continue;
    }

    // Handle Numbers (Decimals, Floats, Hex 0x... or 0X...)
    if (
      /\d/.test(char) ||
      (char === '-' && i + 1 < len && /\d/.test(input[i + 1])) ||
      (char === '0' && i + 1 < len && (input[i + 1] === 'x' || input[i + 1] === 'X'))
    ) {
      const startCol = column;
      let numStr = char;
      i++;
      column++;

      const isHex = numStr === '0' && i < len && (input[i] === 'x' || input[i] === 'X');
      if (isHex) {
        numStr += input[i];
        i++;
        column++;
        while (i < len && /[0-9a-fA-F]/.test(input[i])) {
          numStr += input[i];
          i++;
          column++;
        }
      } else {
        while (i < len && /[\d.]/.test(input[i])) {
          numStr += input[i];
          i++;
          column++;
        }
      }

      tokens.push({ type: 'NUMBER', value: numStr, line, column: startCol });
      continue;
    }

    // Handle Identifiers / Keywords (e.g. CreateDynamicObject, gMapObjects)
    if (/[a-zA-Z_]/.test(char)) {
      const startCol = column;
      let idStr = '';
      while (i < len && /[a-zA-Z0-9_]/.test(input[i])) {
        idStr += input[i];
        i++;
        column++;
      }

      tokens.push({ type: 'IDENTIFIER', value: idStr, line, column: startCol });
      continue;
    }

    // Unknown character -> skip gracefully
    i++;
    column++;
  }

  tokens.push({ type: 'EOF', value: '', line, column });
  return tokens;
}
