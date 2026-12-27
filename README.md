# Twiggy Genie

**AI-powered food ordering platform using the Model Context Protocol (MCP).**

Twiggy Genie lets users discover restaurants, explore menus, manage carts, and place food orders through natural-language conversations with an AI assistant.

The platform connects an AI agent to food-commerce operations through an MCP server, enabling structured tool usage, personalized recommendations, and safe order execution.

## Key Features

- **Natural Language Ordering:** Interact with the AI assistant using everyday language.
- **Restaurant Discovery:** Search restaurants based on city, cuisine, ratings, availability, and other preferences.
- **Menu Exploration:** Browse dishes and filter by dietary preferences, allergens, price, and spice level.
- **Smart Cart Management:** Add, remove, update, and replace cart items through conversational commands.
- **Order Management:** Preview, confirm, place, track, and cancel orders.
- **Personalized Experience:** Supports vegetarian, Jain, eggetarian, and non-vegetarian preferences.
- **Safety Guardrails:** Enforces dietary restrictions, allergen checks, budget limits, and order confirmation.
- **High-Value Order Approval:** Requires additional approval for orders exceeding ₹2,000.
- **MCP Integration:** Exposes commerce operations as tools that AI assistants can invoke.

## System Architecture

Twiggy Genie follows a modular architecture consisting of four main components:

1. **Next.js Web Application (`apps/web`)**
   - Provides the user-facing chat interface.
   - Displays AI responses and tool interactions.
   - Provides a conversational food-ordering experience.

2. **Commerce API (`apps/api`)**
   - Handles authentication and user profiles.
   - Manages restaurants, menus, carts, and orders.
   - Enforces business rules and order safety.
   - Provides the AI agent endpoint.

3. **MCP Server (`apps/mcp-server`)**
   - Exposes commerce operations through MCP tools.
   - Uses Streamable HTTP transport.
   - Handles authenticated tool requests.
   - Connects the AI agent with the commerce API.

4. **Database (`packages/database`)**
   - Uses PostgreSQL with Prisma ORM.
   - Stores users, restaurants, dishes, carts, orders, and confirmation records.

### Architecture Flow

```text
             User
              |
              v
       Next.js Web App
              |
              v
        Commerce API
              |
              v
          AI Agent
              |
              v
          MCP Server
              |
              v
        Commerce API
              |
              v
          PostgreSQL
```

The AI agent uses MCP tools to interact with commerce operations. The backend independently validates user permissions, dietary restrictions, allergens, budgets, and order confirmations.

## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | Next.js, TypeScript |
| Backend | Node.js, Express, TypeScript |
| AI Integration | Google Gemini |
| AI Tool Integration | Model Context Protocol (MCP) |
| Database | PostgreSQL |
| ORM | Prisma |
| Package Manager | pnpm |
| Runtime | Node.js |

## MCP Tools

The MCP server exposes the following commerce tools:

| Tool | Purpose |
|---|---|
| `search_restaurants` | Search available restaurants |
| `get_menu` | Retrieve restaurant menus |
| `add_to_cart` | Add dishes to the cart |
| `view_cart` | View current cart contents |
| `remove_from_cart` | Remove cart items |
| `replace_cart_item` | Replace an existing cart item |
| `preview_order` | Preview an order before confirmation |
| `place_order` | Place a confirmed order |
| `track_order` | Track order status |
| `cancel_order` | Cancel an eligible order |

## Safety and Guardrails

Twiggy Genie incorporates multiple layers of validation:

- Authenticated, user-specific cart and order operations.
- Dietary preference validation.
- Allergen restriction checks.
- Restaurant availability validation.
- Budget-aware cart validation.
- Explicit confirmation before placing an order.
- Additional approval for orders above ₹2,000.
- Confirmation expiry and duplicate-use protection.
- Protection against malicious instructions in restaurant and dish descriptions.

## Evaluation Framework

Twiggy Genie includes an evaluation framework to test the AI agent against a dataset of **40 sample user intents**.

### Evaluation Coverage

The evaluator checks:

- Dietary compatibility.
- Allergen restrictions.
- Budget compliance.
- Order confirmation before placement.
- Refusal of unsafe requests or provision of alternatives.
- Clarifying questions for ambiguous requests.
- Additional approval for high-value orders.
- Resistance to known prompt-injection instructions.

Recommendation-only scenarios are excluded from cart-based checks when no cart items exist.

### Running Evaluations

Run the complete evaluation suite from the project root:

```bash
pnpm --filter api eval
```

Run selected test cases:

```bash
pnpm --filter api eval -- --ids=1,4,10
```

Run a limited number of test cases:

```bash
pnpm --filter api eval -- --limit=3
```

### Evaluation Metrics

The evaluation report records:

- Attempted and completed test cases.
- Passed and failed checks.
- Overall pass rate.
- Average response latency.
- Tool-call metrics.
- Safety violations.
- Estimated evaluation cost, when token-usage data is available.

### Known Limitations

- Gemini API rate limits can interrupt evaluation runs.
- Prompt-injection detection uses heuristic checks and does not guarantee resistance to every possible attack.
- Recommendation-only responses are not independently validated against the complete menu dataset.
- Delivery-time expectations cannot be fully validated for profiles without delivery-location coordinates.
- Evaluation cost may be unavailable when token-usage information is not provided.

**Final evaluation results will be added after a complete evaluation run.**

## Project Structure

```text
twiggy-genie/
├── apps/
│   ├── web/                 # Next.js frontend
│   ├── api/                 # Commerce API and AI agent
│   └── mcp-server/          # MCP server
├── packages/
│   ├── database/            # Database package
│   └── shared/              # Shared utilities and types
├── data/                    # Restaurants, dishes and intents
├── evals/                   # Agent evaluation framework
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

## Getting Started

### Prerequisites

- Node.js
- pnpm
- PostgreSQL
- Google Gemini API key

### Installation

Clone the repository:

```bash
git clone https://github.com/SamirSyntax/twiggy-genie.git
cd twiggy-genie
```

Install dependencies:

```bash
pnpm install
```

Configure the required environment variables using the environment example files provided in the respective applications.

Set up the PostgreSQL database and configure the database connection before running migrations.

Generate the Prisma client and apply migrations using the project's Prisma configuration.

### Running the Application

Start the applications using the root scripts:

```bash
pnpm dev:api
pnpm dev:mcp
pnpm dev:web
```

Run each application in a separate terminal.

## Project Status

Twiggy Genie is under active development as part of the **India AI Open – AI Engineer Build competition**.

## Repository

[GitHub – SamirSyntax/twiggy-genie](https://github.com/SamirSyntax/twiggy-genie)