# Performance and Dependency Management

## 13. Performance

Performance improvements SHOULD be based on actual needs and measurable bottlenecks.

### 13.1 Frontend

- Avoid unnecessary client-side JavaScript.
- Prefer server rendering when client-side behavior is not required.
- Avoid unnecessary re-renders and expensive computations.
- Optimize rendering when there is a meaningful performance concern.

### 13.2 Database

- Avoid N+1 queries.
- Avoid unnecessary database requests.
- Retrieve only required fields.
- Use appropriate pagination and indexes.

### 13.3 Asynchronous operations

- Avoid blocking operations when asynchronous alternatives are appropriate.
- Use concurrency for independent operations when safe.
- Avoid unnecessary sequential requests.

### 13.4 Resource management

- Release resources when they are no longer needed.
- Avoid unnecessary subscriptions and long-lived resources.
- Ensure cleanup is handled appropriately for the resource lifecycle.

Do not introduce caching, memoization, or complex optimization layers without a concrete reason.

## 14. Dependency Management

Dependencies MUST be reviewed before being introduced.

Review SHOULD consider:

1. **Necessity:** Is the dependency actually needed?
2. **Maintenance:** Is the project actively maintained?
3. **Security:** Are there known vulnerabilities or concerning security practices?
4. **Compatibility:** Does it support the project's existing environment?
5. **Complexity:** Does it introduce unnecessary abstraction or additional maintenance?
6. **Alternatives:** Can the requirement be handled reasonably with existing tools or platform features?
7. **License:** Is its license compatible with the project?

Additional requirements:

- Avoid dependencies that duplicate existing functionality without a meaningful advantage.
- Avoid installing multiple libraries for the same responsibility without justification.
- Review major version upgrades before adoption.
- Keep dependency and lockfile changes consistent with the project's package management conventions.
- Do not adopt a library solely because it is popular or recommended by an AI tool.

