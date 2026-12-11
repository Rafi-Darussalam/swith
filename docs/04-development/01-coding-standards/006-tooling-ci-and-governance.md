# Tooling, CI, Security Boundary, and Governance

## 15. Linting and Formatting

The project MUST follow its established linting and formatting configuration.

- Code MUST pass the configured linting checks.
- Code MUST follow the configured formatting rules.
- Existing project configuration takes precedence over personal formatting preferences.
- Do not introduce a second formatter or linter that conflicts with the established toolchain.
- Lint suppressions SHOULD be avoided unless a specific rule is genuinely unsuitable for the affected code.
- Suppressions MUST be as narrow as practical.
- Do not disable entire rule categories to avoid fixing isolated issues.

### 15.1 Type checking

Type checking SHOULD be performed independently of linting.

The CI pipeline SHOULD run the configured type checker.

### 15.2 Test-specific lint rules

Tests are still subject to linting.

However, test-specific exceptions MAY be configured when a rule conflicts with legitimate testing patterns.

Any exception SHOULD be limited to the relevant rule, file, or test directory.

## 16. Continuous Integration

The project's CI pipeline SHOULD verify:

1. Dependency installation using the committed lockfile.
2. Linting.
3. Formatting validation.
4. Type checking.
5. Unit tests.
6. Integration tests.
7. E2E tests where the required environment is available.

CI MUST fail when a required check fails.

The exact workflow structure and execution order are implementation details and MAY change as the project evolves.

## 17. Security Boundary

Detailed security requirements are maintained in separate security documentation.

This document does not replace or redefine those requirements.

All code changes MUST comply with the project's security documentation.

When coding standards and security requirements overlap, security requirements MUST take precedence for security-sensitive behavior.

## 18. Documentation and Change Management

- Keep this document aligned with actual project practices.
- Update the document when an established convention changes.
- Do not document hypothetical rules as mandatory requirements.
- Avoid duplicating detailed rules already maintained in `AGENTS.md`, tool configuration, architecture documentation, or security documentation.
- Significant architectural or technical decisions SHOULD be documented in the appropriate project decision record.

## 19. Explicitly Unspecified Conventions

The following decisions are intentionally not prescribed here:

- Detailed code-comment conventions.
- Detailed language-specific rules already covered by `AGENTS.md` and tooling configuration.
- Detailed architecture decisions maintained in architecture documentation.
- Detailed security controls maintained in separate documentation.
- A mandatory design or styling convention.
- A fixed test coverage percentage.
- A universal mocking prohibition or mandatory mocking framework.
- A rigid directory tree beyond the established feature-based organization.

These items SHOULD only become mandatory standards after an explicit project decision.

---

## References

### Language and code quality

- [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html)
- [NASA Software Engineering Standards](https://standards.nasa.gov/)
- [SEI CERT Coding Standards](https://wiki.sei.cmu.edu/confluence/display/seccode)

### Testing

- [Vitest Documentation](https://vitest.dev/guide/)
- [Playwright Documentation](https://playwright.dev/docs/intro)

> References are guidance sources, not a declaration that every rule in those documents is mandatory for this project.
