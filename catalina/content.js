/*
  Edit this file first.
  Leave a URL as "#" and the UI will hide that link until it is available.
*/
window.PORTFOLIO = {
  name: "Harshit Verma",
  title: "Student Developer · AI/ML · 3D Web",
  location: "Pune, India",
  year: "'26",
  github: "https://github.com/Neonstudio28",
  linkedin: "https://www.linkedin.com/in/harshitverma101/",
  x: "https://x.com/lazycatdev",
  email: "connect@lazycatdev.me",
  resume: "./public/resume.pdf",
  skills: [
    {
      group: "Languages",
      body: "Python, JavaScript, TypeScript, SQL, HTML/CSS, C/C++, Java, Rust, Swift, Kotlin, PHP and Bash/Shell."
    },
    {
      group: "AI/ML",
      body: "PyTorch, scikit-learn, small language models, model training/fine-tuning, AI agents and tool calling, MCP/WebMCP, computer vision/object detection and speech recognition. Experience with the OpenAI, Gemini and Anthropic APIs plus Ollama, llama.cpp and vLLM."
    },
    {
      group: "Web & 3D",
      body: "React, Next.js, Node.js, Express, Vite, Three.js, React Three Fiber, WebGL/WebGPU, Electron, REST APIs, WebSockets and Playwright."
    },
    {
      group: "Data & DevOps",
      body: "SQLite, PostgreSQL, MongoDB, Firebase Auth/Firestore, Supabase, Neon, Git/GitHub, Docker, Linux, GitHub Actions/CI/CD, Vercel, Cloudflare, AWS, Google Cloud and Azure."
    }
  ],
  about: [
    "I'm Harshit Verma, a student developer based in Pune, India. I've been coding since I was 14, and most of my work sits at the intersection of AI/ML, software engineering, developer tools and 3D web.",
    "I like building complete products rather than isolated demos: an India-focused travel-safety platform, a cross-platform website archiver, an AI-assisted worksheet agent, and browser-based games and interfaces. I care about the engineering underneath the visuals as much as how the final thing feels to use.",
    "I've trained small language models from scratch on an Apple MacBook Air M5, contributed to the OpenAI Python and Ollama repositories, and built The Operator, a Three.js mystery game that placed in the top 35 of 945 entries at Cursor Vibe Jam 2026 and received a judge-selected \u201cImmersive\u201d Standout Award.",
    "I'm currently in the IB Diploma Programme at Bliss International School, expected to graduate in May 2028. I serve as Head of Events on the student council, founded the Magnolia Foundation to support rural government schools and animal shelters, and have competed in 12 Model United Nations conferences, earning Best Delegate and Honorable Mention awards."
  ],
  experience: [
    {
      period: "CURRENT",
      role: "Head of Events, Student Council",
      org: "Bliss International School \u00b7 Pune",
      body: "Lead the planning and running of school-wide events. Previously served as Captain and Head Boy."
    },
    {
      period: "CURRENT",
      role: "Founder",
      org: "Magnolia Foundation",
      body: "Founded an NGO that supports underprivileged rural government schools and animal shelters through donations and community drives."
    },
    {
      period: "ONGOING",
      role: "Open Source Contributor",
      org: "OpenAI Python \u00b7 Ollama \u00b7 GitHub",
      body: "Contributed a fix and sample-request improvements to OpenAI's Python agents repository and Ollama."
    },
    {
      period: "ONGOING",
      role: "Independent Developer",
      org: "Personal projects",
      body: "Designing and shipping AI/ML tools, developer utilities, interactive 3D web experiences and small products from first prototype to working build."
    },
    {
      period: "EXPECTED MAY 2028",
      role: "IB Diploma Student",
      org: "Bliss International School \u00b7 Pune",
      body: "Studying the International Baccalaureate Diploma Programme. Coursework includes Computer Science, Mathematics: Analysis & Approaches, Economics, Business Management, Language & Literature, French ab initio and Global Politics."
    },
    {
      period: "CURRENT",
      role: "Vice President",
      org: "Theatre Club",
      body: "Help run club activities and productions alongside the rest of the student team."
    },
    {
      period: "ONGOING",
      role: "Delegate",
      org: "Model United Nations",
      body: "Participated in 12 conferences and received Best Delegate and Honorable Mention awards."
    }
  ],
  projects: [
    {
      name: "PehleDekho + MUSAFIR-1",
      meta: "AI/ML \u00b7 SLM \u00b7 Travel Safety",
      description: "An India-focused travel-safety prototype with SafeScore, SafeRoute AI itinerary and route recommendations, a location safety map, government-data processing and scam alerts. Trained MUSAFIR-1 (32M parameters) and a larger Pro variant from scratch on an Apple MacBook Air M5, testing for itinerary accuracy and hallucination resistance. Selected in the top 200 of roughly 100,000 participants at Vivo Ignite 2026.",
      live: "#",
      github: "#"
    },
    {
      name: "SiteVault",
      meta: "Electron \u00b7 TypeScript \u00b7 Desktop",
      description: "A cross-platform desktop app for archiving static and JavaScript-rendered websites. Captures live API responses, supports offline browsing, ZIP export and archive-integrity checks, with live API-response replay, SQLite persistence, Firebase authentication and Firestore sync. Ships for Windows, macOS and Linux.",
      stack: "Electron, React, TypeScript, Vite, Zustand, SQLite, Playwright/Chromium, Cheerio, Firebase Auth and Firestore.",
      live: "#",
      github: "https://github.com/Neonstudio28/sitevault-downloads"
    },
    {
      name: "Sheshat",
      meta: "AI \u00b7 Education \u00b7 WebMCP",
      description: "An AI-assisted worksheet agent with configurable subjects, grades, topics, difficulty, question types, counts and class-time limits. Adds editing, source-material handling, a deterministic fallback when Gemini is unavailable, and browser-side WebMCP tools for inspecting constraints and running time, reading-level, question-mix and standards checks. Built with React 19, TypeScript, Vite, Node.js, SQLite, Firebase and the Gemini API.",
      stack: "React 19, TypeScript, Vite, Node.js API, SQLite, Firebase/Firestore and the Gemini API.",
      live: "#",
      github: "#"
    },
    {
      name: "The Operator",
      meta: "Three.js \u00b7 Narrative Game \u00b7 Award",
      description: "A browser-based first-person mystery set in a remote fire lookout tower. Players inspect clues, navigate an emergency phone tree and reach a live operator before the solar reserve runs out. Placed in the top 35 of 945 submitted games at Cursor Vibe Jam 2026 and received a judge-selected \u201cImmersive\u201d Standout Award.",
      stack: "Three.js, JavaScript/TypeScript, HTML/CSS and Vite, with OpenAI Codex-assisted development.",
      live: "https://theoperator.vercel.app",
      github: "#"
    },
    {
      name: "The Sun Is Free Here",
      meta: "Three.js \u00b7 Open World \u00b7 In Development",
      description: "An early-stage AI-assisted open-world prototype with a city map, procedural world generation, movement and camera, interiors, vehicles, NPCs, missions and dialogue, interactions and combat, saved game state, environment cycles and world streaming. Asset generation is the main current challenge. Selected in the top 200 of roughly 29,000 participants in HP Dreams Unlocked Season 1.",
      live: "#",
      github: "#"
    },
    {
      name: "macOS 26 Web Visual",
      meta: "React \u00b7 UI Recreation \u00b7 Web",
      description: "A completed browser-based recreation of the macOS 26 interface, built in a single Gemini-assisted generation pass with React, JavaScript/TypeScript, HTML/CSS and Tailwind CSS. Working interactions include Dock app launching, draggable/resizable/minimizable windows, menus, a file manager, settings and control center, notifications, keyboard shortcuts and saved settings.",
      stack: "React, JavaScript/TypeScript, HTML/CSS and Tailwind CSS.",
      image: "./public/assets/project-macos26.jpg",
      live: "https://gemini-macos.vercel.app",
      github: "https://github.com/Neonstudio28/macOS-byGEMINI"
    },
    {
      name: "LPG Leak Detector",
      meta: "Hardware \u00b7 ML \u00b7 In Development",
      description: "A low-cost household LPG leak detector built around a self-trained model, with sensor-based leak detection, local alerts, phone and computer notifications, and an app/dashboard. The main design priorities are detection accuracy and affordability.",
      live: "#",
      github: "#"
    },
    {
      name: "Sheshat Revision",
      meta: "Education \u00b7 Open Source \u00b7 Early Stage",
      description: "A separate early-stage revision platform with revision notes, flashcards, quizzes, spaced repetition, progress tracking, AI-generated study materials, document import and offline support. Account syncing is partial, export/share is planned, and the public repository carries a license.",
      live: "#",
      github: "#"
    },
    {
      name: "Tokyo Balcony Portfolio",
      meta: "Three.js \u00b7 Blender \u00b7 Interactive Web",
      description: "This portfolio: a 3D Tokyo balcony built in Blender and Three.js, with a working macOS Catalina desktop embedded in the laptop on the table.",
      image: "./public/assets/tokyo-balcony.png",
      live: "https://personalsite67676767.vercel.app",
      github: "https://github.com/Neonstudio28/personalsite67676767"
    }
  ]
};
