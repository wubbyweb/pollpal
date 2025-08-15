# PollPal Interactive Questions & Live Audience Participation  
**Technical Specifications and Use Cases**  

## 1. Interactive Questions – Technical Specifications  

### Question Types Supported  
- **Multiple-choice polls** (single or multiple answers)  
- **Quizzes**: right/wrong answers, scoring, timed options  
- **Word clouds**: visualize collective audience input  
- **Ranking & scales**: measure agreement, preferences, priorities  
- **Open-ended questions**: collect free-text responses  
- **Live Q&A**: moderation and upvoting system  
- **Quick Forms**: collect data like names and emails (Pro plans)  

### Real‑Time Interaction & Data Handling  
- Live updates and **animated visualizations** of audience responses  
- Configurable anonymity for responses  
- Minimal latency with support for multiple simultaneous devices  
- **Data export**: PDF and Excel for post‑session analysis  

### Device & Browser Compatibility  
- **Presenter browsers**: Chrome 85+, Firefox 78+, Safari 14+, Edge 85+  
- **Voter devices**: Android 11+, iOS 14+, ChromeOS 85+, laptops/desktops  
- 100% browser-based; accessible via **URL or QR code**  
- No installation required  

### Performance & Scalability  
- Small to enterprise-audience support  
- **Recommended bandwidth**:  
  - 10 users → 0.5 Mbit/s  
  - 50 users → 2.5 Mbit/s  
  - 100 users → 5 Mbit/s  
- Uses **WebSockets over HTTPS** on port 443 for real-time comms  

***

## 2. Live Audience Participation – Technical Specifications  

### Access & Entry  
- Join via **unique link** or **QR code**  
- No account or app installation required for participants  
- Browser-based connection on any internet-capable device  

### Participation Features  
- **Real-time answer submissions** for interactive questions  
- Live aggregated visualization of results  
- **Anonymous participation** option for privacy  
- Moderated **live Q&A** with audience voting on questions  

### Collaboration & Session Control  
- Presenters control pace, question activation, slide navigation  
- Multiple presenters/collaborators can manage sessions  
- Session results can be **saved, exported, and shared** post-event  

***

## 3. Use Cases  

### Education & Training  
- Conduct live polls/quizzes to assess understanding  
- Use **word clouds** or rankings to boost discussions  
- Anonymous Q&A for shy participants  
- Export responses for grading or feedback  

### Corporate Meetings & Workshops  
- Real-time idea collection in brainstorming sessions  
- Quizzes for employee knowledge testing  
- Anonymous polls for sensitive feedback  
- Moderated Q&A for large town halls  

### Conferences & Events  
- Engage attendees with polls and quizzes between sessions  
- Gather instant feedback for organizers  
- Workshop interactivity through rankings & word clouds  
- Include both in-person and remote participants easily  

### Facilitation & Coaching  
- Drive discussion using real-time feedback  
- Quick forms for collecting participant information  
- Keep group sessions interactive and efficient  
- Controlled Q&A for focused topic management  

### Environment Setup
- Platform: Replit cloud IDE and hosting platform

#### SQLite Database Configuration
- Database file path: Store the SQLite .db file within the Replit workspace file system so it persists between runs as long as the Replit instance is not deleted