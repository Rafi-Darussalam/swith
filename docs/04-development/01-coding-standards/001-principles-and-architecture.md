# Principles and Architecture Alignment

## 1. Principles

All code changes MUST follow these principles:

1. **Consistency over personal preference** — follow established project conventions.
2. **Simplicity over unnecessary abstraction** — prefer straightforward solutions.
3. **Maintainability** — code should be understandable and reasonably easy to modify.
4. **Type safety** — follow the project's language and tooling configuration.
5. **Explicit behavior** — avoid hidden side effects and swallowed errors.
6. **Testability** — important business behavior should be verifiable through automated tests.
7. **Pragmatism** — do not introduce complexity without a concrete requirement.

### 1.1 Normative language

The following terms indicate requirement strength:

- **MUST / MUST NOT:** Mandatory requirement.
- **SHOULD / SHOULD NOT:** Recommended practice. Deviations require a reasonable justification.
- **MAY:** Optional practice depending on context.

## 2. Architecture Alignment

The project architecture is defined in a separate architecture document.

- Code changes MUST follow the established architecture and module boundaries.
- Do not introduce a new architectural pattern without a clear requirement.
- Keep responsibilities within their appropriate modules.
- Avoid unnecessary coupling between unrelated modules.
- Avoid overengineering and abstractions that solve hypothetical future requirements.

This document does not redefine the project's architecture or prescribe its internal structure.

## 3. Project Structure

The project uses a feature-based organization.

- Related functionality SHOULD be grouped by feature or domain.
- Shared utilities and components SHOULD be separated from feature-specific implementations.
- Framework-required files and conventions MUST be respected.
- Avoid creating folders that contain only one unnecessary layer of indirection.
- Keep files focused on a clear responsibility.
- Follow the existing repository structure unless there is a concrete reason to change it.

This document does not prescribe a complete directory tree.

