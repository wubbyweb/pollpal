# PollPal - Interactive Questions & Live Audience Participation

![PollPal Banner](https://via.placeholder.com/1200x300/3b82f6/ffffff?text=PollPal+-+Interactive+Questions+%26+Live+Audience+Participation)

**PollPal** is a comprehensive real-time polling and audience engagement platform built for educators, corporate trainers, event organizers, and facilitators. Create interactive sessions with multiple question types, real-time visualizations, and seamless participant engagement.

## ✨ Features

### 🎯 Interactive Question Types
- **Multiple Choice Polls** - Single or multiple answer options
- **Quizzes** - Right/wrong answers with scoring and timing
- **Word Clouds** - Visualize collective audience input
- **Ranking & Scales** - Measure agreement, preferences, priorities
- **Open-ended Questions** - Collect free-text responses
- **Live Q&A** - Moderation and upvoting system

### 🚀 Real-time Features
- **Live Updates** - Animated visualizations of audience responses
- **WebSocket Communication** - Minimal latency for real-time interaction
- **Instant Results** - See responses update as they come in
- **Connection Status** - Always know your connection state

### 📱 Universal Access
- **Browser-Based** - No app installation required
- **QR Code Access** - Quick session joining
- **Mobile Responsive** - Works on all device types
- **Cross-Browser** - Chrome 85+, Firefox 78+, Safari 14+, Edge 85+

### 📊 Data & Analytics
- **Export Options** - PDF, Excel, CSV formats
- **Session Reports** - Comprehensive analytics
- **Anonymous Options** - Privacy-focused participation
- **Historical Data** - Session storage and retrieval

## 🏗️ Technical Architecture

### Backend Stack
- **Node.js** with Express.js framework
- **SQLite** database with persistent storage
- **Socket.IO** for real-time WebSocket communication
- **Chart.js** for data visualization
- **QR Code** generation for easy access

### Frontend Stack
- **Vanilla JavaScript** with modern ES6+ features
- **CSS Grid & Flexbox** for responsive layouts
- **WebSocket** client for real-time updates
- **Chart.js** for interactive visualizations

### Database Schema
- **Sessions** - Poll session management
- **Questions** - Various question types and settings
- **Participants** - Anonymous or named participants
- **Responses** - Answer storage and analytics

## 🚀 Quick Start

### Prerequisites
- Node.js 14.0.0 or higher
- npm or yarn package manager

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/your-org/pollpal.git
   cd pollpal
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Start the development server**
   ```bash
   npm run dev
   ```

5. **Open your browser**
   ```
   http://localhost:3000
   ```

### Production Deployment

1. **Build the application**
   ```bash
   npm run build
   ```

2. **Start the production server**
   ```bash
   npm start
   ```

## 📖 Usage Guide

### Creating a Session

1. Navigate to the home page
2. Click "Create Session"
3. Fill in session details:
   - **Name**: Descriptive title for your session
   - **Description**: Optional context for participants
4. Click "Create Session"
5. Share the join code or QR code with participants

### Managing Questions (Presenter View)

1. Use your presenter URL to access the dashboard
2. Create questions with various types:
   - Choose question type from dropdown
   - Add options for multiple choice questions
   - Configure settings (timing, correct answers, etc.)
3. Activate questions to make them live
4. View real-time results and analytics

### Participating (Audience View)

1. Visit the join URL or scan QR code
2. Enter your name (optional - can stay anonymous)
3. Wait for questions to be activated
4. Submit responses in real-time
5. View results if enabled by presenter

## 🎨 Question Types Guide

### Multiple Choice Polls
```javascript
{
  type: 'multiple-choice',
  title: 'What is your favorite programming language?',
  options: [
    { id: 'js', text: 'JavaScript' },
    { id: 'py', text: 'Python' },
    { id: 'java', text: 'Java' }
  ],
  settings: {
    allowMultiple: false,
    showResults: true
  }
}
```

### Quiz Questions
```javascript
{
  type: 'quiz',
  title: 'What is 2 + 2?',
  options: [
    { id: 'a', text: '3' },
    { id: 'b', text: '4' },
    { id: 'c', text: '5' }
  ],
  settings: {
    correctAnswers: ['b'],
    timeLimit: 30,
    showCorrect: true
  }
}
```

### Word Clouds
```javascript
{
  type: 'word-cloud',
  title: 'Describe this presentation in 3 words',
  settings: {
    maxWords: 3,
    showResults: true
  }
}
```

### Rating Scales
```javascript
{
  type: 'scale',
  title: 'How satisfied are you with this session?',
  settings: {
    scaleMin: 1,
    scaleMax: 10,
    showResults: true
  }
}
```

## 🔧 API Reference

### Sessions
- `POST /api/sessions` - Create new session
- `GET /api/sessions/join/:code` - Get session by join code
- `GET /api/sessions/presenter/:token` - Get session by presenter token
- `PUT /api/sessions/:id` - Update session
- `DELETE /api/sessions/:id` - Delete session

### Questions
- `POST /api/questions` - Create new question
- `GET /api/questions/session/:sessionId` - Get session questions
- `PUT /api/questions/:id` - Update question
- `POST /api/questions/:id/activate` - Activate question
- `POST /api/questions/:id/deactivate` - Deactivate question
- `GET /api/questions/:id/results` - Get question results
- `POST /api/questions/:id/respond` - Submit response

### Participants
- `POST /api/participants/join` - Join session
- `GET /api/participants/session/:sessionId` - Get session participants
- `GET /api/participants/:id/responses/:sessionId` - Get participant responses

### Export
- `GET /api/export/session/:id/json` - Export session as JSON
- `GET /api/export/session/:id/csv` - Export session as CSV
- `GET /api/export/session/:id/report` - Generate session report

## ⚡ WebSocket Events

### Presenter Events
- `join-presenter` - Join as presenter
- `activate-question` - Activate a question
- `deactivate-question` - Deactivate a question

### Participant Events
- `join-participant` - Join as participant
- `submit-response` - Submit response to question

### Broadcast Events
- `question-activated` - Question is now active
- `question-deactivated` - Question stopped
- `results-updated` - Real-time result updates
- `participant-joined` - New participant joined
- `participant-left` - Participant left session

## 🎯 Use Cases

### 📚 Education & Training
- Interactive lectures with live polling
- Student assessment and comprehension checks
- Anonymous Q&A for shy students
- Gamified learning with quizzes

### 🏢 Corporate Meetings
- Team decision making with ranking polls
- Employee feedback collection
- Training effectiveness measurement
- Ice breaker activities

### 🎤 Conferences & Events
- Audience engagement during presentations
- Speaker feedback collection
- Workshop interactivity
- Attendee networking facilitation

### 🎯 Facilitation & Coaching
- Group consensus building
- Priority setting exercises
- Retrospective meetings
- Team building activities

## 🔒 Security Features

- **Rate Limiting** - Prevents abuse and spam
- **Input Validation** - All inputs sanitized and validated
- **CORS Protection** - Configurable origin restrictions
- **Helmet Security** - Security headers and protection
- **Anonymous Options** - Privacy-first participation

## 🚀 Performance & Scalability

### Recommended Bandwidth
- **10 users** → 0.5 Mbit/s
- **50 users** → 2.5 Mbit/s
- **100 users** → 5 Mbit/s

### Technical Specifications
- **WebSockets over HTTPS** (port 443)
- **Real-time latency** < 100ms
- **Concurrent users** tested up to 500
- **Database** SQLite (easily upgradeable to PostgreSQL)

## 🧪 Testing

### Run Tests
```bash
# Run all tests
npm test

# Run specific test suite
npm test -- --testNamePattern="API Tests"

# Run tests in watch mode
npm test -- --watch

# Generate coverage report
npm test -- --coverage
```

### Test Coverage
- ✅ Unit Tests - Models, utilities, and core functions
- ✅ Integration Tests - API endpoints and database operations
- ✅ WebSocket Tests - Real-time communication
- ✅ End-to-End Tests - Complete user workflows

## 🛠️ Development

### Project Structure
```
pollpal/
├── src/
│   ├── app.js                 # Main Express application
│   ├── models/                # Database models
│   ├── routes/                # API route handlers
│   ├── utils/                 # Utility functions
│   └── middleware/            # Custom middleware
├── public/
│   ├── css/                   # Stylesheets
│   ├── js/                    # Client-side JavaScript
│   ├── images/                # Static images
│   ├── index.html             # Landing page
│   ├── presenter.html         # Presenter dashboard
│   ├── participant.html       # Participant interface
│   └── create.html            # Session creation
├── config/
│   └── database.js            # Database configuration
├── tests/                     # Test suites
└── docs/                      # Documentation
```

### Environment Variables
```env
NODE_ENV=development
PORT=3000
ALLOWED_ORIGINS=http://localhost:3000
DATABASE_PATH=./pollpal.db
SESSION_SECRET=your-secret-key
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100
WS_PING_TIMEOUT=60000
WS_PING_INTERVAL=25000
```

### Contributing

1. **Fork the repository**
2. **Create a feature branch**
   ```bash
   git checkout -b feature/amazing-feature
   ```
3. **Make your changes**
4. **Add tests** for new functionality
5. **Run the test suite**
   ```bash
   npm test
   ```
6. **Commit your changes**
   ```bash
   git commit -m 'Add amazing feature'
   ```
7. **Push to the branch**
   ```bash
   git push origin feature/amazing-feature
   ```
8. **Open a Pull Request**

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🤝 Support

- **Issues** - Report bugs or request features on [GitHub Issues](https://github.com/your-org/pollpal/issues)
- **Documentation** - Check the [Wiki](https://github.com/your-org/pollpal/wiki) for detailed guides
- **Community** - Join discussions on [GitHub Discussions](https://github.com/your-org/pollpal/discussions)

## 🎉 Acknowledgments

- [Express.js](https://expressjs.com/) - Fast, unopinionated web framework
- [Socket.IO](https://socket.io/) - Real-time bidirectional communication
- [Chart.js](https://chartjs.org/) - Simple yet flexible JavaScript charting
- [QRCode.js](https://github.com/soldair/node-qrcode) - QR code generation library
- [SQLite](https://sqlite.org/) - Lightweight, embedded database

---

**Built with ❤️ for interactive engagement and meaningful connections.**

*PollPal - Making every voice heard, every response count.*