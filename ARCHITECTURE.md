
# Twiggy Genie – System Architecture

## 1. Project Overview

Twiggy Genie is an AI-powered food ordering platform that allows users to discover restaurants, explore menus, manage carts, and place food orders using natural language.

It also exposes food ordering capabilities through the Model Context Protocol (MCP), allowing external AI assistants to interact with the platform.

## 2. System Components

### Frontend – Next.js
- Provides the AI chat interface.
- Displays restaurant and menu information.
- Shows the live shopping cart.
- Displays order status and tracking.

### Backend – Node.js and Express
- Handles user profiles and authentication.
- Manages restaurants and menus.
- Handles cart and order operations.
- Enforces dietary and allergen restrictions.

### MCP Server
- Exposes food ordering operations as MCP tools.
- Authenticates users through bearer tokens.
- Connects external AI assistants to the Commerce API.

### Database
- Stores users, restaurants, dishes, carts, and orders.
- Maintains order lifecycle information.

### AI Agent
- Understands natural language requests.
- Selects appropriate MCP tools.
- Handles multi-turn conversations.
- Requests user confirmation before placing orders.

## 3. Architecture Flow

User → Next.js Frontend → AI Agent → MCP Server → Commerce API → Database

## 4. Technology Stack

- TypeScript
- Next.js
- React
- Tailwind CSS
- Node.js
- Express
- PostgreSQL
- Prisma ORM
- MCP TypeScript SDK
- Gemini API

## 5. Order Lifecycle

PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED

The order simulator will drive order status updates.
