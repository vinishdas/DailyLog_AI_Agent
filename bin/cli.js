#!/usr/bin/env node

import { Command } from 'commander';
import { input, select } from '@inquirer/prompts';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { getGitHistory, runDistillationAgent, generateStandupMarkdown, createdb } from '../index.js';

const program = new Command();

const CONFIG_DIR = path.join(os.homedir(), '.config', 'dailylog');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

function loadConfig() {
    if (fs.existsSync(CONFIG_FILE)) {
        return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
    return null;
}

function saveConfig(config) {
    if (!fs.existsSync(CONFIG_DIR)) {
        fs.mkdirSync(CONFIG_DIR, { recursive: true });
    }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
}

program
    .name('dailylog')
    .description('Daily code logging AI Agent')
    .version('1.0.0');

program
    .command('init')
    .description('Initialize your Groq API key and choose a default model')
    .action(async () => {
        console.log("Welcome to DailyLog AI Agent Initialization!\n");
        const currentConfig = loadConfig() || {};

        const apiKey = await input({
            message: 'Enter your Groq API Key:',
            default: currentConfig.GROQ_API_KEY || ''
        });

        const model = await select({
            message: 'Select your preferred model:',
            choices: [
                { name: 'llama-3.3-70b-versatile', value: 'llama-3.3-70b-versatile' },
                { name: 'llama3-8b-8192', value: 'llama3-8b-8192' },
                { name: 'llama3-70b-8192', value: 'llama3-70b-8192' },
                { name: 'mixtral-8x7b-32768', value: 'mixtral-8x7b-32768' },
                { name: 'gemma2-9b-it', value: 'gemma2-9b-it' }
            ],
            default: currentConfig.MODEL || 'llama-3.3-70b-versatile'
        });

        saveConfig({ GROQ_API_KEY: apiKey, MODEL: model });
        console.log(`\n✅ Configuration saved to ${CONFIG_FILE}`);
    });

program
    .command('generate', { isDefault: true })
    .description('Generate daily standup log based on git history')
    .argument('[dir]', 'Directory path of the git repository', '.')
    .action(async (dir) => {
        const config = loadConfig();
        
        if (!config || !config.GROQ_API_KEY) {
            console.error("❌ Groq API key is missing. Please run `dailylog init` to configure the tool.");
            process.exit(1);
        }

        const targetDir = path.resolve(dir);
        if (!fs.existsSync(targetDir)) {
            console.error(`❌ Directory not found: ${targetDir}`);
            process.exit(1);
        }

        // Change working directory to target dir to run git commands
        process.chdir(targetDir);

        console.log("🚀 Running pipeline processing modules...");
        
        const rawData = getGitHistory();
        if (!rawData) {
            console.log("Pipeline stopped: Nothing to track today.");
            return;
        }

        // Initialize local database (optional - it will be created in the target dir)
        const db = createdb();

        console.log("🧠 Agent A running: Distilling code changes into structured data...");
        const parsedImpactArray = await runDistillationAgent(rawData, { 
            apiKey: config.GROQ_API_KEY, 
            model: config.MODEL 
        });

        console.log("✍️ Agent B running: Formatting technical data into corporate Standup Update...\n");
        const finalStandupText = await generateStandupMarkdown(parsedImpactArray, { 
            apiKey: config.GROQ_API_KEY, 
            model: config.MODEL 
        });

        const today = new Date().toISOString().split('T')[0];

        if (db) {
            const insertStatement = db.prepare(`
                INSERT INTO standup_logs (log_date, structured_json, final_markdown)
                VALUES (?, ?, ?)
                ON CONFLICT(log_date) DO UPDATE SET 
                    structured_json = excluded.structured_json,
                    final_markdown = excluded.final_markdown
            `);

            insertStatement.run(today, JSON.stringify(parsedImpactArray), finalStandupText);
        }

        const filename = path.join(targetDir, `STANDUP_${today}.md`);
        try {
            fs.writeFileSync(filename, finalStandupText, 'utf8');
            console.log(`\n💾 SUCCESS: Standup update file generated at: ${filename}`);
        } catch (fsError) {
            console.error("❌ Failed to write Markdown file to disk:", fsError.message);
        }

        console.log("==========================================");
        console.log("            STANDUP SUMMARY               ");
        console.log("==========================================\n");
        console.log(finalStandupText);
        console.log("\n==========================================");
    });

program.parse(process.argv);
