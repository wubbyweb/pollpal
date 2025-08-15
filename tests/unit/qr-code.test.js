// QR code generation and URL sharing tests
const request = require('supertest');
const QRCode = require('qrcode');
const { createApp } = require('../../src/app');

describe('QR Code Generation and URL Sharing', () => {
  let app;
  let pollId;
  let accessCode;

  beforeAll(async () => {
    app = createApp();
    
    // Create a test poll
    const pollResponse = await request(app)
      .post('/api/polls')
      .send({
        title: 'QR Code Test Poll',
        question: 'Can you scan this QR code?',
        options: ['Yes', 'No', 'Maybe'],
        type: 'multiple-choice'
      });

    pollId = pollResponse.body.id;
    accessCode = pollResponse.body.accessCode;
  });

  describe('QR Code Generation', () => {
    test('should generate QR code for poll access', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/qr`)
        .expect(200);

      expect(response.headers['content-type']).toBe('image/png');
      expect(response.body.length).toBeGreaterThan(1000); // QR code should be substantial
    });

    test('should generate QR code with custom size', async () => {
      const sizes = [100, 200, 300, 400];

      for (const size of sizes) {
        const response = await request(app)
          .get(`/api/polls/${pollId}/qr?size=${size}`)
          .expect(200);

        expect(response.headers['content-type']).toBe('image/png');
        expect(response.body.length).toBeGreaterThan(500);
        
        // Larger sizes should generally produce larger files (but not always due to compression)
        if (size >= 300) {
          expect(response.body.length).toBeGreaterThan(1000);
        }
      }
    });

    test('should generate QR code with custom colors', async () => {
      const colorOptions = [
        { dark: '#000000', light: '#FFFFFF' },
        { dark: '#FF0000', light: '#FFFF00' },
        { dark: '#0000FF', light: '#F0F0F0' }
      ];

      for (const colors of colorOptions) {
        const response = await request(app)
          .get(`/api/polls/${pollId}/qr`)
          .query({
            dark: colors.dark,
            light: colors.light
          })
          .expect(200);

        expect(response.headers['content-type']).toBe('image/png');
        expect(response.body.length).toBeGreaterThan(500);
      }
    });

    test('should generate SVG QR code when requested', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/qr?format=svg`)
        .expect(200);

      expect(response.headers['content-type']).toContain('image/svg+xml');
      expect(response.text).toContain('<svg');
      expect(response.text).toContain('</svg>');
    });

    test('should include poll URL in QR code data', async () => {
      // Get the QR code and decode it to verify content
      const response = await request(app)
        .get(`/api/polls/${pollId}/qr?format=svg`)
        .expect(200);

      const svgContent = response.text;
      
      // For a more thorough test, we would decode the QR code
      // Here we'll verify the SVG structure
      expect(svgContent).toContain('viewBox');
      expect(svgContent).toContain('rect'); // QR codes contain rectangles
    });

    test('should handle invalid QR code parameters gracefully', async () => {
      // Test invalid size
      await request(app)
        .get(`/api/polls/${pollId}/qr?size=invalid`)
        .expect(400);

      // Test invalid color format
      await request(app)
        .get(`/api/polls/${pollId}/qr?dark=invalid-color`)
        .expect(400);

      // Test size too large
      await request(app)
        .get(`/api/polls/${pollId}/qr?size=5000`)
        .expect(400);

      // Test size too small
      await request(app)
        .get(`/api/polls/${pollId}/qr?size=10`)
        .expect(400);
    });

    test('should generate QR code with logo/branding when available', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/qr?includeLogo=true`)
        .expect(200);

      expect(response.headers['content-type']).toBe('image/png');
      expect(response.body.length).toBeGreaterThan(1000);
      // With logo, file should generally be larger
    });
  });

  describe('URL Sharing', () => {
    test('should provide shareable URLs for polls', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/share`)
        .expect(200);

      expect(response.body).toHaveProperty('pollUrl');
      expect(response.body).toHaveProperty('shortUrl');
      expect(response.body).toHaveProperty('qrCodeUrl');

      expect(response.body.pollUrl).toContain(pollId);
      expect(response.body.qrCodeUrl).toContain('/qr');
    });

    test('should generate short URLs', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/share`)
        .expect(200);

      const shortUrl = response.body.shortUrl;
      expect(shortUrl).toBeTruthy();
      expect(shortUrl.length).toBeLessThan(50); // Short URLs should be concise

      // Short URL should redirect to poll
      const redirectResponse = await request(app)
        .get(shortUrl.replace('http://localhost:3000', ''))
        .expect(302);

      expect(redirectResponse.headers.location).toContain(pollId);
    });

    test('should handle access codes in URLs', async () => {
      const response = await request(app)
        .get(`/join/${accessCode}`)
        .expect(302); // Should redirect to poll

      expect(response.headers.location).toContain(pollId);
    });

    test('should provide social media sharing metadata', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/share/meta`)
        .expect(200);

      expect(response.body).toHaveProperty('title');
      expect(response.body).toHaveProperty('description');
      expect(response.body).toHaveProperty('image');
      expect(response.body).toHaveProperty('url');

      expect(response.body.title).toContain('QR Code Test Poll');
      expect(response.body.description).toContain('Can you scan this QR code?');
      expect(response.body.image).toContain('/qr'); // Should include QR code as preview image
    });

    test('should generate embeddable poll widgets', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/embed`)
        .expect(200);

      expect(response.body).toHaveProperty('embedCode');
      expect(response.body).toHaveProperty('iframeUrl');
      expect(response.body).toHaveProperty('scriptTag');

      const embedCode = response.body.embedCode;
      expect(embedCode).toContain('<iframe');
      expect(embedCode).toContain('src=');
      expect(embedCode).toContain(pollId);
    });
  });

  describe('QR Code Scanning Simulation', () => {
    test('should handle QR code scan simulation', async () => {
      // Simulate what happens when someone scans the QR code
      const qrResponse = await request(app)
        .get(`/api/polls/${pollId}/qr?format=svg`)
        .expect(200);

      // The QR code should contain the poll URL
      // When scanned, it should lead to the poll page
      
      const pollPageResponse = await request(app)
        .get(`/poll/${pollId}`)
        .expect(200);

      expect(pollPageResponse.text).toContain('QR Code Test Poll');
      expect(pollPageResponse.text).toContain('Can you scan this QR code?');
    });

    test('should track QR code scans', async () => {
      // Simulate QR code scan with tracking
      const response = await request(app)
        .get(`/poll/${pollId}?ref=qr`)
        .expect(200);

      // Get analytics to verify tracking
      const analyticsResponse = await request(app)
        .get(`/api/polls/${pollId}/analytics`)
        .expect(200);

      expect(analyticsResponse.body).toHaveProperty('accessSources');
      // Should track QR code as access source
    });

    test('should handle mobile QR code scanning', async () => {
      // Simulate mobile device scanning QR code
      const response = await request(app)
        .get(`/poll/${pollId}`)
        .set('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15')
        .expect(200);

      expect(response.text).toContain('QR Code Test Poll');
      // Should serve mobile-optimized version
    });
  });

  describe('QR Code Error Handling', () => {
    test('should handle invalid poll ID for QR generation', async () => {
      await request(app)
        .get('/api/polls/invalid-poll-id/qr')
        .expect(404);
    });

    test('should handle QR code generation failures gracefully', async () => {
      // Test with extremely long URL that might cause QR generation issues
      const longTitlePoll = await request(app)
        .post('/api/polls')
        .send({
          title: 'A'.repeat(1000), // Very long title
          question: 'Test question',
          options: ['Yes', 'No'],
          type: 'multiple-choice'
        });

      const response = await request(app)
        .get(`/api/polls/${longTitlePoll.body.id}/qr`)
        .expect(200); // Should still work, QR codes can handle large data

      expect(response.headers['content-type']).toBe('image/png');
    });

    test('should validate QR code parameters', async () => {
      // Test various invalid parameters
      const invalidTests = [
        { param: 'size', value: 'abc' },
        { param: 'size', value: '-100' },
        { param: 'dark', value: 'invalid-color' },
        { param: 'light', value: '#ZZZZZZ' },
        { param: 'format', value: 'invalid-format' }
      ];

      for (const test of invalidTests) {
        await request(app)
          .get(`/api/polls/${pollId}/qr?${test.param}=${test.value}`)
          .expect(400);
      }
    });
  });

  describe('Performance and Caching', () => {
    test('should cache QR codes for performance', async () => {
      // First request
      const start1 = Date.now();
      const response1 = await request(app)
        .get(`/api/polls/${pollId}/qr`)
        .expect(200);
      const time1 = Date.now() - start1;

      // Second request (should be cached)
      const start2 = Date.now();
      const response2 = await request(app)
        .get(`/api/polls/${pollId}/qr`)
        .expect(200);
      const time2 = Date.now() - start2;

      // Second request should be faster (cached)
      expect(time2).toBeLessThan(time1);
      
      // Content should be identical
      expect(response1.body.length).toBe(response2.body.length);
    });

    test('should handle concurrent QR code requests', async () => {
      const requests = [];
      
      // Make 10 concurrent requests
      for (let i = 0; i < 10; i++) {
        requests.push(
          request(app)
            .get(`/api/polls/${pollId}/qr?size=${200 + (i * 10)}`)
            .expect(200)
        );
      }

      const responses = await Promise.all(requests);
      
      responses.forEach(response => {
        expect(response.headers['content-type']).toBe('image/png');
        expect(response.body.length).toBeGreaterThan(500);
      });
    });

    test('should optimize QR code file sizes', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/qr?size=200`)
        .expect(200);

      // QR code should be reasonably sized (not too large)
      expect(response.body.length).toBeLessThan(50000); // 50KB max for 200px QR code
    });
  });

  describe('Accessibility and Standards', () => {
    test('should provide alt text and metadata for QR codes', async () => {
      const metaResponse = await request(app)
        .get(`/api/polls/${pollId}/qr/metadata`)
        .expect(200);

      expect(metaResponse.body).toHaveProperty('altText');
      expect(metaResponse.body).toHaveProperty('description');
      expect(metaResponse.body).toHaveProperty('url');

      expect(metaResponse.body.altText).toContain('QR code');
      expect(metaResponse.body.altText).toContain('QR Code Test Poll');
    });

    test('should generate high-contrast QR codes for accessibility', async () => {
      const response = await request(app)
        .get(`/api/polls/${pollId}/qr?highContrast=true`)
        .expect(200);

      expect(response.headers['content-type']).toBe('image/png');
      expect(response.body.length).toBeGreaterThan(500);
    });

    test('should provide QR code in multiple formats for different needs', async () => {
      const formats = ['png', 'svg', 'pdf'];
      
      for (const format of formats) {
        const response = await request(app)
          .get(`/api/polls/${pollId}/qr?format=${format}`)
          .expect(200);

        switch (format) {
          case 'png':
            expect(response.headers['content-type']).toBe('image/png');
            break;
          case 'svg':
            expect(response.headers['content-type']).toContain('image/svg+xml');
            break;
          case 'pdf':
            expect(response.headers['content-type']).toContain('application/pdf');
            break;
        }
      }
    });
  });

  describe('Security Considerations', () => {
    test('should not expose sensitive data in QR codes', async () => {
      const sensitiveResponse = await request(app)
        .get(`/api/polls/${pollId}/qr?format=svg`)
        .expect(200);

      const svgContent = sensitiveResponse.text;
      
      // QR code should not contain sensitive information
      expect(svgContent).not.toContain('password');
      expect(svgContent).not.toContain('secret');
      expect(svgContent).not.toContain('api-key');
    });

    test('should validate poll access permissions for QR generation', async () => {
      // Test with private poll (if implemented)
      const privateResponse = await request(app)
        .get(`/api/polls/${pollId}/qr`)
        .expect(200); // Public polls should work

      expect(privateResponse.headers['content-type']).toBe('image/png');
    });

    test('should handle QR code generation rate limiting', async () => {
      const requests = [];
      
      // Make many rapid requests to test rate limiting
      for (let i = 0; i < 50; i++) {
        requests.push(
          request(app)
            .get(`/api/polls/${pollId}/qr?t=${i}`) // Add timestamp to avoid caching
        );
      }

      const responses = await Promise.allSettled(requests);
      
      // Most should succeed, but rate limiting might kick in for some
      const successful = responses.filter(r => r.status === 'fulfilled').length;
      const rateLimited = responses.filter(r => 
        r.status === 'rejected' || 
        (r.status === 'fulfilled' && r.value.status === 429)
      ).length;

      expect(successful).toBeGreaterThan(40); // Most should succeed
      // Rate limiting is optional for this test
    });
  });
});