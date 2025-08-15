// Common JavaScript utilities for PollPal

// API base URL
const API_BASE = '/api';

// Socket.IO connection
let socket = null;

// Utility functions
const utils = {
    // Show notification
    showNotification(message, type = 'info', duration = 5000) {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        // Show notification
        setTimeout(() => notification.classList.add('show'), 100);
        
        // Hide notification
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => document.body.removeChild(notification), 300);
        }, duration);
    },

    // Format date/time
    formatDateTime(dateString) {
        const date = new Date(dateString);
        return date.toLocaleString();
    },

    // Format time ago
    timeAgo(dateString) {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins} minute${diffMins === 1 ? '' : 's'} ago`;
        if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
        return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
    },

    // Generate UUID (simple version)
    generateUUID() {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
            const r = Math.random() * 16 | 0;
            const v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    },

    // Debounce function
    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },

    // Copy to clipboard
    copyToClipboard(text) {
        if (navigator.clipboard) {
            return navigator.clipboard.writeText(text);
        } else {
            // Fallback for older browsers
            const textArea = document.createElement('textarea');
            textArea.value = text;
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            try {
                document.execCommand('copy');
                return Promise.resolve();
            } catch (err) {
                return Promise.reject(err);
            } finally {
                document.body.removeChild(textArea);
            }
        }
    },

    // Local storage helpers
    storage: {
        get(key, defaultValue = null) {
            try {
                const item = localStorage.getItem(key);
                return item ? JSON.parse(item) : defaultValue;
            } catch (e) {
                return defaultValue;
            }
        },

        set(key, value) {
            try {
                localStorage.setItem(key, JSON.stringify(value));
                return true;
            } catch (e) {
                console.error('Failed to save to localStorage:', e);
                return false;
            }
        },

        remove(key) {
            try {
                localStorage.removeItem(key);
                return true;
            } catch (e) {
                return false;
            }
        }
    }
};

// API client
const api = {
    // Generic request handler
    async request(endpoint, options = {}) {
        const url = `${API_BASE}${endpoint}`;
        const config = {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        };

        if (config.body && typeof config.body === 'object') {
            config.body = JSON.stringify(config.body);
        }

        try {
            const response = await fetch(url, config);
            
            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: 'Request failed' }));
                throw new Error(error.error || `HTTP ${response.status}`);
            }

            // Handle empty responses
            if (response.status === 204) {
                return null;
            }

            const contentType = response.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
                return await response.json();
            } else {
                return await response.text();
            }
        } catch (error) {
            console.error('API request failed:', error);
            throw error;
        }
    },

    // Session endpoints
    sessions: {
        create(data) {
            return api.request('/sessions', {
                method: 'POST',
                body: data
            });
        },

        getByToken(token) {
            return api.request(`/sessions/presenter/${token}`);
        },

        getByJoinCode(code) {
            return api.request(`/sessions/join/${code}`);
        },

        update(id, data) {
            return api.request(`/sessions/${id}`, {
                method: 'PUT',
                body: data
            });
        },

        delete(id) {
            return api.request(`/sessions/${id}`, {
                method: 'DELETE'
            });
        },

        getStats(id) {
            return api.request(`/sessions/${id}/stats`);
        }
    },

    // Question endpoints
    questions: {
        create(data) {
            return api.request('/questions', {
                method: 'POST',
                body: data
            });
        },

        getBySession(sessionId) {
            return api.request(`/questions/session/${sessionId}`);
        },

        get(id) {
            return api.request(`/questions/${id}`);
        },

        update(id, data) {
            return api.request(`/questions/${id}`, {
                method: 'PUT',
                body: data
            });
        },

        activate(id) {
            return api.request(`/questions/${id}/activate`, {
                method: 'POST'
            });
        },

        deactivate(id) {
            return api.request(`/questions/${id}/deactivate`, {
                method: 'POST'
            });
        },

        getResults(id) {
            return api.request(`/questions/${id}/results`);
        },

        respond(id, participantId, answer) {
            return api.request(`/questions/${id}/respond`, {
                method: 'POST',
                body: {
                    participant_id: participantId,
                    answer: answer
                }
            });
        },

        delete(id) {
            return api.request(`/questions/${id}`, {
                method: 'DELETE'
            });
        }
    },

    // Participant endpoints
    participants: {
        join(data) {
            return api.request('/participants/join', {
                method: 'POST',
                body: data
            });
        },

        getBySession(sessionId) {
            return api.request(`/participants/session/${sessionId}`);
        },

        get(id) {
            return api.request(`/participants/${id}`);
        },

        update(id, data) {
            return api.request(`/participants/${id}`, {
                method: 'PUT',
                body: data
            });
        },

        getResponses(id, sessionId) {
            return api.request(`/participants/${id}/responses/${sessionId}`);
        },

        delete(id) {
            return api.request(`/participants/${id}`, {
                method: 'DELETE'
            });
        }
    },

    // Export endpoints
    export: {
        sessionJSON(id) {
            return api.request(`/export/session/${id}/json`);
        },

        sessionCSV(id) {
            window.open(`${API_BASE}/export/session/${id}/csv`, '_blank');
        },

        questionJSON(id) {
            return api.request(`/export/question/${id}/json`);
        },

        sessionReport(id) {
            return api.request(`/export/session/${id}/report`);
        }
    }
};

// Socket.IO connection manager
const socketManager = {
    connect() {
        if (!socket || !socket.connected) {
            socket = io({
                transports: ['websocket', 'polling'],
                upgrade: true,
                rememberUpgrade: true
            });

            socket.on('connect', () => {
                console.log('Connected to server');
            });

            socket.on('disconnect', (reason) => {
                console.log('Disconnected from server:', reason);
                if (reason === 'io server disconnect') {
                    // Server disconnected, try to reconnect
                    socket.connect();
                }
            });

            socket.on('connect_error', (error) => {
                console.error('Connection error:', error);
                utils.showNotification('Connection lost. Trying to reconnect...', 'warning');
            });

            socket.on('error', (error) => {
                console.error('Socket error:', error);
                utils.showNotification(error.message || 'Connection error', 'error');
            });
        }
        return socket;
    },

    disconnect() {
        if (socket) {
            socket.disconnect();
            socket = null;
        }
    },

    emit(event, data) {
        if (socket && socket.connected) {
            socket.emit(event, data);
        } else {
            console.warn('Socket not connected');
        }
    },

    on(event, handler) {
        if (socket) {
            socket.on(event, handler);
        }
    },

    off(event, handler) {
        if (socket) {
            socket.off(event, handler);
        }
    }
};

// Chart utilities for real-time visualizations
const chartUtils = {
    colors: [
        '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
        '#06b6d4', '#84cc16', '#f97316', '#ec4899', '#6b7280'
    ],

    createChart(canvas, type, data, options = {}) {
        if (typeof Chart === 'undefined') {
            console.error('Chart.js not loaded');
            return null;
        }

        const defaultOptions = {
            responsive: true,
            maintainAspectRatio: false,
            animation: {
                duration: 1000,
                easing: 'easeInOutQuart'
            },
            plugins: {
                legend: {
                    display: type !== 'doughnut'
                }
            }
        };

        return new Chart(canvas, {
            type: type,
            data: data,
            options: { ...defaultOptions, ...options }
        });
    },

    updateChart(chart, newData) {
        if (chart) {
            chart.data = newData;
            chart.update('active');
        }
    },

    destroyChart(chart) {
        if (chart) {
            chart.destroy();
        }
    }
};

// Make utils globally available
window.utils = utils;
window.api = api;
window.socketManager = socketManager;
window.chartUtils = chartUtils;
window.showNotification = utils.showNotification;

// Initialize socket connection when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    // Add global error handler
    window.addEventListener('error', (event) => {
        console.error('Global error:', event.error);
    });

    // Add unhandled promise rejection handler
    window.addEventListener('unhandledrejection', (event) => {
        console.error('Unhandled promise rejection:', event.reason);
    });
});