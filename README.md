
<div align="center">

# 🏎️ AFTER HOURS GARAGE 🏁

### Customize. Race. Earn. Upgrade.

A browser-based 3D racing game built with modern web technologies.

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

[![Play Now](https://img.shields.io/badge/PLAY_NOW-FF4500?style=for-the-badge&logo=googlechrome&logoColor=white)](https://dilekha2001.github.io/after-hours-garage/)

**Available on desktop and mobile. No installation required.**

</div>

---

## About the Project

**After Hours Garage** is a browser-based 3D racing game that allows players to customize their vehicles, compete against AI rivals, earn credits, and upgrade their builds.

What started as an interactive garage prototype evolved into a racing experience featuring three circuits, a six-event career mode, practice ghosts, finish replays, and mobile-friendly controls.

The project explores the capabilities of modern web technologies in creating interactive 3D gaming experiences directly within a browser.

## 📸 Game Showcase

### Interactive Garage

![Interactive Garage](screenshots/garage.png)

Customize your vehicle, explore the interactive 3D garage, and upgrade your car's performance.

### Racing Gameplay

![Racing Gameplay](screenshots/racing.png)

Race against AI-controlled opponents across three circuits and improve your driving performance.

### Career Mode

![Career Mode](screenshots/career.png)

Progress through six career events, earn credits, and upgrade your build.

### Mobile Racing Experience

![Mobile Racing Experience](screenshots/mobile.png)

A touch-friendly racing interface featuring a virtual steering wheel, accelerator and brake pedals, and Auto Gas for one-thumb steering.

---

## Key Features

### 🚘 Vehicle Customization

- Interactive 3D garage
- Vehicle customization options
- Performance upgrades
- Credit-based progression
- Interactive vehicle previews

### 🏁 Racing Experience

- Three unique racing circuits
- AI-controlled racing opponents
- Six-event career mode
- Solo practice sessions
- Practice ghosts
- Finish replays
- Personal best lap times

### 📱 Mobile-Friendly Controls

- Virtual steering wheel
- Accelerator and brake pedals
- Auto Gas functionality
- One-thumb steering
- Responsive game interface
- Touch-friendly interactions

### Progression and Data Management

- Earn credits through racing
- Upgrade vehicle performance
- Career progression
- Local browser saves
- Optional Supabase authentication
- Optional cloud saves and leaderboards

### Graphics and Compatibility

- Real-time 3D rendering with Three.js
- Browser-based racing simulation
- WebGL rendering
- Canvas 2D fallback
- Desktop and mobile compatibility

---

## Technology Stack

| Technology | Purpose |
|------------|---------|
| React | Component-based user interface |
| TypeScript | Type-safe game and application logic |
| Three.js | Real-time 3D graphics and rendering |
| CSS | Styling and responsive layouts |
| Canvas 2D | Alternative rendering system |
| Vite | Development server and production builds |
| Supabase | Optional authentication and cloud storage |
| GitHub Actions | Automated build and deployment |
| GitHub Pages | Application hosting |

## System Architecture

```mermaid
flowchart TD
    A[Desktop / Mobile Browser] --> B[React User Interface]
    B --> C[TypeScript Game Logic]
    C --> D[Vehicle Simulation]
    C --> E[AI Opponents]
    C --> F[Career and Progression]
    D --> G[Three.js WebGL Renderer]
    D --> H[Canvas 2D Fallback]
    F --> I[Local Browser Storage]
    F -. Optional .-> J[Supabase]
```

## Game Controls

### Desktop

Use the keyboard controls displayed in the game to accelerate, brake, steer, and perform racing actions.

### Mobile

| Control | Function |
|---------|----------|
| Virtual Steering Wheel | Control vehicle direction |
| Accelerator Pedal | Increase speed |
| Brake Pedal | Reduce speed |
| Auto Gas | Automatically accelerate |

Auto Gas allows players to focus on steering with one thumb, creating a more convenient mobile racing experience.

---

## Getting Started

Follow these instructions to run the project locally.

### Prerequisites

- Node.js
- npm
- Git
- A modern web browser

### 1. Clone the Repository

```bash
git clone https://github.com/dilekha2001/after-hours-garage.git
```

### 2. Navigate to the Project Directory

```bash
cd after-hours-garage/garage
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Start the Development Server

```bash
npm run dev
```

Open the local URL displayed in your terminal.

### Production Build

```bash
npm run build
```

### Preview the Production Build

```bash
npm run preview
```

---

## Deployment

After Hours Garage is deployed through GitHub Pages using an automated GitHub Actions workflow.

```mermaid
flowchart LR
    A[Source Code] --> B[GitHub Repository]
    B --> C[GitHub Actions]
    C --> D[Vite Build]
    D --> E[GitHub Pages]
    E --> F[Live Application]
```

The deployment workflow automates the application build and publishing process.

**Live Application:**

https://dilekha2001.github.io/after-hours-garage/

## Technical Highlights

- Real-time browser-based racing simulation
- Interactive 3D vehicle rendering
- AI-controlled racing opponents
- Cross-device input handling
- Career and vehicle progression systems
- Responsive user interface design
- Alternative rendering for devices without WebGL
- Automated build and deployment

## Learning Outcomes

Developing this project provided practical experience in:

- Modern frontend application development
- TypeScript-based application architecture
- 3D graphics and browser rendering
- Game mechanics and simulation
- AI opponent behavior
- Responsive UI/UX design
- Mobile touch interactions
- Version control and automated deployment

## Future Improvements

- Additional vehicles and racing circuits
- Expanded vehicle customization
- Enhanced racing physics
- Improved AI opponent behavior
- Server-verified competitive leaderboards
- Additional graphics and performance optimizations

## Known Limitations

- Graphics performance may vary depending on the device and browser.
- Cloud features require Supabase configuration.
- Client-submitted leaderboard results are not server-verified.

## Technical Documentation

For detailed game configuration, setup instructions, and technical information, refer to the [Game Documentation](garage/README.md).

---

## Developer

**Dilekha**

Information Technology Undergraduate | Software Development Enthusiast

[![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/dilekha2001)

After Hours Garage was developed as a personal portfolio project to explore the intersection of web development, 3D graphics, game development, and interactive user experience design.

---

<div align="center">

### Built with creativity, curiosity, and code.

⭐ If you enjoy this project, consider giving the repository a star!

**Customize. Race. Earn. Upgrade.**

</div>
