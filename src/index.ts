#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

interface SlackNotificationOptions {
  title: string;
  message: string;
  webhook_url?: string;
  channel?: string;
  username?: string;
  icon_emoji?: string;
  color?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
}

interface SlackTaskCompletionOptions {
  taskType?: string;
  status: 'success' | 'error' | 'warning' | 'info';
  duration?: string;
  summary?: string;
  url?: string;
  webhook_url?: string;
  channel?: string;
}

interface SlackMessage {
  text?: string;
  channel?: string;
  username?: string;
  icon_emoji?: string;
  attachments?: SlackAttachment[];
}

interface SlackAttachment {
  color?: string;
  title?: string;
  text?: string;
  fields?: SlackField[];
  footer?: string;
  ts?: number;
}

interface SlackField {
  title: string;
  value: string;
  short: boolean;
}

class SlackNotificationServer {
  private server: Server;

  constructor() {
    this.server = new Server(
      {
        name: 'slack-notifications',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupToolHandlers();
    this.setupErrorHandling();
  }

  private setupErrorHandling(): void {
    this.server.onerror = (error) => {
      console.error('[MCP Error]', error);
    };

    process.on('SIGINT', async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  private setupToolHandlers(): void {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'send_slack_notification',
            description: 'Send a Slack notification via webhook',
            inputSchema: {
              type: 'object',
              properties: {
                title: {
                  type: 'string',
                  description: 'The notification title',
                },
                message: {
                  type: 'string',
                  description: 'The notification message',
                },
                webhook_url: {
                  type: 'string',
                  description: 'Slack webhook URL (optional if configured globally)',
                },
                channel: {
                  type: 'string',
                  description: 'Slack channel to send to (e.g., #general, @username)',
                },
                username: {
                  type: 'string',
                  description: 'Bot username for the message',
                  default: 'Claude Code',
                },
                icon_emoji: {
                  type: 'string',
                  description: 'Emoji icon for the bot (e.g., :robot_face:)',
                  default: ':robot_face:',
                },
                color: {
                  type: 'string',
                  enum: ['good', 'warning', 'danger', 'info', '#36a64f', '#ff9500', '#ff0000', '#0099cc'],
                  description: 'Color for the message attachment',
                  default: 'info',
                },
                priority: {
                  type: 'string',
                  enum: ['low', 'normal', 'high', 'urgent'],
                  description: 'Notification priority level',
                  default: 'normal',
                },
              },
              required: ['title', 'message'],
            },
          },
          {
            name: 'slack_task_completion_notification',
            description: 'Send a specialized Slack notification for task completion',
            inputSchema: {
              type: 'object',
              properties: {
                taskType: {
                  type: 'string',
                  description: 'Type of task that was completed (e.g., "Build", "Deploy", "Test")',
                },
                status: {
                  type: 'string',
                  enum: ['success', 'error', 'warning', 'info'],
                  description: 'Status of the completed task',
                },
                duration: {
                  type: 'string',
                  description: 'How long the task took (e.g., "5 minutes", "30 seconds")',
                },
                summary: {
                  type: 'string',
                  description: 'Brief summary of what was accomplished',
                },
                url: {
                  type: 'string',
                  description: 'Optional URL related to the task (e.g., localhost link)',
                },
                webhook_url: {
                  type: 'string',
                  description: 'Slack webhook URL (optional if configured globally)',
                },
                channel: {
                  type: 'string',
                  description: 'Slack channel to send to (optional)',
                },
              },
              required: ['status'],
            },
          },
          {
            name: 'configure_slack_webhook',
            description: 'Configure global Slack webhook URL for notifications',
            inputSchema: {
              type: 'object',
              properties: {
                webhook_url: {
                  type: 'string',
                  description: 'Slack webhook URL to configure globally',
                },
                default_channel: {
                  type: 'string',
                  description: 'Default channel for notifications',
                },
              },
              required: ['webhook_url'],
            },
          },
        ],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'send_slack_notification':
            return await this.sendSlackNotification(args as unknown as SlackNotificationOptions);

          case 'slack_task_completion_notification':
            return await this.sendSlackTaskCompletionNotification(args as unknown as SlackTaskCompletionOptions);

          case 'configure_slack_webhook':
            return await this.configureSlackWebhook(args as { webhook_url: string; default_channel?: string });

          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        return {
          content: [
            {
              type: 'text',
              text: `Error: ${errorMessage}`,
            },
          ],
          isError: true,
        };
      }
    });
  }

  private async sendSlackNotification(options: SlackNotificationOptions) {
    const {
      title,
      message,
      webhook_url,
      channel,
      username = 'Claude Code',
      icon_emoji = ':robot_face:',
      color = 'info',
      priority = 'normal'
    } = options;

    const webhookUrl = webhook_url || process.env.SLACK_WEBHOOK_URL;
    if (!webhookUrl) {
      throw new Error('Slack webhook URL not provided. Use configure_slack_webhook or set SLACK_WEBHOOK_URL environment variable.');
    }

    const priorityColors = {
      low: '#cccccc',
      normal: '#0099cc',
      high: '#ff9500',
      urgent: '#ff0000'
    };

    const attachment: SlackAttachment = {
      color: color === 'info' ? priorityColors[priority] : color,
      title: title,
      text: message,
      footer: 'Claude Code',
      ts: Math.floor(Date.now() / 1000),
    };

    const slackMessage: SlackMessage = {
      username,
      icon_emoji,
      attachments: [attachment],
    };

    if (channel) {
      slackMessage.channel = channel;
    }

    try {
      const curlCommand = `curl -X POST -H 'Content-type: application/json' --data '${JSON.stringify(slackMessage)}' '${webhookUrl}'`;
      await execAsync(curlCommand);

      return {
        content: [
          {
            type: 'text',
            text: `✅ Slack notification sent successfully!\\nTitle: ${title}\\nMessage: ${message}\\nChannel: ${channel || 'default'}\\nPriority: ${priority}`,
          },
        ],
      };
    } catch (error) {
      throw new Error(`Failed to send Slack notification: ${error}`);
    }
  }

  private async sendSlackTaskCompletionNotification(options: SlackTaskCompletionOptions) {
    const { taskType, status, duration, summary, url, webhook_url, channel } = options;

    // 根據狀態決定圖示和顏色
    const statusConfig = {
      success: { emoji: '🎉', color: 'good', text: '成功完成' },
      error: { emoji: '❌', color: 'danger', text: '執行失敗' },
      warning: { emoji: '⚠️', color: 'warning', text: '完成但有警告' },
      info: { emoji: 'ℹ️', color: 'info', text: '信息通知' }
    };

    const config = statusConfig[status];
    
    let title = `${config.emoji} Claude Code 任務${config.text}`;
    if (taskType) {
      title += ` - ${taskType}`;
    }

    const fields: SlackField[] = [];
    
    if (taskType) {
      fields.push({
        title: '任務類型',
        value: taskType,
        short: true,
      });
    }

    fields.push({
      title: '執行狀態',
      value: `${config.emoji} ${config.text}`,
      short: true,
    });

    if (duration) {
      fields.push({
        title: '執行時間',
        value: duration,
        short: true,
      });
    }

    if (summary) {
      fields.push({
        title: '執行摘要',
        value: summary,
        short: false,
      });
    }

    if (url) {
      fields.push({
        title: '相關連結',
        value: url,
        short: false,
      });
    }

    const attachment: SlackAttachment = {
      color: config.color,
      title: title,
      fields: fields,
      footer: 'Claude Code 自動通知',
      ts: Math.floor(Date.now() / 1000),
    };

    const slackMessage: SlackMessage = {
      username: 'Claude Code',
      icon_emoji: ':robot_face:',
      attachments: [attachment],
    };

    if (channel) {
      slackMessage.channel = channel;
    }

    const webhookUrl = webhook_url || process.env.SLACK_WEBHOOK_URL;
    if (!webhookUrl) {
      throw new Error('Slack webhook URL not provided. Use configure_slack_webhook or set SLACK_WEBHOOK_URL environment variable.');
    }

    try {
      const curlCommand = `curl -X POST -H 'Content-type: application/json' --data '${JSON.stringify(slackMessage)}' '${webhookUrl}'`;
      await execAsync(curlCommand);

      return {
        content: [
          {
            type: 'text',
            text: `✅ Slack 任務完成通知已發送！\\n狀態: ${config.text}\\n${taskType ? `任務: ${taskType}\\n` : ''}${duration ? `時長: ${duration}\\n` : ''}頻道: ${channel || 'default'}`,
          },
        ],
      };
    } catch (error) {
      throw new Error(`Failed to send Slack task completion notification: ${error}`);
    }
  }

  private async configureSlackWebhook(options: { webhook_url: string; default_channel?: string }) {
    const { webhook_url, default_channel } = options;

    // 設置環境變量（僅在當前進程中）
    process.env.SLACK_WEBHOOK_URL = webhook_url;
    if (default_channel) {
      process.env.SLACK_DEFAULT_CHANNEL = default_channel;
    }

    return {
      content: [
        {
          type: 'text',
          text: `✅ Slack webhook 配置成功！\\nWebhook URL: ${webhook_url.substring(0, 50)}...\\n${default_channel ? `默認頻道: ${default_channel}\\n` : ''}\\n注意：此配置僅在當前會話中有效。要永久保存，請設置 SLACK_WEBHOOK_URL 環境變量。`,
        },
      ],
    };
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Slack Notifications MCP server running on stdio');
  }
}

// Start the server
const server = new SlackNotificationServer();
server.run().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});