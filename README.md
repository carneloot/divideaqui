# Divide Aqui 💰

A modern expense splitting application that helps groups divide bills, track shared expenses, and calculate who owes what. Perfect for dinner groups, trips, and any shared expenses scenario.

## Features

- 🎯 **Group Management**: Create and manage multiple expense groups
- 👥 **People Management**: Add people and organize them into payment groups
- 💸 **Expense Tracking**: Track expenses and discounts with detailed itemization
- 🧮 **Smart Calculations**: Automatically calculates balances, tips, and splits
- 💰 **PIX Integration**: Generate PIX payment requests (Brazilian payment system)
- 🌐 **Internationalization**: Available in English and Portuguese
- 🎨 **Theme Support**: Light, dark, and system themes
- 💾 **Data Export/Import**: Export and import your data as compressed text
- 📱 **Responsive Design**: Works seamlessly on desktop and mobile

## Tech Stack

- **Effect UI** - Components with schema-defined models, messages, and pure updates
- **TypeScript** - Type safety
- **Vite** - Build tool and dev server
- **Tailwind CSS** - Styling
- **Effect UI Kit** - Accessible dialog behavior
- **Effect v4** - Commands, services, and application state
- **i18next** - Internationalization

Effect UI is a public preview and is not published on npm. Both `@effect/ui` and `@effect/ui-kit` are pinned to the same [snapshot commit](https://github.com/Effect-TS/ui/commit/d795fa22c9a2dcf8ac1ca0717adb3873afc29f07) through `pkg.pr.new`. Update them together and check the [Effect UI documentation](https://ui.effect.website/) before upgrading.

The rewrite preserves the existing browser storage keys and version `1.0.0` compressed exports. No data conversion is required. PIX keys stay local and are excluded from exports.

## Getting Started

### Prerequisites

- Node.js 22.12+ or Bun
- npm, yarn, pnpm, or bun

### Installation

```bash
# Clone the repository
git clone https://github.com/carneloot/divideaqui.git
cd divideaqui

# Install dependencies
bun install

# Start the development server
bun dev
```

The app will be available at `http://localhost:5173`

### Building for Production

```bash
bun run build
```

The production build will be in the `dist` directory.

### Amp orbs

`.agents/setup` installs the Bun version from `mise.toml` and dependencies from `bun.lock`. It is safe to run again. No secrets or database are required.

Run `amp orb services ensure` to start the supervised Vite server declared in `.amp/services.yaml`. The command checks HTTP readiness and prints the portal URL. Generated portal links stay out of Git.

These files configure future orbs once they reach the project's base branch. No resume script is needed because the app has no authentication or connections to restore.

## Development

### Available Scripts

- `bun dev` - Start development server
- `bun build` - Build for production
- `bun preview` - Preview production build
- `bun check` - Check linting with Oxlint and formatting with Oxfmt
- `bun check:fix` - Fix linting and formatting issues
- `bun lint` - Run Oxlint
- `bun lint:fix` - Fix linting issues with Oxlint
- `bun format` - Format code with Oxfmt
- `bun format:check` - Check formatting without changing files
- `bun run test` - Run calculation and storage compatibility tests with Vitest

### Application structure

`src/main.ts` mounts the app with `BrowserHost`. `src/store/AppProvider.ts` owns shared state and queues storage commands. Components in `src/components/` read that state and send typed requests to the provider. Local form and dialog state stays in each component's model.

`src/lib/expenses.ts` owns split, discount, tip, and payment-group calculations. `src/services/storage.ts` validates localStorage data and handles compressed exports and imports. Translations and the existing Tailwind theme remain in `src/locales/` and `src/theme.css`.

## About This Project

**Note**: Most of the code in this project was written using AI as a learning exercise. The app now uses Effect UI to explore typed messages, pure updates, and Effect services in a browser application.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Author

Matheus Carnelutt

---

Made with ❤️ and AI assistance
