import { parseArgs } from 'node:util'

export interface ImportWritingQuestionsArgs {
  apply: boolean
  collectionName?: string
  help: boolean
  inputPath: string
  sourceName: string
}

export class ImportWritingQuestionsUsageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImportWritingQuestionsUsageError'
  }
}

export function parseImportWritingQuestionsArgs(
  argv: string[],
): ImportWritingQuestionsArgs {
  const parsed = parseArgs({
    allowPositionals: false,
    args: stripLeadingArgumentSeparator(argv),
    options: {
      apply: {
        default: false,
        type: 'boolean',
      },
      collection: {
        type: 'string',
      },
      help: {
        default: false,
        short: 'h',
        type: 'boolean',
      },
      input: {
        type: 'string',
      },
      'source-name': {
        type: 'string',
      },
    },
    strict: true,
  })

  if (parsed.values.help) {
    return {
      apply: Boolean(parsed.values.apply),
      collectionName: parsed.values.collection,
      help: true,
      inputPath: parsed.values.input ?? '',
      sourceName: parsed.values['source-name'] ?? 'local-export',
    }
  }

  if (!parsed.values.input) {
    throw new ImportWritingQuestionsUsageError('Missing required --input <file>')
  }

  return {
    apply: Boolean(parsed.values.apply),
    collectionName: parsed.values.collection,
    help: false,
    inputPath: parsed.values.input,
    sourceName: parsed.values['source-name'] ?? 'local-export',
  }
}

function stripLeadingArgumentSeparator(argv: string[]): string[] {
  return argv[0] === '--' ? argv.slice(1) : argv
}

export const importWritingQuestionsUsage = [
  'Usage:',
  '  pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input <file> [--apply] [--source-name <name>] [--collection <name>]',
  '',
  'Options:',
  '  --input <file>        Local JSON file with an array or { "records": [...] }',
  '  --apply               Write draft records; omitted mode is dry-run',
  '  --source-name <name>  Source label stored with imported draft records',
  '  --collection <name>   MongoDB collection override',
  '  -h, --help            Show usage',
].join('\n')
