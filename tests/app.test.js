const request = require('supertest');
const { app } = require('../src/app');
const db = require('../config/database');

describe('PollPal API Tests', () => {
    beforeAll(async () => {
        await db.connect();
    });

    afterAll(async () => {
        await db.close();
    });

    describe('Health Check', () => {
        test('GET /api/health should return 200', async () => {
            const response = await request(app)
                .get('/api/health')
                .expect(200);

            expect(response.body.status).toBe('ok');
            expect(response.body.timestamp).toBeDefined();
        });
    });

    describe('Sessions', () => {
        let testSession;

        test('POST /api/sessions should create a new session', async () => {
            const sessionData = {
                name: 'Test Session',
                description: 'A test session'
            };

            const response = await request(app)
                .post('/api/sessions')
                .send(sessionData)
                .expect(201);

            testSession = response.body;
            expect(testSession.name).toBe(sessionData.name);
            expect(testSession.join_code).toBeDefined();
            expect(testSession.presenter_token).toBeDefined();
        });

        test('GET /api/sessions/join/:code should return session info', async () => {
            const response = await request(app)
                .get(`/api/sessions/join/${testSession.join_code}`)
                .expect(200);

            expect(response.body.name).toBe(testSession.name);
            expect(response.body.id).toBe(testSession.id);
        });

        test('GET /api/sessions/presenter/:token should return session with questions', async () => {
            const response = await request(app)
                .get(`/api/sessions/presenter/${testSession.presenter_token}`)
                .expect(200);

            expect(response.body.name).toBe(testSession.name);
            expect(response.body.questions).toBeDefined();
            expect(Array.isArray(response.body.questions)).toBe(true);
        });
    });

    describe('Questions', () => {
        let testSession;
        let testQuestion;

        beforeAll(async () => {
            // Create a test session first
            const sessionResponse = await request(app)
                .post('/api/sessions')
                .send({ name: 'Question Test Session' });
            testSession = sessionResponse.body;
        });

        test('POST /api/questions should create a new question', async () => {
            const questionData = {
                session_id: testSession.id,
                type: 'multiple-choice',
                title: 'What is your favorite color?',
                options: [
                    { id: 'option1', text: 'Red' },
                    { id: 'option2', text: 'Blue' },
                    { id: 'option3', text: 'Green' }
                ]
            };

            const response = await request(app)
                .post('/api/questions')
                .send(questionData)
                .expect(201);

            testQuestion = response.body;
            expect(testQuestion.title).toBe(questionData.title);
            expect(testQuestion.type).toBe(questionData.type);
            expect(testQuestion.options).toEqual(questionData.options);
        });

        test('GET /api/questions/session/:sessionId should return session questions', async () => {
            const response = await request(app)
                .get(`/api/questions/session/${testSession.id}`)
                .expect(200);

            expect(Array.isArray(response.body)).toBe(true);
            expect(response.body.length).toBe(1);
            expect(response.body[0].title).toBe(testQuestion.title);
        });

        test('POST /api/questions/:id/activate should activate question', async () => {
            const response = await request(app)
                .post(`/api/questions/${testQuestion.id}/activate`)
                .expect(200);

            expect(response.body.is_active).toBe(1);
        });

        test('GET /api/questions/:id/results should return question results', async () => {
            const response = await request(app)
                .get(`/api/questions/${testQuestion.id}/results`)
                .expect(200);

            expect(response.body.question).toBeDefined();
            expect(response.body.totalResponses).toBe(0);
            expect(response.body.summary).toBeDefined();
        });
    });

    describe('Participants', () => {
        let testSession;
        let testParticipant;

        beforeAll(async () => {
            const sessionResponse = await request(app)
                .post('/api/sessions')
                .send({ name: 'Participant Test Session' });
            testSession = sessionResponse.body;
        });

        test('POST /api/participants/join should add participant to session', async () => {
            const participantData = {
                session_id: testSession.id,
                name: 'Test Participant'
            };

            const response = await request(app)
                .post('/api/participants/join')
                .send(participantData)
                .expect(201);

            testParticipant = response.body;
            expect(testParticipant.name).toBe(participantData.name);
            expect(testParticipant.session_id).toBe(participantData.session_id);
        });

        test('GET /api/participants/session/:sessionId should return session participants', async () => {
            const response = await request(app)
                .get(`/api/participants/session/${testSession.id}`)
                .expect(200);

            expect(Array.isArray(response.body)).toBe(true);
            expect(response.body.length).toBe(1);
            expect(response.body[0].name).toBe(testParticipant.name);
        });
    });
});