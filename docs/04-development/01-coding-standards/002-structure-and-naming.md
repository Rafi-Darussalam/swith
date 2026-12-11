# Project Structure, Naming, and Modules

## 4. Naming Conventions

| Element | Convention | Example |
| --- | --- | --- |
| Variables | camelCase | `userProfile` |
| Functions | camelCase | `getUserProfile` |
| Types | PascalCase | `UserProfile` |
| Interfaces | PascalCase | `UserRepository` |
| Components | PascalCase | `UserCard` |
| Filenames | kebab-case | `user-card.tsx` |
| Constants | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT` |

### 4.1 Naming requirements

- Names MUST communicate their purpose.
- Avoid ambiguous abbreviations unless they are widely understood in the project.
- Boolean variables SHOULD use descriptive prefixes such as `is`, `has`, or `can` when appropriate.
- Function names SHOULD communicate the operation being performed.
- Names MUST remain consistent with the surrounding module and framework conventions.

### 4.2 Naming exceptions

Framework-required filenames, configuration files, generated files, and third-party conventions MAY use different naming patterns when required.

## 5. Exports and Modules

The project uses a mixed export strategy.

- Use named exports when they improve discoverability and consistency.
- Default exports MAY be used when required or conventional for the framework.
- Do not force one export style when it conflicts with established conventions.
- Avoid unnecessary barrel files that obscure dependency relationships or create circular dependencies.
- Keep module public interfaces intentional.

