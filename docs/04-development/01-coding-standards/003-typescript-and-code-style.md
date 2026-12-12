# TypeScript, UI, Data Access, API, and Error Handling

## 6. Language and Type Safety

Detailed language-specific rules are maintained in the project's `AGENTS.md` and tooling configuration.

This document intentionally does not duplicate those rules.

Requirements:

- Contributors MUST follow the active language and tooling rules.
- Type errors MUST NOT be hidden merely to make checks pass.
- Any exception to tooling rules SHOULD be narrow and justified.
- Generated code and third-party type definitions SHOULD be handled according to their respective constraints.

## 7. Components and UI Code

- Components SHOULD have clear responsibilities.
- Avoid components that combine unrelated UI, data access, and business logic.
- Reuse components when there is a genuine shared requirement.
- Avoid premature component extraction for trivial one-off markup.
- Keep client-side behavior limited to what actually requires it.
- Avoid unnecessary client-side JavaScript.
- Follow the framework's established rendering and data-fetching conventions.

## 8. Data Access and Persistence

- Data access SHOULD happen in the layer that owns the relevant responsibility.
- Avoid duplicating the same data-access logic across unrelated modules.
- Database schema changes MUST be managed intentionally.
- Database constraints SHOULD be used to enforce data integrity where appropriate.
- Queries SHOULD retrieve only the data required by the operation.
- Avoid unnecessary database round trips.
- Avoid N+1 query patterns.
- Use pagination for potentially large collections.
- Consider indexes based on actual query patterns and database behavior.
- Raw queries MUST use safe parameterization.

Specific database and ORM conventions belong in the relevant technology documentation.

## 9. API and Input Validation

- Treat external inputs as untrusted.
- Inputs MUST be validated before being used in business operations.
- Client-provided values MUST NOT be treated as authoritative.
- Return values SHOULD have predictable and understandable shapes.
- Avoid mixing unrelated business operations into one API operation.
- Keep data access and business rules organized rather than duplicating them across API handlers.

The specific validation library and API implementation conventions are defined by the project's technology documentation.

## 10. Asynchronous Operations

- Prefer `async/await` for asynchronous control flow.
- Handle rejected promises explicitly.
- Avoid unhandled asynchronous operations.
- Use concurrent execution when operations are independent and concurrency is appropriate.
- Do not introduce concurrency where sequential execution is required for correctness.
- Ensure resources are released when their lifecycle requires cleanup.

## 11. Error Handling

Error handling MUST be explicit and predictable.

- Errors MUST NOT be silently swallowed.
- Use typed errors or other explicit error representations where appropriate.
- Errors SHOULD preserve useful context for debugging.
- User-facing responses MUST NOT expose internal implementation details.
- API responses SHOULD use consistent error structures.
- Expected business failures SHOULD be distinguished from unexpected system failures.
- Do not use broad catch blocks that hide the original failure.
- Handle an error at the layer that can meaningfully recover from it or translate it.

