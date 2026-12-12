import { readFileSync } from "node:fs";

const messageFile = process.argv[2];

if (!messageFile) {
  console.error("Missing commit message file path.");
  process.exit(1);
}

const message = readFileSync(messageFile, "utf8").split(/\r?\n/, 1)[0].trim();
const conventionalCommit =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?: .+$/;

if (!conventionalCommit.test(message)) {
  console.error(
    "Commit message must follow Conventional Commits (e.g. feat(auth): add login).",
  );
  process.exit(1);
}
