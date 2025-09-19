#!/usr/bin/env node

import { spawn } from 'child_process';

const testCases = [
  {
    name: 'Basic Slack Notification',
    message: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'send_slack_notification',
        arguments: {
          title: '🧪 Test Slack Notification',
          message: 'This is a basic test notification from Claude Code MCP server',
          channel: '#general',
          color: 'info',
          priority: 'normal'
        }
      }
    }
  },
  {
    name: 'Success Task Completion',
    message: {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'slack_task_completion_notification',
        arguments: {
          status: 'success',
          taskType: 'TFP Development',
          duration: '20 minutes',
          summary: 'Alternative selection with performance curves implemented successfully',
          url: 'http://localhost:3002',
          channel: '#dev-notifications'
        }
      }
    }
  },
  {
    name: 'Error Task Completion',
    message: {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'slack_task_completion_notification',
        arguments: {
          status: 'error',
          taskType: 'Build Process',
          duration: '5 minutes',
          summary: 'TypeScript compilation failed with 3 errors',
          channel: '#alerts'
        }
      }
    }
  },
  {
    name: 'High Priority Warning',
    message: {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'send_slack_notification',
        arguments: {
          title: '⚠️ User Input Required',
          message: 'Deployment script is waiting for confirmation\\nPlease return to continue the process',
          channel: '#claude-notifications',
          color: 'warning',
          priority: 'urgent'
        }
      }
    }
  },
  {
    name: 'Configure Webhook (Demo)',
    message: {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'configure_slack_webhook',
        arguments: {
          webhook_url: 'https://hooks.slack.com/services/DEMO/WEBHOOK/URL',
          default_channel: '#claude-notifications'
        }
      }
    }
  }
];

async function runTest(testCase) {
  return new Promise((resolve, reject) => {
    console.log(`🧪 Testing: ${testCase.name}`);
    
    const child = spawn('node', ['dist/index.js'], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let output = '';
    
    child.stdout.on('data', (data) => {
      output += data.toString();
    });

    child.stderr.on('data', (data) => {
      // Ignore stderr from MCP server startup
    });

    child.on('close', (code) => {
      try {
        const lines = output.trim().split('\\n');
        const jsonLine = lines.find(line => line.startsWith('{'));
        if (jsonLine) {
          const result = JSON.parse(jsonLine);
          if (result.error) {
            console.log(`⚠️  ${testCase.name}: ${result.error.message || 'Configuration needed'}`);
          } else {
            const text = result.result?.content?.[0]?.text;
            console.log(`✅ ${testCase.name}: ${text?.split('\\\\n')[0] || 'Success'}`);
          }
        } else {
          console.log(`ℹ️  ${testCase.name}: Server response received`);
        }
        resolve();
      } catch (error) {
        console.log(`❌ ${testCase.name}: Failed to parse response`);
        resolve();
      }
    });

    // Send the test message
    child.stdin.write(JSON.stringify(testCase.message) + '\\n');
    child.stdin.end();
    
    // Close after 3 seconds
    setTimeout(() => {
      child.kill();
    }, 3000);
  });
}

async function runAllTests() {
  console.log('🚀 Starting Slack MCP Notification Tests\\n');
  
  console.log('⚠️  Note: These tests require a valid Slack webhook URL.');
  console.log('   Set SLACK_WEBHOOK_URL environment variable or use configure_slack_webhook tool.\\n');
  
  for (const testCase of testCases) {
    await runTest(testCase);
    await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second between tests
  }
  
  console.log('\\n🎉 All tests completed!');
  console.log('\\n📝 To use with real Slack webhooks:');
  console.log('   1. Create a Slack app at https://api.slack.com/apps');
  console.log('   2. Enable Incoming Webhooks');
  console.log('   3. Add webhook to workspace');
  console.log('   4. Set SLACK_WEBHOOK_URL environment variable');
  console.log('   5. Run tests again to see actual Slack notifications');
}

runAllTests().catch(console.error);