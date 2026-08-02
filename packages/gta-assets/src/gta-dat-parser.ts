export function parseGtaDatDirectivePaths(gtaDatContent: string, directive: string): string[] {
  const paths: string[] = [];
  const normalizedDirective = directive.toUpperCase();
  const lines = gtaDatContent.split(/\r?\n/);

  for (const rawLine of lines) {
    const commentIdx = rawLine.indexOf('#');
    const cleanLine = (commentIdx !== -1 ? rawLine.substring(0, commentIdx) : rawLine).trim();

    if (!cleanLine) {
      continue;
    }

    const tokens = cleanLine.split(/\s+/);
    if (tokens.length >= 2 && tokens[0].toUpperCase() === normalizedDirective) {
      // Re-join remaining tokens in case path contains spaces
      const relPath = tokens.slice(1).join(' ').trim();
      if (relPath) {
        paths.push(relPath);
      }
    }
  }

  return paths;
}

export function parseGtaDatContent(gtaDatContent: string): string[] {
  return parseGtaDatDirectivePaths(gtaDatContent, 'IDE');
}

export function parseGtaDatIplPaths(gtaDatContent: string): string[] {
  return parseGtaDatDirectivePaths(gtaDatContent, 'IPL');
}
