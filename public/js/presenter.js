// Presenter Dashboard JavaScript

let session = null;
let activeQuestion = null;
let currentChart = null;
let presenterSocket = null;
let questions = [];

// Initialize presenter dashboard
document.addEventListener('DOMContentLoaded', async () => {
    const pathParts = window.location.pathname.split('/');
    const presenterToken = pathParts[pathParts.length - 1];
    
    if (!presenterToken) {
        showNotification('Invalid presenter URL', 'error');
        window.location.href = '/';
        return;
    }

    await initializePresenter(presenterToken);
    
    // Setup event listeners
    setupEventListeners();
});

function setupEventListeners() {
    // Button event listeners
    document.getElementById('addQuestionBtn').addEventListener('click', showCreateQuestionModal);
    document.getElementById('createFirstQuestionBtn').addEventListener('click', showCreateQuestionModal);
    document.getElementById('shareSessionBtn').addEventListener('click', shareSession);
    document.getElementById('exportDataBtn').addEventListener('click', exportData);
    document.getElementById('endSessionBtn').addEventListener('click', endSession);
    document.getElementById('fullscreenBtn').addEventListener('click', toggleFullscreen);
    document.getElementById('deactivateQuestionBtn').addEventListener('click', deactivateQuestion);
    
    // Modal event listeners
    document.getElementById('closeCreateModalBtn').addEventListener('click', hideCreateQuestionModal);
    document.getElementById('closeShareModalBtn').addEventListener('click', hideShareModal);
    document.getElementById('addOptionBtn').addEventListener('click', addOption);
    document.getElementById('cancelCreateQuestionBtn').addEventListener('click', hideCreateQuestionModal);
    document.getElementById('createQuestionBtn').addEventListener('click', createQuestion);
    document.getElementById('copyJoinCodeShareBtn').addEventListener('click', copyJoinCode);
    document.getElementById('copyJoinUrlShareBtn').addEventListener('click', copyJoinUrl);
    
    // Question type change listener
    document.getElementById('questionType').addEventListener('change', updateQuestionTypeOptions);
}

async function initializePresenter(presenterToken) {
    try {
        // Load session data
        session = await api.sessions.getByToken(presenterToken);
        
        if (!session) {
            showNotification('Session not found', 'error');
            window.location.href = '/';
            return;
        }

        // Update UI with session data
        updateSessionInfo();
        
        // Initialize WebSocket connection
        initializeWebSocket(presenterToken);
        
        // Load questions
        await loadQuestions();
        
        showNotification('Connected to session successfully', 'success');
        
    } catch (error) {
        console.error('Error initializing presenter:', error);
        showNotification('Failed to load session: ' + error.message, 'error');
    }
}

function updateSessionInfo() {
    document.getElementById('sessionName').textContent = session.name;
    document.getElementById('joinCode').textContent = session.join_code;
    document.getElementById('participantCount').textContent = session.participant_count || 0;
}

function initializeWebSocket(presenterToken) {
    presenterSocket = socketManager.connect();
    
    // Join as presenter
    presenterSocket.emit('join-presenter', { presenterToken });
    
    // Handle session state updates
    presenterSocket.on('session-state', (data) => {
        session = { ...session, ...data.session };
        questions = data.questions || [];
        updateSessionInfo();
        renderQuestions();
        
        if (data.questions) {
            const active = data.questions.find(q => q.is_active);
            if (active) {
                setActiveQuestion(active);
            }
        }
    });
    
    // Handle new participants
    presenterSocket.on('participant-joined', (data) => {
        document.getElementById('participantCount').textContent = data.count;
        showNotification(`New participant joined! Total: ${data.count}`, 'success', 3000);
    });
    
    // Handle participant leaving
    presenterSocket.on('participant-left', (data) => {
        document.getElementById('participantCount').textContent = data.count;
    });
    
    // Handle question events
    presenterSocket.on('question-created', (question) => {
        questions.push(question);
        renderQuestions();
        showNotification('New question created', 'success', 3000);
    });
    
    presenterSocket.on('question-updated', (question) => {
        const index = questions.findIndex(q => q.id === question.id);
        if (index !== -1) {
            questions[index] = question;
            renderQuestions();
        }
    });
    
    presenterSocket.on('question-deleted', (data) => {
        questions = questions.filter(q => q.id !== data.id);
        renderQuestions();
        
        if (activeQuestion && activeQuestion.id === data.id) {
            deactivateQuestion();
        }
    });
    
    // Handle real-time results
    presenterSocket.on('results-updated', (data) => {
        if (activeQuestion && activeQuestion.id === data.question_id) {
            document.getElementById('responseCount').textContent = data.total_responses;
            updateResultsDisplay(data.results);
        }
    });
    
    // Handle response activity
    presenterSocket.on('response-activity', (data) => {
        if (activeQuestion && activeQuestion.id === data.question_id) {
            // Show brief activity indicator
            showResponseActivity();
        }
    });
    
    // Connection status
    presenterSocket.on('connect', () => {
        document.getElementById('connectionStatus').innerHTML = '<i class="fas fa-wifi"></i> Connected';
        document.getElementById('connectionStatus').className = 'status-indicator online';
    });
    
    presenterSocket.on('disconnect', () => {
        document.getElementById('connectionStatus').innerHTML = '<i class="fas fa-wifi-slash"></i> Disconnected';
        document.getElementById('connectionStatus').className = 'status-indicator offline';
    });
}

async function loadQuestions() {
    try {
        questions = await api.questions.getBySession(session.id);
        renderQuestions();
        
        // Check for active question
        const active = questions.find(q => q.is_active);
        if (active) {
            setActiveQuestion(active);
        }
    } catch (error) {
        console.error('Error loading questions:', error);
        showNotification('Failed to load questions', 'error');
    }
}

function renderQuestions() {
    const container = document.getElementById('questionsList');
    
    if (questions.length === 0) {
        container.innerHTML = '<p class="text-muted">No questions yet. Create your first question to get started.</p>';
        return;
    }
    
    container.innerHTML = questions.map(question => `
        <div class="question-item ${question.is_active ? 'active' : ''}" data-question-id="${question.id}">
            <div class="question-info">
                <div class="question-title">${question.title}</div>
                <div class="question-meta">${question.type.replace('-', ' ')}</div>
            </div>
            <div class="question-controls">
                ${!question.is_active ? 
                    `<button class="btn btn-icon btn-primary activate-btn" data-question-id="${question.id}" title="Activate">
                        <i class="fas fa-play"></i>
                    </button>` : 
                    `<button class="btn btn-icon btn-danger deactivate-btn" data-question-id="${question.id}" title="Stop">
                        <i class="fas fa-stop"></i>
                    </button>`
                }
                <button class="btn btn-icon btn-outline delete-btn" data-question-id="${question.id}" title="Delete">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>
    `).join('');
    
    // Add event listeners to dynamically created buttons
    container.querySelectorAll('.question-item').forEach(item => {
        item.addEventListener('click', (e) => {
            if (!e.target.closest('.question-controls')) {
                selectQuestion(item.dataset.questionId);
            }
        });
    });
    
    container.querySelectorAll('.activate-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            activateQuestion(btn.dataset.questionId);
        });
    });
    
    container.querySelectorAll('.deactivate-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            deactivateQuestionById(btn.dataset.questionId);
        });
    });
    
    container.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            deleteQuestion(btn.dataset.questionId);
        });
    });
}

function selectQuestion(questionId) {
    const question = questions.find(q => q.id === questionId);
    if (question) {
        setActiveQuestion(question);
    }
}

async function activateQuestion(questionId) {
    try {
        const question = await api.questions.activate(questionId);
        
        // Update local state
        questions = questions.map(q => ({
            ...q,
            is_active: q.id === questionId
        }));
        
        setActiveQuestion(question);
        renderQuestions();
        
        showNotification('Question activated', 'success', 3000);
        
    } catch (error) {
        console.error('Error activating question:', error);
        showNotification('Failed to activate question', 'error');
    }
}

async function deactivateQuestionById(questionId) {
    try {
        await api.questions.deactivate(questionId);
        
        // Update local state
        questions = questions.map(q => ({
            ...q,
            is_active: false
        }));
        
        if (activeQuestion && activeQuestion.id === questionId) {
            hideActiveQuestion();
        }
        
        renderQuestions();
        showNotification('Question stopped', 'info', 3000);
        
    } catch (error) {
        console.error('Error deactivating question:', error);
        showNotification('Failed to stop question', 'error');
    }
}

async function setActiveQuestion(question) {
    activeQuestion = question;
    
    // Update UI
    document.getElementById('activeQuestionTitle').textContent = question.title;
    document.getElementById('activeQuestionType').textContent = question.type.replace('-', ' ');
    
    // Show active question display
    document.getElementById('noActiveQuestion').style.display = 'none';
    document.getElementById('activeQuestionDisplay').style.display = 'flex';
    
    // Load and display results
    await loadQuestionResults(question.id);
}

function hideActiveQuestion() {
    activeQuestion = null;
    
    // Destroy existing chart
    if (currentChart) {
        currentChart.destroy();
        currentChart = null;
    }
    
    // Show empty state
    document.getElementById('activeQuestionDisplay').style.display = 'none';
    document.getElementById('noActiveQuestion').style.display = 'flex';
}

async function loadQuestionResults(questionId) {
    try {
        const results = await api.questions.getResults(questionId);
        
        document.getElementById('responseCount').textContent = results.totalResponses;
        
        // Update chart and summary
        updateResultsDisplay(results.summary);
        updateResultsSummary(results);
        
    } catch (error) {
        console.error('Error loading question results:', error);
        showNotification('Failed to load results', 'error');
    }
}

function updateResultsDisplay(summary) {
    if (!activeQuestion || !summary) return;
    
    const canvas = document.getElementById('resultsChart');
    const ctx = canvas.getContext('2d');
    
    // Destroy existing chart
    if (currentChart) {
        currentChart.destroy();
    }
    
    // Create appropriate chart based on question type
    switch (activeQuestion.type) {
        case 'multiple-choice':
        case 'quiz':
            currentChart = createMultipleChoiceChart(ctx, summary);
            break;
        case 'word-cloud':
            createWordCloudDisplay(summary);
            break;
        case 'ranking':
            currentChart = createRankingChart(ctx, summary);
            break;
        case 'scale':
            currentChart = createScaleChart(ctx, summary);
            break;
        default:
            createGenericDisplay(summary);
    }
}

function createMultipleChoiceChart(ctx, data) {
    const labels = [];
    const values = [];
    const colors = [];
    
    Object.entries(data).forEach(([key, value], index) => {
        labels.push(value.text);
        values.push(value.count);
        colors.push(chartUtils.colors[index % chartUtils.colors.length]);
    });
    
    return new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: values,
                backgroundColor: colors,
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: {
                animateRotate: true,
                duration: 1000
            },
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        }
    });
}

function createWordCloudDisplay(data) {
    const canvas = document.getElementById('resultsChart');
    const container = canvas.parentElement;
    
    // Create word cloud HTML (simplified version)
    const wordCloudHTML = data.slice(0, 20).map(item => {
        const size = Math.max(1, Math.min(3, item.count / 2));
        return `<span class="word-item" style="font-size: ${size}rem; opacity: ${0.5 + (item.count / 10)}">${item.word}</span>`;
    }).join(' ');
    
    container.innerHTML = `<div class="word-cloud">${wordCloudHTML}</div>`;
}

function createRankingChart(ctx, data) {
    const labels = [];
    const values = [];
    
    Object.entries(data).forEach(([key, value]) => {
        labels.push(value.text);
        values.push(parseFloat(value.average));
    });
    
    return new Chart(ctx, {
        type: 'horizontalBar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Average Ranking',
                data: values,
                backgroundColor: chartUtils.colors[0],
                borderColor: chartUtils.colors[0],
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    beginAtZero: true
                }
            }
        }
    });
}

function createScaleChart(ctx, data) {
    const labels = Object.keys(data.distribution);
    const values = Object.values(data.distribution);
    
    return new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Responses',
                data: values,
                backgroundColor: chartUtils.colors[0],
                borderColor: chartUtils.colors[0],
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}

function createGenericDisplay(data) {
    const canvas = document.getElementById('resultsChart');
    const container = canvas.parentElement;
    
    container.innerHTML = `<div class="generic-results"><pre>${JSON.stringify(data, null, 2)}</pre></div>`;
}

function updateResultsSummary(results) {
    const container = document.getElementById('resultsSummary');
    
    let summaryHTML = `
        <h4><i class="fas fa-chart-bar"></i> Response Summary</h4>
        <div class="stat-item">
            <label>Total Responses:</label>
            <span class="stat-value">${results.totalResponses}</span>
        </div>
    `;
    
    if (activeQuestion.type === 'multiple-choice') {
        summaryHTML += '<h5>Option Breakdown:</h5>';
        Object.entries(results.summary).forEach(([key, value]) => {
            summaryHTML += `
                <div class="option-result">
                    <div class="option-text">${value.text}</div>
                    <div class="option-stats">
                        <span class="count">${value.count}</span>
                        <span class="percentage">(${value.percentage}%)</span>
                    </div>
                    <div class="progress">
                        <div class="progress-bar" style="width: ${value.percentage}%"></div>
                    </div>
                </div>
            `;
        });
    }
    
    container.innerHTML = summaryHTML;
}

// Create Question Modal Functions
let optionCount = 0;

function showCreateQuestionModal() {
    document.getElementById('createQuestionModal').style.display = 'flex';
    resetCreateQuestionForm();
}

function hideCreateQuestionModal() {
    document.getElementById('createQuestionModal').style.display = 'none';
    resetCreateQuestionForm();
}

function resetCreateQuestionForm() {
    document.getElementById('createQuestionForm').reset();
    document.getElementById('optionsSection').style.display = 'none';
    document.getElementById('optionsList').innerHTML = '';
    document.querySelector('.settings-grid').innerHTML = '';
    optionCount = 0;
}

function updateQuestionTypeOptions() {
    const type = document.getElementById('questionType').value;
    const optionsSection = document.getElementById('optionsSection');
    const settingsGrid = document.querySelector('.settings-grid');
    
    // Reset
    optionsSection.style.display = 'none';
    document.getElementById('optionsList').innerHTML = '';
    settingsGrid.innerHTML = '';
    optionCount = 0;
    
    if (!type) return;
    
    // Show options for types that need them
    if (['multiple-choice', 'quiz', 'ranking'].includes(type)) {
        optionsSection.style.display = 'block';
        addOption();
        addOption();
    }
    
    // Add type-specific settings
    addQuestionSettings(type, settingsGrid);
}

function addQuestionSettings(type, container) {
    const commonSettings = `
        <div class="setting-item">
            <label>
                <input type="checkbox" id="allowMultiple" ${type === 'multiple-choice' ? 'checked' : ''}>
                Allow multiple responses per participant
            </label>
        </div>
        <div class="setting-item">
            <label>
                <input type="checkbox" id="showResults" checked>
                Show results to participants
            </label>
        </div>
    `;
    
    let typeSpecific = '';
    
    switch (type) {
        case 'quiz':
            typeSpecific = `
                <div class="setting-item">
                    <label for="timeLimit">Time Limit (seconds):</label>
                    <input type="number" id="timeLimit" class="form-control" min="0" value="30">
                </div>
                <div class="setting-item">
                    <label>
                        <input type="checkbox" id="showCorrect">
                        Show correct answers immediately
                    </label>
                </div>
            `;
            break;
        case 'scale':
            typeSpecific = `
                <div class="setting-item">
                    <label for="scaleMin">Minimum Value:</label>
                    <input type="number" id="scaleMin" class="form-control" value="1">
                </div>
                <div class="setting-item">
                    <label for="scaleMax">Maximum Value:</label>
                    <input type="number" id="scaleMax" class="form-control" value="10">
                </div>
            `;
            break;
        case 'word-cloud':
            typeSpecific = `
                <div class="setting-item">
                    <label for="maxWords">Maximum Words:</label>
                    <input type="number" id="maxWords" class="form-control" value="3" min="1" max="10">
                </div>
            `;
            break;
    }
    
    container.innerHTML = commonSettings + typeSpecific;
}

function addOption() {
    optionCount++;
    const optionsList = document.getElementById('optionsList');
    
    const optionHTML = `
        <div class="option-item">
            <input type="text" class="form-control" placeholder="Option ${optionCount}" required>
            ${document.getElementById('questionType').value === 'quiz' ? 
                '<label><input type="checkbox" class="correct-answer"> Correct</label>' : ''
            }
            <button type="button" class="btn btn-outline btn-sm remove-option-btn">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `;
    
    optionsList.insertAdjacentHTML('beforeend', optionHTML);
    
    // Add event listener to the new remove button
    const newOptionItem = optionsList.lastElementChild;
    const removeBtn = newOptionItem.querySelector('.remove-option-btn');
    removeBtn.addEventListener('click', function() {
        removeOption(this);
    });
}

function removeOption(button) {
    button.parentElement.remove();
}

async function createQuestion() {
    try {
        const form = document.getElementById('createQuestionForm');
        const formData = new FormData(form);
        
        const title = document.getElementById('questionTitle').value.trim();
        const type = document.getElementById('questionType').value;
        
        if (!title || !type) {
            showNotification('Please fill in required fields', 'error');
            return;
        }
        
        // Collect options
        let options = [];
        const optionInputs = document.querySelectorAll('.option-item input[type="text"]');
        const correctAnswers = [];
        
        optionInputs.forEach((input, index) => {
            if (input.value.trim()) {
                const optionId = `option_${index}`;
                options.push({
                    id: optionId,
                    text: input.value.trim()
                });
                
                // Check if this option is marked as correct
                const correctCheckbox = input.parentElement.querySelector('.correct-answer');
                if (correctCheckbox && correctCheckbox.checked) {
                    correctAnswers.push(optionId);
                }
            }
        });
        
        // Collect settings
        const settings = {};
        document.querySelectorAll('.settings-grid input, .settings-grid select').forEach(input => {
            if (input.type === 'checkbox') {
                settings[input.id] = input.checked;
            } else {
                settings[input.id] = input.value;
            }
        });
        
        if (correctAnswers.length > 0) {
            settings.correctAnswers = correctAnswers;
        }
        
        const questionData = {
            session_id: session.id,
            type: type,
            title: title,
            options: options,
            settings: settings
        };
        
        const question = await api.questions.create(questionData);
        
        // Don't add locally - WebSocket event will handle this
        hideCreateQuestionModal();
        
        showNotification('Question created successfully', 'success');
        
    } catch (error) {
        console.error('Error creating question:', error);
        showNotification('Failed to create question: ' + error.message, 'error');
    }
}

async function deleteQuestion(questionId) {
    if (!confirm('Are you sure you want to delete this question? This action cannot be undone.')) {
        return;
    }
    
    try {
        await api.questions.delete(questionId);
        
        // Don't filter locally - WebSocket event will handle this
        showNotification('Question deleted successfully', 'success');
        
    } catch (error) {
        console.error('Error deleting question:', error);
        showNotification('Failed to delete question', 'error');
    }
}

function deactivateQuestion() {
    if (activeQuestion) {
        deactivateQuestionById(activeQuestion.id);
    }
}

// Session control functions
function shareSession() {
    document.getElementById('shareJoinCode').textContent = session.join_code;
    document.getElementById('shareJoinUrl').textContent = session.join_url || `${window.location.origin}/join/${session.join_code}`;
    
    // Generate QR code if not available
    if (session.qr_code) {
        document.getElementById('shareQRCode').src = session.qr_code;
    } else {
        // You could generate QR code here or load it from API
        document.getElementById('shareQRCode').style.display = 'none';
    }
    
    document.getElementById('shareModal').style.display = 'flex';
}

function hideShareModal() {
    document.getElementById('shareModal').style.display = 'none';
}

function copyJoinCode() {
    const joinCode = document.getElementById('shareJoinCode').textContent;
    utils.copyToClipboard(joinCode).then(() => {
        showNotification('Join code copied!', 'success', 2000);
    });
}

function copyJoinUrl() {
    const joinUrl = document.getElementById('shareJoinUrl').textContent;
    utils.copyToClipboard(joinUrl).then(() => {
        showNotification('Join URL copied!', 'success', 2000);
    });
}

function exportData() {
    if (!session) return;
    
    const menu = document.createElement('div');
    menu.className = 'context-menu';
    menu.innerHTML = `
        <div class="context-menu-item" data-action="json">
            <i class="fas fa-file-code"></i> Export as JSON
        </div>
        <div class="context-menu-item" data-action="csv">
            <i class="fas fa-file-csv"></i> Export as CSV
        </div>
        <div class="context-menu-item" data-action="report">
            <i class="fas fa-file-pdf"></i> Generate Report
        </div>
    `;
    
    // Add event listeners to menu items
    menu.querySelectorAll('.context-menu-item').forEach(item => {
        item.addEventListener('click', () => {
            const action = item.dataset.action;
            switch(action) {
                case 'json':
                    exportSessionJSON();
                    break;
                case 'csv':
                    exportSessionCSV();
                    break;
                case 'report':
                    exportSessionReport();
                    break;
            }
        });
    });
    
    document.body.appendChild(menu);
    
    // Position menu
    menu.style.position = 'fixed';
    menu.style.top = '50%';
    menu.style.left = '50%';
    menu.style.transform = 'translate(-50%, -50%)';
    menu.style.zIndex = '2000';
    
    // Remove menu when clicking outside
    setTimeout(() => {
        document.addEventListener('click', () => {
            if (document.body.contains(menu)) {
                document.body.removeChild(menu);
            }
        }, { once: true });
    }, 100);
}

function exportSessionJSON() {
    api.export.sessionJSON(session.id).then(data => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `pollpal-session-${session.join_code}.json`;
        link.click();
        URL.revokeObjectURL(url);
    });
}

function exportSessionCSV() {
    api.export.sessionCSV(session.id);
}

function exportSessionReport() {
    api.export.sessionReport(session.id).then(data => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `pollpal-report-${session.join_code}.json`;
        link.click();
        URL.revokeObjectURL(url);
    });
}

function endSession() {
    if (!confirm('Are you sure you want to end this session? All participants will be disconnected.')) {
        return;
    }
    
    // End session logic here
    showNotification('Session ended', 'info');
    window.location.href = '/';
}

function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
}

function showResponseActivity() {
    const indicator = document.createElement('div');
    indicator.className = 'response-activity';
    indicator.innerHTML = '<i class="fas fa-pulse fa-circle"></i>';
    indicator.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        color: var(--success-color);
        font-size: 1.2rem;
        z-index: 1000;
        animation: pulse 0.5s ease-in-out;
    `;
    
    document.body.appendChild(indicator);
    
    setTimeout(() => {
        if (document.body.contains(indicator)) {
            document.body.removeChild(indicator);
        }
    }, 1000);
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (presenterSocket) {
        presenterSocket.disconnect();
    }
});