# Testing Standards

## 12. Testing Standards

The project uses automated unit, integration, and end-to-end testing.

### 12.1 Test categories

| Test type | Primary responsibility |
| --- | --- |
| Unit | Business logic and utilities |
| Integration | Database, API, and module interactions |
| E2E | Critical user journeys |

### 12.2 Unit tests

Unit tests SHOULD focus on:

- Business logic.
- Utility functions.
- Data transformations.
- Important edge cases.
- Expected behavior under valid and invalid inputs.

Tests SHOULD verify observable behavior rather than implementation details.

### 12.3 Integration tests

Integration tests SHOULD verify interactions between meaningful components, including:

- Database operations.
- API behavior.
- Module interactions.
- Persistence and retrieval behavior.
- Important integration boundaries.

Use realistic dependencies when practical, especially when the behavior being tested depends on actual infrastructure or framework integration.

### 12.4 End-to-end tests

E2E tests SHOULD focus on critical user journeys.

- Test important workflows from the user's perspective.
- Verify meaningful outcomes, not merely whether a page loads.
- Avoid duplicating every unit test as an E2E test.
- Keep tests independent where practical.
- Avoid relying on unstable timing or arbitrary delays.

### 12.5 Test structure

- Unit tests SHOULD be colocated with the code they test when practical.
- Integration tests SHOULD be separated from unit tests.
- E2E tests MUST be kept in a dedicated test location.
- Test filenames and directory structure SHOULD remain consistent across the repository.

### 12.6 Test design

The project uses the **Arrange – Act – Assert (AAA)** pattern.

1. **Arrange:** Prepare the required state and dependencies.
2. **Act:** Execute the behavior being tested.
3. **Assert:** Verify the expected outcome.

Tests SHOULD have clear setup, execution, and verification stages.

### 12.7 Mocking

The project follows a minimal-mocking approach.

- Mock external dependencies when necessary for isolation.
- Prefer testing real internal behavior where practical.
- Avoid mocking the exact behavior that the test is intended to verify.
- Avoid excessive mocks that make tests tightly coupled to implementation details.

### 12.8 Test isolation

- Tests MUST NOT depend on execution order.
- Tests SHOULD use controlled data and state.
- Shared mutable state SHOULD be avoided.
- Database state MUST be isolated or cleaned up appropriately.
- Tests SHOULD be repeatable across local and CI environments.

### 12.9 Coverage

Coverage requirements are risk-based.

- Prioritize important business logic and critical workflows.
- High-risk functionality SHOULD receive appropriate test coverage.
- Coverage percentage MUST NOT be treated as the only measure of test quality.
- Do not add meaningless tests solely to increase coverage numbers.

No universal minimum coverage percentage is established by this document.

