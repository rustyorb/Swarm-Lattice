<div align="center">
  <h1>🐝 SwarmLattice</h1>
  <p><strong>Massively Parallel Agentic Swarm Intelligence</strong></p>

  [![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
  [![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
  [![Vite](https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E)](https://vitejs.dev/)
  [![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
</div>

<hr />

## 🌌 Overview

**SwarmLattice** is an advanced, experimental L0 orchestrator designed to decompose user macro-prompts into a massive, highly-parallelized swarm of up to 300 atomic, independent sub-tasks. Each sub-task is executed by an isolated, specialized AI worker agent with a dynamically assigned role, distinct context budget, and toolset.

Instead of monolithic LLM requests, SwarmLattice leverages the power of horizontal agentic scaling to produce ultra-dense, multi-page, exhaustively detailed deliverables.

## ✨ Features

- **💥 L0 Orchestration Engine**: Dynamically breaks down complex prompts into dozens or hundreds of granular sub-tasks.
- **🎭 Dynamic Worker Roles**: Workers are instantiated with specialized identities (e.g., "Expert Data Analyst", "Lead Systems Architect") to ensure diverse, high-quality data extraction.
- **🛠️ Integrated Tool Sandbox**:
  - **Web Search**: DuckDuckGo-powered HTML scraping.
  - **Web Fetch**: Deep DOM text extraction and sanitization.
  - **Run Code**: Safe-ish JS VM for data manipulation and calculation.
- **🧠 Massive Context Budgets**: Configured to demand extreme detail, preventing summarize-and-skip behaviors typical of standard LLM workflows.
- **⚡ Live Swarm View**: Real-time telemetry, token counting, log streaming, and status tracking for every active worker node.
- **📝 Iterative AI Assistant**: Post-synthesis artifact viewer with a built-in conversational AI assistant capable of in-line document rewriting and editing.
- **🔥 Live Agent Debate (New!)**: Watch specialized AI personas organically critique, defend, and iterate on your final artifact in real-time.

## 🚀 Getting Started

### Prerequisites

- Node.js (v18+ recommended)
- API Keys for your preferred LLM provider (e.g., Gemini, OpenAI, Anthropic via OpenRouter)

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/swarmlattice.git
   cd swarmlattice
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```

4. **Open your browser:**
   Navigate to `http://localhost:3000` to access the SwarmLattice UI.

## 🏗️ Architecture

1. **The Prompt (User Input)**: The user provides a high-level objective (e.g., "Analyze the last 10 years of global supply chain disruptions and propose a new predictive model").
2. **The Lattice Plan (L0 Orchestrator)**: The system decomposes the prompt into parallelized tasks and assigns specialized roles.
3. **The Swarm (Execution)**: Workers run in parallel, fetching web data, executing code, and generating high-density JSON outputs.
4. **The Synthesis (Reducer)**: A final high-context LLM pass synthesizes the massive payload of worker JSONs into a cohesive, multi-page Markdown/CSV/JSON artifact.
5. **The Refinement (Artifact Viewer)**: The user can chat with the output, rewrite sections, or initiate a **Live Debate** where AI personas argue over the quality and accuracy of the artifact.

## 🛡️ Configuration

Click the **Settings (⚙️)** icon in the UI to configure your AI providers. The application supports standard Gemini models as well as custom API endpoints for ultimate flexibility.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request or open an Issue to discuss potential features, optimizations, or bug fixes.

## 📜 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

<div align="center">
  <p>Built with ⚡️ by AI Studio</p>
</div>
