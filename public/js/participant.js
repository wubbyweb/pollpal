// Participant Interface JavaScript

let session = null;
let participant = null;
let participantSocket = null;
let currentQuestion = null;
let timeInterval = null;

// Initialize participant interface
document.addEventListener('DOMContentLoaded', async () => {
    const pathParts = window.location.pathname.split('/');
    const joinCode = pathParts[pathParts.length - 1];
    
    if (!joinCode || joinCode.length !== 6) {
        showError('Invalid session code');
        return;
    }

    await loadSessionPreview(joinCode);
});

async function loadSessionPreview(joinCode) {
    try {
        const sessionData = await api.sessions.getByJoinCode(joinCode);
        
        if (!sessionData) {
            showError('Session not found or inactive');
            return;
        }
        
        session = sessionData;
        
        // Update preview
        document.getElementById('previewSessionName').textContent = session.name;
        document.getElementById('previewSessionDescription').textContent = session.description || 'No description provided';
        document.getElementById('sessionPreview').style.display = 'block';
        
        // Set up join form
        setupJoinForm(joinCode);
        
    } catch (error) {
        console.error('Error loading session preview:', error);
        showError('Unable to load session details');
    }
}

function setupJoinForm(joinCode) {
    document.getElementById('participantJoinForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const joinBtn = document.getElementById('joinBtn');
        const originalText = joinBtn.innerHTML;
        
        try {
            joinBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Joining...';
            joinBtn.disabled = true;
            
            const participantName = document.getElementById('participantName').value.trim() || null;
            
            // Create participant
            participant = await api.participants.join({
                session_id: session.id,
                name: participantName
            });
            
            // Store participant info
            utils.storage.set('participant', participant);
            
            // Initialize WebSocket connection
            await initializeWebSocket(joinCode);
            
            // Show waiting screen
            showWaitingScreen();
            
        } catch (error) {
            console.error('Error joining session:', error);
            showNotification('Failed to join session: ' + error.message, 'error');
            joinBtn.innerHTML = originalText;
            joinBtn.disabled = false;
        }
    });
}

async function initializeWebSocket(joinCode) {
    participantSocket = socketManager.connect();
    
    // Join as participant
    participantSocket.emit('join-participant', {
        joinCode: joinCode,
        participantId: participant.id
    });
    
    // Handle successful join
    participantSocket.on('joined-session', (data) => {
        session = { ...session, ...data.session };
        
        if (data.active_question) {
            showQuestion(data.active_question);
        } else {
            showWaitingScreen();
        }
    });
    
    // Handle question activation
    participantSocket.on('question-activated', (question) => {
        showQuestion(question);
    });
    
    // Handle question deactivation
    participantSocket.on('question-deactivated', () => {
        showWaitingScreen();
    });
    
    // Handle results updates
    participantSocket.on('results-updated', (data) => {
        if (currentQuestion && currentQuestion.id === data.question_id) {
            showResults(data);
        }
    });
    
    // Handle connection events
    participantSocket.on('connect', () => {
        updateConnectionStatus('connected');
    });
    
    participantSocket.on('disconnect', (reason) => {
        updateConnectionStatus('disconnected');
        if (reason === 'io server disconnect') {
            showError('Session ended by presenter');
        }
    });
    
    participantSocket.on('connect_error', () => {
        updateConnectionStatus('connecting');
    });
    
    participantSocket.on('error', (error) => {
        showError(error.message || 'Connection error');
    });
}

function showScreen(screenId) {
    // Hide all screens
    document.querySelectorAll('.screen').forEach(screen => {
        screen.style.display = 'none';
    });
    
    // Show target screen
    const targetScreen = document.getElementById(screenId);
    if (targetScreen) {
        targetScreen.style.display = 'flex';
        targetScreen.classList.add('fade-in');
    }
}

function showWaitingScreen() {
    currentQuestion = null;
    clearTimeout(timeInterval);
    
    // Update waiting screen info
    document.getElementById('connectedSessionName').textContent = session.name;
    document.getElementById('participantNameDisplay').textContent = participant.name || 'Anonymous';
    
    showScreen('waitingScreen');
    
    // Add pulse animation to waiting message
    const waitingMessage = document.getElementById('waitingMessage');
    waitingMessage.classList.add('pulse');
}

function showQuestion(question) {
    currentQuestion = question;
    
    // Update question header
    document.getElementById('questionTitle').textContent = question.title;
    document.getElementById('questionType').textContent = question.type.replace('-', ' ');
    
    // Hide all answer inputs
    hideAllAnswerInputs();
    
    // Show appropriate input based on question type
    switch (question.type) {
        case 'multiple-choice':
        case 'quiz':
            showMultipleChoiceInput(question);
            break;
        case 'word-cloud':
        case 'open-ended':
            showTextInput(question);
            break;
        case 'scale':
            showScaleInput(question);
            break;
        case 'ranking':
            showRankingInput(question);
            break;
        default:
            showTextInput(question);
    }
    
    // Handle time limits
    if (question.settings && question.settings.timeLimit) {
        startTimer(parseInt(question.settings.timeLimit));
    } else {
        hideTimer();
    }
    
    // Reset submit button
    const submitBtn = document.getElementById('submitBtn');
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Submit Answer';
    
    showScreen('questionScreen');
}

function hideAllAnswerInputs() {
    document.getElementById('multipleChoiceOptions').style.display = 'none';
    document.getElementById('textInput').style.display = 'none';
    document.getElementById('scaleInput').style.display = 'none';
    document.getElementById('rankingInput').style.display = 'none';
}

function showMultipleChoiceInput(question) {
    const container = document.getElementById('multipleChoiceOptions');
    const allowMultiple = question.settings && question.settings.allowMultiple;
    
    container.innerHTML = question.options.map(option => `
        <button class="option-button ${allowMultiple ? 'multiple' : 'single'}" 
                data-option-id="${option.id}" 
                onclick="selectOption('${option.id}', ${allowMultiple})">
            ${allowMultiple ? `<input type="checkbox" class="option-checkbox" disabled>` : ''}
            <span>${option.text}</span>
        </button>
    `).join('');
    
    container.style.display = 'flex';
}

function showTextInput(question) {
    const container = document.getElementById('textInput');
    const textarea = document.getElementById('textAnswer');
    const charCount = document.getElementById('charCount');
    
    // Set placeholder based on question type
    if (question.type === 'word-cloud') {
        textarea.placeholder = 'Enter words or short phrases (separated by spaces)...';
        const maxWords = question.settings && question.settings.maxWords ? parseInt(question.settings.maxWords) : 3;
        textarea.setAttribute('data-max-words', maxWords);
    } else {
        textarea.placeholder = 'Type your answer here...';
    }
    
    // Character counter
    textarea.addEventListener('input', () => {
        const length = textarea.value.length;
        charCount.textContent = length;
        
        if (question.type === 'word-cloud') {
            const wordCount = textarea.value.trim().split(/\s+/).filter(w => w.length > 0).length;
            const maxWords = parseInt(textarea.getAttribute('data-max-words')) || 3;
            
            if (wordCount > maxWords) {
                charCount.style.color = 'var(--danger-color)';
                charCount.textContent = `${wordCount}/${maxWords} words (too many)`;
            } else {
                charCount.style.color = 'var(--gray-500)';
                charCount.textContent = `${wordCount}/${maxWords} words`;
            }
        }
    });
    
    // Clear previous value
    textarea.value = '';
    charCount.textContent = '0';
    
    container.style.display = 'block';
}

function showScaleInput(question) {
    const container = document.getElementById('scaleInput');
    const slider = document.getElementById('scaleSlider');
    const valueDisplay = document.getElementById('scaleValue');
    
    const minValue = question.settings && question.settings.scaleMin ? parseInt(question.settings.scaleMin) : 1;
    const maxValue = question.settings && question.settings.scaleMax ? parseInt(question.settings.scaleMax) : 10;
    const defaultValue = Math.floor((minValue + maxValue) / 2);
    
    // Update scale labels and slider
    document.getElementById('scaleMinLabel').textContent = minValue;
    document.getElementById('scaleMaxLabel').textContent = maxValue;
    slider.min = minValue;
    slider.max = maxValue;
    slider.value = defaultValue;
    valueDisplay.textContent = defaultValue;
    
    // Handle slider changes
    slider.oninput = function() {
        valueDisplay.textContent = this.value;
    };
    
    container.style.display = 'block';
}

function showRankingInput(question) {
    const container = document.getElementById('rankingInput');
    const listContainer = document.getElementById('rankingList');
    
    // Create draggable ranking items
    listContainer.innerHTML = question.options.map((option, index) => `
        <div class="ranking-item" data-option-id="${option.id}" draggable="true">
            <div class="ranking-handle">
                <i class="fas fa-grip-vertical"></i>
            </div>
            <div class="ranking-number">${index + 1}</div>
            <div class="ranking-text">${option.text}</div>
        </div>
    `).join('');
    
    // Set up drag and drop
    setupRankingDragAndDrop();
    
    container.style.display = 'block';
}

function setupRankingDragAndDrop() {
    const list = document.getElementById('rankingList');
    let draggedElement = null;
    
    list.addEventListener('dragstart', (e) => {
        draggedElement = e.target.closest('.ranking-item');
        e.dataTransfer.effectAllowed = 'move';
        e.target.style.opacity = '0.5';
    });
    
    list.addEventListener('dragend', (e) => {
        e.target.style.opacity = '';
        draggedElement = null;
    });
    
    list.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    });
    
    list.addEventListener('drop', (e) => {
        e.preventDefault();
        
        const target = e.target.closest('.ranking-item');
        if (target && target !== draggedElement) {
            const rect = target.getBoundingClientRect();
            const midpoint = rect.top + rect.height / 2;
            
            if (e.clientY < midpoint) {
                list.insertBefore(draggedElement, target);
            } else {
                list.insertBefore(draggedElement, target.nextSibling);
            }
            
            updateRankingNumbers();
        }
    });
}

function updateRankingNumbers() {
    const items = document.querySelectorAll('.ranking-item');
    items.forEach((item, index) => {
        const numberElement = item.querySelector('.ranking-number');
        numberElement.textContent = index + 1;
    });
}

function selectOption(optionId, allowMultiple) {
    const button = document.querySelector(`[data-option-id="${optionId}"]`);
    
    if (allowMultiple) {
        // Toggle selection for multiple choice
        button.classList.toggle('selected');
        const checkbox = button.querySelector('.option-checkbox');
        if (checkbox) {
            checkbox.checked = button.classList.contains('selected');
        }
    } else {
        // Single selection - clear others first
        document.querySelectorAll('.option-button').forEach(btn => {
            btn.classList.remove('selected');
        });
        button.classList.add('selected');
    }
}

function startTimer(seconds) {
    let timeLeft = seconds;
    document.getElementById('timeLeft').textContent = timeLeft;
    document.getElementById('timeRemaining').style.display = 'inline-flex';
    
    timeInterval = setInterval(() => {
        timeLeft--;
        document.getElementById('timeLeft').textContent = timeLeft;
        
        if (timeLeft <= 10) {
            document.getElementById('timeRemaining').style.color = 'var(--danger-color)';
        }
        
        if (timeLeft <= 0) {
            clearInterval(timeInterval);
            submitAnswer(); // Auto-submit when time runs out
        }
    }, 1000);
}

function hideTimer() {
    clearInterval(timeInterval);
    document.getElementById('timeRemaining').style.display = 'none';
}

async function submitAnswer() {
    if (!currentQuestion || !participant) return;
    
    const submitBtn = document.getElementById('submitBtn');
    const originalText = submitBtn.innerHTML;
    
    try {
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';
        submitBtn.disabled = true;
        
        let answer = null;
        
        // Collect answer based on question type
        switch (currentQuestion.type) {
            case 'multiple-choice':
            case 'quiz':
                answer = getMultipleChoiceAnswer();
                break;
            case 'word-cloud':
            case 'open-ended':
                answer = getTextAnswer();
                break;
            case 'scale':
                answer = getScaleAnswer();
                break;
            case 'ranking':
                answer = getRankingAnswer();
                break;
        }
        
        if (answer === null || answer === '') {
            showNotification('Please provide an answer before submitting', 'warning');
            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;
            return;
        }
        
        // Submit answer via API
        await api.questions.respond(currentQuestion.id, participant.id, answer);
        
        showNotification('Answer submitted successfully!', 'success');
        
        // Hide timer
        hideTimer();
        
        // Show submitted state
        submitBtn.innerHTML = '<i class="fas fa-check"></i> Answer Submitted';
        submitBtn.className = 'btn btn-success btn-large';
        
        // If settings show results, switch to results view after a delay
        if (currentQuestion.settings && currentQuestion.settings.showResults) {
            setTimeout(() => {
                loadAndShowResults();
            }, 2000);
        }
        
    } catch (error) {
        console.error('Error submitting answer:', error);
        showNotification('Failed to submit answer: ' + error.message, 'error');
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
    }
}

function getMultipleChoiceAnswer() {
    const selectedButtons = document.querySelectorAll('.option-button.selected');
    
    if (selectedButtons.length === 0) {
        return null;
    }
    
    const allowMultiple = currentQuestion.settings && currentQuestion.settings.allowMultiple;
    
    if (allowMultiple) {
        return Array.from(selectedButtons).map(btn => btn.getAttribute('data-option-id'));
    } else {
        return selectedButtons[0].getAttribute('data-option-id');
    }
}

function getTextAnswer() {
    const answer = document.getElementById('textAnswer').value.trim();
    
    if (!answer) {
        return null;
    }
    
    // Validate word cloud constraints
    if (currentQuestion.type === 'word-cloud') {
        const maxWords = currentQuestion.settings && currentQuestion.settings.maxWords ? 
            parseInt(currentQuestion.settings.maxWords) : 3;
        const wordCount = answer.split(/\s+/).filter(w => w.length > 0).length;
        
        if (wordCount > maxWords) {
            showNotification(`Please limit your response to ${maxWords} words`, 'warning');
            return null;
        }
    }
    
    return answer;
}

function getScaleAnswer() {
    return parseInt(document.getElementById('scaleSlider').value);
}

function getRankingAnswer() {
    const items = document.querySelectorAll('.ranking-item');
    const ranking = {};
    
    items.forEach((item, index) => {
        const optionId = item.getAttribute('data-option-id');
        ranking[optionId] = index + 1;
    });
    
    return ranking;
}

async function loadAndShowResults() {
    try {
        const results = await api.questions.getResults(currentQuestion.id);
        showResults({
            question_id: currentQuestion.id,
            results: results.summary,
            total_responses: results.totalResponses
        });
    } catch (error) {
        console.error('Error loading results:', error);
    }
}

function showResults(data) {
    // Update results header
    document.getElementById('resultsQuestionTitle').textContent = currentQuestion.title;
    document.getElementById('totalResponses').textContent = `${data.total_responses} response${data.total_responses !== 1 ? 's' : ''}`;
    
    // Display results based on question type
    displayResults(currentQuestion.type, data.results);
    
    showScreen('resultsScreen');
}

function displayResults(questionType, results) {
    const container = document.getElementById('resultsDisplay');
    
    switch (questionType) {
        case 'multiple-choice':
        case 'quiz':
            displayMultipleChoiceResults(container, results);
            break;
        case 'word-cloud':
            displayWordCloudResults(container, results);
            break;
        case 'scale':
            displayScaleResults(container, results);
            break;
        case 'ranking':
            displayRankingResults(container, results);
            break;
        default:
            displayGenericResults(container, results);
    }
}

function displayMultipleChoiceResults(container, results) {
    const total = Object.values(results).reduce((sum, item) => sum + item.count, 0);
    
    container.innerHTML = Object.entries(results).map(([key, value]) => `
        <div class="result-item">
            <div class="result-label">${value.text}</div>
            <div class="result-bar">
                <div class="result-bar-fill" style="width: ${value.percentage}%"></div>
                <div class="result-stats">
                    <span class="result-count">${value.count}</span>
                    <span class="result-percentage">${value.percentage}%</span>
                </div>
            </div>
        </div>
    `).join('');
}

function displayWordCloudResults(container, results) {
    container.innerHTML = `
        <div class="word-cloud-results">
            ${results.slice(0, 20).map(item => `
                <span class="word-item" style="font-size: ${Math.max(1, Math.min(2.5, item.count / 2))}rem">
                    ${item.word}
                </span>
            `).join(' ')}
        </div>
    `;
}

function displayScaleResults(container, results) {
    container.innerHTML = `
        <div class="scale-results">
            <div class="average-score">
                <div class="score-value">${results.average}</div>
                <div class="score-label">Average Score</div>
            </div>
            <div class="distribution">
                ${Object.entries(results.distribution).map(([value, count]) => `
                    <div class="distribution-bar">
                        <span class="distribution-label">${value}</span>
                        <div class="distribution-fill" style="height: ${count * 20}px"></div>
                        <span class="distribution-count">${count}</span>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function displayRankingResults(container, results) {
    const sortedResults = Object.entries(results).sort((a, b) => parseFloat(a[1].average) - parseFloat(b[1].average));
    
    container.innerHTML = sortedResults.map(([key, value], index) => `
        <div class="ranking-result">
            <div class="ranking-position">#${index + 1}</div>
            <div class="ranking-content">
                <div class="ranking-text">${value.text}</div>
                <div class="ranking-score">Avg: ${value.average}</div>
            </div>
        </div>
    `).join('');
}

function displayGenericResults(container, results) {
    container.innerHTML = `<pre class="generic-results">${JSON.stringify(results, null, 2)}</pre>`;
}

function updateConnectionStatus(status) {
    const statusElement = document.getElementById('connectionStatus');
    
    switch (status) {
        case 'connected':
            statusElement.innerHTML = '<i class="fas fa-wifi"></i> Connected';
            statusElement.className = 'connection-status';
            break;
        case 'connecting':
            statusElement.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting...';
            statusElement.className = 'connection-status connecting';
            break;
        case 'disconnected':
            statusElement.innerHTML = '<i class="fas fa-wifi-slash"></i> Disconnected';
            statusElement.className = 'connection-status disconnected';
            break;
    }
}

function showError(message) {
    document.getElementById('errorMessage').textContent = message;
    showScreen('errorScreen');
}

function retryConnection() {
    window.location.reload();
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (participantSocket) {
        participantSocket.disconnect();
    }
    clearInterval(timeInterval);
});