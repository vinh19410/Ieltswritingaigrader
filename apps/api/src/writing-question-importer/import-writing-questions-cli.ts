import {
  loadWritingQuestionImportConfig,
  loadWritingQuestionImportEnvFiles,
} from './load-writing-question-import-config.js'
import {
  importWritingQuestionsUsage,
  parseImportWritingQuestionsArgs,
} from './parse-import-writing-questions-args.js'
import { runWritingQuestionImport } from './run-writing-question-import.js'
import type {
  WritingQuestionImportIssue,
  WritingQuestionImportSummary,
} from './writing-question-import-schema.js'

async function main(): Promise<void> {
  const args = parseImportWritingQuestionsArgs(process.argv.slice(2))

  if (args.help) {
    console.log(importWritingQuestionsUsage)
    return
  }

  loadWritingQuestionImportEnvFiles()

  const config = loadWritingQuestionImportConfig(process.env, {
    collectionName: args.collectionName,
  })
  const result = await runWritingQuestionImport({
    apply: args.apply,
    config,
    inputPath: args.inputPath,
    sourceName: args.sourceName,
  })

  printSummary(result.summary, config.dbName, config.collectionName)
  printIssues(result.issues)
}

function printSummary(
  summary: WritingQuestionImportSummary,
  dbName: string,
  collectionName: string,
): void {
  console.log(`mode=${summary.mode}`)
  console.log(`database=${dbName}`)
  console.log(`collection=${collectionName}`)
  console.log(`read=${summary.read}`)
  console.log(`valid=${summary.valid}`)
  console.log(`invalid=${summary.invalid}`)
  console.log(`duplicateInFile=${summary.duplicateInFile}`)
  console.log(`skipped=${summary.skipped}`)

  if (summary.mode === 'apply') {
    console.log(`inserted=${summary.inserted}`)
    console.log(`updated=${summary.updated}`)
    return
  }

  console.log(`wouldInsert=${summary.wouldInsert}`)
  console.log(`wouldUpdate=${summary.wouldUpdate}`)
}

function printIssues(issues: WritingQuestionImportIssue[]): void {
  if (issues.length === 0) {
    return
  }

  console.error('validationIssues=')

  for (const issue of issues.slice(0, 5)) {
    const prefix = issue.index === undefined ? 'file' : `record[${issue.index}]`
    console.error(`- ${prefix}.${issue.path}: ${issue.message}`)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Import failed')
  process.exitCode = 1
})
